import { useCallback, useEffect, useState } from 'react';
import { useAdminTeam } from '@/hooks/useAdmin';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import {
  Settings2, Shield, Save, UserPlus, Trash2, RefreshCw,
  AlertCircle, CreditCard, Bell, Lock, FileText, Tag,
  DollarSign, QrCode, CheckCircle2, KeyRound, Eye, EyeOff, Mail,
} from 'lucide-react';
import { SecurityCard } from '@/components/SecurityCard';
import { WhatsAppMessagesSection } from '@/components/admin/WhatsAppMessagesSection';

// ─── Default settings (used when DB row doesn't exist yet) ───────────────────
const DEFAULTS = {
  marketplace_commission_pct: 20,
  linkinbio_commission_pct: 10,
  hub_commission_pct: 5,
  platform_name: 'Xplorwing',
  support_email: 'support@xplorwing.com',
  support_phone: '+91 9422799420',
  support_whatsapp: '',
  kyc_sla_hours: 2,
  max_kyc_attempts: 5,
  referral_commission_pct: 5,
  referral_expiry_days: 30,
  razorpay_enabled: true,
  minimum_payout_amount: 500,
  require_email_verification: false,
  session_timeout_hours: 24,
  email_notifications_enabled: true,
  whatsapp_notifications_enabled: true,
  blog_auto_publish: false,
  blog_moderation_enabled: true,
  same_day_restrictions_enabled: false,
  min_advance_hours: 4,
  outstation_booking_fee_pct: 10,
  districts: [] as string[],
  force_2fa_roles: [] as string[],
};

type Settings = typeof DEFAULTS;

// ─── Section wrapper ──────────────────────────────────────────────────────────
function SettingSection({
  icon: Icon, title, description, loading, children,
}: {
  icon: React.ElementType; title: string; description?: string;
  loading?: boolean; children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Icon className="h-4 w-4 text-[#005445]" />{title}
        </CardTitle>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? <Skeleton className="h-28 w-full rounded-xl" /> : children}
      </CardContent>
    </Card>
  );
}

