-- WIZEROLL milestone 7: let n8n's daily reminders read and mark requests.
-- Run once in the Supabase SQL Editor of project mmtfwmerqmkgliqlvyto, after milestone-6.sql.
--
-- The reminders workflow uses the project's secret key, which acts as service_role.
-- setup.sql granted table access to anon and authenticated only, and new Supabase
-- projects do not give service_role access to tables on their own. So the first
-- reminders run failed with "permission denied for table requests".
--
-- service_role gets only what the workflow needs: read requests, and update them to set
-- reminder_sent and escalation_sent. No insert and no delete. The secret key lives only
-- in n8n's credentials, never in the repo or the browser.

grant select, update on public.requests to service_role;
