-- WIZEROLL milestone 8: replace the backrest fault. The stool has no backrest.
-- Run once in the Supabase SQL Editor of project mmtfwmerqmkgliqlvyto.
--
-- The new fault comes from the real assembly data in spec/product-spec-source.md:
-- each leg is held to the base by 2 screws, and a 5 mm Allen key comes in the box.
-- The row keeps its id, so a request that already points at it stays linked.

update public.faults
set symptom = 'The whole stool rocks or tilts when I sit on it',
    likely_cause = 'The screws that hold a leg to the base are loose',
    fix_instructions = 'Turn the stool over and tighten the two screws on each leg with the supplied 5 mm Allen key.',
    self_fixable = true
where symptom = 'The backrest does not stay in place';

-- Check: ten faults, and no backrest.
select symptom, self_fixable from public.faults order by symptom;
