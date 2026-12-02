-- Page large directories in SQL instead of loading every row into the app.

create index if not exists idx_course_session_progress_session_user
  on public.course_session_progress (session_id, user_id);

create index if not exists idx_user_roles_role_id
  on public.user_roles (role_id);

create or replace function public.list_local_leaders(
  p_limit int,
  p_offset int,
  p_q text default null,
  p_chapter_id uuid default null,
  p_state text default null,
  p_sort text default 'created_at',
  p_asc boolean default false,
  p_include_user uuid default null
)
returns table (
  id uuid,
  email text,
  phone text,
  display_name text,
  created_at timestamptz,
  first_name text,
  last_name text,
  primary_chapter_id uuid,
  address_line text,
  city text,
  state text,
  zip_code text,
  total_count bigint
)
language sql
stable
set search_path = public
as $$
  with filtered as (
    select du.*
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id and r.name = 'local_leader'
    join public.dashboard_users du on du.id = ur.user_id
    left join public.chapters ch on ch.id = du.primary_chapter_id
    where (
        p_chapter_id is null
        or du.primary_chapter_id = p_chapter_id
        or (p_include_user is not null and du.id = p_include_user)
      )
      and (
        p_state is null
        or btrim(p_state) = ''
        or upper(p_state) = 'ALL'
        or upper(coalesce(ch.state, '')) = upper(p_state)
        or (p_include_user is not null and du.id = p_include_user)
      )
      and (
        p_q is null
        or length(btrim(p_q)) < 2
        or du.email ilike '%' || btrim(p_q) || '%'
        or coalesce(du.first_name, '') ilike '%' || btrim(p_q) || '%'
        or coalesce(du.last_name, '') ilike '%' || btrim(p_q) || '%'
        or coalesce(du.display_name, '') ilike '%' || btrim(p_q) || '%'
        or coalesce(du.phone, '') ilike '%' || btrim(p_q) || '%'
        or coalesce(du.city, '') ilike '%' || btrim(p_q) || '%'
        or coalesce(du.state, '') ilike '%' || btrim(p_q) || '%'
      )
  ),
  counted as (
    select count(*)::bigint as total_count from filtered
  ),
  page as (
    select f.*
    from filtered f
    order by
      case when p_sort = 'email' and p_asc then f.email end asc,
      case when p_sort = 'email' and not p_asc then f.email end desc,
      case when p_sort = 'phone' and p_asc then f.phone end asc nulls last,
      case when p_sort = 'phone' and not p_asc then f.phone end desc nulls last,
      case when p_sort = 'first_name' and p_asc then f.first_name end asc nulls last,
      case when p_sort = 'first_name' and not p_asc then f.first_name end desc nulls last,
      case when p_sort = 'last_name' and p_asc then f.last_name end asc nulls last,
      case when p_sort = 'last_name' and not p_asc then f.last_name end desc nulls last,
      case when p_sort = 'display_name' and p_asc then f.display_name end asc nulls last,
      case when p_sort = 'display_name' and not p_asc then f.display_name end desc nulls last,
      case when coalesce(p_sort, 'created_at') = 'created_at' and p_asc then f.created_at end asc nulls last,
      case when coalesce(p_sort, 'created_at') = 'created_at' and not p_asc then f.created_at end desc nulls last,
      f.id
    limit greatest(coalesce(p_limit, 25), 0)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select
    p.id,
    p.email,
    p.phone,
    p.display_name,
    p.created_at,
    p.first_name,
    p.last_name,
    p.primary_chapter_id,
    p.address_line,
    p.city,
    p.state,
    p.zip_code,
    c.total_count
  from counted c
  left join page p on true;
$$;

create or replace function public.course_progress_role_summary(
  p_session_ids uuid[],
  p_required int
)
returns table (
  leader_started int,
  leader_completed int,
  member_started int,
  member_completed int,
  total_with_progress int
)
language sql
stable
set search_path = public
as $$
  with progress as (
    select
      csp.user_id,
      count(distinct csp.session_id) filter (where csp.completed_at is not null)::int as done_count
    from public.course_session_progress csp
    where csp.session_id = any(p_session_ids)
    group by csp.user_id
  ),
  roles as (
    select
      ur.user_id,
      bool_or(r.name = 'local_leader') as is_leader,
      bool_or(r.name = 'member') as is_member
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where r.name in ('local_leader', 'member')
    group by ur.user_id
  ),
  bucketed as (
    select
      p.user_id,
      p.done_count,
      case
        when coalesce(roles.is_leader, false) then 'leader'
        when coalesce(roles.is_member, false) then 'member'
        else 'other'
      end as bucket
    from progress p
    left join roles on roles.user_id = p.user_id
  )
  select
    count(*) filter (where bucket = 'leader')::int,
    count(*) filter (where bucket = 'leader' and done_count >= greatest(p_required, 0))::int,
    count(*) filter (where bucket = 'member')::int,
    count(*) filter (where bucket = 'member' and done_count >= greatest(p_required, 0))::int,
    count(*)::int
  from bucketed;
$$;

create or replace function public.list_course_progress_users(
  p_session_ids uuid[],
  p_limit int,
  p_offset int,
  p_q text default null,
  p_role text default 'all',
  p_chapter_id uuid default null,
  p_state text default null,
  p_sort text default 'user',
  p_asc boolean default true
)
returns table (
  user_id uuid,
  done_count int,
  total_count bigint
)
language sql
stable
set search_path = public
as $$
  with progress as (
    select
      csp.user_id,
      count(distinct csp.session_id) filter (where csp.completed_at is not null)::int as done_count
    from public.course_session_progress csp
    where csp.session_id = any(p_session_ids)
    group by csp.user_id
  ),
  roles as (
    select
      ur.user_id,
      bool_or(r.name = 'local_leader') as is_leader,
      bool_or(r.name = 'member') as is_member
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where r.name in ('local_leader', 'member')
    group by ur.user_id
  ),
  filtered as (
    select
      p.user_id,
      p.done_count,
      case
        when coalesce(roles.is_leader, false) then 'leader'
        when coalesce(roles.is_member, false) then 'member'
        else 'other'
      end as bucket
    from progress p
    join public.dashboard_users du on du.id = p.user_id
    left join public.profiles pr on pr.id = p.user_id
    left join public.chapters ch on ch.id = coalesce(pr.primary_chapter_id, du.primary_chapter_id)
    left join roles on roles.user_id = p.user_id
    where (
        coalesce(p_role, 'all') = 'all' and (
          coalesce(roles.is_leader, false) or coalesce(roles.is_member, false)
        )
        or (p_role = 'leader' and coalesce(roles.is_leader, false))
        or (
          p_role = 'member'
          and coalesce(roles.is_member, false)
          and not coalesce(roles.is_leader, false)
        )
      )
      and (p_chapter_id is null or coalesce(pr.primary_chapter_id, du.primary_chapter_id) = p_chapter_id)
      and (
        p_state is null
        or btrim(p_state) = ''
        or upper(p_state) = 'ALL'
        or upper(coalesce(ch.state, '')) = upper(p_state)
      )
      and (
        p_q is null
        or length(btrim(p_q)) < 2
        or du.email ilike '%' || btrim(p_q) || '%'
        or coalesce(du.first_name, '') ilike '%' || btrim(p_q) || '%'
        or coalesce(du.last_name, '') ilike '%' || btrim(p_q) || '%'
        or coalesce(du.display_name, '') ilike '%' || btrim(p_q) || '%'
        or coalesce(pr.city, du.city, '') ilike '%' || btrim(p_q) || '%'
        or coalesce(pr.state, du.state, '') ilike '%' || btrim(p_q) || '%'
      )
  ),
  counted as (
    select count(*)::bigint as total_count from filtered
  ),
  page as (
    select f.user_id, f.done_count
    from filtered f
    join public.dashboard_users du on du.id = f.user_id
    left join public.profiles pr on pr.id = f.user_id
    order by
      case when p_sort = 'done' and p_asc then f.done_count end asc nulls last,
      case when p_sort = 'done' and not p_asc then f.done_count end desc nulls last,
      case when p_sort = 'progress' and p_asc then f.done_count end asc nulls last,
      case when p_sort = 'progress' and not p_asc then f.done_count end desc nulls last,
      case when p_sort = 'city' and p_asc then coalesce(pr.city, du.city, '') end asc,
      case when p_sort = 'city' and not p_asc then coalesce(pr.city, du.city, '') end desc,
      case when p_sort = 'state' and p_asc then coalesce(pr.state, du.state, '') end asc,
      case when p_sort = 'state' and not p_asc then coalesce(pr.state, du.state, '') end desc,
      case when p_sort = 'role' and p_asc then f.bucket end asc,
      case when p_sort = 'role' and not p_asc then f.bucket end desc,
      case when coalesce(p_sort, 'user') = 'user' and not p_asc then coalesce(du.display_name, du.email, '') end desc,
      coalesce(du.display_name, du.email, '') asc,
      f.user_id
    limit greatest(coalesce(p_limit, 25), 0)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select p.user_id, p.done_count, c.total_count
  from counted c
  left join page p on true;
$$;

create or replace function public.journey_progress_stats(
  p_session_ids uuid[],
  p_required int
)
returns table (
  total int,
  course_completed int,
  briefing_completed int,
  missions_started int,
  all_three int,
  none_started int
)
language sql
stable
set search_path = public
as $$
  with course as (
    select csp.user_id
    from public.course_session_progress csp
    where csp.completed_at is not null
      and csp.session_id = any(p_session_ids)
    group by csp.user_id
    having count(distinct csp.session_id) >= greatest(p_required, 1)
  ),
  briefing as (
    select user_id
    from public.member_coach_meetings
    where status = 'completed'
  ),
  missions as (
    select user_id
    from public.member_journey_milestones
    where missions_started_notified_at is not null
       or missions_welcome_seen_at is not null
    union
    select user_id
    from public.member_first_missions
    where status in ('pending', 'in_progress', 'completed')
  ),
  users as (
    select id from public.dashboard_users
  )
  select
    (select count(*)::int from users),
    (select count(*)::int from course c where c.user_id in (select id from users)),
    (select count(*)::int from briefing b where b.user_id in (select id from users)),
    (select count(*)::int from missions m where m.user_id in (select id from users)),
    (
      select count(*)::int
      from users u
      where u.id in (select user_id from course)
        and u.id in (select user_id from briefing)
        and u.id in (select user_id from missions)
    ),
    (
      select count(*)::int
      from users u
      where u.id not in (select user_id from course)
        and u.id not in (select user_id from briefing)
        and u.id not in (select user_id from missions)
    );
$$;

create or replace function public.people_demographic_snapshot()
returns jsonb
language sql
stable
set search_path = public
as $$
  with base as (
    select
      lower(coalesce(nullif(btrim(p.gender), ''), '')) as gender,
      upper(left(coalesce(nullif(btrim(p.state), ''), nullif(btrim(du.state), ''), ''), 2)) as state_code,
      case
        when p.date_of_birth is null then null
        else extract(year from age(current_date, p.date_of_birth::date))::int
      end as age_years
    from public.dashboard_users du
    left join public.profiles p on p.id = du.id
  ),
  aged as (
    select
      gender,
      state_code,
      case
        when age_years is null or age_years < 0 or age_years >= 130 then 'Unknown'
        when age_years <= 17 then '0–17'
        when age_years <= 25 then '18–25'
        when age_years <= 35 then '26–35'
        when age_years <= 50 then '36–50'
        when age_years <= 64 then '51–64'
        else '65+'
      end as age_bucket
    from base
  )
  select jsonb_build_object(
    'total', (select count(*)::int from aged),
    'male', (select count(*)::int from aged where gender = 'male'),
    'female', (select count(*)::int from aged where gender = 'female'),
    'unassigned', (select count(*)::int from aged where gender not in ('male', 'female')),
    'ages', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'label', label,
            'male', male,
            'female', female,
            'unassigned', unassigned
          )
          order by ord
        ),
        '[]'::jsonb
      )
      from (
        select
          b.label,
          b.ord,
          count(a.age_bucket) filter (where a.gender = 'male')::int as male,
          count(a.age_bucket) filter (where a.gender = 'female')::int as female,
          count(a.age_bucket) filter (where a.gender not in ('male', 'female'))::int as unassigned
        from (
          values
            ('0–17', 1),
            ('18–25', 2),
            ('26–35', 3),
            ('36–50', 4),
            ('51–64', 5),
            ('65+', 6),
            ('Unknown', 7)
        ) as b(label, ord)
        left join aged a on a.age_bucket = b.label
        group by b.label, b.ord
      ) s
    ),
    'states', (
      select coalesce(
        jsonb_agg(jsonb_build_object('state', state_code, 'count', cnt) order by cnt desc),
        '[]'::jsonb
      )
      from (
        select state_code, count(*)::int as cnt
        from aged
        where state_code <> ''
        group by state_code
        order by count(*) desc
        limit 12
      ) st
    )
  );
$$;

revoke all on function public.list_local_leaders(int, int, text, uuid, text, text, boolean, uuid) from public, anon, authenticated;
revoke all on function public.course_progress_role_summary(uuid[], int) from public, anon, authenticated;
revoke all on function public.list_course_progress_users(uuid[], int, int, text, text, uuid, text, text, boolean) from public, anon, authenticated;
revoke all on function public.journey_progress_stats(uuid[], int) from public, anon, authenticated;
revoke all on function public.people_demographic_snapshot() from public, anon, authenticated;

grant execute on function public.list_local_leaders(int, int, text, uuid, text, text, boolean, uuid) to service_role;
grant execute on function public.course_progress_role_summary(uuid[], int) to service_role;
grant execute on function public.list_course_progress_users(uuid[], int, int, text, text, uuid, text, text, boolean) to service_role;
grant execute on function public.journey_progress_stats(uuid[], int) to service_role;
grant execute on function public.people_demographic_snapshot() to service_role;
