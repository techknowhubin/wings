-- DPDP Act 2023 Compliance Tables: Consent Proof Logs & Grievance Redressal

-- 1. User Consent Logs (Section 6(10) burden of proof & Section 6(4) withdrawal)
CREATE TABLE IF NOT EXISTS public.user_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  notice_version text NOT NULL DEFAULT '1.0',
  purpose text NOT NULL,
  granted boolean NOT NULL,
  source text NOT NULL DEFAULT 'web',
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_consents_user_created
  ON public.user_consents (user_id, created_at DESC);

ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own consents" ON public.user_consents;
CREATE POLICY "Users can view own consents"
  ON public.user_consents FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can record own consents" ON public.user_consents;
CREATE POLICY "Users can record own consents"
  ON public.user_consents FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- 2. Privacy Grievances (Section 13 Grievance Redressal)
CREATE TABLE IF NOT EXISTS public.privacy_grievances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number text NOT NULL UNIQUE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  email text NOT NULL,
  full_name text,
  category text NOT NULL CHECK (
    category IN ('access', 'correction', 'erasure', 'consent_withdrawal', 'breach_concern', 'other')
  ),
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'in_review', 'resolved', 'closed')
  ),
  resolution_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_privacy_grievances_user
  ON public.privacy_grievances (user_id, created_at DESC);

ALTER TABLE public.privacy_grievances ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own grievances" ON public.privacy_grievances;
CREATE POLICY "Users can view own grievances"
  ON public.privacy_grievances FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Anyone can submit privacy grievance" ON public.privacy_grievances;
CREATE POLICY "Anyone can submit privacy grievance"
  ON public.privacy_grievances FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    (auth.uid() IS NULL AND user_id IS NULL)
    OR (auth.uid() = user_id)
  );
