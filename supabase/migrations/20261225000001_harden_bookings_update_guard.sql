-- ─────────────────────────────────────────────────────────────────────────────
-- Phase 1 Security Migration: Harden updates on public.bookings & public.cab_bookings
-- Prevents customers from self-marking bookings as paid/confirmed/completed or
-- mutating amounts on paid bookings, while preserving retry-payment, host,
-- hub partner, admin, and service_role flows.
--
-- Rollback instructions are provided in the Phase 1 report.
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Trigger guard for public.bookings
CREATE OR REPLACE FUNCTION public.guard_bookings_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_uid  uuid := auth.uid();
  v_is_admin boolean := false;
  v_is_host boolean := false;
  v_is_hub boolean := false;
  v_was_paid boolean := coalesce(OLD.payment_status::text, '') IN ('completed', 'paid');
  v_new_payment text := coalesce(NEW.payment_status::text, '');
  v_old_payment text := coalesce(OLD.payment_status::text, '');
  v_new_status text := coalesce(NEW.booking_status::text, '');
  v_old_status text := coalesce(OLD.booking_status::text, '');
BEGIN
  -- Trusted server-side callers (Edge Functions using service_role) and DB owners
  IF v_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  -- Check elevated roles (admin / host / hub partner)
  IF v_uid IS NOT NULL THEN
    SELECT public.has_role(v_uid, 'admin'::public.app_role) INTO v_is_admin;
    IF v_is_admin THEN
      RETURN NEW;
    END IF;

    v_is_host := (OLD.host_id IS NOT NULL AND OLD.host_id = v_uid AND OLD.user_id IS DISTINCT FROM v_uid);
    SELECT EXISTS (
      SELECT 1 FROM public.hubs h
      WHERE h.id = OLD.hub_id AND h.owner_id = v_uid
    ) INTO v_is_hub;
  END IF;

  -- Block changing financial amounts or transaction_id on already-paid bookings
  IF v_was_paid AND NOT v_is_admin THEN
    IF NEW.total_price IS DISTINCT FROM OLD.total_price
       OR NEW.base_amount IS DISTINCT FROM OLD.base_amount
       OR NEW.gst_amount IS DISTINCT FROM OLD.gst_amount
       OR NEW.transaction_id IS DISTINCT FROM OLD.transaction_id THEN
      RAISE EXCEPTION 'Cannot modify amounts or transaction_id of a paid booking';
    END IF;
  END IF;

  -- Host or hub partner cannot forge payment_status = completed/paid from client
  IF v_is_host OR v_is_hub THEN
    IF v_new_payment IN ('completed', 'paid') AND v_old_payment NOT IN ('completed', 'paid') THEN
      RAISE EXCEPTION 'Only the server can mark payment_status as %', v_new_payment;
    END IF;
    RETURN NEW;
  END IF;

  -- Regular customer (booking owner) restrictions:
  -- Allowed: retry-payment reset (failed -> pending), mark failed, cancel pending/confirmed.
  -- Forbidden: setting payment_status to paid/completed, setting booking_status to confirmed/completed,
  -- or modifying transaction_id directly.
  IF v_new_payment IS DISTINCT FROM v_old_payment THEN
    IF v_new_payment IN ('completed', 'paid') THEN
      RAISE EXCEPTION 'Customers cannot mark payment_status as %', v_new_payment;
    END IF;
    IF v_new_payment NOT IN ('pending', 'failed', 'cancelled') THEN
      RAISE EXCEPTION 'Invalid customer payment_status transition to %', v_new_payment;
    END IF;
  END IF;

  IF v_new_status IS DISTINCT FROM v_old_status THEN
    IF v_new_status IN ('confirmed', 'completed') THEN
      RAISE EXCEPTION 'Customers cannot set booking_status to %', v_new_status;
    END IF;
    IF v_new_status NOT IN ('pending', 'failed', 'cancelled') THEN
      RAISE EXCEPTION 'Invalid customer booking_status transition to %', v_new_status;
    END IF;
  END IF;

  IF NEW.transaction_id IS DISTINCT FROM OLD.transaction_id THEN
    RAISE EXCEPTION 'Customers cannot modify transaction_id';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_bookings_update ON public.bookings;
