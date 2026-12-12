// feat-024 · spec 04 · One booking is charged once.
import { statement, run, sql, equal } from "../../eval-kit.mjs";

statement("04.8", "No booking has two captured or held card payments for its first charge", async () => {
  // Look at real website bookings on staging since 1 Nov 2026: each rental should have at most
  // one live card payment (captured or still held) that is not a refund.
  const rows = await sql(`
    select p.rental_id, count(*) as live_payments
    from public.payments p
    join public.rentals r on r.id = p.rental_id
    where p.created_at >= '2026-11-01'
      and coalesce(p.stripe_payment_intent_id, '') <> ''
      and lower(coalesce(p.status, '')) not in ('refunded', 'failed', 'cancelled', 'canceled', 'released')
    group by p.rental_id
    having count(distinct p.stripe_payment_intent_id) > 1`);
  equal(rows.length, 0, `rentals with more than one live card payment (${rows.map((x) => x.rental_id).join(", ")})`);
});

await run(import.meta.url);
