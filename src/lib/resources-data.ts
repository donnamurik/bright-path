/**
 * Resources. The same for every role, and focused on the students. No server-only code here.
 *  - Every organization: a short description (strengths-based) and its official website.
 *  - Phone numbers only for the 24/7 help lines (a student who needs help right away
 *    shouldn't have to visit another site first). Tap to call or text. No emails.
 *  - Only national, public resources are listed here. Program links use example.org
 *    placeholders: replace them with your own.
 */

import { Briefcase, GraduationCap, HeartPulse, ShieldCheck, Smartphone, Users, type LucideIcon } from "lucide-react";

export type Contact = { label: string; href: string };

export type Resource = {
  id: string;
  name: string;
  about: string;
  url?: string;
  /** 24/7 help lines only */
  contacts?: Contact[];
  /** Youth programs, shown as small tags */
  programs?: string[];
  /** Short facts shown as tags (Dec 10), only what the description itself says */
  tags?: string[];
  /** A link to a page inside the app */
  inApp?: { label: string; href: string };
  note?: string;
};

export type ResourceCategory = {
  slug: string;
  title: string;
  /** One line on the main page's card */
  summary: string;
  /** One line under the category page's heading */
  intro: string;
  /** The card's top edge color (brand colors) */
  edge: string;
  /** Its icon (Dec 10), in a square of the same color; `iconColor` keeps it readable on that color */
  icon: LucideIcon;
  tint: string;
  iconColor: string;
  items: Resource[];
};

const LIFELINE_988: Resource = {
  id: "988",
  name: "988 Suicide & Crisis Lifeline",
  about: "Free, confidential support any time, day or night, by call or text. For you, or if you're worried about a friend.",
  url: "https://988lifeline.org",
  tags: ["Free", "Confidential", "24/7"],
  contacts: [
    { label: "Call 988", href: "tel:988" },
    { label: "Text 988", href: "sms:988" },
  ],
};

const CRISIS_TEXT_LINE: Resource = {
  id: "crisis-text-line",
  name: "Crisis Text Line",
  about: "Text with a trained volunteer about anything that's weighing on you, any time.",
  url: "https://www.crisistextline.org",
  tags: ["Free", "Confidential", "24/7"],
  contacts: [{ label: "Text HOME to 741741", href: "sms:741741?body=HOME" }],
};

const TREVOR: Resource = {
  id: "trevor",
  name: "The Trevor Project",
  about: "Free, confidential crisis support for LGBTQ+ young people, 24/7, by call, text or chat.",
  url: "https://www.thetrevorproject.org/get-help/",
  tags: ["Free", "Confidential", "24/7"],
  contacts: [
    { label: "Call 1-866-488-7386", href: "tel:+18664887386" },
    { label: "Text START to 678-678", href: "sms:678678?body=START" },
  ],
};

const CHILDHELP: Resource = {
  id: "childhelp",
  name: "Childhelp National Child Abuse Hotline",
  about: "Talk with a counselor any time if you or someone you know is being hurt or isn't safe at home.",
  url: "https://www.childhelphotline.org",
  tags: ["Free", "Confidential", "24/7"],
  contacts: [{ label: "Call 1-800-422-4453", href: "tel:+18004224453" }],
};

const MHA: Resource = {
  id: "mha",
  name: "Mental Health America",
  about: "Free, private mental health screenings and plain-language guides for teens and families.",
  url: "https://mhanational.org",
};

const PFLAG: Resource = {
  id: "pflag",
  name: "PFLAG",
  about: "A national community of LGBTQ+ people, families and allies, with local chapters and support meetings.",
  url: "https://pflag.org",
};

const ILRC: Resource = {
  id: "ilrc",
  name: "Immigrant Legal Resource Center",
  about: "Know-your-rights guides and help finding free or low-cost legal services for immigrant families.",
  url: "https://www.ilrc.org",
};

