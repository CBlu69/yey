-- Apply to the live authenticated Yey project. Old untargeted coordinates are deliberately discarded.
create table public.live_locations (
 user_id text primary key references public.yey_members(id) on delete cascade,
 recipient_id text not null references public.yey_members(id) on delete cascade,
 lat double precision not null check (lat between -90 and 90),
 lng double precision not null check (lng between -180 and 180),
 updated_at timestamptz not null default now(),
 expires_at timestamptz not null,
 check (recipient_id <> user_id)
);
alter table public.live_locations enable row level security;
revoke all on table public.live_locations from anon, authenticated;
grant select on table public.live_locations to authenticated;
create policy live_locations_read on public.live_locations for select to authenticated using (
 expires_at > now() and (user_id = (select public.yey_user()) or recipient_id = (select public.yey_user()))
);
create function public.yey_start_location(target text, minutes int, latitude double precision, longitude double precision) returns timestamptz language plpgsql security definer set search_path='' as $$
declare caller text:=public.yey_user(); until_time timestamptz;
begin
 if caller is null or target is null or target=caller or minutes is null or minutes not in (15,60,240) then raise exception 'Invalid share'; end if;
 until_time:= now()+make_interval(mins=>minutes);
 insert into public.live_locations (user_id,recipient_id,lat,lng,expires_at) values (caller,target,latitude,longitude,until_time)
 on conflict (user_id) do update set recipient_id=excluded.recipient_id,lat=excluded.lat,lng=excluded.lng,expires_at=excluded.expires_at,updated_at=now();
 return until_time;
end $$;
create function public.yey_update_location(share_expires_at timestamptz, latitude double precision, longitude double precision) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.live_locations set lat=latitude,lng=longitude,updated_at=now()
 where user_id=public.yey_user() and expires_at=share_expires_at and expires_at>now() and updated_at <= now()-interval '5 seconds';
 return found;
end $$;
create function public.yey_stop_location() returns void language sql security definer set search_path='' as $$
 delete from public.live_locations where user_id=public.yey_user();
$$;
revoke all on function public.yey_start_location(text,int,double precision,double precision),public.yey_update_location(timestamptz,double precision,double precision),public.yey_stop_location() from public,anon;
grant execute on function public.yey_start_location(text,int,double precision,double precision),public.yey_update_location(timestamptz,double precision,double precision),public.yey_stop_location() to authenticated;
create extension if not exists pg_cron;
select cron.schedule('yey-expire-live-locations','* * * * *',$job$delete from public.live_locations where expires_at <= now()$job$);
revoke all on public.location_shares from anon,authenticated;
delete from public.location_shares;
