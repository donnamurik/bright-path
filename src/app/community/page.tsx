import type { Metadata } from "next";
import { Suspense } from "react";
import { Clock, EyeOff } from "lucide-react";
import { fieldColor } from "@/lib/field-colors";
import { getCurrentProfile, requireAnyRole, ROLE_LABEL, mentorCleared } from "@/lib/roles";
import { TrainingNotice } from "@/app/training-notice";
import { canPost, photoMode, communityClassIds, formatPostTime, getFeedFor, getGroupsFor, markCommunitySeen, type Author, type CommunityPost } from "@/lib/community";
import { capitalize, isUuid } from "@/lib/text";
import { displayName } from "@/lib/profile-fields";
import { personTag } from "@/lib/people-labels";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { PersonPicture } from "@/app/person-picture";
import { FilterLink } from "@/app/filter-link";
import { PostBody } from "@/app/post-body";
import { canBlock, parentCommunityNote } from "@/lib/community-rules";
import { BlockNotice } from "@/app/block-notice";
import { postingState } from "@/lib/standing";
import { PausedNotice } from "@/app/standing-notice";
import { setCommentsOff } from "./comment-actions";
import { PostReactions } from "./post-reactions";
import { CommunitySeenRefresh } from "./seen-refresh";
import { CommentForm, OwnCommentControls } from "./comment-controls";
import { AdminControls, ReportButton } from "./moderation-controls";
import { NewPostForm } from "./new-post-form";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "Community · Bright Path" };

type SearchParams = Promise<{ group?: string; done?: string }>;

/**
 * Community: posts from the Bright Path community, newest first.
 *  - Everyone sees posts for all of Bright Path, plus posts for the groups they're connected to
 *  - Students, facilitators, mentors and admins post; parents read, and react to the posts
 *    PARENT_REACTIONS allows (src/lib/community-rules.ts, Nov 28), with a note for them at the top
 *  - A post that's being checked is shown only to its writer, marked "being checked"
 *  - The feed ends after 30 posts with "You're all caught up" (no endless scroll)
 * Filters are plain links (?group=…), so they work without JavaScript.
 * Mentors, facilitators and admins can add a photo (src/lib/photos.ts).
 * Comments and reactions: see comment-actions.ts; who can do what is in src/lib/community-rules.ts.
 * Report, and admins hiding and removing: see moderation-actions.ts.
 * Block: a student reporting another student can also block them, in the Report form.
 */
