create table if not exists public.email_campaign_sends (
  campaign_key text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (campaign_key, user_id)
);

alter table public.email_campaign_sends enable row level security;

-- No policies on purpose: only the server (service role key) can use this table.
revoke all on public.email_campaign_sends from anon, authenticated;