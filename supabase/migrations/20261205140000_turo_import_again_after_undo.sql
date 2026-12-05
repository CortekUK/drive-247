-- Turo Sync: an undone import can be imported again (5 Dec 2026).
--
-- turo_promotion_batches_plan_uniq was UNIQUE (tenant_id, plan_hash) over every
-- batch, undone ones included. Undo keeps the batch row (the record of the
-- import), so importing the same trips again produced the same plan_hash and
-- the new batch insert failed: "Could not start the import". Found in ray1
-- testing. Now the rule only covers batches that have not been undone, which
-- still stops the same plan being applied twice at once.
--
-- Safe to run twice.

DROP INDEX IF EXISTS public.turo_promotion_batches_plan_uniq;
CREATE UNIQUE INDEX turo_promotion_batches_plan_uniq
  ON public.turo_promotion_batches (tenant_id, plan_hash)
  WHERE reverted_at IS NULL;
