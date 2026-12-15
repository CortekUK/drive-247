-- Follows 20261212120000: a price for one day is a price too. Any staff role could write
-- them; now the same people who may change the car's normal rates. Reading is unchanged.
begin;
drop policy if exists "vehicle_daily_prices_manage" on public.vehicle_daily_prices;
drop policy if exists "Price editors write vehicle daily prices" on public.vehicle_daily_prices;
create policy "Price editors write vehicle daily prices" on public.vehicle_daily_prices
  for all to authenticated using (public.can_price_vehicle(vehicle_id)) with check (public.can_price_vehicle(vehicle_id));
commit;
