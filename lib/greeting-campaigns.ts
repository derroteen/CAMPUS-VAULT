import type { GreetingEmailContent } from "@/lib/greeting-email";

export type GreetingCampaign = GreetingEmailContent & {
  key: string;
  month: number;
  day: number;
  windowDays: number;
  subject: string;
};

export const GREETING_CAMPAIGNS: GreetingCampaign[] = [
  {
    key: "new-year",
    month: 1,
    day: 1,
    windowDays: 3,
    subject: "Happy New Year! Exam-season study resources are waiting",
    heading: "Happy New Year {year}",
    preheader: "Exams are coming up. Past papers, CATs and notes are ready when you are.",
    bannerPath: "/email/new-year-banner.jpg",
    bannerYear: 2027,
    bannerAlt: "Happy New Year 2027 from MVCorner. Exam season is coming.",
    headline: "Let's make {year} your best year yet.",
    intro:
      "Exams are around the corner, and you don't have to prepare alone. Here is what's waiting for you on MVCorner:",
    cards: [
      {
        icon: "&#128218;",
        title: "Past papers, CATs & notes",
        text: "Organised by school and course, so you find the right file fast.",
        accent: "blue",
      },
      {
        icon: "&#9889;",
        title: "24 hours of unlimited downloads",
        text: "Upload 4 approved resources and download as much as you like for a full day.",
        accent: "orange",
      },
      {
        icon: "&#128269;",
        title: "Can't find your course?",
        text: "Request it and we'll add it for everyone.",
        accent: "blue",
      },
    ],
    signoff: "Wishing you focus, good sleep and great results.",
    ctaLabel: "Start revising",
    ctaPath: "/browse",
  },
  {
    key: "christmas",
    month: 12,
    day: 25,
    windowDays: 2,
    subject: "Happy holidays from all of us",
    heading: "Happy holidays",
    preheader: "Rest well. Your study resources will be here when you are back.",
    headline: "Rest well, you've earned it.",
    intro:
      "Wishing you a restful and joyful holiday season. Take a proper break. Your study resources will be here when you are back.",
    signoff: "Warm wishes from all of us.",
    ctaLabel: "Browse study resources",
    ctaPath: "/browse",
  },
];

export function getNairobiToday(): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value])
  );

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
}

export function getHeading(campaign: GreetingCampaign, year: number) {
  return campaign.key === "new-year" ? `Happy New Year ${year}` : campaign.heading;
}

export function getActiveCampaign(today: {
  year: number;
  month: number;
  day: number;
}): { campaign: GreetingCampaign; campaignKey: string } | null {
  const todayTime = Date.UTC(today.year, today.month - 1, today.day);

  for (const campaign of GREETING_CAMPAIGNS) {
    const campaignTime = Date.UTC(today.year, campaign.month - 1, campaign.day);
    const endTime = Date.UTC(
      today.year,
      campaign.month - 1,
      campaign.day + campaign.windowDays - 1
    );

    // Campaign windows must not cross New Year's Eve into the following year.
    if (new Date(endTime).getUTCFullYear() !== today.year) {
      continue;
    }
    if (todayTime >= campaignTime && todayTime <= endTime) {
      return {
        campaign,
        campaignKey: `${campaign.key}-${today.year}`,
      };
    }
  }

  return null;
}

