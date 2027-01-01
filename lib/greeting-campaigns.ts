import { escapeHtml } from "@/lib/email-templates";

export type GreetingCampaign = {
  key: string;
  month: number;
  day: number;
  windowDays: number;
  subject: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  closing?: string;
  ctaLabel: string;
  ctaPath: string;
};

export const GREETING_CAMPAIGNS: GreetingCampaign[] = [
  {
    key: "new-year",
    month: 1,
    day: 1,
    windowDays: 3,
    subject: "Happy New Year! Exam-season study resources are waiting",
    heading: "Happy New Year",
    paragraphs: [
      "Wishing you a strong, focused start to the year. Exams are coming up, so here is how MVCorner can help you prepare:",
    ],
    bullets: [
      "Past papers, CATs and lecture notes, organised by school and course",
      "Upload 4 approved resources and unlock unlimited downloads for 24 hours",
      "Can't find your course? Request it and we'll add it for everyone",
    ],
    closing: "All the best with your revision.",
    ctaLabel: "Browse study resources",
    ctaPath: "/browse",
  },
  {
    key: "christmas",
    month: 12,
    day: 25,
    windowDays: 2,
    subject: "Happy holidays from all of us",
    heading: "Happy holidays",
    paragraphs: [
      "Wishing you a restful and joyful holiday season. Take a proper break. Your study resources will be here when you are back.",
    ],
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

export function buildGreetingBodyHtml(campaign: GreetingCampaign) {
  const paragraphs = campaign.paragraphs
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("");
  const bullets =
    campaign.bullets && campaign.bullets.length > 0
      ? `<ul>${campaign.bullets
          .map((bullet) => `<li>${escapeHtml(bullet)}</li>`)
          .join("")}</ul>`
      : "";
  const closing = campaign.closing
    ? `<p>${escapeHtml(campaign.closing)}</p>`
    : "";

  return `${paragraphs}${bullets}${closing}`;
}
