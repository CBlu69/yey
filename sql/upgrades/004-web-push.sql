-- Push contains no sender name or message content. All device subscriptions are server-only.
create extension if not exists pg_net;
create table public.yey_push_devices (
 endpoint text primary key, user_id text not null references public.yey_members(id) on delete cascade,
 device_key text not null, auth_key text not null, created_at timestamptz not null default now()
);
create index yey_push_devices_user on public.yey_push_devices(user_id);
create table public.yey_push_pending (user_id text primary key references public.yey_members(id) on delete cascade, queued_at timestamptz not null default clock_timestamp(), attempts int not null default 0, retry_after timestamptz not null default now());
alter table public.yey_push_devices enable row level security;
alter table public.yey_push_pending enable row level security;
revoke all on public.yey_push_devices,public.yey_push_pending from public,anon,authenticated;
grant select,insert,update,delete on public.yey_push_devices,public.yey_push_pending to service_role;
do $$ begin perform vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text,'yey_push_worker'); end $$;
create function public.yey_push_config(pubkey text default null, privkey text default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if pubkey is not null and privkey is not null then
  perform pg_advisory_xact_lock(750139);
  if not exists(select 1 from vault.secrets where name='yey_push_public') then
   perform vault.create_secret(pubkey,'yey_push_public'); perform vault.create_secret(privkey,'yey_push_private');
  end if;
 end if;
 return (select jsonb_object_agg(name,decrypted_secret) from vault.decrypted_secrets where name in ('yey_push_public','yey_push_private','yey_push_worker'));
end $$;
revoke all on function public.yey_push_config(text,text) from public,anon,authenticated;
grant execute on function public.yey_push_config(text,text) to service_role;
create function public.yey_queue_push() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists (select 1 from public.yey_push_devices where user_id=new.user_id) then
  insert into public.yey_push_pending(user_id) values(new.user_id)
  on conflict(user_id) do update set queued_at=excluded.queued_at,attempts=0,retry_after=least(public.yey_push_pending.retry_after,excluded.retry_after);
 end if;
 return new;
end $$;
revoke all on function public.yey_queue_push() from public,anon,authenticated;
create trigger yey_queue_push after insert on public.notifications for each row execute function public.yey_queue_push();
create function public.yey_claim_push() returns table(user_id text, queued_at timestamptz) language sql security definer set search_path='' as $$
 update public.yey_push_pending p set retry_after=now()+interval '2 minutes',attempts=p.attempts+1 where p.user_id in (
 select x.user_id from public.yey_push_pending x where x.retry_after<=now() and x.attempts<3 order by x.queued_at limit 10 for update skip locked
 ) returning p.user_id,p.queued_at
$$;
revoke all on function public.yey_claim_push() from public,anon,authenticated;
grant execute on function public.yey_claim_push() to service_role;
select cron.schedule('yey-background-push','* * * * *',$job$
 delete from public.yey_push_pending where retry_after<=now() and attempts>=3;
 select net.http_post(url:='https://hpdqicuichphagrzgqlm.supabase.co/functions/v1/yey-web-push',headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='yey_push_worker')),body:='{"action":"dispatch"}'::jsonb,timeout_milliseconds:=8000) where exists(select 1 from public.yey_push_pending where retry_after<=now());
$job$);
