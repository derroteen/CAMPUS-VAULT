import { NextRequest, NextResponse } from "next/server";
import { buildUnsubscribeUrl } from "@/lib/unsubscribe";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { escapeHtml, renderEmailCard } from "@/lib/email-templates";
import { SITE_URL } from "@/lib/site-config";
import {
  buildGreetingBodyHtml,
  getActiveCampaign,
  getHeading,
  getNairobiToday,
  GREETING_CAMPAIGNS,
  GreetingCampaign,
} from "@/lib/greeting-campaigns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Keep each cron run bounded so a holiday campaign cannot create an oversized email batch.
const MAX_EMAILS_PER_RUN = 60;
const PROFILE_PAGE_SIZE = 500;
const SENT_PAGE_SIZE = 1000;

type ProfileRow = {
  id: string;
  email: string | null;
};

type EligibleProfile = {
  id: string;
  email: string;
};

type Summary = {
  campaignKey: string;
  sent: number;
  remainingEligible: number;
  errors: string[];
};

function maskEmail(email: string) {
  const separator = email.lastIndexOf("@");
  if (separator <= 0 || separator === email.length - 1) {
    return "***";
  }

  return `${email.slice(0, Math.min(2, separator))}***${email.slice(separator)}`;
}

function getRunLimit(rawLimit: string | null) {
  if (rawLimit === null || rawLimit.trim() === "") {
    return MAX_EMAILS_PER_RUN;
  }

  const parsed = Number(rawLimit);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return MAX_EMAILS_PER_RUN;
  }

  return Math.min(MAX_EMAILS_PER_RUN, parsed);
}