export default function CommunityPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <Community searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Community({ searchParams }: { searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["student", "parent", "instructor", "mentor", "admin"]);
  const viewingAs = (await getCurrentProfile())?.viewingAs ?? null;
  // A mentor sees Community once their training is complete
  if (!mentorCleared(profile)) {
    return (
      <TrainingNotice />
    );
  }
  const { group, done } = await searchParams;
  // Which groups they're connected to: looked up once, then the group names and the feed together
  const classIds = await communityClassIds(profile);
  // Only a group that's theirs can be chosen as a filter (admins: any group)
  const chosen = group && (classIds === null ? isUuid(group) : classIds.includes(group)) ? group : undefined;
  // A suspended student reads but doesn't post; the notice is at the top of the page
  const paused = !viewingAs && (await postingState(profile)) === "paused";
  const loadedAt = new Date(); // posts that arrive while the feed loads still count as new next time
  const [groups, posts] = await Promise.all([
    getGroupsFor(classIds),
    getFeedFor(profile, classIds, chosen, { readOnly: !!viewingAs, paused }),
  ]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content
  // They have seen everything here: the Community tab's "new" number starts again. Not
  // for a single group's posts, or if the feed couldn't load (from the code review)
  const sawAll = !viewingAs && !chosen && Array.isArray(posts);
  if (sawAll) await markCommunitySeen(profile.id, loadedAt);
  const current = groups.find((g) => g.id === chosen);
  const showForm = canPost(profile.role) && !viewingAs && !paused;
  // Where a report with a block comes back to: this page, with the same group filter
  const back = chosen ? `/community?group=${chosen}` : "/community";

  return (
    <>
      {sawAll && <CommunitySeenRefresh />}
      <PageHeading
        eyebrow="Example Youth Organization"
        title="Community"
        description={
          profile.role === "parent"
            ? parentCommunityNote()
            : "Share ideas, cheer each other on and ask questions. Be kind and keep it about Bright Path."
        }
      />

      <BlockNotice done={done} />
      {paused && <PausedNotice profile={profile} />}

      {showForm && <NewPostForm groups={groups} photos={photoMode(profile)} />}

      {groups.length > 0 && (
        <nav aria-label="Filter posts" className="mt-8">
          <ul className="flex flex-wrap gap-2">
            <FilterLink label="All" href="/community" current={!current} />
            {groups.map((g) => (
              <FilterLink key={g.id} label={g.name} href={`/community?group=${g.id}`} current={current?.id === g.id} />
            ))}
          </ul>
        </nav>
      )}

      <h2 className="sr-only">{current ? `Posts for ${current.name}` : "All Posts"}</h2>
      {posts === null ? (
        <p role="alert" className="mt-8 font-bold text-ink">
          Community couldn&rsquo;t load right now. Please refresh the page in a minute.
        </p>
      ) : posts.length === 0 ? (
        <p className="mt-8 text-ink">No posts here yet.</p>
      ) : (
        <>
          <ul className="mt-6 grid gap-6">
            {posts.map((post) => (
              <li key={post.id}>
                <PostCard post={post} back={back} />
              </li>
            ))}
          </ul>
          <p className="mt-8 flex items-center justify-center gap-2 rounded-lg bg-cream p-4 font-bold text-ink">
            <span aria-hidden="true" className="size-2 rounded-full bg-hotpink" />
            You&rsquo;re all caught up!
          </p>
        </>
      )}
    </>
  );
}

/**
 * Each post's color comes from its group's career field, the same everywhere in the
 * app; posts for everyone in Bright Path have a small black accent (orchid until Dec 12; now the Business field color). The group's name always
 * shows too: color is never the only signal.
 */
function postColor(post: CommunityPost) {
  // Posts to everyone: black (Dec 12), since orchid is now the Business field's color
  if (!post.group) return { top: "border-t-ink", border: "border-ink", dot: "bg-ink" };
  const c = fieldColor(post.groupField);
  return { top: c.top, border: c.border, dot: c.dot };
}

function PostCard({ post, back }: { post: CommunityPost; back: string }) {
  const name = displayName(post.author);
  const held = post.status === "held";
  const hidden = post.status === "hidden";
  const color = postColor(post);
  return (
    <article
      id={`post-${post.id}`}
      aria-labelledby={`by-${post.id}`}
      className={
        "scroll-mt-24 rounded-lg border bg-white p-5 " +
        (held || hidden ? "border-dashed border-ink/50" : `border-t-[6px] border-grey/40 ${color.top}`)
      }
    >
      <header className="flex items-center gap-3">
        {/* A white gap inside the ring, so saffron never touches a black initials circle (brand rule) */}
        <span className={`inline-flex rounded-full border-2 ${color.border} bg-white p-0.5`}>
          <PersonPicture person={post.author} />
        </span>
        <div className="min-w-0">
          <h3 id={`by-${post.id}`} className="font-bold text-ink">
            {name}
            {(post.author.role !== "student" || personTag(post.author)) && (
              <span className="font-normal text-ink/80"> · {personTag(post.author) ?? capitalize(ROLE_LABEL[post.author.role])}</span>
            )}
          </h3>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink/80">
            <time dateTime={post.created_at}>{formatPostTime(post.created_at)}</time>
            <span className={`inline-flex items-center gap-1.5 rounded border-2 ${color.border} px-2 text-xs font-bold text-ink`}>
              <span aria-hidden="true" className={`size-2 rounded-full ${color.dot}`} />
              {post.group ? `For ${post.group}` : "For everyone"}
            </span>
          </p>
        </div>
      </header>

      {held && <BeingChecked />}
      {hidden && <HiddenByStaff />}

      {post.photo && (
        // A temporary link to the private photo folder (src/lib/photos.ts), so not next/image.
        // The description (alt text) is required by the database.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.photo.url} alt={post.photo.alt} loading="lazy" className="mt-4 w-full rounded" />
      )}

      <PostBody text={post.body} />

      {(post.canModerate || (post.canReport && !post.mine)) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4">
          {post.canReport && !post.mine && (
            <ReportButton kind="post" id={post.id} offerBlock={offersBlock(post, post.author)} back={back} />
          )}
          {post.canModerate && <AdminControls kind="post" id={post.id} status={post.status} />}
        </div>
      )}

      {!held && !hidden && (
        <>
          <PostReactions post={post} />
          <Comments post={post} back={back} />
        </>
      )}
    </article>
  );
}

