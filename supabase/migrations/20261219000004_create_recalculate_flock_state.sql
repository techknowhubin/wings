-- ============================================================================
-- Create missing public.recalculate_flock_state(UUID) helper
-- ============================================================================
-- Both 20261219000000_flock_visibility_and_invites.sql and
-- 20261219000002_flock_departure_booking_enhancement.sql call
-- PERFORM public.recalculate_flock_state(p_flock_id), whereas 20261208000000
-- defined public.recalculate_flock_pricing(p_flock_id).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.recalculate_flock_state(p_flock_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_flock RECORD;
  v_active_count INT;
  v_paid_count INT;
BEGIN
  IF p_flock_id IS NULL THEN
    RETURN;
  END IF;

  PERFORM public.recalculate_flock_pricing(p_flock_id);

  SELECT * INTO v_flock FROM public.flocks WHERE id = p_flock_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE status IN ('queued', 'awaiting_payment', 'paid')),
    COUNT(*) FILTER (WHERE status = 'paid')
  INTO v_active_count, v_paid_count
  FROM public.flock_members
  WHERE flock_id = p_flock_id;

  IF v_flock.status IN ('forming', 'confirming') THEN
    IF v_paid_count >= GREATEST(COALESCE(v_flock.min_members, 1), 1) THEN
      UPDATE public.flocks SET status = 'confirmed', updated_at = NOW() WHERE id = p_flock_id;
    ELSIF v_active_count >= GREATEST(COALESCE(v_flock.min_members, 1), 1) AND v_flock.status = 'forming' THEN
      UPDATE public.flocks SET status = 'confirming', updated_at = NOW() WHERE id = p_flock_id;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_flock_state(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recalculate_flock_state(UUID) TO authenticated;
