import type { Metadata } from "next";
import { STAGES } from "@/lib/my-path-data";
import { Suspense } from "react";
import { supabase as adminDb } from "@/lib/clients";
import { requireRole, ROLE_LABEL, type MentorKind, type Role, type Tier } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { DeleteAccountForm, StudentForm, MentorForm } from "./forms";
import { PeopleTable, type PersonRow } from "./people-table";
import { PersonPicture } from "@/app/person-picture";
import { Tag } from "@/app/home-cards";
import { MENTOR_KIND_LABEL, TIER_LABEL } from "@/lib/people-labels";

export const metadata: Metadata = { title: "People · Admin · Bright Path" };

/**
 * People (admins only): each student's tier (9th–10th or
 * 11th–12th), and each mentor's kind (industry or college), two clearance steps (
 * the affidavit, and the training certificate) and "Current Bright Path
 * participant". Mentors have no contact with students until both steps are ticked.
 * Names only: no contact details (admins see those elsewhere when needed).
 * Design (Dec 9, option B): summary tiles, then search, quick filters and a table with
 * role and status tags; "Edit" opens the person's form. Delete an Account stays at the bottom.
 */
export default function AdminPeoplePage() {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-12">
      <PageHeading
        eyebrow="Admin"
        title="People"
        description="Mentors' clearance, students' tiers, Peer Leaders and photo permission. Mentors see no students until both clearance steps are ticked."
      />
      <Suspense fallback={<LoadingStatus />}>
        <People />
      </Suspense>
    </main>
  );
}

type Row = {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
  tier: Tier | null;
  mentor_kind: MentorKind | null;
  screening_complete: boolean;
  certificate_received: boolean;
  is_participant: boolean;
  is_peer_leader: boolean;
  photo_permission: boolean;
  avatar: unknown;
};

async function People() {
  await requireRole("admin");
  const { data, error } = await adminDb
    .from("profiles")
    .select("id, first_name, last_name, role, avatar, tier, mentor_kind, screening_complete, certificate_received, is_participant, is_peer_leader, photo_permission")
    .in("role", ["student", "mentor"])
    .order("first_name")
    .order("last_name");
  // Everyone who can be deleted: not admins
  const { data: everyone, error: everyoneError } = await adminDb
    .from("profiles")
    .select("id, first_name, last_name, role")
    .neq("role", "admin")
    .order("first_name")
    .order("last_name");
  // Each student's stage from My Path (Dec 10: staff always see it, for mentor matching)
  const { data: stages, error: stagesError } = await adminDb.from("my_path").select("student_id, stage").not("stage", "is", null);
  if (stagesError) console.error("Loading the students' stages failed:", stagesError.message);
  const stageOf = new Map((stages ?? []).map((r) => [r.student_id as string, STAGES.find((x) => x.value === r.stage)?.label ?? null]));
  throwIfTimedOut(); // a slow database shows "taking longer than usual"
  if (error || everyoneError) {
    console.error("Loading the admin People page failed:", (error ?? everyoneError)!.message);
    return (
      <p role="alert" className="mt-8 font-bold text-ink">
        People couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  const all = (data ?? []) as Row[];
  const students = all.filter((p) => p.role === "student");
  const mentors = all.filter((p) => p.role === "mentor");
  const name = (p: Row) => `${p.first_name} ${p.last_name}`.trim();
  // Cleared = both steps (the same rule the database uses for training_complete)
  const untrained = mentors.filter((m) => !(m.screening_complete && m.certificate_received)).length;

  const statusTag = (dot: string, label: string) => (
    <span className="text-sm">
      <Tag dot={dot}>{label}</Tag>
    </span>
  );
  const rows: PersonRow[] = [
    ...mentors.map((m): PersonRow => {
      const cleared = m.screening_complete && m.certificate_received;
      return {
        id: m.id,
        name: name(m),
        kind: "mentor",
        attention: !cleared,
        picture: <PersonPicture person={{ ...m, role: "mentor" as Role }} size="sm" />,
        roleTag: statusTag("bg-orchid", m.mentor_kind ? MENTOR_KIND_LABEL[m.mentor_kind] : "Mentor"),
        details: cleared
          ? "Both clearance steps done"
          : m.screening_complete
            ? "Affidavit signed, training certificate to go"
            : m.certificate_received
              ? "Training certificate received, affidavit to go"
              : "Both clearance steps to go",
        status: cleared ? statusTag("bg-teal", "Cleared") : statusTag("bg-brand", "Waiting for clearance"),
        form: (
          <MentorForm
            id={m.id}
            name={name(m)}
            kind={m.mentor_kind}
            screening={m.screening_complete}
            certificate={m.certificate_received}
            participant={m.is_participant}
          />
        ),
      };
    }),
    ...students.map((g): PersonRow => ({
      id: g.id,
      name: name(g),
      kind: "student",
      attention: false,
      picture: <PersonPicture person={{ ...g, role: "student" as Role }} size="sm" />,
      roleTag: statusTag("bg-teal", "Student"),
      details: [g.tier ? TIER_LABEL[g.tier] : "Tier not set", stageOf.get(g.id) ?? null, g.is_peer_leader ? "Peer Leader" : null]
        .filter(Boolean)
        .join(" · "),
      status: g.photo_permission ? statusTag("bg-magenta", "Photo permission") : <span className="text-sm text-ink">No photo permission</span>,
      form: <StudentForm id={g.id} name={name(g)} tier={g.tier} peerLeader={g.is_peer_leader} photos={g.photo_permission} />,
    })),
  ];

  return (
    <>
      <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { n: students.length, label: "Students", edge: "border-t-teal", flag: null },
          { n: mentors.length, label: "Mentors", edge: "border-t-orchid", flag: untrained > 0 ? `${untrained} waiting for clearance` : null },
          { n: students.filter((g) => g.is_peer_leader).length, label: "Peer Leaders", edge: "border-t-ink", flag: null },
          { n: students.filter((g) => g.photo_permission).length, label: "Students with photo permission", edge: "border-t-magenta", flag: null },
        ].map((t) => (
          <li key={t.label} className={`rounded-lg border border-grey/40 border-t-4 ${t.edge} bg-white px-4 py-3 text-ink`}>
            <span className="block font-display text-3xl font-black">{t.n}</span>
            <span className="text-sm">{t.label}</span>
            {t.flag && (
              <span className="mt-1 flex items-center gap-1.5 text-sm font-bold">
                <span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />
                {t.flag}
              </span>
            )}
          </li>
        ))}
      </ul>

      <PeopleTable rows={rows} />

      {/* Keep only what's needed; apart at the bottom so it's never pressed by mistake */}
      <section aria-labelledby="delete-heading" className="mt-12">
        <h2 id="delete-heading" className="font-display text-2xl font-black text-ink">
          Delete an Account
        </h2>
        <p className="mt-2 text-ink">
          When someone leaves Bright Path or asks (parents email the Program Office), delete their account. Everything goes: their
          login, profile, posts, comments, messages, photos, My Path and badges, and the copies of their words in moderation
          records and reports. This can&rsquo;t be undone. If they&rsquo;re part of a safety concern that isn&rsquo;t handled yet,
          handle it on Review first.
        </p>
        <DeleteAccountForm
          people={(everyone ?? []).map((p) => ({
            id: p.id as string,
            name: `${p.first_name} ${p.last_name}`.trim(),
            role: ROLE_LABEL[p.role as Role] ?? (p.role as string),
          }))}
        />
      </section>
    </>
  );
}
