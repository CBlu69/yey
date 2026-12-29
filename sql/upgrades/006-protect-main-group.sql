-- گروه اصلی (قدیمی‌ترین گروه) در دیتابیس هم قابل حذف نباشد
create or replace function public.protect_main_group() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.id = (select id from public.chat_groups order by created_at, id limit 1) then
    raise exception 'main group cannot be deleted';
  end if;
  return old;
end $$;
drop trigger if exists protect_main_group on public.chat_groups;
create trigger protect_main_group before delete on public.chat_groups
for each row execute function public.protect_main_group();