/** Does the Report form offer "Also block this student"? Only student to student. */
function offersBlock(post: CommunityPost, writer: Author): boolean {
  return !!post.viewerRole && canBlock(post.viewerRole, writer.role);
}

/** Shown only to the writer of a post or comment that staff have hidden. */
function HiddenByStaff() {
  return (
    <p className="mt-3 inline-flex items-center gap-2 rounded bg-cream px-3 py-1 text-sm font-bold text-ink">
      <EyeOff aria-hidden="true" className="size-4" />
      Hidden by staff. Only you can see this.
    </p>
  );
}

function BeingChecked() {
  return (
    <p className="mt-3 inline-flex items-center gap-2 rounded bg-cream px-3 py-1 text-sm font-bold text-ink">
      <Clock aria-hidden="true" className="size-4" />
      Being checked. Only you can see this for now.
    </p>
  );
}

/** Comments under a post, and the poster's switch to turn them off or on. */
function Comments({ post, back }: { post: CommunityPost; back: string }) {
  const headingId = `comments-${post.id}`;
  return (
    // A plain group with a heading, not a landmark: every post has one, and landmarks need unique names
    <div role="group" aria-labelledby={headingId} className="mt-4 border-t border-grey/40 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id={headingId} className="font-bold text-ink">
          {post.comments.length === 0
            ? "Comments"
            : `${post.comments.length} ${post.comments.length === 1 ? "Comment" : "Comments"}`}
        </h4>
        {post.mine && post.canChange && (
          <form action={setCommentsOff.bind(null, post.id, !post.commentsOff)}>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center text-sm font-bold text-ink underline decoration-brand decoration-2 underline-offset-4 hover:decoration-ink"
            >
              {post.commentsOff ? "Turn comments back on" : "Turn off comments"}
            </button>
          </form>
        )}
      </div>

      {post.moreComments && <p className="mt-2 text-sm text-ink">Showing the latest 50 comments.</p>}

      {post.comments.length > 0 && (
        <ul className="mt-3 grid gap-4">
          {post.comments.map((c) => (
            <li key={c.id} className="flex gap-3">
              <PersonPicture person={c.author} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-ink">
                  <span className="font-bold">{displayName(c.author)}</span>
                  {(c.author.role !== "student" || personTag(c.author)) && <span> · {personTag(c.author) ?? capitalize(ROLE_LABEL[c.author.role])}</span>}
                  <span className="text-ink/80">
                    {" · "}
                    <time dateTime={c.created_at}>{formatPostTime(c.created_at)}</time>
                    {c.edited_at && " (edited)"}
                  </span>
                </p>
                {c.status === "held" && <BeingChecked />}
                {c.status === "hidden" && <HiddenByStaff />}
                <p className="mt-1 whitespace-pre-line text-ink">{c.body}</p>
                {/* A hidden comment stays as it is for staff: no edit or delete */}
                {c.mine && post.canChange && c.status !== "hidden" && (
                  <OwnCommentControls commentId={c.id} body={c.body} canEdit={c.status === "visible" && !post.paused} />
                )}
                {(post.canModerate || (post.canReport && !c.mine && c.status === "visible")) && (
                  <div className="flex flex-wrap items-center gap-x-4">
                    {post.canReport && !c.mine && c.status === "visible" && (
                      <ReportButton kind="comment" id={c.id} offerBlock={offersBlock(post, c.author)} back={back} />
                    )}
                    {post.canModerate && <AdminControls kind="comment" id={c.id} status={c.status} />}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {post.commentsOff ? (
        <p className="mt-3 text-sm text-ink">Comments are turned off for this post.</p>
      ) : post.canComment ? (
        <CommentForm postId={post.id} />
      ) : (
        post.comments.length === 0 && <p className="mt-3 text-sm text-ink">No comments yet.</p>
      )}
    </div>
  );
}
