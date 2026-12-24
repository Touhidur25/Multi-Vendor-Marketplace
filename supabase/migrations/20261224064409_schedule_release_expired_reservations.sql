create extension if not exists pg_cron;

-- Re-running this migration replaces the job instead of adding a second one
do $$
begin
  perform cron.unschedule('release-expired-reservations');
exception when others then
  null;
end;
$$;

select cron.schedule(
  'release-expired-reservations',
  '* * * * *',
  $$select public.release_expired_reservations()$$
);