// ─── Field row ────────────────────────────────────────────────────────────────
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-sm font-medium">{label}</Label>
      {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function AdminSettings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: admins, isLoading: aLoading, refetch } = useAdminTeam();

  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [resettingAdminId, setResettingAdminId] = useState<string | null>(null);
  const [reviewMinorChanges, setReviewMinorChanges] = useState(() => {
    return localStorage.getItem('review_minor_changes') === 'true';
  });
  const [reviewMajorChanges, setReviewMajorChanges] = useState(() => {
    return localStorage.getItem('review_major_changes') !== 'false';
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tableMissing, setTableMissing] = useState(false);
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [newAdminPhone, setNewAdminPhone] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const setSavingKey = (key: string, val: boolean) =>
    setSaving((p) => ({ ...p, [key]: val }));

  const set = <K extends keyof Settings>(key: K, val: Settings[K]) =>
    setSettings((p) => ({ ...p, [key]: val }));

  // ─── Load settings ──────────────────────────────────────────────────────────
  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setTableMissing(false);

    const { data, error } = await supabase
      .from('platform_settings' as any)
      .select('*')
      .limit(1)
      .maybeSingle();

    if (error) {
      const msg = error.message ?? '';
      if (msg.includes('schema cache') || msg.includes('does not exist') || msg.includes('42P01')) {
        setTableMissing(true);
      } else {
        setLoadError(msg);
      }
      setLoading(false);
      return;
    }

    if (data) {
      setSettings({
        marketplace_commission_pct:    Number(data.marketplace_commission_pct   ?? DEFAULTS.marketplace_commission_pct),
        linkinbio_commission_pct:      Number(data.linkinbio_commission_pct     ?? DEFAULTS.linkinbio_commission_pct),
        hub_commission_pct:            Number(data.hub_commission_pct           ?? DEFAULTS.hub_commission_pct),
        platform_name:                 data.platform_name                       ?? DEFAULTS.platform_name,
        support_email:                 data.support_email                       ?? DEFAULTS.support_email,
        support_phone:                 data.support_phone                       ?? DEFAULTS.support_phone,
        support_whatsapp:              data.support_whatsapp                    ?? DEFAULTS.support_whatsapp,
        kyc_sla_hours:                 Number(data.kyc_sla_hours                ?? DEFAULTS.kyc_sla_hours),
        max_kyc_attempts:              Number(data.max_kyc_attempts             ?? DEFAULTS.max_kyc_attempts),
        referral_commission_pct:       Number(data.referral_commission_pct      ?? DEFAULTS.referral_commission_pct),
        referral_expiry_days:          Number(data.referral_expiry_days         ?? DEFAULTS.referral_expiry_days),
        razorpay_enabled:              Boolean(data.razorpay_enabled            ?? DEFAULTS.razorpay_enabled),
        minimum_payout_amount:         Number(data.minimum_payout_amount        ?? DEFAULTS.minimum_payout_amount),
        require_email_verification:    Boolean(data.require_email_verification  ?? DEFAULTS.require_email_verification),
        session_timeout_hours:         Number(data.session_timeout_hours        ?? DEFAULTS.session_timeout_hours),
        email_notifications_enabled:   Boolean(data.email_notifications_enabled ?? DEFAULTS.email_notifications_enabled),
        whatsapp_notifications_enabled:Boolean(data.whatsapp_notifications_enabled ?? DEFAULTS.whatsapp_notifications_enabled),
        blog_auto_publish:             Boolean(data.blog_auto_publish           ?? DEFAULTS.blog_auto_publish),
        blog_moderation_enabled:       Boolean(data.blog_moderation_enabled     ?? DEFAULTS.blog_moderation_enabled),
        same_day_restrictions_enabled: Boolean(data.same_day_restrictions_enabled ?? DEFAULTS.same_day_restrictions_enabled),
        min_advance_hours:             Number(data.min_advance_hours            ?? DEFAULTS.min_advance_hours),
        outstation_booking_fee_pct:    Number(data.outstation_booking_fee_pct   ?? DEFAULTS.outstation_booking_fee_pct),
        districts:                     Array.isArray(data.districts) ? data.districts : DEFAULTS.districts,
        force_2fa_roles:               Array.isArray(data.force_2fa_roles) ? data.force_2fa_roles : DEFAULTS.force_2fa_roles,
      });
    }
    // data is null → table exists but no row yet; defaults are fine
    setLoading(false);
  }, []);

  useEffect(() => { void loadSettings(); }, [loadSettings]);

  // ─── Upsert helper ──────────────────────────────────────────────────────────
  const upsert = async (partial: Partial<Settings>) => {
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from('platform_settings' as any).upsert({
      id: '00000000-0000-0000-0000-000000000001',
      ...partial,
      updated_at: new Date().toISOString(),
      updated_by: user?.id ?? null,
    });
    if (error) throw error;
  };

  // ─── Save helpers ───────────────────────────────────────────────────────────
  const save = async (key: string, partial: Partial<Settings>, successMsg: string) => {
    setSavingKey(key, true);
    try {
      await upsert(partial);
      toast({ title: successMsg, description: 'Changes saved successfully.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Failed to save', description: e.message });
    } finally {
      setSavingKey(key, false);
    }
  };

  // ─── Admin team handlers ────────────────────────────────────────────────────
  const handleAddAdmin = async () => {
    if (!newAdminPhone.trim()) return;
    setAddingAdmin(true);
    try {
      const { data: profile, error: pErr } = await supabase
        .from('profiles')
        .select('id, full_name')
        .eq('phone', newAdminPhone.trim())
        .maybeSingle();
      if (pErr || !profile) {
        toast({ variant: 'destructive', title: 'User not found', description: 'No account found with this phone number.' });
        return;
      }
      const { error } = await supabase.from('user_roles').upsert(
        { user_id: profile.id, role: 'admin' },
        { onConflict: 'user_id', ignoreDuplicates: true }
      );
      if (error) throw error;
      toast({ title: `Admin access granted to ${profile.full_name ?? newAdminPhone}.` });
      setNewAdminPhone('');
      refetch();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Failed to add admin', description: e.message });
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleRemoveAdmin = async (userId: string) => {
    setRemovingId(userId);
    try {
      const { error } = await supabase.from('user_roles').delete().eq('user_id', userId).eq('role', 'admin');
      if (error) throw error;
      toast({ title: 'Admin access revoked.' });
      refetch();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Failed', description: e.message });
    } finally {
      setRemovingId(null);
    }
  };

  const passwordChecks = {
    length: newPassword.length >= 12,
    upper: /[A-Z]/.test(newPassword),
    lower: /[a-z]/.test(newPassword),
    number: /[0-9]/.test(newPassword),
    special: /[^A-Za-z0-9]/.test(newPassword),
  };
  const isStrongPassword = Object.values(passwordChecks).every(Boolean);

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) {
      toast({ variant: 'destructive', title: 'Email missing', description: 'Your admin account does not have an email address attached.' });
      return;
    }
    if (!currentPassword) {
      toast({ variant: 'destructive', title: 'Current password required' });
      return;
    }
    if (!isStrongPassword) {
      toast({ variant: 'destructive', title: 'Weak password', description: 'Please meet all strong password requirements.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({ variant: 'destructive', title: 'Passwords do not match' });
      return;
    }
    if (newPassword === currentPassword) {
      toast({ variant: 'destructive', title: 'Choose a different password', description: 'New password must differ from current password.' });
      return;
    }

    setChangingPassword(true);
    try {
      // Verify current password first
      const { error: reauthError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (reauthError) {
        toast({ variant: 'destructive', title: 'Incorrect current password', description: reauthError.message });
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;

      try {
        await supabase.rpc('log_audit_event', {
          p_user_id: user.id,
          p_actor_id: user.id,
          p_action: 'admin_password_changed',
          p_entity_type: 'user',
          p_entity_id: user.id,
          p_ip_address: 'client',
        });
      } catch {
        // ignore audit log error
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast({ title: 'Password updated', description: 'Your admin password has been changed securely.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Password change failed', description: err?.message || 'Unable to update password.' });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSendAdminPasswordReset = async (adminUserId: string, adminName?: string | null) => {
    setResettingAdminId(adminUserId);
    try {
      const { data: prof, error: profErr } = await supabase
        .from('profiles')
        .select('email')
        .eq('id', adminUserId)
        .maybeSingle();
      if (profErr) throw profErr;

      let targetEmail = prof?.email || (adminUserId === user?.id ? user?.email : '');
      if (targetEmail && targetEmail.startsWith('gcm_')) {
        const { safeDecrypt } = await import('@/lib/crypto');
        targetEmail = await safeDecrypt(targetEmail, {
          table: 'profiles',
          column: 'email',
          recordId: adminUserId,
        });
      }
      if (!targetEmail || targetEmail === '[decryption failed]') {
        toast({ variant: 'destructive', title: 'Email not available', description: 'No valid email found for this admin account.' });
        return;
      }

      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: `${window.location.origin}/auth`,
      });
      if (error) throw error;
      toast({ title: 'Password reset sent', description: `Reset link sent to ${adminName || targetEmail}.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed to send reset link', description: err?.message || 'Could not send reset email.' });
    } finally {
      setResettingAdminId(null);
    }
  };

  // ─── Table missing banner ───────────────────────────────────────────────────
  if (tableMissing) {
    return (
      <div className="space-y-6 max-w-3xl">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Settings</h1>
          <p className="text-muted-foreground text-sm mt-1">Platform-wide configuration.</p>
        </div>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Database Setup Required</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>The <code className="bg-muted px-1 rounded text-xs font-mono">platform_settings</code> table doesn't exist in your Supabase database.</p>
            <p className="font-semibold">Run this migration in Supabase → SQL Editor:</p>
            <div className="bg-muted rounded-lg p-3 text-xs font-mono overflow-x-auto whitespace-pre">
              {`-- Copy the file: supabase/migrations/20260605000000_create_platform_settings.sql
-- Or run the key part:

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id UUID PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001'::uuid,
  marketplace_commission_pct NUMERIC(5,2) NOT NULL DEFAULT 20,
  linkinbio_commission_pct   NUMERIC(5,2) NOT NULL DEFAULT 10,
  hub_commission_pct         NUMERIC(5,2) NOT NULL DEFAULT 5,
  platform_name TEXT NOT NULL DEFAULT 'Xplorwing',
  support_email TEXT NOT NULL DEFAULT 'support@xplorwing.com',
  support_phone TEXT NOT NULL DEFAULT '+91 9422799420',
  kyc_sla_hours INTEGER NOT NULL DEFAULT 2,
  max_kyc_attempts INTEGER NOT NULL DEFAULT 5,
  referral_commission_pct NUMERIC(5,2) NOT NULL DEFAULT 5,
  referral_expiry_days INTEGER NOT NULL DEFAULT 30,
  razorpay_enabled BOOLEAN NOT NULL DEFAULT true,
  minimum_payout_amount NUMERIC(10,2) NOT NULL DEFAULT 500,
  require_email_verification BOOLEAN NOT NULL DEFAULT false,
  session_timeout_hours INTEGER NOT NULL DEFAULT 24,
  email_notifications_enabled BOOLEAN NOT NULL DEFAULT true,
  whatsapp_notifications_enabled BOOLEAN NOT NULL DEFAULT true,
  blog_auto_publish BOOLEAN NOT NULL DEFAULT false,
  blog_moderation_enabled BOOLEAN NOT NULL DEFAULT true,
  same_day_restrictions_enabled BOOLEAN NOT NULL DEFAULT false,
  min_advance_hours INTEGER NOT NULL DEFAULT 4,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

INSERT INTO public.platform_settings (id)
VALUES ('00000000-0000-0000-0000-000000000001'::uuid)
ON CONFLICT (id) DO NOTHING;`}
            </div>
            <Button onClick={loadSettings} variant="outline" className="mt-2">
              <RefreshCw className="h-4 w-4 mr-2" />Retry after running migration
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  // ─── Generic load error ─────────────────────────────────────────────────────
  if (loadError) {
    return (
      <div className="space-y-6 max-w-3xl">
        <h1 className="text-2xl font-black tracking-tight">Settings</h1>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Failed to load settings</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{loadError}</p>
            <Button onClick={loadSettings} variant="outline" size="sm">
              <RefreshCw className="h-4 w-4 mr-2" />Retry
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  // ─── Main settings UI ───────────────────────────────────────────────────────
  return (
    <div className="space-y-8 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Settings</h1>
          <p className="text-muted-foreground text-sm mt-1">Configure platform-wide settings and manage the admin team.</p>
        </div>
        <Button variant="outline" size="sm" onClick={loadSettings} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />Refresh
        </Button>
      </div>

      {/* ── 1. Commission Rates ──────────────────────────────────────────── */}
      <SettingSection icon={DollarSign} title="Commission Rates"
        description="Applied to all new bookings on the respective channels." loading={loading}>
        <div className="grid grid-cols-3 gap-4">
          <Field label="Marketplace (%)" hint="Default 20%">
            <Input type="number" min={0} max={100} value={settings.marketplace_commission_pct}
              onChange={(e) => set('marketplace_commission_pct', Number(e.target.value))} />
          </Field>
          <Field label="Link-in-Bio (%)" hint="Default 10%">
            <Input type="number" min={0} max={100} value={settings.linkinbio_commission_pct}
              onChange={(e) => set('linkinbio_commission_pct', Number(e.target.value))} />
          </Field>
          <Field label="Hub Booking (%)" hint="Default 5%">
            <Input type="number" min={0} max={100} value={settings.hub_commission_pct}
              onChange={(e) => set('hub_commission_pct', Number(e.target.value))} />
          </Field>
        </div>
        <Button disabled={saving.commission} className="bg-[#005445] text-white hover:bg-[#005445]/90"
          onClick={() => save('commission', {
            marketplace_commission_pct: settings.marketplace_commission_pct,
            linkinbio_commission_pct: settings.linkinbio_commission_pct,
            hub_commission_pct: settings.hub_commission_pct,
          }, 'Commission rates saved')}>
          {saving.commission ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Save Commission Rates
        </Button>
      </SettingSection>

      {/* ── 2. Platform Config ───────────────────────────────────────────── */}
      <SettingSection icon={Settings2} title="Platform Configuration"
        description="General platform identity and support contact details." loading={loading}>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Platform Name">
            <Input value={settings.platform_name} onChange={(e) => set('platform_name', e.target.value)} />
          </Field>
          <Field label="Support Email">
            <Input type="email" value={settings.support_email} onChange={(e) => set('support_email', e.target.value)} />
          </Field>
          <Field label="Support Phone">
            <Input value={settings.support_phone} onChange={(e) => set('support_phone', e.target.value)} />
          </Field>
          <Field label="Support WhatsApp">
            <Input value={settings.support_whatsapp} onChange={(e) => set('support_whatsapp', e.target.value)} placeholder="+91 9000000000" />
          </Field>
        </div>
        <Button disabled={saving.platform} className="bg-[#005445] text-white hover:bg-[#005445]/90"
          onClick={() => save('platform', {
            platform_name: settings.platform_name,
            support_email: settings.support_email,
            support_phone: settings.support_phone,
            support_whatsapp: settings.support_whatsapp,
          }, 'Platform configuration saved')}>
          {saving.platform ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Save Platform Config
        </Button>
      </SettingSection>

      {/* ── 2b. Floating WhatsApp Button Messages ────────────────────────── */}
      <WhatsAppMessagesSection />

      {/* ── 3. KYC & Verification ────────────────────────────────────────── */}
      <SettingSection icon={Shield} title="KYC & Verification"
        description="Control identity verification requirements and SLA targets." loading={loading}>
        <div className="grid grid-cols-2 gap-4">
          <Field label="KYC Review SLA (hours)" hint="Target hours for admin review">
            <Input type="number" min={1} value={settings.kyc_sla_hours}
              onChange={(e) => set('kyc_sla_hours', Number(e.target.value))} />
          </Field>
          <Field label="Max KYC Attempts" hint="Before permanent rejection">
            <Input type="number" min={1} value={settings.max_kyc_attempts}
              onChange={(e) => set('max_kyc_attempts', Number(e.target.value))} />
          </Field>
        </div>
        <div className="flex items-center justify-between p-3 rounded-xl border border-border">
          <div>
            <p className="text-sm font-medium">Require Email Verification</p>
            <p className="text-xs text-muted-foreground">Users must verify email before signing in</p>
          </div>
          <Switch checked={settings.require_email_verification}
            onCheckedChange={(v) => set('require_email_verification', v)} />
        </div>
        <Button disabled={saving.kyc} className="bg-[#005445] text-white hover:bg-[#005445]/90"
          onClick={() => save('kyc', {
            kyc_sla_hours: settings.kyc_sla_hours,
            max_kyc_attempts: settings.max_kyc_attempts,
            require_email_verification: settings.require_email_verification,
          }, 'KYC settings saved')}>
          {saving.kyc ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Save KYC Settings
        </Button>
      </SettingSection>

      {/* ── 3.5. Listing Approval Rules ───────────────────────────────────── */}
      <SettingSection icon={Shield} title="Listing Approval Rules"
        description="Configure rules for new listings and host updates.">
        <div className="space-y-4">
          <div className="flex items-center justify-between p-3 rounded-xl border border-border">
            <div>
              <p className="text-sm font-medium">New Listings Require Approval</p>
              <p className="text-xs text-muted-foreground">Always require admin approval before new listings go live</p>
            </div>
            <Switch checked={true} disabled />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl border border-border">
            <div>
              <p className="text-sm font-medium">Review Major Updates</p>
              <p className="text-xs text-muted-foreground">Require approval when host changes location, property details, room types, or amenities</p>
            </div>
            <Switch 
              checked={reviewMajorChanges}
              onCheckedChange={(v) => {
                setReviewMajorChanges(v);
                localStorage.setItem('review_major_changes', String(v));
                toast({ title: 'Approval rule updated', description: `Major changes will ${v ? 'now' : 'no longer'} require admin approval.` });
              }}
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl border border-border">
            <div>
              <p className="text-sm font-medium">Review Minor Updates</p>
              <p className="text-xs text-muted-foreground">Require approval when host changes pricing, availability status, or gallery photos</p>
            </div>
            <Switch 
              checked={reviewMinorChanges}
              onCheckedChange={(v) => {
                setReviewMinorChanges(v);
                localStorage.setItem('review_minor_changes', String(v));
                toast({ title: 'Approval rule updated', description: `Minor changes will ${v ? 'now' : 'no longer'} require admin approval.` });
              }}
            />
          </div>
        </div>
      </SettingSection>

      {/* ── 4. Payment & Payouts ─────────────────────────────────────────── */}
      <SettingSection icon={CreditCard} title="Payment & Payouts"
        description="Configure payment gateways and payout thresholds." loading={loading}>
        <div className="flex items-center justify-between p-3 rounded-xl border border-border">
          <div>
            <p className="text-sm font-medium">Razorpay Payments</p>
            <p className="text-xs text-muted-foreground">Enable Razorpay as the payment gateway</p>
          </div>
          <Switch checked={settings.razorpay_enabled}
            onCheckedChange={(v) => set('razorpay_enabled', v)} />
        </div>
        <Field label="Minimum Payout Amount (₹)" hint="Hosts must reach this threshold before payouts">
          <Input type="number" min={0} value={settings.minimum_payout_amount}
            onChange={(e) => set('minimum_payout_amount', Number(e.target.value))} />
        </Field>
        <Button disabled={saving.payment} className="bg-[#005445] text-white hover:bg-[#005445]/90"
          onClick={() => save('payment', {
            razorpay_enabled: settings.razorpay_enabled,
            minimum_payout_amount: settings.minimum_payout_amount,
          }, 'Payment settings saved')}>
          {saving.payment ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Save Payment Settings
        </Button>
      </SettingSection>

      {/* ── 4.5. Cab Booking Settings ────────────────────────────────────── */}
      <SettingSection icon={Settings2} title="Cab Bookings"
        description="Configure rules for cab bookings." loading={loading}>
        <div className="flex items-center justify-between p-3 rounded-xl border border-border">
          <div>
            <p className="text-sm font-medium">Same-Day Booking Restrictions</p>
            <p className="text-xs text-muted-foreground">Disable today&apos;s date and enforce minimum advance hours before pickup</p>
          </div>
          <Switch checked={settings.same_day_restrictions_enabled}
            onCheckedChange={(v) => set('same_day_restrictions_enabled', v)} />
        </div>
        
        {settings.same_day_restrictions_enabled && (
          <Field label="Minimum Advance Hours" hint="Minimum hours required before pickup time">
            <Input type="number" min={1} max={72} value={settings.min_advance_hours}
              onChange={(e) => set('min_advance_hours', Number(e.target.value))} />
          </Field>
        )}

        <Field label="Outstation Booking Fee (%)" hint="Percentage of fare collected upfront as booking fee for outstation cabs">
          <Input type="number" min={1} max={100} step="0.5" value={settings.outstation_booking_fee_pct}
            onChange={(e) => set('outstation_booking_fee_pct', Number(e.target.value))} />
        </Field>
        
        <Button disabled={saving.cab_bookings} className="bg-[#005445] text-white hover:bg-[#005445]/90"
          onClick={() => save('cab_bookings', {
            same_day_restrictions_enabled: settings.same_day_restrictions_enabled,
            min_advance_hours: settings.min_advance_hours,
            outstation_booking_fee_pct: settings.outstation_booking_fee_pct,
          }, 'Cab booking settings saved')}>
          {saving.cab_bookings ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Save Cab Booking Settings
        </Button>
      </SettingSection>

      {/* ── 5. Referral Settings ─────────────────────────────────────────── */}
      <SettingSection icon={QrCode} title="Referral & Hub Partners"
        description="Configure referral commission rates and link expiry." loading={loading}>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Referral Commission (%)" hint="Commission paid to hub partners">
            <Input type="number" min={0} max={100} value={settings.referral_commission_pct}
              onChange={(e) => set('referral_commission_pct', Number(e.target.value))} />
          </Field>
          <Field label="Referral Link Expiry (days)" hint="Days before referral code expires">
            <Input type="number" min={1} value={settings.referral_expiry_days}
              onChange={(e) => set('referral_expiry_days', Number(e.target.value))} />
          </Field>
        </div>
        <Button disabled={saving.referral} className="bg-[#005445] text-white hover:bg-[#005445]/90"
          onClick={() => save('referral', {
            referral_commission_pct: settings.referral_commission_pct,
            referral_expiry_days: settings.referral_expiry_days,
          }, 'Referral settings saved')}>
          {saving.referral ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Save Referral Settings
        </Button>
      </SettingSection>

      {/* ── 6. Notification Settings ─────────────────────────────────────── */}
      <SettingSection icon={Bell} title="Notifications"
        description="Control which notification channels are active." loading={loading}>
        <div className="space-y-3">
          {[
            { key: 'email_notifications_enabled' as const, label: 'Email Notifications', desc: 'Send email alerts for bookings, KYC, and payouts' },
            { key: 'whatsapp_notifications_enabled' as const, label: 'WhatsApp Notifications', desc: 'Send WhatsApp messages for booking updates' },
          ].map(({ key, label, desc }) => (
            <div key={key} className="flex items-center justify-between p-3 rounded-xl border border-border">
              <div>
                <p className="text-sm font-medium">{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
              <Switch checked={settings[key]} onCheckedChange={(v) => set(key, v)} />
            </div>
          ))}
        </div>
        <Button disabled={saving.notifications} className="bg-[#005445] text-white hover:bg-[#005445]/90"
          onClick={() => save('notifications', {
            email_notifications_enabled: settings.email_notifications_enabled,
            whatsapp_notifications_enabled: settings.whatsapp_notifications_enabled,
          }, 'Notification settings saved')}>
          {saving.notifications ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Save Notification Settings
        </Button>
      </SettingSection>

      {/* ── 7. Security Settings ─────────────────────────────────────────── */}
      <SettingSection icon={Lock} title="Session Security"
        description="Session and authentication security settings." loading={loading}>
        <Field label="Session Timeout (hours)" hint="How long before an inactive session expires">
          <Input type="number" min={1} value={settings.session_timeout_hours}
            onChange={(e) => set('session_timeout_hours', Number(e.target.value))} />
        </Field>
        
        <div className="space-y-3 pt-4 border-t border-border">
          <h4 className="text-sm font-semibold">Force 2FA Policy</h4>
          <p className="text-xs text-muted-foreground">Select which roles are required to enroll in Two-Factor Authentication.</p>
          <div className="grid grid-cols-2 gap-3 mt-2">
            {['admin', 'host', 'hub_partner'].map((role) => (
              <div key={role} className="flex items-center space-x-2 p-2 border border-border rounded-lg">
                <Switch 
                  id={`force-2fa-${role}`}
                  checked={settings.force_2fa_roles.includes(role)}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      set('force_2fa_roles', [...settings.force_2fa_roles, role]);
                    } else {
                      set('force_2fa_roles', settings.force_2fa_roles.filter(r => r !== role));
                    }
                  }} 
                />
                <Label htmlFor={`force-2fa-${role}`} className="capitalize">{role.replace('_', ' ')}</Label>
              </div>
            ))}
          </div>
        </div>

        <Button disabled={saving.security} className="bg-[#005445] text-white hover:bg-[#005445]/90"
          onClick={() => save('security', { 
            session_timeout_hours: settings.session_timeout_hours,
            force_2fa_roles: settings.force_2fa_roles
          }, 'Security settings saved')}>
          {saving.security ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Save Security Settings
        </Button>
      </SettingSection>

      {/* ── Change Admin Account Password ──────────────────────────────── */}
      {user && (
        <SettingSection
          icon={KeyRound}
          title="Change Admin Password"
          description={`Update the password for your signed-in admin account (${user.email ?? 'admin'}).`}
        >
          <form onSubmit={handleChangeAdminPassword} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Current Password</Label>
                <div className="relative">
                  <Input
                    type={showCurrentPw ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="pr-9"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">New Password</Label>
                <div className="relative">
                  <Input
                    type={showNewPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 12 characters"
                    className="pr-9"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Confirm New Password</Label>
                <Input
                  type={showNewPw ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  autoComplete="new-password"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-[11px]">
              {[
                { ok: passwordChecks.length, label: '12+ chars' },
                { ok: passwordChecks.upper, label: 'Uppercase (A-Z)' },
                { ok: passwordChecks.lower, label: 'Lowercase (a-z)' },
                { ok: passwordChecks.number, label: 'Number (0-9)' },
                { ok: passwordChecks.special, label: 'Special char' },
              ].map((c) => (
                <span
                  key={c.label}
                  className={`px-2 py-0.5 rounded-full border ${
                    c.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-muted/40 border-border text-muted-foreground'
                  }`}
                >
                  {c.ok ? '✓ ' : ''}
                  {c.label}
                </span>
              ))}
            </div>

            <Button
              type="submit"
              disabled={changingPassword || !currentPassword || !isStrongPassword || newPassword !== confirmPassword}
              className="bg-[#005445] text-white hover:bg-[#005445]/90"
            >
              {changingPassword ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <KeyRound className="h-4 w-4 mr-2" />}
              Update Admin Password
            </Button>
          </form>
        </SettingSection>
      )}

      {/* ── Two-Factor Authentication ────────────────────────────────────── */}
      {user && <SecurityCard userId={user.id} mode="email" userEmail={user.email} />}

      {/* ── 8. Blog Settings ─────────────────────────────────────────────── */}
      <SettingSection icon={FileText} title="Blog Settings"
        description="Control blog publishing and moderation behavior." loading={loading}>
        <div className="space-y-3">
          {[
            { key: 'blog_auto_publish' as const, label: 'Auto-publish New Posts', desc: 'New blog posts go live immediately without admin review' },
            { key: 'blog_moderation_enabled' as const, label: 'Content Moderation', desc: 'Require admin approval before publishing' },
          ].map(({ key, label, desc }) => (
            <div key={key} className="flex items-center justify-between p-3 rounded-xl border border-border">
              <div>
                <p className="text-sm font-medium">{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
              <Switch checked={settings[key]} onCheckedChange={(v) => set(key, v)} />
            </div>
          ))}
        </div>
        <Button disabled={saving.blog} className="bg-[#005445] text-white hover:bg-[#005445]/90"
          onClick={() => save('blog', {
            blog_auto_publish: settings.blog_auto_publish,
            blog_moderation_enabled: settings.blog_moderation_enabled,
          }, 'Blog settings saved')}>
          {saving.blog ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Save Blog Settings
        </Button>
      </SettingSection>

      {/* ── 9. Admin Team ────────────────────────────────────────────────── */}
      <SettingSection icon={Shield} title="Admin Team"
        description="Users with full admin access to this dashboard.">
        <div className="flex gap-3">
          <Input
            placeholder="Phone number to grant admin access…"
            value={newAdminPhone}
            onChange={(e) => setNewAdminPhone(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddAdmin()}
          />
          <Button onClick={handleAddAdmin} disabled={addingAdmin || !newAdminPhone.trim()}
            className="bg-[#005445] text-white hover:bg-[#005445]/90 shrink-0">
            <UserPlus className="h-4 w-4 mr-2" />
            {addingAdmin ? 'Adding…' : 'Add Admin'}
          </Button>
        </div>
        <Separator />
        {aLoading ? (
          <div className="space-y-2">{[1,2,3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Admin</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(admins ?? []).length === 0 && (
                <TableRow><TableCell colSpan={3} className="text-center py-6 text-muted-foreground text-sm">No admins found.</TableCell></TableRow>
              )}
              {(admins ?? []).map((a: any) => (
                <TableRow key={a.user_id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-[#005445] text-[#D4E034] flex items-center justify-center font-black text-xs shrink-0">
                        {a.full_name?.[0]?.toUpperCase() ?? 'A'}
                      </div>
                      <div>
                        <p className="text-sm font-semibold">{a.full_name ?? '—'}</p>
                        <Badge className="text-[9px] bg-[#D4E034]/20 text-[#005445] border-0">Admin</Badge>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{a.phone ?? '—'}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-[#005445] hover:bg-[#005445]/10"
                        disabled={resettingAdminId === a.user_id}
                        onClick={() => handleSendAdminPasswordReset(a.user_id, a.full_name)}
                        title="Send password reset email"
                      >
                        {resettingAdminId === a.user_id ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            <Mail className="h-3.5 w-3.5 mr-1" /> Reset PW
                          </>
                        )}
                      </Button>
                      <Button size="icon" variant="ghost"
                        className="h-7 w-7 text-red-600 hover:bg-red-50"
                        disabled={removingId === a.user_id}
                        onClick={() => handleRemoveAdmin(a.user_id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SettingSection>

      {/* District Management */}
      <SettingSection icon={Tag} title="Hub Partner Districts" description="Manage district options for Hub Partner assignments.">
        <div className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="Add new district (e.g., Hyderabad)"
              id="new-district-input"
              className="max-w-xs"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const val = e.currentTarget.value.trim();
                  if (val && !settings.districts.includes(val)) {
                    set('districts', [...settings.districts, val]);
                    e.currentTarget.value = '';
                  }
                }
              }}
            />
            <Button
              variant="secondary"
              onClick={() => {
                const input = document.getElementById('new-district-input') as HTMLInputElement;
                const val = input?.value.trim();
                if (val && !settings.districts.includes(val)) {
                  set('districts', [...settings.districts, val]);
                  if (input) input.value = '';
                }
              }}
            >
              Add
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {settings.districts.map((d) => (
              <Badge key={d} variant="outline" className="px-3 py-1 bg-white flex items-center gap-2">
                {d}
                <button
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() => set('districts', settings.districts.filter(x => x !== d))}
                >
                  &times;
                </button>
              </Badge>
            ))}
            {settings.districts.length === 0 && <span className="text-sm text-muted-foreground">No districts configured</span>}
          </div>
          <Button
            disabled={saving.districts}
            onClick={() => save('districts', { districts: settings.districts }, 'Districts updated.')}
          >
            {saving.districts ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Save Districts
          </Button>
        </div>
      </SettingSection>
    </div>
  );
}
