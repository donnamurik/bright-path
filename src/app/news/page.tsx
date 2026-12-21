import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAnyRole } from "@/lib/roles";
import { formatNewsDate, getNewsFor, isNewsKind, KIND_BAR, KIND_DOT, KIND_LABEL, KIND_TOP, listPrograms, NEWS_KINDS, type NewsKind, type NewsPost } from "@/lib/news";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { CopyLinkButton } from "./copy-link-button";
import { NewPostForm } from "./new-post-form";
import { FilterLink } from "@/app/filter-link";
import { PostBody } from "@/app/post-body";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "News · Bright Path" };

type SearchParams = Promise<{ type?: string }>;

/**
 * News: official posts from the program.
 * Filters are plain links (?type=story), so they work without JavaScript.
 * Only admins see the "New post" form; everyone else reads.
 */
export default function NewsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <News searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function News({ searchParams }: { searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["student", "parent", "instructor", "mentor", "admin"]);
  const { type } = await searchParams;
  const kind = isNewsKind(type) ? type : undefined;
  const isAdmin = profile.role === "admin"; // false while an admin is using "View as"

  const [posts, programs] = await Promise.all([getNewsFor(profile, kind), isAdmin ? listPrograms() : []]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content

  return (
    <>
      <PageHeading
        eyebrow="Example Youth Organization"
        title="Latest News"
        description="Announcements, stories and reminders from Bright Path."
      />

      {isAdmin && <NewPostForm programs={programs} />}

      <nav aria-label="Filter news" className="mt-8">
        <ul className="flex flex-wrap gap-2">
          <FilterLink label="All" href="/news" current={!kind} />
          {NEWS_KINDS.map((k) => (
            <FilterLink key={k} label={KIND_LABEL[k].many} href={`/news?type=${k}`} current={kind === k} bar={KIND_BAR[k]} dot={KIND_DOT[k]} />
          ))}
        </ul>
      </nav>

      <h2 className="sr-only">{kind ? KIND_LABEL[kind].many : "All News"}</h2>
      {posts.length === 0 ? (
        <p className="mt-8 text-ink">No posts here yet.</p>
      ) : (
        <ul className="mt-6 grid gap-6">
          {posts.map((post) => (
            <li key={post.id}>
              <NewsCard post={post} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function NewsCard({ post }: { post: NewsPost }) {
  const kind: NewsKind | null = isNewsKind(post.kind) ? post.kind : null; // an unknown kind gets a grey edge, not "undefined"
  return (
    <article id={`post-${post.id}`} aria-labelledby={`title-${post.id}`} className={`scroll-mt-24 rounded-lg border border-t-[6px] border-grey/40 bg-white p-5 ${kind ? KIND_TOP[kind] : "border-t-grey"}`}>
      {post.image_url && (
        // Optional image (none in the demo posts). Alt text is required by the database.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.image_url} alt={post.image_alt ?? ""} className="mb-4 w-full rounded" loading="lazy" />
      )}
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink">
        <span className="inline-flex items-center gap-2 rounded bg-cream px-2 py-1 text-xs font-bold uppercase tracking-[0.14em]">
          <span aria-hidden="true" className={"size-2 rounded-full " + (kind ? KIND_DOT[kind] : "bg-grey")} />
          {kind ? KIND_LABEL[kind].one : "News"}
        </span>
        <time dateTime={post.created_at}>{formatNewsDate(post.created_at)}</time>
        {post.program && <span>For {post.program}</span>}
      </p>
      <h3 id={`title-${post.id}`} className="mt-3 font-display text-2xl font-black text-ink">
        {post.title}
      </h3>
      <PostBody text={post.body} />
      <div className="mt-4">
        <CopyLinkButton postId={post.id} title={post.title} />
      </div>
    </article>
  );
}
