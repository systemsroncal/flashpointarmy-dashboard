-- Replace the first versions from 105 with sorted, count-stable pages.

drop function if exists public.list_local_leaders(int, int, text, uuid, text);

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
        p_state is null or btrim(p_state) = '' or upper(p_state) = 'ALL'
        or upper(coalesce(ch.state, '')) = upper(p_state)
        or (p_include_user is not null and du.id = p_include_user)
      )
      and (
        p_q is null or length(btrim(p_q)) < 2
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
    p.id, p.email, p.phone, p.display_name, p.created_at, p.first_name, p.last_name,
    p.primary_chapter_id, p.address_line, p.city, p.state, p.zip_code,
    c.total_count
  from counted c
  left join page p on true;
$$;

revoke all on function public.list_local_leaders(int, int, text, uuid, text, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.list_local_leaders(int, int, text, uuid, text, text, boolean, uuid) to service_role;
