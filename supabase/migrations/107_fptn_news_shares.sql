-- FPTN news cache and share-point ledger for Chapters.
-- Points are awarded only by award_news_share_points. The browser never sends a point amount.

create table if not exists public.fptn_news_articles (
  slug text primary key,
  news_id text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

create table if not exists public.fptn_news_list_cache (
  id integer primary key default 1 check (id = 1),
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

create table if not exists public.news_share_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.dashboard_users (id) on delete cascade,
  news_id text not null,
  news_slug text not null,
  network text not null check (network in ('facebook', 'x', 'whatsapp', 'linkedin', 'telegram', 'email', 'copy')),
  points integer not null check (points = 5),
  created_at timestamptz not null default now(),
  unique (user_id, news_slug, network)
);

create index if not exists news_share_events_user_created_idx
  on public.news_share_events (user_id, created_at desc);

create index if not exists news_share_events_created_idx
  on public.news_share_events (created_at desc);

create table if not exists public.news_share_winner (
  id integer primary key default 1 check (id = 1),
  user_id uuid not null references public.dashboard_users (id),
  event_id uuid not null references public.news_share_events (id),
  points integer not null,
  reached_at timestamptz not null
);

alter table public.fptn_news_articles enable row level security;
alter table public.fptn_news_list_cache enable row level security;
alter table public.news_share_events enable row level security;
alter table public.news_share_winner enable row level security;

revoke all on public.fptn_news_articles from anon, authenticated, public;
revoke all on public.fptn_news_list_cache from anon, authenticated, public;
revoke all on public.news_share_events from anon, authenticated, public;
revoke all on public.news_share_winner from anon, authenticated, public;

grant select, insert, update, delete on public.fptn_news_articles to service_role;
grant select, insert, update, delete on public.fptn_news_list_cache to service_role;
grant select, insert, update, delete on public.news_share_events to service_role;
grant select, insert, update, delete on public.news_share_winner to service_role;

create or replace function public.award_news_share_points(
  p_user_id uuid,
  p_news_id text,
  p_news_slug text,
  p_network text,
  p_daily_limit integer,
  p_goal integer
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_today integer;
  v_total integer;
  v_event_id uuid;
  v_created timestamptz;
  v_winner uuid;
  v_limit integer;
  v_goal integer;
begin
  if p_user_id is null or coalesce(p_news_slug, '') = '' or coalesce(p_news_id, '') = '' then
    return jsonb_build_object('awarded', false, 'reason', 'invalid_request', 'points', 0);
  end if;

  if p_network not in ('facebook', 'x', 'whatsapp', 'linkedin', 'telegram', 'email', 'copy') then
    return jsonb_build_object('awarded', false, 'reason', 'invalid_network', 'points', 0);
  end if;

  v_limit := case when p_daily_limit is null or p_daily_limit < 5 then 100 else p_daily_limit end;
  v_goal := case when p_goal is null or p_goal < 5 then 10000 else p_goal end;

  -- One lock for the ledger so two requests cannot both become the first winner.
  perform pg_advisory_xact_lock(872314001);

  if exists (
    select 1
    from public.news_share_events
    where user_id = p_user_id
      and news_slug = p_news_slug
      and network = p_network
  ) then
    select coalesce(sum(points), 0) into v_total
    from public.news_share_events
    where user_id = p_user_id;
    return jsonb_build_object(
      'awarded', false,
      'reason', 'already_awarded',
      'points', 0,
      'total', v_total
    );
  end if;

  select coalesce(sum(points), 0) into v_today
  from public.news_share_events
  where user_id = p_user_id
    and created_at >= ((now() at time zone 'utc')::date::timestamp at time zone 'utc');

  if v_today + 5 > v_limit then
    select coalesce(sum(points), 0) into v_total
    from public.news_share_events
    where user_id = p_user_id;
    return jsonb_build_object(
      'awarded', false,
      'reason', 'daily_limit',
      'points', 0,
      'total', v_total,
      'daily', v_today,
      'daily_limit', v_limit
    );
  end if;

  insert into public.news_share_events (user_id, news_id, news_slug, network, points)
  values (p_user_id, p_news_id, p_news_slug, p_network, 5)
  returning id, created_at into v_event_id, v_created;

  select coalesce(sum(points), 0) into v_total
  from public.news_share_events
  where user_id = p_user_id;

  if v_total >= v_goal then
    insert into public.news_share_winner (id, user_id, event_id, points, reached_at)
    values (1, p_user_id, v_event_id, v_total, v_created)
    on conflict (id) do nothing;
  end if;

  select user_id into v_winner from public.news_share_winner where id = 1;

  return jsonb_build_object(
    'awarded', true,
    'reason', 'awarded',
    'points', 5,
    'total', v_total,
    'daily', v_today + 5,
    'daily_limit', v_limit,
    'winner_user_id', v_winner,
    'reached_at', v_created
  );
end;
$$;

revoke all on function public.award_news_share_points(uuid, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.award_news_share_points(uuid, text, text, text, integer, integer) to service_role;
