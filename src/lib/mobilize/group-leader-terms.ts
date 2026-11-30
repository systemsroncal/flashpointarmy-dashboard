export const MOBILIZE_GROUP_LEADER_TERMS_VERSION = 2;

export const MOBILIZE_GROUP_LEADER_TERMS_TITLE = "You are now a group leader";

export const MOBILIZE_GROUP_LEADER_TERMS_SECTION_ACCEPT_LABEL =
  "I have read and accept this section.";

export const MOBILIZE_GROUP_LEADER_TERMS_CONFIRM_LABEL =
  "I confirm that I have read, understood, and accept all of the terms and conditions.";

export type LeaderTermsBlock = { type: "p"; text: string } | { type: "ul"; items: string[] };

export type LeaderTermsSection = {
  id: string;
  title: string;
  blocks: LeaderTermsBlock[];
};

/**
 * Leader Data Access & Member Communication Agreement, without the signature block.
 * Section 10 (acknowledgment lines, name, and signature) is omitted on purpose.
 */
export const MOBILIZE_GROUP_LEADER_TERMS_SECTIONS: LeaderTermsSection[] = [
  {
    id: "purpose",
    title: "Purpose",
    blocks: [
      {
        type: "p",
        text: "FlashPoint Army Chapters exist to mobilize, activate, and deploy believers for faith-based civic engagement, prayer, education, community participation, and peaceful action.",
      },
      {
        type: "p",
        text: "As a group or chapter leader, you may receive limited access to member information for the purpose of helping members connect, participate, and take action through approved FlashPoint Army Chapters activities.",
      },
      {
        type: "p",
        text: "Access to member information is a responsibility and privilege, not a personal right.",
      },
    ],
  },
  {
    id: "authorized-use",
    title: "1. Authorized use of member information",
    blocks: [
      {
        type: "p",
        text: "Leader access to member information may only be used for FlashPoint Army Chapters purposes, including:",
      },
      {
        type: "ul",
        items: [
          "Welcoming members into your approved group or chapter.",
          "Sharing official group meeting information.",
          "Organizing prayer gatherings, Bible studies, Zoom meetings, or local gatherings connected to FlashPoint Army Chapters.",
          "Inviting members to participate in approved events, missions, trainings, or civic engagement opportunities.",
          "Encouraging members to remain active inside the Command Center.",
        ],
      },
      {
        type: "p",
        text: "Member information may not be used for personal, business, political, financial, or unrelated ministry purposes.",
      },
    ],
  },
  {
    id: "privacy",
    title: "2. Member privacy and consent",
    blocks: [
      {
        type: "p",
        text: "Leaders may only contact members who have joined or requested to participate in their group, chapter, or approved activity.",
      },
      { type: "p", text: "Leaders may not add members to a group without the member’s consent." },
      {
        type: "p",
        text: "Leaders may not use member information to pressure, harass, repeatedly contact, or manipulate any person.",
      },
      {
        type: "p",
        text: "If a member asks not to be contacted, the leader must stop immediately and notify FlashPoint Army Chapters administration if needed.",
      },
    ],
  },
  {
    id: "prohibited",
    title: "3. Prohibited requests",
    blocks: [
      { type: "p", text: "Leaders may never ask members for:" },
      {
        type: "ul",
        items: [
          "Social Security numbers.",
          "Credit card numbers.",
          "Bank account information.",
          "Passwords.",
          "Login credentials.",
          "Security codes.",
          "Personal identification documents.",
          "Political donation information.",
          "Medical information.",
          "Any sensitive private information unrelated to group participation.",
        ],
      },
      {
        type: "p",
        text: "No leader may represent themselves as needing this information on behalf of FlashPoint Army Chapters.",
      },
    ],
  },
  {
    id: "fundraising",
    title: "4. Fundraising, payments, and materials",
    blocks: [
      { type: "p", text: "Leaders may not use FlashPoint Army Chapters member data to:" },
      {
        type: "ul",
        items: [
          "Raise money independently.",
          "Ask for donations through personal accounts.",
          "Collect payments through Cash App, Zelle, Venmo, PayPal, personal bank accounts, or similar methods.",
          "Sell products, books, courses, services, insurance, consulting, or business opportunities.",
          "Require members to purchase materials in order to participate.",
          "Organize fundraising campaigns using FlashPoint Army Chapters data without written approval.",
        ],
      },
      {
        type: "p",
        text: "If a local group mutually agrees to share costs for food, venue use, printed materials, or other local needs, it must be voluntary, transparent, and not required for participation.",
      },
    ],
  },
  {
    id: "political",
    title: "5. Political and organizational boundaries",
    blocks: [
      { type: "p", text: "FlashPoint Army Chapters is the organizing platform." },
      {
        type: "p",
        text: "Leaders may not use member data to create separate political organizations, committees, PACs, campaigns, mailing lists, texting groups, or external databases.",
      },
      {
        type: "p",
        text: "Leaders may not represent their local group as an independent political organization under the FlashPoint Army name.",
      },
      {
        type: "p",
        text: "Leaders may not use member data for candidate fundraising, campaign solicitation, or political activities outside the approved mission and guidance of FlashPoint Army Chapters.",
      },
      {
        type: "p",
        text: "All civic engagement must remain peaceful, lawful, respectful, and aligned with FlashPoint Army Chapters’ mission.",
      },
    ],
  },
  {
    id: "communication",
    title: "6. Communication standards",
    blocks: [
      { type: "p", text: "Leaders represent FlashPoint Army Chapters when communicating with members." },
      { type: "p", text: "All communication must be:" },
      {
        type: "ul",
        items: [
          "Respectful.",
          "Peaceful.",
          "Mission-focused.",
          "Clear and honest.",
          "Free from harassment, pressure, intimidation, or manipulation.",
        ],
      },
      {
        type: "p",
        text: "Social connection and fellowship are permitted and encouraged. However, the core reason for leader access is not socializing alone. The purpose is mobilization: helping members pray, gather, learn, participate, and take action through approved FlashPoint Army Chapters events, missions, and initiatives.",
      },
    ],
  },
  {
    id: "security",
    title: "7. Data security",
    blocks: [
      { type: "p", text: "Leaders must protect any member information they can access." },
      { type: "p", text: "Leaders may not:" },
      {
        type: "ul",
        items: [
          "Share member lists with others.",
          "Download, copy, export, screenshot, or print member information without approval.",
          "Upload member data into outside software, CRMs, email systems, texting platforms, or spreadsheets without approval.",
          "Share login access with another person.",
          "Allow family members, friends, church staff, volunteers, or assistants to use their leader account.",
          "Continue using member information after their leader role ends.",
        ],
      },
      {
        type: "p",
        text: "If a leader believes member data was exposed, misused, lost, shared, or accessed incorrectly, they must report it immediately to FlashPoint Army Chapters administration.",
      },
    ],
  },
  {
    id: "events",
    title: "8. Events and gatherings",
    blocks: [
      {
        type: "p",
        text: "Leaders may use member information to organize approved group meetings, prayer gatherings, Bible studies, Zoom meetings, civic events, training sessions, and peaceful community actions.",
      },
      {
        type: "p",
        text: "Leaders may not organize events under the FlashPoint Army Chapters name that are unsafe, violent, deceptive, financially questionable, or outside the mission of the platform.",
      },
      {
        type: "p",
        text: "Leaders must not pressure members to attend events, donate money, purchase materials, or participate in activities against their will.",
      },
    ],
  },
  {
    id: "complaints",
    title: "9. Member complaints and misuse",
    blocks: [
      {
        type: "p",
        text: "If FlashPoint Army Chapters receives a complaint that a leader misused member information, contacted members inappropriately, requested private information, raised money without approval, or acted outside the mission, FlashPoint Army Chapters may:",
      },
      {
        type: "ul",
        items: [
          "Review the complaint.",
          "Temporarily suspend leader access.",
          "Remove access to member information.",
          "Remove the leader from their role.",
          "Notify impacted members if necessary.",
          "Take further action to protect the platform and its members.",
        ],
      },
    ],
  },
];

export const MOBILIZE_GROUP_LEADER_TERMS_SECTION_IDS = MOBILIZE_GROUP_LEADER_TERMS_SECTIONS.map(
  (section) => section.id
);

export function leaderTermsAcceptanceIsCurrent(
  acceptedAt: string | null | undefined,
  acceptedVersion: number | null | undefined
): boolean {
  if (!acceptedAt) return false;
  return acceptedVersion === MOBILIZE_GROUP_LEADER_TERMS_VERSION;
}