function getEmailContent(
  campaign: GreetingCampaign,
  year: number,
  profileId: string
) {
  return {
    subject: campaign.subject,
    htmlContent: renderEmailCard({
      heading: escapeHtml(getHeading(campaign, year)),
      bodyHtml: buildGreetingBodyHtml(campaign),
      ctaLabel: escapeHtml(campaign.ctaLabel),
      ctaUrl: `${SITE_URL}${campaign.ctaPath}`,
      unsubscribeUrl: buildUnsubscribeUrl(profileId),
    }),
  };
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const today = getNairobiToday();
  const campaignParam = request.nextUrl.searchParams.get("campaign");
  let campaign: GreetingCampaign;
  let campaignKey: string;

  if (campaignParam !== null) {
    const matchedCampaign = GREETING_CAMPAIGNS.find(
      (candidate) => candidate.key === campaignParam
    );
    if (!matchedCampaign) {
      return NextResponse.json(
        {
          error: "Unknown greeting campaign",
          validKeys: GREETING_CAMPAIGNS.map((candidate) => candidate.key),
        },
        { status: 400 }
      );
    }
    campaign = matchedCampaign;
    campaignKey = `${campaign.key}-${today.year}`;
  } else {
    const activeCampaign = getActiveCampaign(today);
    if (!activeCampaign) {
      return NextResponse.json({ skipped: "No greeting campaign today" });
    }
    campaign = activeCampaign.campaign;
    campaignKey = activeCampaign.campaignKey;
  }

  const testEmail = request.nextUrl.searchParams.get("testEmail");
  if (testEmail !== null) {
    const exactEmailPattern = testEmail.replace(/[\\%_]/g, "\\$&");
    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .ilike("email", exactEmailPattern)
      .maybeSingle();

    if (profileError) {
      return NextResponse.json({ error: profileError.message }, { status: 500 });
    }
    if (!profile) {
      return NextResponse.json({ error: "No profile with that email" }, { status: 404 });
    }

    const content = getEmailContent(campaign, today.year, profile.id);
    try {
      await sendEmail({
        to: testEmail,
        subject: `[TEST] ${content.subject}`,
        htmlContent: content.htmlContent,
      });

      return NextResponse.json({ testSent: true, to: maskEmail(testEmail) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  const dryRun = request.nextUrl.searchParams.get("dryRun") === "1";
  const runLimit = getRunLimit(request.nextUrl.searchParams.get("limit"));
  const sentUserIds = new Set<string>();
  let sentOffset = 0;

  while (true) {
    const { data, error } = await supabaseAdmin
      .from("email_campaign_sends")
      .select("user_id")
      .eq("campaign_key", campaignKey)
      .order("user_id", { ascending: true })
      .range(sentOffset, sentOffset + SENT_PAGE_SIZE - 1);

    if (error) {
      return NextResponse.json(
        { error: `Failed to query campaign sends: ${error.message}` },
        { status: 500 }
      );
    }

    const rows = (data ?? []) as { user_id: string }[];
    rows.forEach((row) => sentUserIds.add(row.user_id));
    if (rows.length < SENT_PAGE_SIZE) {
      break;
    }
    sentOffset += rows.length;
  }

  const eligibleProfiles: EligibleProfile[] = [];
  let profileOffset = 0;
  while (true) {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id, email")
      .not("email", "is", null)
      .eq("email_opt_out", false)
      .order("id", { ascending: true })
      .range(profileOffset, profileOffset + PROFILE_PAGE_SIZE - 1);

    if (error) {
      return NextResponse.json(
        { error: `Failed to query greeting audience: ${error.message}` },
        { status: 500 }
      );
    }

    const profiles = (data ?? []) as ProfileRow[];
    for (const profile of profiles) {
      if (profile.email && !sentUserIds.has(profile.id)) {
        eligibleProfiles.push({ id: profile.id, email: profile.email });
      }
    }

    if (profiles.length < PROFILE_PAGE_SIZE) {
      break;
    }
    profileOffset += profiles.length;
  }

  if (dryRun) {
    const wouldSend = Math.min(runLimit, eligibleProfiles.length);
    return NextResponse.json({
      campaignKey,
      wouldSend,
      remainingAfter: eligibleProfiles.length - wouldSend,
      sample: eligibleProfiles
        .slice(0, 5)
        .map((profile) => maskEmail(profile.email)),
    });
  }

  const summary: Summary = {
    campaignKey,
    sent: 0,
    remainingEligible: eligibleProfiles.length,
    errors: [],
  };
  let uniqueClaimsSkipped = 0;
  const timestamp = new Date().toISOString();

  for (const profile of eligibleProfiles) {
    if (summary.sent >= runLimit) {
      break;
    }

    const { error: claimError } = await supabaseAdmin
      .from("email_campaign_sends")
      .insert({ campaign_key: campaignKey, user_id: profile.id });

    if (claimError) {
      if (claimError.code === "23505") {
        uniqueClaimsSkipped += 1;
        continue;
      }
      summary.errors.push(
        `User ${profile.id}: failed to claim greeting campaign (${claimError.message})`
      );
      continue;
    }

    const content = getEmailContent(campaign, today.year, profile.id);
    try {
      await sendEmail({
        to: profile.email,
        subject: content.subject,
        htmlContent: content.htmlContent,
      });

      summary.sent += 1;
      const { data, error } = await supabaseAdmin
        .from("profiles")
        .update({ last_reengagement_email_at: timestamp })
        .eq("id", profile.id)
        .select("id")
        .maybeSingle();

      if (error) {
        summary.errors.push(
          `User ${profile.id}: failed to update re-engagement timestamp (${error.message})`
        );
      } else if (!data) {
        summary.errors.push(
          `User ${profile.id}: profile not found while updating re-engagement timestamp`
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      summary.errors.push(
        `User ${profile.id}: failed to send greeting email (${message})`
      );

      const { error: deleteError } = await supabaseAdmin
        .from("email_campaign_sends")
        .delete()
        .eq("campaign_key", campaignKey)
        .eq("user_id", profile.id);
      if (deleteError) {
        summary.errors.push(
          `User ${profile.id}: failed to delete greeting claim (${deleteError.message})`
        );
      }
    }
  }

  summary.remainingEligible =
    eligibleProfiles.length - summary.sent - uniqueClaimsSkipped;
  console.log("greeting summary", summary);
  return NextResponse.json(
    summary,
    summary.errors.length > 0 ? { status: 207 } : undefined
  );
}
