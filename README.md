# Bright Path

Bright Path is a community app prototype for a youth mentoring program. It gives students one
place for their groups, chats, project teams, personal goals and community, with families,
facilitators, mentors and program staff around them. The program and the organization that runs it,
"Example Youth Organization", are made up for this portfolio version.

I built it as a solo developer with [Claude Code](https://claude.com/claude-code), from the first
database table to the accessibility test suite.

> All names, organizations and data in this project are fictional.

## Features by Role

Everyone logs in without a password: students, families and mentors get a one-time login link by email,
and staff sign in with Google on the organization's own domain. Before using the app, everyone reads
"Our Promises" and agrees to the community rules. Each role has its own home page and menu (a tab
bar on phones) and can't open other roles' pages.

### Students
- **Home:** a greeting, what's new in their groups, their next program Saturday and their skill badges.
- **My Groups:** their career group (by grade and career field), their morning peer group with its peer
  leader, and their Capstone Challenge project team with its brief, client, team roles and milestones.
- **Projects:** a shared project space with steps (each team role ticks its own), notes and feedback.
- **Schedule:** every Saturday with its session name, skill and milestone, plus "Add to calendar".
- **Messages:** group chats for each of their groups, opt-in one-on-one messages with other students,
  reactions, Report and Block. New messages appear without refreshing.
- **Community:** posts, comments, reactions and photos (with permission and staff approval).
- **My Path:** their direction, a career explorer, their roadmap, values and mission, and a portfolio
  checklist. Private unless they choose to share parts of it.
- **Resources:** national help lines and resources by category.
- **Profile:** an avatar they build, nickname, pronouns, interests and "Ask me about".

### Families
- A calm menu: Home, News, Community (read and react), Messages and My Child.
- One-way messages from the program team, with "Seen by" for staff.
- **My Child:** their next Saturday, their badges and their group, never their chats, projects or My Path.

### Facilitators
- A home page for the groups they lead, group pages and chats, and a list of their students.
- Edit each group's summary, plan and Saturdays, and message a group's parents.

### Mentors
- No contact with students until an admin confirms both clearance steps. Until then they see a
  training notice.
- Once cleared: their career group and project team, the group chats, the Schedule with mentor
  huddles, and Community.

### Admins
- **View as:** see any role's pages exactly as that person sees them, read only.
- **Review:** held posts and messages, reports and safety items, with warnings and suspensions.
- People, Career Groups, Peer Groups, Project Teams, Schedule, Message Log, Audit Log, Links and News.
- Announcements by email (and text, once a sending number is registered).

## Safety and Privacy Design

- **Automatic moderation:** every post, comment and message is checked before anyone else sees it.
  Contact details, links and unkind words are blocked or held for staff. Patterns split across
  several messages are caught too. Safety signals alert staff right away by email, and optionally
  by Slack and text.
- **Blocks** work both ways, everywhere: posts, comments, chats and messages.
- **Mentor clearance:** a mentor sees no students until both clearance steps are confirmed, enforced in
  the app and in the database's row-level security rules.
- **No adult-to-student private messages.** Adults reach students only in group chats, and staff can always
  read group chats. One-on-one messages are only between students, off until both turn them on.
- **Live updates through Realtime "nudges" with no content:** the server tells an open page that
  something changed, and the page reloads its data through the same permission checks.
- **Rate limits** on logins, posts, messages and bulk sends.
- **Privacy by default:** emails and phone numbers never show to other users, the app never collects
  birth dates, quiet hours hold alerts at night and during school, idle sessions log out after 30
  minutes, and flagged content is cleaned up automatically after 90 days.
- **Accessibility:** automated axe scans of every page, for every role, at computer and phone size,
  plus keyboard and zoom checks, 44 px tap targets and color contrast rules for the palette.

## Tech Stack

- **Next.js 16** (App Router, Cache Components, server actions), TypeScript and Tailwind CSS 4
- **Supabase:** Postgres with row-level security on every table, magic-link auth, storage for photos,
  and Realtime for live updates
- **Bird** for email and SMS
- **Vercel** for hosting and the daily clean-up job
- **Playwright + axe-core** for end-to-end and accessibility tests, run on GitHub Actions

## Project Structure

- `src/app`: pages, layouts and server actions, one folder per route
- `src/lib`: the app's rules (roles, groups, blocks, moderation, quiet hours, notifications)
- `supabase/`: the database schema, security rules, demo data and login email templates
- `tests/`: Playwright accessibility and feature tests, and quick unit checks

## Running It Locally

1. Install [Node.js](https://nodejs.org) (LTS) and pnpm.
2. Run `pnpm install`.
3. Create a Supabase project and set up the database (see below).
4. Create `.env.local` with the settings below.
5. Run `pnpm dev` and open http://localhost:3000.

Checks: `pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test:a11y`.

### Environment Variables

Names only. Never commit real values.

| Name | What it's for |
|---|---|
| `SUPABASE_URL` | The Supabase project address |
| `SUPABASE_SECRET_KEY` | Server-only Supabase key |
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project address, for the browser |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The public Supabase key |
| `BIRD_API_KEY` | Sends email and texts through Bird |
| `CRON_SECRET` | Lets the daily clean-up job run |
| `SLACK_SAFETY_WEBHOOK_URL` | Optional: a Slack webhook for staff safety alerts |
| `SAFETY_ALERT_SMS_FROM` | Optional: the number safety alert texts come from |
| `ANTHROPIC_API_KEY` | Optional: turns on the Claude moderation check (text only, never photos). Without it, only the built-in check runs. Also run `supabase/add-claude-check.sql` |
| `ANTHROPIC_MODERATION_MODEL` | Optional: the Claude model for that check (default `claude-haiku-5-5`) |
| `DEMO_LOGINS` | Optional: `on` shows "Log in as a demo account" on the login page |

The staff Google sign-in domain is the constant `STAFF_EMAIL_DOMAIN` in `src/lib/staff-google.ts`.

### Database Setup

The tables and their security rules are plain SQL files in `supabase/`, run in the Supabase SQL
Editor:

1. `schema.sql`, then the `add-*.sql` files for each feature. Each file can be run again safely.
2. `policies.sql`: who can read and change what.
3. `seed.sql` and `demo-*.sql`: demo accounts and demo content (all made up).
4. `test-policies.sql`: checks the security rules as every demo login. Its summary should show 0
   warnings.

The login email templates are in `supabase/templates/`.

## Accessibility Tests

`pnpm test:a11y` opens every page in a hidden browser for every role, at computer and phone size,
and scans it with axe. On GitHub, every pull request gets a quick run of the page scans, and the
full suite (every feature test) runs nightly.

## License and Credits

A personal portfolio project. Avatars: “Avataaars” by Pablo Stanley, remixed by DiceBear. All names, organizations and data in this project are fictional.
