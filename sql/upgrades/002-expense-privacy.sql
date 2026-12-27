-- Keep Shared Memories and Calendar unchanged. Transactions are not a shared ledger.
create function public.yey_expense_participant(parts jsonb, member_name text) returns boolean language sql immutable set search_path='' as $$
 select coalesce(case when jsonb_typeof(parts)='array' and parts<>'[]'::jsonb then
   parts ? member_name or (member_name='نامیرا' and parts ? 'آرزو') or (member_name='هلیا' and parts ? 'دنیز')
 else member_name in ('مهدی','صادق','نامیرا','هلیا') end,false)
$$;
revoke all on function public.yey_expense_participant(jsonb,text) from public,anon;
grant execute on function public.yey_expense_participant(jsonb,text) to authenticated;
drop policy members_read on public.expenses;
create policy expense_read on public.expenses for select to authenticated using (
 paid_by = (select name from public.yey_profile()) or
 (paid_by='آرزو' and (select name from public.yey_profile())='نامیرا') or
 (paid_by='دنیز' and (select name from public.yey_profile())='هلیا') or
 public.yey_expense_participant(participants,(select name from public.yey_profile()))
);
drop policy members_read on public.settlements;
create policy settlement_read on public.settlements for select to authenticated using (
 (from_user_id = (select public.yey_user()) or to_user_id = (select public.yey_user())) and
 exists (select 1 from public.expenses e where e.id = expense_id)
);
create function public.yey_expense_payer(expense bigint) returns text language sql stable security definer set search_path='' as $$
 select m.id from public.expenses e join public.yey_members m on m.name=case e.paid_by when 'آرزو' then 'نامیرا' when 'دنیز' then 'هلیا' else e.paid_by end
 where e.id=expense and public.yey_expense_participant(e.participants,(select name from public.yey_profile()))
$$;
revoke all on function public.yey_expense_payer(bigint) from public,anon;
grant execute on function public.yey_expense_payer(bigint) to authenticated;
drop policy settlements_insert on public.settlements;
create policy settlements_insert on public.settlements for insert to authenticated with check (
 from_user_id = (select public.yey_user()) and to_user_id <> from_user_id and amount > 0 and
 public.yey_expense_payer(expense_id)=to_user_id and
 exists (select 1 from public.expenses e where e.id = expense_id
  and public.yey_expense_participant(e.participants,(select name from public.yey_profile())))
);
