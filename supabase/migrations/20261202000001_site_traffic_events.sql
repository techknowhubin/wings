-- First-party real-time website traffic & acquisition source tracking
CREATE TABLE IF NOT EXISTS public.site_traffic_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL,
  page_path TEXT NOT NULL,
  source_channel TEXT NOT NULL,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  referrer TEXT,
  click_id_type TEXT,
  device_type TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_site_traffic_events_created_at ON public.site_traffic_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_traffic_events_session_id ON public.site_traffic_events (session_id);
CREATE INDEX IF NOT EXISTS idx_site_traffic_events_source_channel ON public.site_traffic_events (source_channel);

ALTER TABLE public.site_traffic_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can insert traffic events" ON public.site_traffic_events;
CREATE POLICY "Anyone can insert traffic events"
  ON public.site_traffic_events
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can view traffic events" ON public.site_traffic_events;
CREATE POLICY "Admins can view traffic events"
  ON public.site_traffic_events
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'site_traffic_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.site_traffic_events;
  END IF;
END $$;
