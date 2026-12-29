-- ظاهر کرکترهای لابی: همه اعضا می‌بینند، هر کس فقط مال خودش را تغییر می‌دهد
create table if not exists public.character_looks (
  user_id text primary key,
  look jsonb not null check (pg_column_size(look) < 1000)
);
alter table public.character_looks enable row level security;
revoke all on public.character_looks from anon;
grant select, insert, update on public.character_looks to authenticated;
create policy looks_read on public.character_looks for select to authenticated using (public.yey_user() is not null);
create policy looks_add on public.character_looks for insert to authenticated with check (user_id::text = public.yey_user()::text);
create policy looks_edit on public.character_looks for update to authenticated using (user_id::text = public.yey_user()::text) with check (user_id::text = public.yey_user()::text);
