-- =====================================================================
-- Bright Path prototype: core tables
-- Run this first, then the add-*.sql files.
-- Safe to read: contains no secrets or real personal information.
-- =====================================================================

-- ---------------------------------------------------------------------
-- profiles: one row per person (student, parent, instructor, admin)
-- ---------------------------------------------------------------------
create table profiles (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid unique references auth.users(id) on delete set null, -- login account (optional)
  role          text not null check (role in ('student', 'parent', 'instructor', 'admin')),
  first_name    text not null,
  last_name     text not null,
  email         text unique,
  phone         text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  avatar        jsonb not null default '{}'::jsonb,    -- avatar builder choices
  bio           text check (bio is null or char_length(bio) <= 300),
  interests     text,
  email_opt_in  boolean not null default true,
  sms_opt_in    boolean not null default false,        -- texts are opt-in only
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- classes: one row per class or program
-- ---------------------------------------------------------------------
create table classes (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  description  text,
  location     text,                                   -- room or meeting link
  start_date   date,
  end_date     date,
  created_at   timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

-- ---------------------------------------------------------------------
-- sessions: each meeting of a class (the schedule)
-- ---------------------------------------------------------------------
create table sessions (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references classes(id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  location    text,                                    -- overrides the class location if set
  notes       text,
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index sessions_class_time_idx on sessions (class_id, starts_at);

-- ---------------------------------------------------------------------
-- enrollments: which students are in which class
-- ---------------------------------------------------------------------
create table enrollments (
  class_id     uuid not null references classes(id) on delete cascade,
  student_id   uuid not null references profiles(id) on delete cascade,
  enrolled_at  timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index enrollments_student_idx on enrollments (student_id);

-- ---------------------------------------------------------------------
-- class_instructors: who teaches which class
-- ---------------------------------------------------------------------
create table class_instructors (
  class_id       uuid not null references classes(id) on delete cascade,
  instructor_id  uuid not null references profiles(id) on delete cascade,
  primary key (class_id, instructor_id)
);
create index class_instructors_instructor_idx on class_instructors (instructor_id);

-- ---------------------------------------------------------------------
-- guardian_links: which parent belongs to which student
-- ---------------------------------------------------------------------
create table guardian_links (
  parent_id         uuid not null references profiles(id) on delete cascade,
  student_id        uuid not null references profiles(id) on delete cascade,
  relationship      text,                               -- mother, father, guardian...
  consent_given_at  timestamptz,                        -- empty until the parent consents
  created_at        timestamptz not null default now(),
  primary key (parent_id, student_id),
  check (parent_id <> student_id)
);
create index guardian_links_student_idx on guardian_links (student_id);

-- ---------------------------------------------------------------------
-- Security: lock every table. Access rules (policies) come in .
-- With row-level security on and no policies yet, logged-in users see nothing;
-- only our server's secret key (service_role) can read and write.
-- ---------------------------------------------------------------------
alter table profiles          enable row level security;
alter table classes           enable row level security;
alter table sessions          enable row level security;
alter table enrollments       enable row level security;
alter table class_instructors enable row level security;
alter table guardian_links    enable row level security;

grant select, insert, update, delete on
  profiles, classes, sessions, enrollments, class_instructors, guardian_links
  to service_role, authenticated;
-- Note: nothing is granted to "anon" (logged-out visitors), on purpose.