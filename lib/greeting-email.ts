import { escapeHtml } from "@/lib/email-templates";
import { SITE_URL, SUPPORT_EMAIL } from "@/lib/site-config";

export type GreetingCard = {
  icon: string; // trusted numeric HTML entity such as "&#128218;" (static text, never user input)
  title: string;
  text: string;
  accent: "blue" | "orange";
};

export type GreetingEmailContent = {
  heading: string; // may contain {year}
  preheader: string; // the preview line many inboxes show next to the subject
  headline?: string;
  intro?: string;
  cards?: GreetingCard[];
  signoff?: string;
  ctaLabel: string;
  ctaPath: string;
  bannerPath?: string; // e.g. "/email/new-year-banner.jpg"
  bannerYear?: number; // the banner image has this year drawn into it
  bannerAlt?: string;
};

const BLUE = "#2556E8";
const ORANGE = "#F97316";
const INK = "#0B1020";
const MUTED = "#4A5578";

function fill(text: string, year: number) {
  return text.replace(/\{year\}/g, String(year));
}

// The picture banner is only used in the year it was drawn for.
// In any other year we show a plain blue header instead, so an old year never appears.
function headerRow(content: GreetingEmailContent, year: number) {
  if (content.bannerPath && content.bannerYear === year) {
    const alt = escapeHtml(fill(content.bannerAlt ?? content.heading, year));
    return `<tr><td><img src="${SITE_URL}${content.bannerPath}" width="600" alt="${alt}" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>`;
  }
  return `<tr><td align="center" style="background:${BLUE};padding:36px 32px;"><p style="margin:0 0 8px 0;font-size:13px;letter-spacing:3px;font-weight:bold;color:#ffffff;">MVCORNER</p><p style="margin:0;font-size:30px;line-height:1.2;font-weight:bold;color:#ffffff;">${escapeHtml(fill(content.heading, year))}</p></td></tr>`;
}

function cardHtml(card: GreetingCard, isLast: boolean) {
  const orange = card.accent === "orange";
  const background = orange ? "#FFF6EE" : "#F4F7FF";
  const border = orange ? "#FFD9B8" : "#DCE5FF";
  const iconBackground = orange ? ORANGE : BLUE;
  const gap = isLast ? "" : "margin-bottom:12px;";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${background};border:1px solid ${border};border-radius:12px;${gap}"><tr><td width="56" valign="top" style="padding:16px 0 16px 16px;"><div style="width:44px;height:44px;line-height:44px;text-align:center;background:${iconBackground};border-radius:12px;font-size:22px;">${card.icon}</div></td><td style="padding:16px;"><p style="margin:0 0 4px 0;font-size:16px;font-weight:bold;color:${INK};">${escapeHtml(card.title)}</p><p style="margin:0;font-size:14px;line-height:1.5;color:${MUTED};">${escapeHtml(card.text)}</p></td></tr></table>`;
}

export function renderGreetingEmailHtml(
  content: GreetingEmailContent,
  year: number,
  unsubscribeUrl: string
): string {
  const cards = (content.cards ?? [])
    .map((card, index, all) => cardHtml(card, index === all.length - 1))
    .join("");

  const headline = content.headline
    ? `<h1 style="margin:0 0 12px 0;font-size:26px;line-height:1.25;color:${INK};">${escapeHtml(fill(content.headline, year))}</h1>`
    : "";
  const intro = content.intro
    ? `<p style="margin:0;font-size:16px;line-height:1.6;color:${MUTED};">${escapeHtml(fill(content.intro, year))}</p>`
    : "";
  const introRow =
    headline || intro
      ? `<tr><td style="padding:30px 32px 6px 32px;">${headline}${intro}</td></tr>`
      : "";
  const cardsRow = cards ? `<tr><td style="padding:18px 32px 0 32px;">${cards}</td></tr>` : "";
  const signoff = content.signoff ? `${escapeHtml(fill(content.signoff, year))}<br>` : "";
  const ctaUrl = `${SITE_URL}${content.ctaPath}`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(fill(content.heading, year))}</title></head>
<body style="margin:0;padding:0;background:#EEF2FB;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#EEF2FB;">${escapeHtml(fill(content.preheader, year))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2FB;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;">
${headerRow(content, year)}
${introRow}
${cardsRow}
<tr><td align="center" style="padding:28px 32px 8px 32px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="${ORANGE}" style="border-radius:999px;"><a href="${ctaUrl}" style="display:inline-block;padding:16px 36px;font-size:17px;font-weight:bold;color:${INK};text-decoration:none;border-radius:999px;">${escapeHtml(content.ctaLabel)} &rarr;</a></td></tr></table></td></tr>
<tr><td style="padding:18px 32px 30px 32px;"><p style="margin:0;font-size:15px;line-height:1.6;color:${MUTED};text-align:center;">${signoff}<strong style="color:${INK};">The MVCorner team</strong></p></td></tr>
<tr><td style="background:#F8FAFF;border-top:1px solid #E6ECFA;padding:18px 32px;text-align:center;">
<p style="margin:0 0 6px 0;font-size:12px;line-height:1.5;color:#8A94B0;">Need help? Write to <a href="mailto:${SUPPORT_EMAIL}" style="color:${BLUE};text-decoration:none;">${SUPPORT_EMAIL}</a></p>
<p style="margin:0;font-size:12px;line-height:1.5;color:#8A94B0;">You get this because you have an MVCorner account. <a href="${escapeHtml(unsubscribeUrl)}" style="color:${BLUE};">Unsubscribe from reminder emails</a></p>
</td></tr>
</table></td></tr></table></body></html>`;
}