CREATE TRIGGER trg_guard_bookings_update
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_bookings_update();


-- 2. Trigger guard for public.cab_bookings
CREATE OR REPLACE FUNCTION public.guard_cab_bookings_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_uid  uuid := auth.uid();
  v_is_admin boolean := false;
  v_is_hub boolean := false;
  v_is_host boolean := false;
  v_was_paid boolean := coalesce(OLD.payment_status, '') IN ('completed', 'paid');
  v_new_payment text := coalesce(NEW.payment_status, '');
  v_old_payment text := coalesce(OLD.payment_status, '');
  v_new_status text := coalesce(NEW.booking_status, '');
  v_old_status text := coalesce(OLD.booking_status, '');
BEGIN
  IF v_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF v_uid IS NOT NULL THEN
    SELECT public.has_role(v_uid, 'admin'::public.app_role) INTO v_is_admin;
    IF v_is_admin THEN
      RETURN NEW;
    END IF;

    v_is_host := (OLD.host_id IS NOT NULL AND OLD.host_id = v_uid AND OLD.traveller_id IS DISTINCT FROM v_uid);
    SELECT EXISTS (
      SELECT 1 FROM public.hubs h
      WHERE (h.id = OLD.hub_partner_id OR h.id = OLD.assigned_hub_uuid)
        AND h.owner_id = v_uid
    ) INTO v_is_hub;
  END IF;

  -- Block changing financial amounts on already-paid cab bookings
  IF v_was_paid AND NOT v_is_admin THEN
    IF NEW.fare_amount IS DISTINCT FROM OLD.fare_amount
       OR NEW.base_amount IS DISTINCT FROM OLD.base_amount
       OR NEW.base_fare IS DISTINCT FROM OLD.base_fare
       OR NEW.gst_amount IS DISTINCT FROM OLD.gst_amount THEN
      RAISE EXCEPTION 'Cannot modify amounts of a paid cab booking';
    END IF;
  END IF;

  IF v_is_host OR v_is_hub THEN
    IF v_new_payment IN ('completed', 'paid') AND v_old_payment NOT IN ('completed', 'paid') THEN
      RAISE EXCEPTION 'Only the server can mark cab payment_status as %', v_new_payment;
    END IF;
    RETURN NEW;
  END IF;

  -- Customer restrictions on cab_bookings
  IF v_new_payment IS DISTINCT FROM v_old_payment THEN
    IF v_new_payment IN ('completed', 'paid') THEN
      RAISE EXCEPTION 'Customers cannot mark cab payment_status as %', v_new_payment;
    END IF;
    IF v_new_payment NOT IN ('pending', 'failed', 'cancelled') THEN
      RAISE EXCEPTION 'Invalid customer cab payment_status transition to %', v_new_payment;
    END IF;
  END IF;

  IF v_new_status IS DISTINCT FROM v_old_status THEN
    IF v_new_status IN ('confirmed', 'completed') THEN
      RAISE EXCEPTION 'Customers cannot set cab booking_status to %', v_new_status;
    END IF;
    IF v_new_status NOT IN ('pending', 'failed', 'cancelled') THEN
      RAISE EXCEPTION 'Invalid customer cab booking_status transition to %', v_new_status;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_cab_bookings_update ON public.cab_bookings;
CREATE TRIGGER trg_guard_cab_bookings_update
  BEFORE UPDATE ON public.cab_bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_cab_bookings_update();


-- 3. DB-level replay protection for successful Razorpay payment IDs
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_unique_paid_transaction_id
  ON public.bookings (transaction_id)
  WHERE transaction_id IS NOT NULL AND payment_status = 'completed';
