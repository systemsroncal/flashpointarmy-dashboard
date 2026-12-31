-- Optional category on group posts. Null means an ordinary post.
alter table public.mobilize_group_messages
  add column if not exists post_category text;

alter table public.mobilize_group_messages
  drop constraint if exists mobilize_group_messages_post_category_check;

alter table public.mobilize_group_messages
  add constraint mobilize_group_messages_post_category_check
  check (
    post_category is null
    or post_category in ('poll', 'prayer_request', 'answered_prayer')
  );

create index if not exists idx_mobilize_group_messages_prayer_recent
  on public.mobilize_group_messages (created_at desc)
  where post_category = 'prayer_request';
