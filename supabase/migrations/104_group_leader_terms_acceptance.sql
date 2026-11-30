-- Versioned leader-terms acceptance, plus an audit row for each acceptance.

alter table public.mobilize_group_members
  add column if not exists leader_terms_version integer;

comment on column public.mobilize_group_members.leader_terms_version is
  'Version of the leader agreement accepted in leader_terms_accepted_at. Null means the current agreement is still pending.';

create table if not exists public.mobilize_leader_terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  group_id uuid not null references public.mobilize_groups (id) on delete cascade,
  terms_version integer not null,
  accepted_at timestamptz not null default now()
);

create index if not exists mobilize_leader_terms_acceptances_accepted_at_idx
  on public.mobilize_leader_terms_acceptances (accepted_at desc);

comment on table public.mobilize_leader_terms_acceptances is
  'Audit log of leader agreement acceptances: who, which group, when, and which terms version.';

alter table public.mobilize_leader_terms_acceptances enable row level security;

revoke all on table public.mobilize_leader_terms_acceptances from anon, authenticated;

insert into public.email_templates (template_key, subject, body_html)
values (
  'group_leader_assigned',
  'You are now a leader of {group_name}',
  '<p>Hello {user_fullname},</p>
<p>You have been assigned as a leader of <strong>{group_name}</strong>.</p>
<p>Sign in to the Command Center and review the Leader Data Access &amp; Member Communication Agreement. You will be asked to accept those terms before you continue as a leader.</p>
<p><a href="{group_url}">Open {group_name}</a></p>
<p>If the button does not work, copy and paste this link into your browser:<br/>{group_url}</p>
<p>— {app_name}</p>'
)
on conflict (template_key) do nothing;
