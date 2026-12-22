import type { Role } from "@/lib/roles";

/**
 * The Privacy and Safety page's words, in one place. Only what the app really does today: when
 * the app changes, change it here too.
 * Plain words, short sentences, strengths-based. No server-only code here.
 */

export type PrivacySection = {
  id: string;
  title: string;
  /** Lucide icon name, chosen in the page */
  icon: "check" | "eye" | "user" | "flag" | "shield";
  points: string[];
};

const STAFF = "Bright Path staff";

/** How the app keeps people safe, worded for each role */
export function privacySections(role: Role): PrivacySection[] {
  const student = role === "student";
  const parent = role === "parent";

  const sections: PrivacySection[] = [
    {
      id: "checked",
      title: "Everything Is Checked",
      icon: "check",
      points: [
        "Every post, comment and message is checked automatically before anyone else sees it.",
        "Posts and messages with unkind words or contact details, like a phone number or address, don't reach anyone else. A staff member looks at them.",
        "If something someone writes suggests they might not be safe, it's held and the Bright Path team is told right away.",
        // Students' photos (Dec 9): Community only, with photo permission, each checked by a staff member
        student
          ? "You can share photos in Community once the Bright Path team gives you photo permission. A staff member checks every photo before anyone else sees it, and location details are removed."
          : parent
            ? "Students can share photos in Community only with photo permission from your family's media release. A staff member checks every photo before anyone else sees it."
            : "Students share photos in Community only with photo permission, and a staff member checks every photo before anyone else sees it.",
        // Data cleanup
        "Anything held or hidden is deleted after 90 days. Anything about someone's safety is kept until staff have handled it, then deleted 90 days later.",
      ],
    },
    {
      id: "who-reads",
      title: "Who Can Read What",
      icon: "eye",
      points: parent
        ? [
            "You can read Community and News. Group chats and messages between students are for the students and their group.",
            `${STAFF} can read Community and group chats, and Bright Path admins can read messages between students, to keep everyone safe.`,
            "Your child's My Path is private to them, so they can reflect freely.",
            "Messages from the Bright Path team come to you in Messages, and the team can see when you've read them.",
          ]
        : student
          ? [
              "Your group chat is read by the students in your group, your facilitators, your group's mentors and the Bright Path staff.",
              "One-on-one messages are only between students. They're off until you turn them on, and only work when both students have them on.",
              `${STAFF} can read Community and group chats, and Bright Path admins can read one-on-one messages, to keep everyone safe.`,
              "Your My Path is only for you. Not your parents, mentor, facilitators or the Bright Path staff.",
            ]
          : [
              "Adults and students talk only in group spaces, never in private messages.",
              `${STAFF} can read Community and group chats. Only Bright Path admins can read one-on-one messages between students, to keep everyone safe.`,
              "A student's My Path is private to them.",
            ],
    },
    {
      id: "names",
      title: "Your Name and Contact Details",
      icon: "user",
      points: [
        student
          ? "Nobody else in the app sees your email address or phone number. Only your parents and the Bright Path admins can, to reach you."
          : parent
            ? "Nobody else in the app sees your email address or phone number, or your child's. Only Bright Path admins can, to reach you."
            : "Nobody else in the app sees your email address or phone number. Only Bright Path admins can, to reach you.",
        student
          ? "Other people see your first name and the first letter of your last name. You, your parents and the Bright Path admins see your full name."
          : role === "admin"
            ? "Other people see a student's first name and the first letter of their last name. You see full names, as an admin."
            : parent
              ? "Other people see a student's first name and the first letter of their last name. You see your child's full name."
              : "Other people see a student's first name and the first letter of their last name. Adults show their full name, except a mentor who is also a student in the program, who shows like a student.",
        student ? "Your badges show on your profile only if you choose to show them." : "A student's badges show on their profile only if they choose to show them.",
        // Delete everything when someone leaves or asks
        parent
          ? "To delete your child's account, or yours, email the Program Office. Everything in it is deleted. Backup copies are kept for a few days, then they're gone too."
          : student
            ? "To delete your account, ask a parent or the Program Office. Everything in it is deleted. Backup copies are kept for a few days, then they're gone too."
            : "To delete your account, email the Program Office. Everything in it is deleted. Backup copies are kept for a few days, then they're gone too.",
      ],
    },
    {
      id: "report",
      title: "If Something Isn't Right",
      icon: "flag",
      points: [
        "Tap Report on any post, comment or message that worries you. A staff member will look at it.",
        ...(student
          ? ["When you report another student, you can also block them. A block works both ways, and they aren't told. Adults can't be blocked, so their posts always reach you."]
          : []),
        "If you're in danger right now, call 911. To talk to someone any time, call or text 988.",
      ],
    },
  ];

  sections.push({
    id: "mentors",
    title: "Mentors Are Cleared First",
    icon: "shield",
    points: [
      role === "mentor"
        ? "You see students and your group only after a program admin confirms both of your clearance steps."
        : "A mentor sees no students and can't contact them until a program admin confirms their clearance steps.",
      "Mentors reach students only in their group's chat, which staff can always read.",
    ],
  });
  return sections;
}

/** The settings each person controls, as links to where they're changed */
export type PrivacySetting = { href: string; label: string; about: string };

export function privacySettings(role: Role): PrivacySetting[] {
  const settings: PrivacySetting[] = [
    {
      href: "/settings",
      label: "Notification settings",
      about:
        role === "parent" || role === "admin"
          ? "Emails from the Bright Path team, and the quiet hours when nothing is sent."
          : "Emails, new-message alerts, and the quiet hours when nothing is sent.",
    },
    { href: "/profile", label: "My profile", about: "Your picture, bio and what you share about yourself." },
  ];
  if (role === "student") {
    settings.push(
      { href: "/messages", label: "One-on-one messages", about: "Turn messages with other students on or off, in Messages." },
      { href: "/my-path#badges-heading", label: "Show my badges", about: "Choose whether your badges show on your profile, in My Path." },
      { href: "/blocked", label: "Blocked", about: "The students you've blocked, and unblocking." },
    );
  }
  return settings;
}