export const RESOURCE_CATEGORIES: ResourceCategory[] = [
  {
    slug: "health",
    title: "Health and Mental Health",
    summary: "Someone to talk to, any time.",
    intro: "Free support any time, day or night, and tools to check in with yourself.",
    edge: "border-t-teal",
    icon: HeartPulse,
    tint: "bg-teal",
    iconColor: "text-white",
    items: [LIFELINE_988, CRISIS_TEXT_LINE, TREVOR, MHA],
  },
  {
    slug: "lgbtq",
    title: "LGBTQ+",
    summary: "Support and community across the country.",
    intro: "National organizations that support LGBTQ+ young people and families.",
    edge: "border-t-orchid",
    icon: Users,
    tint: "bg-orchid",
    iconColor: "text-white",
    items: [TREVOR, PFLAG],
  },
  {
    slug: "safety-and-legal",
    title: "Safety and Legal Help",
    summary: "Someone to call if you're not safe, and legal information.",
    intro: "Help any time if you're not safe, and free legal information for families.",
    edge: "border-t-magenta",
    icon: ShieldCheck,
    tint: "bg-magenta",
    iconColor: "text-white",
    items: [CHILDHELP, ILRC],
  },
  {
    slug: "scholarships",
    title: "Scholarships",
    summary: "Scholarships for college and beyond.",
    intro: "Scholarships for college and beyond. Ask the Program Office about this year's deadlines.",
    edge: "border-t-brand",
    icon: GraduationCap,
    tint: "bg-brand",
    iconColor: "text-white",
    items: [
      {
        id: "bright-path-scholarships",
        name: "Bright Path Scholarships",
        about: "Scholarships for 11th and 12th graders in Bright Path. You apply through the Program Office.",
        url: "https://brightpath.example.org/scholarships",
        note: "Ask the Program Office at programs@example.org.",
      },
    ],
  },
  {
    slug: "internships-and-jobs",
    title: "Internships and Jobs",
    summary: "Paid summer internships and work experience.",
    intro: "Ways to get work experience while you're in high school.",
    edge: "border-t-saffron",
    icon: Briefcase,
    tint: "bg-saffron",
    iconColor: "text-ink",
    items: [
      {
        id: "summer-internships",
        name: "Summer Internships",
        about: "Paid summer internships with partner companies, for rising 10th to 12th graders.",
        url: "https://brightpath.example.org/internships",
      },
      {
        id: "bright-path-internships",
        name: "Bright Path Internships",
        about: "Coming soon.",
      },
    ],
  },
  {
    slug: "using-the-app",
    title: "Using the App",
    summary: "Logging in, notifications, and staying safe.",
    intro: "How the app works, and how it keeps everyone safe.",
    edge: "border-t-ink",
    icon: Smartphone,
    tint: "bg-ink",
    iconColor: "text-white",
    items: [
      {
        id: "login",
        name: "Logging In",
        about:
          "Students, families and mentors log in with a link sent to their email: no password. Staff sign in with their example.org Google account. The app logs you out after 30 minutes without activity.",
      },
      {
        id: "settings",
        name: "Notifications and Quiet Hours",
        about:
          "Choose whether you get emails. Students, mentors and staff can also turn new-message alerts on or off. Quiet hours: students get no alerts at night, during school hours, or during Bright Path on Saturdays; adults get none at night.",
        inApp: { label: "Notification Settings", href: "/settings" },
      },
      {
        id: "safety",
        name: "Staying Safe",
        about:
          "Every post and message is checked automatically, and staff can read group chats. You can report anything that doesn't feel right, about anyone. When a student reports another student's post or message, they can also block them.",
        inApp: { label: "Community Rules", href: "/rules" },
      },
      {
        id: "promises",
        name: "Our Promises",
        about: "What every student in Bright Path can count on from us.",
        inApp: { label: "Read Our Promises", href: "/promises" },
      },
    ],
  },
];
