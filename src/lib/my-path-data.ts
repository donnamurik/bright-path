import type { Tier } from "@/lib/roles";

/**
 * My Path: the lists and limits,
 * shared by the server and the forms in the browser. No server-only code here.
 */

export const ROADMAP_LIMIT = 500;
export const MISSION_LIMIT = 1000;
export const NOTE_LIMIT = 500;
export const VALUES_MAX = 3;

/** Where they are on their path (the stored values stay the same; only the labels show) */
export const STAGES = [
  { value: "explorer", label: "Discovering", description: "I'm still finding out what I like." },
  { value: "navigator", label: "Focusing", description: "I have an area in mind, and I'm learning more about it." },
  { value: "pathfinder", label: "Going Deeper", description: "I know my direction, and I want to build on it." },
] as const;
export type Stage = (typeof STAGES)[number]["value"];
export const isStage = (v: unknown): v is Stage => STAGES.some((s) => s.value === v);

/** Values they can choose their top 3 from */
export const VALUES = [
  "Creativity",
  "Helping others",
  "Independence",
  "Leadership",
  "Learning",
  "Family",
  "Financial security",
  "Adventure",
  "Teamwork",
  "Fairness and justice",
  "Recognition",
  "Balance",
] as const;
export const isValue = (v: unknown): v is (typeof VALUES)[number] => VALUES.includes(v as (typeof VALUES)[number]);

/**
 * The career wheel (based on the public national career clusters framework):
 * cluster groupings, their clusters, and each cluster's sub-clusters. Shown as a list, not the
 * picture, so it works on phones and with screen readers.
 */
export const CAREER_WHEEL: { grouping: string; clusters: { name: string; areas: string[] }[] }[] = [
  {
    grouping: "Creating and Experiencing",
    clusters: [
      {
        name: "Arts, Entertainment and Design",
        areas: ["Design and Digital Arts", "Fashion and Interiors", "Fine Arts", "Lighting and Sound Technology", "Media Production and Broadcasting", "Performing Arts"],
      },
      { name: "Hospitality, Events and Tourism", areas: ["Accommodations", "Conferences and Events", "Culinary and Food Services", "Travel and Leisure"] },
    ],
  },
  {
    grouping: "Investing in the Future",
    clusters: [{ name: "Financial Services", areas: ["Accounting", "Banking and Credit", "Financial Strategy and Investments", "Insurance", "Real Estate"] }],
  },
  {
    grouping: "Caring for Communities",
    clusters: [
      {
        name: "Education",
        areas: ["Early Childhood Development", "Education Administration and Leadership", "Teaching, Training and Facilitation", "Learner Support and Community Engagement"],
      },
      {
        name: "Healthcare and Human Services",
        areas: [
          "Behavioral and Mental Health",
          "Biotechnology Research and Development",
          "Community and Social Services",
          "Health Data and Administration",
          "Personal Care Services",
          "Physical Health",
        ],
      },
      {
        name: "Public Service and Safety",
        areas: ["Emergency Response", "Judicial Systems", "Local, State and Federal Services", "Military and National Security", "Public Safety"],
      },
    ],
  },
  {
    grouping: "Cultivating Resources",
    clusters: [
      {
        name: "Agriculture",
        areas: ["Agribusiness", "Agricultural Technology and Automation", "Animal Systems", "Food Science and Processing", "Plant Systems", "Water Systems"],
      },
      {
        name: "Energy and Natural Resources",
        areas: ["Clean and Alternative Energy", "Conservation and Land Management", "Ecological Research and Development", "Environmental Protection", "Resource Extraction", "Utilities"],
      },
    ],
  },
  {
    grouping: "Building and Moving",
    clusters: [
      { name: "Construction", areas: ["Architecture and Civil Engineering", "Construction Planning and Development", "Equipment Operation and Maintenance", "Skilled Trades"] },
      { name: "Advanced Manufacturing", areas: ["Engineering", "Industrial Machinery", "Production and Automation", "Robotics", "Safety and Quality Assurance"] },
      {
        name: "Supply Chain and Transportation",
        areas: ["Air and Space Transportation", "Ground and Rail Transportation", "Maintenance and Repair", "Marine Transportation", "Planning and Logistics", "Purchasing and Warehousing"],
      },
    ],
  },
  {
    grouping: "Connecting and Supporting Success (in every field)",
    clusters: [
      {
        name: "Management and Entrepreneurship",
        areas: ["Business Information Management", "Entrepreneurship and Small Business", "Leadership and Operations", "Project Management", "Regulation"],
      },
      { name: "Marketing and Sales", areas: ["Marketing and Advertising", "Market Research, Analytics and Ethics", "Retail and Customer Experience", "Strategic Sales"] },
      {
        name: "Digital Technology",
        areas: ["Data Science and AI", "IT Support and Services", "Network Systems and Cybersecurity", "Software Solutions", "Unmanned Vehicle Technology", "Web and Cloud"],
      },
    ],
  },
];

