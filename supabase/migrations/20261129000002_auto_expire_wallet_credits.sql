-- Auto-expire due Wing Credits lots on demand (user wallet open, admin view, or pg_cron)

CREATE OR REPLACE FUNCTION expire_due_wallet_credits(p_user_id UUID DEFAULT NULL)
RETURNS INT AS $$
DECLARE
  v_lot RECORD;
  v_expired_count INT := 0;
BEGIN
  FOR v_lot IN
    SELECT
      wlr.lot_transaction_id,
      wlr.user_id,
      wlr.remaining
    FROM wallet_lot_remaining wlr
    WHERE wlr.expiry_date IS NOT NULL
      AND wlr.expiry_date < NOW()
      AND wlr.remaining > 0
      AND (p_user_id IS NULL OR wlr.user_id = p_user_id)
      AND NOT EXISTS (
        SELECT 1 FROM wallet_transactions wt
        WHERE wt.type = 'expired_credits'
          AND (wt.reference_id = wlr.lot_transaction_id OR wt.idempotency_key = 'expire:' || wlr.lot_transaction_id::TEXT)
      )
    ORDER BY wlr.expiry_date ASC
    LIMIT 200
  LOOP
    BEGIN
      PERFORM process_wallet_transaction(
        v_lot.user_id,
        'expired_credits'::wallet_transaction_type,
        -v_lot.remaining,
        'system_auto',
        v_lot.lot_transaction_id::TEXT,
        'expire:' || v_lot.lot_transaction_id::TEXT
      );
      v_expired_count := v_expired_count + 1;
    EXCEPTION WHEN OTHERS THEN
      -- Skip any lot that fails (e.g. concurrent expiry) without aborting the loop
      NULL;
    END;
  END LOOP;

  RETURN v_expired_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION expire_due_wallet_credits(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION expire_due_wallet_credits(UUID) TO authenticated, service_role;

-- Schedule hourly expiry if pg_cron is available
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('expire-due-wing-credits');
    PERFORM cron.schedule(
      'expire-due-wing-credits',
      '0 * * * *',
      'SELECT expire_due_wallet_credits(NULL);'
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
