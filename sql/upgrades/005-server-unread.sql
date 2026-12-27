-- Unread counts are updated by the server, including when a member is offline.
create function public.yey_count_unread() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.chat_type='group' then
  insert into public.unread_messages(user_id,chat_key,count,updated_at)
  select distinct gm.user_id,'group-'||new.group_id,1,now() from public.group_members gm where gm.group_id=new.group_id and gm.user_id<>new.user_id
  on conflict(user_id,chat_key) do update set count=least(public.unread_messages.count,2147483646)+1,updated_at=now();
 elsif new.chat_type='private' and new.receiver_id<>new.user_id and exists(select 1 from public.yey_members where id=new.receiver_id) then
  insert into public.unread_messages(user_id,chat_key,count,updated_at) values(new.receiver_id,'private-'||new.user_id,1,now())
  on conflict(user_id,chat_key) do update set count=least(public.unread_messages.count,2147483646)+1,updated_at=now();
 end if;
 return new;
end $$;
revoke all on function public.yey_count_unread() from public,anon,authenticated;
create trigger yey_messages_unread after insert on public.messages for each row execute function public.yey_count_unread();
create trigger yey_voices_unread after insert on public.voice_messages for each row execute function public.yey_count_unread();
