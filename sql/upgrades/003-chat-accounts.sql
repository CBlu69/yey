-- An unchanged retry can never create a second text message.
alter table public.messages add column client_message_id uuid;
create unique index messages_client_id_unique on public.messages(user_id,client_message_id);
create index messages_group_recent on public.messages(group_id,created_at desc,id desc) where chat_type='group';
create index messages_private_recent on public.messages(user_id,receiver_id,created_at desc,id desc) where chat_type='private';
create index voices_group_recent on public.voice_messages(group_id,created_at desc,id desc) where chat_type='group';
create index voices_private_recent on public.voice_messages(user_id,receiver_id,created_at desc,id desc) where chat_type='private';
create function public.yey_conversations() returns table (chat_key text,preview text,last_at timestamptz) language sql stable security invoker set search_path='' as $$
 with cu as (select public.yey_user() id), items as (
 select case when m.chat_type='group' then 'group-'||m.group_id when m.user_id=cu.id then 'private-'||m.receiver_id else 'private-'||m.user_id end key,
  case when m.attachment_url is not null then 'پیوست' when m.location_lat is not null then 'موقعیت مکانی' else left(m.content,120) end snippet,
  m.created_at, m.id::text item_id
 from public.messages m cross join cu
 union all
 select case when v.chat_type='group' then 'group-'||v.group_id when v.user_id=cu.id then 'private-'||v.receiver_id else 'private-'||v.user_id end,
 'پیام صوتی',v.created_at,v.id from public.voice_messages v cross join cu
 ) select distinct on (key) key,snippet,created_at from items where key is not null order by key,created_at desc,item_id desc
$$;
revoke all on function public.yey_conversations() from public,anon;
grant execute on function public.yey_conversations() to authenticated;
-- Existing accounts continue working. New users must be provisioned by a trusted administrator;
-- public registration cannot set raw_app_meta_data or add a row to yey_members.
create function public.yey_check_auth_provision() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if coalesce(new.raw_app_meta_data->>'yey_provisioned','') <> 'true' or not exists (
  select 1 from public.yey_members m where lower(m.email)=lower(new.email) and m.auth_user_id is null
 ) then raise exception 'Yey accounts are invite-only'; end if;
 return new;
end $$;
revoke all on function public.yey_check_auth_provision() from public,anon,authenticated;
create trigger yey_check_auth_provision before insert on auth.users for each row execute function public.yey_check_auth_provision();
