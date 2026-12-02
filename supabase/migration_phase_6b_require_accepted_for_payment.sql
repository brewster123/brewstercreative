-- ==============================================================================
-- DESTALION — Phase 6B: Require Studio Acceptance Before Client Payment Proofs
-- Additive Migration: Restricts client payment proof inserts and storage uploads
-- on 'payment-proofs' so clients cannot submit GCash receipts while a commission
-- is still unaccepted ('pending', 'Request Submitted') or declined/cancelled.
-- ==============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 0. Preflight Verification
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'commissions'
  ) then
    raise exception 'Fatal migration error: Missing public.commissions table. Entire transaction rolled back.';
  end if;

  if not exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'commission_payment_proofs'
  ) then
    raise exception 'Fatal migration error: Missing public.commission_payment_proofs table. Entire transaction rolled back.';
  end if;

  raise notice 'DESTALION Phase 6B Preflight Passed.';
end $$;

-- -----------------------------------------------------------------------------
-- 1. Tighten INSERT RLS on public.commission_payment_proofs
-- Clients may insert payment proofs ONLY when:
--   - auth.uid() = client_id
--   - status = 'pending_verification'
--   - They own the commission
--   - The commission status has moved past pending/unaccepted intake and is not cancelled/rejected
-- -----------------------------------------------------------------------------
drop policy if exists "Clients can insert payment proof for own commissions" on public.commission_payment_proofs;

create policy "Clients can insert payment proof for own commissions"
  on public.commission_payment_proofs for insert
  with check (
    auth.uid() = client_id
    and status = 'pending_verification'
    and exists (
      select 1 from public.commissions c
      where c.id = commission_payment_proofs.commission_id
        and c.client_id = auth.uid()
        and lower(trim(coalesce(c.status, ''))) in (
          'reviewing',
          'accepted',
          'concept_development',
          'concept development',
          'in_progress',
          'in progress',
          'for_review',
          'client review',
          'review',
          'revision',
          'revision requested',
          'revisions',
          'final_approval',
          'final approval',
          'completed'
        )
    )
  );

-- -----------------------------------------------------------------------------
-- 2. Tighten Storage Upload RLS on storage.objects for 'payment-proofs'
-- Blocks direct receipt image uploads for unaccepted ('pending') or cancelled briefs.
-- -----------------------------------------------------------------------------
drop policy if exists "Clients can upload payment receipt for own commissions" on storage.objects;

create policy "Clients can upload payment receipt for own commissions"
  on storage.objects for insert
  with check (
    bucket_id = 'payment-proofs'
    and exists (
      select 1 from public.commissions c
      where c.id::text = split_part(ltrim(name, '/'), '/', 1)
        and c.client_id = auth.uid()
        and lower(trim(coalesce(c.status, ''))) in (
          'reviewing',
          'accepted',
          'concept_development',
          'concept development',
          'in_progress',
          'in progress',
          'for_review',
          'client review',
          'review',
          'revision',
          'revision requested',
          'revisions',
          'final_approval',
          'final approval',
          'completed'
        )
    )
  );

notify pgrst, 'reload schema';

COMMIT;
