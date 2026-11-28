-- WIZEROLL milestone 6: path A shows product features instead of a fit verdict.
-- Run once in the Supabase SQL Editor, after setup.sql and milestone-4.sql.
--
-- What it changes:
-- 1. product_specs is rebuilt: one real product feature per row, with usage tags.
--    The values come from spec/product-spec-source.md (the manufacturer spec).
-- 2. requests: the verdict columns go, matched_tags and shown_features come in.
--    The old fit-check rows (demo and test data with verdicts) are deleted first.
--    Service requests are not touched.

begin;

-- 1. product_specs

drop table public.product_specs;

create table public.product_specs (
  id uuid primary key default gen_random_uuid(),
  feature_key text not null unique,
  customer_label text not null,
  usage_tags jsonb not null default '[]'::jsonb check (jsonb_typeof(usage_tags) = 'array'),
  position integer not null,
  created_at timestamptz not null default now()
);

revoke all on public.product_specs from anon, authenticated;
grant select on public.product_specs to anon;
grant select, insert, update, delete on public.product_specs to authenticated;

alter table public.product_specs enable row level security;

create policy "anon reads product_specs" on public.product_specs
  for select to anon using (true);

create policy "owner manages product_specs" on public.product_specs
  for all to authenticated using (true) with check (true);

-- The tags must come from the closed list in js/use-case-tags.js.
insert into public.product_specs (feature_key, customer_label, usage_tags, position)
values
  ('seat_height', 'Seat height adjusts from 50 to 66 cm (19.7 to 26 in) from the floor, with a lever under the seat.', '["height"]', 1),
  ('max_user_weight', 'Supports a user weight of up to 400 lb (about 181 kg).', '["user_weight"]', 2),
  ('metal_base', 'Five-leg metal base, 59 cm (23.2 in) across.', '["stability", "user_weight", "mobility"]', 3),
  ('pu_wheels', 'Black, semi-translucent polyurethane (PU) wheels, made for hard floors.', '["floor", "mobility"]', 4),
  ('seat_cushion', 'Round seat cushion, 35.5 cm (14 in) across and 8 cm (3.1 in) thick.', '["seat"]', 5),
  ('upholstery', 'Synthetic leather upholstery.', '["seat"]', 6),
  ('net_weight', 'The stool weighs 5.41 kg (11.9 lb).', '["carrying"]', 7),
  ('assembly', 'One person assembles it in about 15 to 20 minutes. A 5 mm Allen key and all screws, plus one spare, are included.', '["assembly"]', 8),
  ('package', 'Ships in a box of 40 × 35 × 19 cm.', '["assembly"]', 9);

-- 2. requests

delete from public.requests where request_type = 'fit_check';

alter table public.requests
  drop column extracted_fields,
  drop column verdict,
  drop column verdict_field_key,
  add column matched_tags jsonb check (matched_tags is null or jsonb_typeof(matched_tags) = 'array'),
  add column shown_features jsonb check (shown_features is null or jsonb_typeof(shown_features) = 'array');

-- Sample fit checks (made-up customers)

insert into public.requests
  (request_type, customer_email, conversation_log, matched_tags, shown_features, wants_order, status, created_at)
values
  (
    'fit_check',
    'dana.demo@example.com',
    '[{"role": "customer", "text": "I am a barber. My station has a tiled floor and I roll between two chairs all day.", "at": "2026-11-20T09:00:00Z"}, {"role": "advisor", "kind": "features", "text": "You mentioned a tiled floor and rolling between chairs, so the wheels and the base are worth a look. Look at the details below and decide for yourself.\n- Five-leg metal base, 59 cm (23.2 in) across.\n- Black, semi-translucent polyurethane (PU) wheels, made for hard floors.", "at": "2026-11-20T09:00:06Z"}]',
    '["floor", "mobility"]',
    '[{"feature_key": "metal_base", "label": "Five-leg metal base, 59 cm (23.2 in) across."}, {"feature_key": "pu_wheels", "label": "Black, semi-translucent polyurethane (PU) wheels, made for hard floors."}]',
    true,
    'recorded',
    '2026-11-20T09:00:06Z'
  ),
  (
    'fit_check',
    'omer.demo@example.com',
    '[{"role": "customer", "text": "Dentist here. My treatment chair is quite high and I need to change the stool height between patients.", "at": "2026-11-22T10:30:00Z"}, {"role": "advisor", "kind": "features", "text": "You mentioned a high treatment chair and changing the height between patients, so the seat height range is the detail to check. Look at it below and decide for yourself.\n- Seat height adjusts from 50 to 66 cm (19.7 to 26 in) from the floor, with a lever under the seat.", "at": "2026-11-22T10:30:07Z"}]',
    '["height"]',
    '[{"feature_key": "seat_height", "label": "Seat height adjusts from 50 to 66 cm (19.7 to 26 in) from the floor, with a lever under the seat."}]',
    false,
    'recorded',
    '2026-11-22T10:30:07Z'
  );

commit;
