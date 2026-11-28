-- WIZEROLL demo reset: clears every request and puts back a clean demo set.
-- Run in the Supabase SQL Editor of project mmtfwmerqmkgliqlvyto the day before a presentation.
-- Deletes ALL rows in requests, including requests saved while testing. Tables, product_specs and faults stay.
-- All customers below are made up. Times are relative to now(), so the dashboard always looks recent.
--
-- What the dashboard shows afterwards, newest first:
--   Service, pending: the seat sinks (2 hours ago)  <- approve or reject it live in the demo
--   Service, pending: the lever does nothing (1 day ago)
--   Fit check: dentist, seat height (2 days ago)
--   Service, resolved: the seat wobbled (4 days ago)
--   Fit check: barber, tiled floor, wants to order (5 days ago)
--   Service, approved: cracked base, replacement (8 days ago)

begin;

delete from public.requests;

insert into public.requests
  (request_type, customer_email, conversation_log, matched_tags, shown_features, wants_order, status, created_at, updated_at)
values
  (
    'fit_check',
    'dana.demo@example.com',
    jsonb_build_array(
      jsonb_build_object('role', 'customer', 'text', 'I am a barber. My station has a tiled floor and I roll between two chairs all day.', 'at', now() - interval '5 days'),
      jsonb_build_object('role', 'advisor', 'kind', 'features', 'at', now() - interval '5 days' + interval '2 seconds', 'text',
        E'You mentioned a tiled floor and rolling between two chairs, so the wheels and the base are worth a look. Review the details below and decide for yourself.\n- Five-leg metal base, 59 cm (23.2 in) across.\n- Black, semi-translucent polyurethane (PU) wheels, made for hard floors.')
    ),
    '["floor", "mobility"]',
    '[{"feature_key": "metal_base", "label": "Five-leg metal base, 59 cm (23.2 in) across."}, {"feature_key": "pu_wheels", "label": "Black, semi-translucent polyurethane (PU) wheels, made for hard floors."}]',
    true,
    'recorded',
    now() - interval '5 days',
    now() - interval '5 days'
  ),
  (
    'fit_check',
    'omer.demo@example.com',
    jsonb_build_array(
      jsonb_build_object('role', 'customer', 'text', 'Dentist here. My treatment chair is quite high and I change the stool height between patients.', 'at', now() - interval '2 days'),
      jsonb_build_object('role', 'advisor', 'kind', 'features', 'at', now() - interval '2 days' + interval '2 seconds', 'text',
        E'You mentioned changing the stool height between patients, so the seat height is worth a look. Review the details below and decide for yourself.\n- Seat height adjusts from 50 to 66 cm (19.7 to 26 in) from the floor, with a lever under the seat.')
    ),
    '["height"]',
    '[{"feature_key": "seat_height", "label": "Seat height adjusts from 50 to 66 cm (19.7 to 26 in) from the floor, with a lever under the seat."}]',
    false,
    'recorded',
    now() - interval '2 days',
    now() - interval '2 days'
  );

insert into public.requests
  (request_type, customer_email, conversation_log, matched_fault_id, fault_match_confidence, status, owner_decision, owner_decision_note, created_at, updated_at)
values
  (
    'service',
    'amit.demo@example.com',
    jsonb_build_array(
      jsonb_build_object('role', 'customer', 'text', 'There is a crack in the base.', 'at', now() - interval '8 days'),
      jsonb_build_object('role', 'advisor', 'text', 'Stop using the stool and open a service request. A cracked base cannot be repaired at home.', 'at', now() - interval '8 days' + interval '2 seconds'),
      jsonb_build_object('role', 'advisor', 'text', 'Your request was passed to the business owner and is waiting to be handled.', 'at', now() - interval '8 days' + interval '1 minute')
    ),
    (select id from public.faults where symptom = 'The base has a visible crack'),
    'high',
    'approved',
    'replacement',
    'Demo decision: replace the base.',
    now() - interval '8 days',
    now() - interval '7 days'
  ),
  (
    'service',
    'noa.demo@example.com',
    jsonb_build_array(
      jsonb_build_object('role', 'customer', 'text', 'My seat wobbles a bit.', 'at', now() - interval '4 days'),
      jsonb_build_object('role', 'advisor', 'text', 'Turn the stool over and tighten the four seat plate screws with the supplied hex key. Did that solve it?', 'at', now() - interval '4 days' + interval '2 seconds'),
      jsonb_build_object('role', 'customer', 'text', 'Yes, it''s solved', 'at', now() - interval '4 days' + interval '10 minutes'),
      jsonb_build_object('role', 'advisor', 'text', 'Your request is saved as solved.', 'at', now() - interval '4 days' + interval '11 minutes')
    ),
    (select id from public.faults where symptom = 'The seat wobbles from side to side'),
    'high',
    'resolved',
    null,
    null,
    now() - interval '4 days',
    now() - interval '4 days'
  ),
  (
    'service',
    'ron.demo@example.com',
    jsonb_build_array(
      jsonb_build_object('role', 'customer', 'text', 'I press the lever and nothing happens, the seat stays where it is.', 'at', now() - interval '1 day'),
      jsonb_build_object('role', 'advisor', 'text', 'Turn the stool over, then tighten the screw that holds the lever cable until the lever feels firm. Did that solve it?', 'at', now() - interval '1 day' + interval '2 seconds'),
      jsonb_build_object('role', 'customer', 'text', 'No, it isn''t', 'at', now() - interval '1 day' + interval '15 minutes'),
      jsonb_build_object('role', 'advisor', 'text', 'Your request was passed to the business owner and is waiting to be handled.', 'at', now() - interval '1 day' + interval '16 minutes')
    ),
    (select id from public.faults where symptom = 'The stool does not go up or down when I press the lever'),
    'high',
    'pending',
    null,
    null,
    now() - interval '1 day',
    now() - interval '1 day'
  ),
  (
    'service',
    'yael.demo@example.com',
    jsonb_build_array(
      jsonb_build_object('role', 'customer', 'text', 'The stool keeps sinking when I sit on it.', 'at', now() - interval '2 hours'),
      jsonb_build_object('role', 'advisor', 'text', 'The gas lift needs to be replaced. Stop adjusting the height and open a service request.', 'at', now() - interval '2 hours' + interval '2 seconds'),
      jsonb_build_object('role', 'advisor', 'text', 'Your request was passed to the business owner and is waiting to be handled.', 'at', now() - interval '2 hours' + interval '1 minute')
    ),
    (select id from public.faults where symptom = 'The stool sinks slowly while I sit on it'),
    'high',
    'pending',
    null,
    null,
    now() - interval '2 hours',
    now() - interval '2 hours'
  );

commit;