/** Every area on the wheel, for checking what was sent */
export const WHEEL_AREAS = new Set(CAREER_WHEEL.flatMap((g) => g.clusters.flatMap((c) => c.areas)));

/**
 * My Portfolio: the pieces for each tier, by Saturday, plus LinkedIn for both tiers.
 * The keys are saved, so don't change them once students are using the app (only the labels).
 */
export type PortfolioItem = { key: string; label: string; when: string };

const LINKEDIN: PortfolioItem = {
  key: "linkedin",
  label: "LinkedIn profile ready (a practice profile if you're under 16)",
  when: "Any time",
};

export const PORTFOLIO: Record<Tier, PortfolioItem[]> = {
  "9-10": [
    { key: "interests", label: "My interests and strengths list", when: "Oct 3" },
    { key: "about-me", label: "\"About Me\" page", when: "Oct 24" },
    { key: "budget-basics", label: "Budget basics worksheet", when: "Nov 21" },
    { key: "problem-and-idea", label: "Pick a problem and sketch a first idea", when: "Jan 9" },
    { key: "idea-notes", label: "Brainstorm notes", when: "Jan 9" },
    { key: "team-role", label: "Take on a role on my team", when: "Feb 6" },
    { key: "team-log", label: "Team log of what I worked on", when: "Feb 6" },
    { key: "project-poster", label: "Project poster", when: "Mar 13" },
    { key: "showcase-piece", label: "Share my project at the Showcase", when: "Apr 17" },
    { key: "assembled-portfolio", label: "Finished portfolio", when: "Apr 17" },
    LINKEDIN,
  ],
  "11-12": [
    { key: "strengths", label: "Strengths list", when: "Oct 3" },
    { key: "goals", label: "A first goal for the year", when: "Oct 3" },
    { key: "resume", label: "First resume", when: "Oct 24" },
    { key: "intro-pitch", label: "A 30-second introduction", when: "Oct 24" },
    { key: "budget-plan", label: "Personal budget plan", when: "Nov 21" },
    { key: "self-advocacy", label: "Self-advocacy practice notes", when: "Nov 21" },
    { key: "problem-statement", label: "Problem statement", when: "Jan 9" },
    { key: "idea-notes", label: "Brainstorm notes", when: "Jan 9" },
    { key: "workstream", label: "Lead one part of the team project", when: "Feb 6" },
    { key: "project-plan", label: "Project plan", when: "Feb 6" },
    { key: "pitch-deck", label: "Pitch slides", when: "Mar 13" },
    { key: "mock-interview", label: "Practice interview", when: "Mar 13" },
    { key: "showcase-pitch", label: "Present our project at the Showcase", when: "Apr 17" },
    { key: "assembled-portfolio", label: "Finished portfolio", when: "Apr 17" },
    LINKEDIN,
  ],
};

export const ALL_PORTFOLIO_KEYS = new Set(Object.values(PORTFOLIO).flatMap((items) => items.map((i) => i.key)));
