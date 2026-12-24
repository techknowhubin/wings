import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  useHubPartners, useCreateHubPartner, useUpdateHubPartner, useToggleHubStatus,
  useReferralTransactions, useHubAnalytics, useDeleteHubPartner,
  useReferralCommissionRules, useUpdateReferralCommissionRule,
  useAllReferralTransactions, usePartnerRegistrations, usePartnerPayoutBatches,
  useReferralFraudFlags, useResolveFraudFlag,
  useApproveReferralCommissions, useCreatePartnerPayout, useReverseReferralCommission,
  useRenewPartnerCode,
} from '@/hooks/useAdmin';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import {
  Building2, Plus, Search, QrCode, Download, Copy, Pencil,
  ToggleLeft, ToggleRight, TrendingUp, Users, IndianRupee, BarChart3,
  Eye, ExternalLink, Trash2, Printer, RefreshCw, ShieldAlert,
  CheckCircle2, XCircle, Wallet, Sparkles, Clock, RotateCcw, MapPin, Save,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { format, differenceInDays } from 'date-fns';
import { generatePartnerCode, buildReferralLink, PARTNER_TYPE_MAP } from '@/lib/referral';
import { QRPosterModal } from '@/components/admin/QRPosterModal';
import { PartnerOnboardingModal, PartnerFormState } from '@/components/admin/PartnerOnboardingModal';
import { ReferralDemoTab } from '@/components/admin/ReferralDemoTab';
import {
  REFERRAL_DEMO_UPDATED_EVENT,
  type ReferralDemoState,
  isPartnerMarkedDemo,
  loadDemoPartnerIds,
  loadReferralDemoState,
  saveDemoPartnerIds,
} from '@/lib/referralDemoData';

const HUB_TYPE_COLORS: Record<string, string> = {
  food_court:      'bg-orange-100 text-orange-700 border-orange-200',
  restaurant:      'bg-amber-100 text-amber-700 border-amber-200',
  public_spot:     'bg-teal-100 text-teal-700 border-teal-200',
  cowork_space:    'bg-cyan-100 text-cyan-700 border-cyan-200',
  content_creator: 'bg-pink-100 text-pink-700 border-pink-200',
  franchise:       'bg-purple-100 text-purple-700 border-purple-200',
  hub:             'bg-blue-100 text-blue-700 border-blue-200',
  collaborator:    'bg-blue-100 text-blue-700 border-blue-200',
};

function getTypeLabel(type: string) {
  if (type === 'collaborator') return 'Hub Partner';
  return PARTNER_TYPE_MAP[type]?.label ?? type;
}

function downloadQR(canvasId: string, filename: string) {
  const canvas = document.getElementById(canvasId) as HTMLCanvasElement | null;
  if (!canvas) return;
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.png`;
  a.click();
}

// ─── Analytics Cards ──────────────────────────────────────────────────────────
function AnalyticsCards() {
  const { data: analytics, isLoading } = useHubAnalytics();

  const regConv = analytics?.totalRegistrations
    ? Math.round((analytics.convertedRegistrations / analytics.totalRegistrations) * 100)
    : 0;

  const cards = [
    {
      label: 'Referral Partners',
      value: analytics?.totalPartners ?? 0,
      sub: `${analytics?.offlinePartners ?? 0} offline • ${analytics?.onlinePartners ?? 0} creators`,
      icon: Users,
      color: 'text-blue-600 bg-blue-50',
    },
    {
      label: 'Scans & Signups (Admin)',
      value: `${analytics?.totalScans ?? 0} / ${analytics?.totalRegistrations ?? 0}`,
      sub: `${analytics?.convertedRegistrations ?? 0} booked (${regConv}% conv.)`,
      icon: BarChart3,
      color: 'text-purple-600 bg-purple-50',
    },
    {
      label: 'Referral Revenue',
      value: `₹${Number(analytics?.totalReferralRevenue ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`,
      sub: `${analytics?.totalReferralBookings ?? 0} completed bookings`,
      icon: TrendingUp,
      color: 'text-green-600 bg-green-50',
    },
    {
      label: 'Commissions',
      value: `₹${Number(analytics?.totalCommissionEarned ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`,
      sub: `₹${Number(analytics?.pendingCommission ?? 0).toFixed(0)} pend • ₹${Number(analytics?.paidCommission ?? 0).toFixed(0)} paid`,
      icon: IndianRupee,
      color: 'text-orange-600 bg-orange-50',
    },
  ];

  if (isLoading) {
    return <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{cards.map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>;
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c) => (
        <Card key={c.label} className="rounded-2xl border-0 shadow-sm">
          <CardContent className="p-5 flex items-center gap-4">
            <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${c.color}`}>
              <c.icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground font-medium truncate">{c.label}</p>
              <p className="text-xl font-bold text-foreground truncate">{c.value}</p>
              <p className="text-[10px] text-muted-foreground truncate">{c.sub}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ─── QR Viewer Sheet ──────────────────────────────────────────────────────────
function QRSheet({
  hub,
  open,
  onClose,
  onOpenPoster,
  isDemo = false,
  demoState,
}: {
  hub: any;
  open: boolean;
  onClose: () => void;
  onOpenPoster: (h: any) => void;
  isDemo?: boolean;
  demoState?: ReferralDemoState;
}) {
  const canvasId = `qr-canvas-${hub?.id}`;
  const refId = hub?.referral_id || hub?.qr_tracking_id || '';
  const referralLink = (hub?.referral_link && hub.referral_link.includes('=') && hub.referral_link.split('=')[1])
    ? hub.referral_link
    : buildReferralLink(refId);

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>QR Code — {hub?.business_name}</SheetTitle>
        </SheetHeader>
        {hub && (
          <div className="mt-6 space-y-6">
            <div className="flex flex-col items-center gap-4 p-6 bg-white rounded-2xl border">
              {refId ? (
                <QRCodeCanvas
                  id={canvasId}
                  value={referralLink}
                  size={220}
                  bgColor="#ffffff"
                  fgColor="#005445"
                  level="H"
                  includeMargin
                />
              ) : (
                <div className="w-[220px] h-[220px] flex items-center justify-center bg-muted rounded-xl text-xs text-muted-foreground text-center p-4">
                  No referral ID found.
                </div>
              )}
              <div className="text-center">
                <p className="text-sm font-bold text-foreground">{hub.business_name}</p>
                <p className="text-xs text-muted-foreground font-mono mt-1">{refId || '—'}</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Referral Link (30-Day Cookie)</Label>
              <div className="flex items-center gap-2">
                <Input value={referralLink} readOnly className="text-xs font-mono" />
                <Button
                  size="icon"
                  variant="outline"
                  onClick={() => { navigator.clipboard.writeText(referralLink); toast.success('Referral link copied!'); }}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[
                { label: 'Scans', value: isDemo && demoState ? demoState.scans : (hub.qr_scans ?? 0) },
                { label: 'Bookings', value: isDemo && demoState ? demoState.bookings : (hub.total_referrals ?? 0) },
                { label: 'Revenue', value: `₹${Number(isDemo && demoState ? demoState.revenue : (hub.total_revenue ?? 0)).toLocaleString('en-IN')}` },
                { label: 'Commission', value: `₹${Number(isDemo && demoState ? (demoState.paidCommission + demoState.pendingCommission) : (hub.total_commission ?? 0)).toLocaleString('en-IN')}` },
              ].map((s) => (
                <div key={s.label} className="p-2 rounded-xl bg-muted/40 text-center">
                  <p className="text-base font-bold">{s.value}</p>
                  <p className="text-[9px] text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Button
                className="flex-1 bg-[#005445] text-white hover:bg-[#005445]/90"
                onClick={() => { downloadQR(canvasId, `QR-${hub.referral_id}`); toast.success('QR downloaded!'); }}
              >
                <Download className="h-4 w-4 mr-1.5" /> PNG
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => { onClose(); onOpenPoster(hub); }}
              >
                <Printer className="h-4 w-4 mr-1.5" /> Printable Poster
              </Button>
            </div>

            <button
              onClick={() => {
                const dashboardUrl = `${window.location.origin}/partner/${hub.id}`;
                navigator.clipboard.writeText(dashboardUrl);
                toast.success('Partner dashboard link copied!');
              }}
              className="w-full py-2 border border-dashed border-muted-foreground/30 rounded-xl text-xs text-muted-foreground hover:border-[#005445] hover:text-[#005445] transition flex items-center justify-center gap-1.5"
            >
              <Copy className="h-3.5 w-3.5" /> Copy partner dashboard link
            </button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

// ─── Referral History Sheet ───────────────────────────────────────────────────
function ReferralHistorySheet({
  hub,
  open,
  onClose,
  isDemo = false,
  demoState,
}: {
  hub: any;
  open: boolean;
  onClose: () => void;
  isDemo?: boolean;
  demoState?: ReferralDemoState;
}) {
  const { data: transactions, isLoading } = useReferralTransactions(isDemo ? undefined : hub?.id);

  const APPROVAL_STYLE: Record<string, string> = {
    pending:  'bg-amber-100 text-amber-700',
    approved: 'bg-blue-100 text-blue-700',
    paid:     'bg-green-100 text-green-700',
    reversed: 'bg-red-100 text-red-700',
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Referral History — {hub?.business_name}</SheetTitle>
        </SheetHeader>
        <div className="mt-6 space-y-3">
          {isDemo && demoState ? (
            demoState.transactions.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">No demo bookings yet.</div>
            ) : (
              demoState.transactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between p-4 rounded-xl border bg-card">
                  <div>
                    <p className="text-sm font-semibold">
                      {tx.category} — {tx.customerLabel}
                    </p>
                    <p className="text-xs text-muted-foreground">{tx.routeOrPackage} • {tx.dateLabel}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold">₹{tx.bookingAmount.toLocaleString('en-IN')}</p>
                    <p className="text-xs text-green-600 font-medium">+₹{tx.commissionEarned.toLocaleString('en-IN')}</p>
                  </div>
                  <Badge variant="outline" className={`text-[10px] ml-3 capitalize ${APPROVAL_STYLE[tx.status] ?? ''}`}>
                    {tx.status}
                  </Badge>
                </div>
              ))
            )
          ) : isLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)
          ) : (transactions ?? []).length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">No referral bookings yet.</div>
          ) : (
            (transactions ?? []).map((tx: any) => (
              <div key={tx.id} className="flex items-center justify-between p-4 rounded-xl border bg-card">
                <div>
                  <p className="text-sm font-semibold capitalize">
                    {tx.bookings?.listing_type ?? tx.booking_source ?? 'Booking'}
                    {tx.fraud_flag && (
                      <Badge variant="destructive" className="ml-2 text-[9px]">Flagged</Badge>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">{format(new Date(tx.created_at), 'dd MMM yyyy, hh:mm a')}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold">₹{Number(tx.booking_amount).toFixed(0)}</p>
                  <p className="text-xs text-green-600 font-medium">+₹{Number(tx.commission_amount).toFixed(0)} ({tx.commission_percentage}%)</p>
                </div>
                <Badge variant="outline" className={`text-[10px] ml-3 capitalize ${APPROVAL_STYLE[tx.approval_status || 'pending'] ?? ''}`}>
                  {tx.approval_status || tx.payment_status}
                </Badge>
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function AdminReferrals() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [mainSection, setMainSection] = useState<'partners' | 'funnel' | 'payouts' | 'rules' | 'fraud'>('partners');
  const [partnerFilter, setPartnerFilter] = useState<'offline' | 'online' | 'draft'>('offline');
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [qrHub, setQrHub] = useState<any>(null);
  const [posterHub, setPosterHub] = useState<any>(null);
  const [historyHub, setHistoryHub] = useState<any>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const [editHub, setEditHub] = useState<any>(null);

  // Commission rules draft state
  const [ruleDrafts, setRuleDrafts] = useState<Record<string, any>>({});
  const [savingRuleKey, setSavingRuleKey] = useState<string | null>(null);

  const getRuleVal = (r: any, field: string) =>
    ruleDrafts[r.partner_type]?.[field] !== undefined ? ruleDrafts[r.partner_type][field] : r[field];

  const setRuleField = (partnerType: string, field: string, value: any) => {
    setRuleDrafts((prev) => ({
      ...prev,
      [partnerType]: { ...(prev[partnerType] ?? {}), [field]: value },
    }));
  };

  const isRuleDirty = (r: any) => {
    const d = ruleDrafts[r.partner_type];
    return !!d && Object.keys(d).length > 0;
  };

  const handleSaveRule = async (r: any) => {
    const draft = ruleDrafts[r.partner_type];
    if (!draft) return;
    setSavingRuleKey(r.partner_type);
    try {
      await updateRuleMut.mutateAsync({
        partner_type: r.partner_type,
        code_prefix: String(getRuleVal(r, 'code_prefix') ?? r.code_prefix).trim().toUpperCase(),
        default_commission_rate: parseFloat(String(getRuleVal(r, 'default_commission_rate') ?? r.default_commission_rate)) || 0,
        attribution_window_days: Math.max(1, parseInt(String(getRuleVal(r, 'attribution_window_days') ?? r.attribution_window_days), 10) || 30),
        show_registrations_to_partner: Boolean(getRuleVal(r, 'show_registrations_to_partner')),
        is_active: getRuleVal(r, 'is_active') !== false,
      });
      setRuleDrafts((prev) => {
        const next = { ...prev };
        delete next[r.partner_type];
        return next;
      });
      toast.success(`Saved rules for ${r.display_name}`);
    } catch (err: any) {
      toast.error(err.message ?? 'Failed to save rule');
    } finally {
      setSavingRuleKey(null);
    }
  };

  const handleSaveAllRules = async () => {
    const dirtyRules = rules.filter((r: any) => isRuleDirty(r));
    if (dirtyRules.length === 0) return;
    setSavingRuleKey('ALL');
    try {
      await Promise.all(dirtyRules.map((r: any) => handleSaveRule(r)));
      toast.success('All commission rules saved!');
    } finally {
      setSavingRuleKey(null);
    }
  };

  // Payout modal state
  const [payoutModal, setPayoutModal] = useState<{ partnerId: string; partnerName: string; upiId?: string; txIds: string[]; total: number } | null>(null);
  const [payoutMethod, setPayoutMethod] = useState('upi');
  const [payoutRef, setPayoutRef] = useState('');
  const [demoPartnerIds, setDemoPartnerIds] = useState<string[]>(() => loadDemoPartnerIds());
  const [demoState, setDemoState] = useState<ReferralDemoState>(() => loadReferralDemoState());

  useEffect(() => {
    const syncDemo = () => setDemoState(loadReferralDemoState());
    window.addEventListener(REFERRAL_DEMO_UPDATED_EVENT, syncDemo);
    return () => window.removeEventListener(REFERRAL_DEMO_UPDATED_EVENT, syncDemo);
  }, []);

  const togglePartnerDemoBadge = (id: string) => {
    setDemoPartnerIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveDemoPartnerIds(next);
      return next;
    });
  };

  const { data: hubs, isLoading } = useHubPartners(search);
  const { data: analytics } = useHubAnalytics();
  const { data: rules = [] } = useReferralCommissionRules();
  const { data: allTx = [], isLoading: txLoading } = useAllReferralTransactions();
  const { data: registrations = [], isLoading: regLoading } = usePartnerRegistrations();
  const { data: payoutBatches = [] } = usePartnerPayoutBatches();
  const { data: fraudFlags = [], isLoading: fraudLoading } = useReferralFraudFlags();

  const createMut = useCreateHubPartner();
  const updateMut = useUpdateHubPartner();
  const toggleMut = useToggleHubStatus();
  const deleteMut = useDeleteHubPartner();
  const renewMut  = useRenewPartnerCode();
  const updateRuleMut = useUpdateReferralCommissionRule();
  const approveCommMut = useApproveReferralCommissions();
  const createPayoutMut = useCreatePartnerPayout();
  const reverseCommMut = useReverseReferralCommission();
  const resolveFraudMut = useResolveFraudFlag();

  const handleDelete = async () => {
    if (!deleteConfirmId) return;
    try {
      await deleteMut.mutateAsync(deleteConfirmId);
      toast.success('Referral partner deleted.');
      setDeleteConfirmId(null);
    } catch (err: any) {
      toast.error(err.message ?? 'Failed to delete.');
    }
  };

  const openEdit = (h: any) => {
    setEditHub(h);
  };

  const handleUpdateSubmit = async (f: PartnerFormState, saveAsDraft = false) => {
    if (!editHub) return;
    if (!saveAsDraft && (!f.business_name || !f.partner_name || !f.partner_phone || !f.city)) {
      toast.error('Please fill in all required fields to complete onboarding.');
      return;
    }
    if (saveAsDraft && !f.business_name.trim() && !f.partner_name.trim()) {
      toast.error('Enter at least a Business Name or Owner Name to save a draft.');
      return;
    }
    const cookieOverride = f.cookie_days_override === 'default' ? null : (parseInt(f.cookie_days_override, 10) || 30);
    const wasDraft = editHub.onboarding_status === 'draft';
    const targetPrefix = (
      rules.find((r: any) => r.partner_type === f.hub_type)?.code_prefix ||
      PARTNER_TYPE_MAP[f.hub_type]?.prefix ||
      'HUB'
    ).toUpperCase();
    const existingCode = String(editHub.referral_id || editHub.qr_tracking_id || '').trim().toUpperCase();
    const suffix = existingCode.includes('-') ? existingCode.split('-').slice(1).join('-') : '';
    const updatedCode = suffix ? `${targetPrefix}-${suffix}` : generatePartnerCode(f.hub_type);
    const codeChanged = updatedCode !== existingCode;

    try {
      await updateMut.mutateAsync({
        id: editHub.id,
        business_name: f.business_name.trim() || 'Untitled Draft',
        partner_name: f.partner_name.trim() || '',
        partner_phone: f.partner_phone.trim() || '',
        partner_email: f.partner_email || null,
        address: f.address || '',
        city: f.city || '',
        state: f.state || '',
        pincode: f.pincode || null,
        partner_type: f.hub_type,
        channel: f.channel,
        latitude: f.latitude,
        longitude: f.longitude,
        maps_url: f.maps_url || null,
        placement_type: f.channel === 'offline' ? f.placement_type : null,
        standee_count: f.channel === 'offline' ? (parseInt(f.standee_count || '1', 10) || 1) : null,
        creator_platform: f.channel === 'online' ? f.creator_platform : null,
        creator_handle: f.channel === 'online' ? f.creator_handle : null,
        is_trip_organizer: f.channel === 'online' ? Boolean(f.is_trip_organizer) : false,
        organizer_net_share_pct:
          f.channel === 'online' ? (parseFloat(f.organizer_net_share_pct) || 40) : 40,
        link_in_bio_slug:
          f.channel === 'online' && f.link_in_bio_slug.trim() ? f.link_in_bio_slug.trim() : null,
        commission_rate: parseFloat(f.commission_rate) || 2.5,
        attribution_window_days_override: cookieOverride,
        upi_id: f.upi_id || null,
        bank_account_name: f.bank_account_name || null,
        bank_account_number: f.bank_account_number || null,
        bank_ifsc: f.bank_ifsc || null,
        onboarding_status: saveAsDraft ? 'draft' : 'completed',
        ...(codeChanged ? {
          referral_id: updatedCode,
          qr_tracking_id: updatedCode,
          referral_link: buildReferralLink(updatedCode),
        } : {}),
        ...(wasDraft && !saveAsDraft ? { is_active: true } : {}),
      });
      toast.success(
        saveAsDraft
          ? 'Draft updated!'
          : wasDraft
            ? `Partner onboarding completed! Code: ${updatedCode}`
            : codeChanged
              ? `Partner updated! Code updated to ${updatedCode}`
              : 'Referral partner updated!'
      );
      setEditHub(null);
    } catch (err: any) {
      toast.error(err.message ?? 'Failed to update.');
    }
  };

  const handleCreateSubmit = async (f: PartnerFormState, saveAsDraft = false) => {
    if (!saveAsDraft && (!f.business_name || !f.partner_name || !f.partner_phone || !f.city)) {
      toast.error('Please fill in all required fields, or click "Save as Draft".');
      return;
    }
    if (saveAsDraft && !f.business_name.trim() && !f.partner_name.trim()) {
      toast.error('Enter at least a Business Name or Owner Name to save a draft.');
      return;
    }
    const referral_id = generatePartnerCode(f.hub_type);
    const referral_link = buildReferralLink(referral_id);
    const cookieOverride = f.cookie_days_override === 'default' ? null : (parseInt(f.cookie_days_override, 10) || 30);

    try {
      await createMut.mutateAsync({
        business_name: f.business_name.trim() || 'Untitled Draft',
        partner_name: f.partner_name.trim() || '',
        partner_phone: f.partner_phone.trim() || '',
        partner_email: f.partner_email || null,
        address: f.address || '',
        city: f.city || '',
        state: f.state || '',
        pincode: f.pincode || null,
        partner_type: f.hub_type,
        channel: f.channel,
        latitude: f.latitude,
        longitude: f.longitude,
        maps_url: f.maps_url || null,
        standee_count: f.channel === 'offline' ? (parseInt(f.standee_count || '1', 10) || 1) : null,
        placement_type: f.channel === 'offline' ? f.placement_type : null,
        creator_platform: f.channel === 'online' ? f.creator_platform : null,
        creator_handle: f.channel === 'online' ? f.creator_handle : null,
        is_trip_organizer: f.channel === 'online' ? Boolean(f.is_trip_organizer) : false,
        organizer_net_share_pct:
          f.channel === 'online' ? (parseFloat(f.organizer_net_share_pct) || 40) : 40,
        link_in_bio_slug:
          f.channel === 'online' && f.link_in_bio_slug.trim() ? f.link_in_bio_slug.trim() : null,
        commission_rate: parseFloat(f.commission_rate) || 2.5,
        attribution_window_days_override: cookieOverride,
        upi_id: f.upi_id || null,
        bank_account_name: f.bank_account_name || null,
        bank_account_number: f.bank_account_number || null,
        bank_ifsc: f.bank_ifsc || null,
        created_by: user?.id,
        referral_id,
        referral_link,
        qr_tracking_id: referral_id,
        total_referrals: 0,
        total_revenue: 0,
        total_commission: 0,
        onboarding_status: saveAsDraft ? 'draft' : 'completed',
        is_active: !saveAsDraft,
      });
      toast.success(
        saveAsDraft
          ? `Saved "${f.business_name || 'Untitled Draft'}" to Drafts.`
          : `Partner onboarded! Permanent Code: ${referral_id}`
      );
      setAddOpen(false);
    } catch (err: any) {
      toast.error(err.message ?? 'Failed to add referral partner.');
    }
  };

  const draftCount = (hubs ?? []).filter((h: any) => h.onboarding_status === 'draft').length;

  const filteredPartners = (hubs ?? []).filter((h: any) => {
    const isDraft = h.onboarding_status === 'draft';
    if (partnerFilter === 'draft') return isDraft;
    if (isDraft) return false;
    const isOnline = h.channel === 'online' || (h.partner_type ?? h.hub_type) === 'content_creator';
    return partnerFilter === 'online' ? isOnline : !isOnline;
  });

  const handleConfirmPayout = async () => {
    if (!payoutModal) return;
    try {
      await createPayoutMut.mutateAsync({
        partnerId: payoutModal.partnerId,
        txIds: payoutModal.txIds,
        method: payoutMethod,
        reference: payoutRef,
      });
      toast.success(`Payout of ₹${payoutModal.total.toFixed(0)} marked as Paid!`);
      setPayoutModal(null);
      setPayoutRef('');
    } catch (err: any) {
      toast.error(err.message ?? 'Payout failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Referral Partners Engine</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Offline spaces (food courts, cafes, high street, local spots) &amp; online content creators with 30-day attribution.
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)} className="bg-[#005445] text-white hover:bg-[#005445]/90">
          <Plus className="h-4 w-4 mr-2" /> Onboard Partner
        </Button>
      </div>

      {/* KPIs */}
      <AnalyticsCards />

      {/* Top-level Module Tabs */}
      <Tabs value={mainSection} onValueChange={(v: any) => setMainSection(v)}>
        <TabsList className="flex-wrap h-auto gap-1 p-1">
          <TabsTrigger value="partners">Partners &amp; Codes</TabsTrigger>
          <TabsTrigger value="funnel">Registrations &amp; Funnel</TabsTrigger>
          <TabsTrigger value="payouts">Payouts &amp; Approvals</TabsTrigger>
          <TabsTrigger value="rules">Commission Rules (2–3%)</TabsTrigger>
          <TabsTrigger value="fraud" className="gap-1.5">
            Fraud Flags
            {(analytics?.openFraudFlags ?? 0) > 0 && (
              <span className="bg-destructive text-destructive-foreground text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                {analytics?.openFraudFlags}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="demo" className="gap-1.5">
            Demo &amp; Potential
            <Badge className="bg-amber-500 text-white border-0 text-[9px] px-1.5 py-0 h-4">
              PITCH
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* ── 1. PARTNERS & CODES ───────────────────────────────────────── */}
        <TabsContent value="partners" className="space-y-4 mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search business, owner, city, or code…" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>

            <Tabs value={partnerFilter} onValueChange={(v: any) => setPartnerFilter(v)}>
              <TabsList className="h-9">
                <TabsTrigger value="offline" className="text-xs px-4">Offline</TabsTrigger>
                <TabsTrigger value="online" className="text-xs px-4">Online</TabsTrigger>
                <TabsTrigger value="draft" className="text-xs px-4 gap-1.5">
                  Drafts
                  {draftCount > 0 && (
                    <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                      {draftCount}
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Card>
            <CardContent className="p-0 overflow-x-auto">
              {isLoading ? (
                <div className="p-6 space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Space / Creator</TableHead>
                      <TableHead>Channel</TableHead>
                      <TableHead>Cookie Window</TableHead>
                      <TableHead>Comm.</TableHead>
                      <TableHead>Scans</TableHead>
                      <TableHead>Bookings</TableHead>
                      <TableHead>Revenue</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPartners.length === 0 && (
                      <TableRow><TableCell colSpan={9} className="text-center py-12 text-muted-foreground">No referral partners match this filter.</TableCell></TableRow>
                    )}
                    {filteredPartners.map((h: any) => {
                      const refId = h.referral_id || h.qr_tracking_id || '';
                      const referralLink = (h.referral_link && h.referral_link.split('=')[1]) ? h.referral_link : buildReferralLink(refId);
                      const daysLeft = h.code_expires_at ? differenceInDays(new Date(h.code_expires_at), new Date()) : null;
                      const isExpired = daysLeft !== null && daysLeft < 0;
                      const isDemo = isPartnerMarkedDemo(h, demoPartnerIds);

                      return (
                        <TableRow key={h.id} className={isDemo ? 'bg-amber-50/40 dark:bg-amber-950/10' : ''}>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <div className="h-8 w-8 rounded-lg bg-[#005445]/10 text-[#005445] flex items-center justify-center shrink-0">
                                {h.channel === 'online' ? <Sparkles className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-sm font-semibold whitespace-nowrap">{h.business_name}</p>
                                  {isDemo && (
                                    <Badge className="bg-amber-500 hover:bg-amber-500 text-white border-0 text-[9px] px-1.5 py-0 h-4 shrink-0">
                                      DEMO
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-[11px] text-muted-foreground font-mono whitespace-nowrap">{refId || '—'}</p>
                              </div>
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="space-y-0.5">
                              <Badge
                                variant="outline"
                                className={`text-[10px] whitespace-nowrap capitalize ${
                                  h.channel === 'online'
                                    ? 'bg-pink-50 text-pink-700 border-pink-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {h.channel === 'online' ? 'Online' : 'Offline'}
                              </Badge>
                              <p className="text-[11px] text-muted-foreground whitespace-nowrap">
                                {getTypeLabel(h.partner_type ?? h.hub_type)}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell>
                            {(() => {
                              const pType = h.partner_type ?? h.hub_type;
                              const ruleDays = rules.find((r: any) => r.partner_type === pType)?.attribution_window_days ?? 30;
                              const days = h.attribution_window_days_override || ruleDays;
                              return (
                                <Badge variant="outline" className="text-[10px] whitespace-nowrap bg-emerald-50 text-emerald-700 border-emerald-200">
                                  {days}d {h.attribution_window_days_override ? '(Custom)' : '(Rule)'}
                                </Badge>
                              );
                            })()}
                          </TableCell>

                          <TableCell className="text-sm font-semibold">
                            {isDemo ? demoState.commissionRate : h.commission_rate}%
                          </TableCell>
                          <TableCell className="text-sm">
                            {isDemo ? demoState.scans.toLocaleString('en-IN') : (h.qr_scans ?? 0)}
                          </TableCell>
                          <TableCell className="text-sm font-medium">
                            {isDemo ? demoState.bookings.toLocaleString('en-IN') : (h.total_referrals ?? 0)}
                          </TableCell>
                          <TableCell className="text-sm">
                            ₹{Number(isDemo ? demoState.revenue : (h.total_revenue ?? 0)).toLocaleString('en-IN')}
                          </TableCell>

                          <TableCell>
                            {h.onboarding_status === 'draft' ? (
                              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-[10px]">
                                Draft
                              </Badge>
                            ) : (
                              <Badge variant="outline" className={h.is_active ? 'bg-green-50 text-green-700 border-green-200 text-[10px]' : 'bg-gray-100 text-gray-500 text-[10px]'}>
                                {h.is_active ? 'Active' : 'Inactive'}
                              </Badge>
                            )}
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button size="icon" variant="ghost" className="h-7 w-7" title="Edit" onClick={() => openEdit(h)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7" title="Printable QR Poster" onClick={() => setPosterHub(h)}>
                                <Printer className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7" title="Copy Link" onClick={() => { navigator.clipboard.writeText(referralLink); toast.success('Copied!'); }}>
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7" title="History" onClick={() => setHistoryHub(h)}>
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-blue-600" title="Partner Dashboard" onClick={() => navigate(`/partner/${h.id}`)}>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Button>
                              {(h.channel === 'online' || (h.partner_type ?? h.hub_type) === 'content_creator') && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-[10px] font-bold text-[#005445] hover:bg-[#E5F76D]/40"
                                  title="Open Content Creator Dashboard (Link in Bio + Trip Organizer)"
                                  onClick={() => navigate(`/creator/dashboard?partnerId=${h.id}`)}
                                >
                                  Studio
                                </Button>
                              )}
                              <Button
                                size="icon" variant="ghost"
                                className={`h-7 w-7 ${h.is_active ? 'text-red-500' : 'text-green-600'}`}
                                title={h.is_active ? 'Deactivate' : 'Activate'}
                                onClick={() => toggleMut.mutate({ id: h.id, isActive: !h.is_active })}
                              >
                                {h.is_active ? <ToggleRight className="h-3.5 w-3.5" /> : <ToggleLeft className="h-3.5 w-3.5" />}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className={`h-7 px-1.5 text-[10px] font-bold ${isDemo ? 'text-amber-600' : 'text-muted-foreground'}`}
                                title={isDemo ? 'Remove custom Demo tag' : 'Mark as Demo Hub'}
                                onClick={() => togglePartnerDemoBadge(h.id)}
                              >
                                DEMO
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-red-500" title="Delete" onClick={() => setDeleteConfirmId(h.id)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── 2. REGISTRATIONS & CONVERSION FUNNEL ────────────────────────── */}
        <TabsContent value="funnel" className="space-y-4 mt-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Signup-to-Booking Funnel (Admin Only)</CardTitle>
              <p className="text-xs text-muted-foreground">
                Tracks users who registered within a partner&apos;s 30-day cookie window and whether they converted to a booking. Hidden from partner dashboards by default.
              </p>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {regLoading ? (
                <div className="p-6"><Skeleton className="h-40 w-full" /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Partner</TableHead>
                      <TableHead>Referral Code</TableHead>
                      <TableHead>User ID</TableHead>
                      <TableHead>Registered At</TableHead>
                      <TableHead>Booking Conversion</TableHead>
                      <TableHead>Reg. Reward</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {registrations.length === 0 && (
                      <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">No partner-attributed registrations recorded yet.</TableCell></TableRow>
                    )}
                    {registrations.map((r: any) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium text-sm">{r.referral_partners?.business_name ?? '—'}</TableCell>
                        <TableCell className="font-mono text-xs">{r.referral_code}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">{String(r.user_id).slice(0, 8)}…</TableCell>
                        <TableCell className="text-xs">{format(new Date(r.registered_at), 'dd MMM yyyy, hh:mm a')}</TableCell>
                        <TableCell>
                          {r.has_booked ? (
                            <Badge className="bg-green-100 text-green-700 border-green-200 text-[10px]">Converted to Booking</Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] text-muted-foreground">Signed Up Only</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {Number(r.reward_amount) > 0 ? `₹${r.reward_amount}` : 'Disabled (₹0)'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── 3. PAYOUTS & APPROVALS ────────────────────────────────────── */}
        <TabsContent value="payouts" className="space-y-4 mt-4">
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Commission Ledger &amp; Payout Approvals</CardTitle>
                <p className="text-xs text-muted-foreground">Approve pending commissions, trigger partner payouts, or reverse on refund/cancellation.</p>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {txLoading ? (
                <div className="p-6"><Skeleton className="h-40 w-full" /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Partner</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Booking</TableHead>
                      <TableHead>Commission</TableHead>
                      <TableHead>Approval</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allTx.length === 0 && (
                      <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">No referral commission transactions yet.</TableCell></TableRow>
                    )}
                    {allTx.map((tx: any) => {
                      const status = tx.approval_status || 'pending';
                      return (
                        <TableRow key={tx.id}>
                          <TableCell className="text-xs">{format(new Date(tx.created_at), 'dd MMM yyyy')}</TableCell>
                          <TableCell className="text-sm font-medium">
                            {tx.referral_partners?.business_name ?? '—'}
                            {tx.fraud_flag && <Badge variant="destructive" className="ml-2 text-[9px]">Fraud Flag</Badge>}
                          </TableCell>
                          <TableCell className="font-mono text-xs">{tx.referral_code}</TableCell>
                          <TableCell className="text-sm">₹{Number(tx.booking_amount ?? 0).toFixed(0)}</TableCell>
                          <TableCell className="text-sm font-bold text-[#005445]">
                            ₹{Number(tx.commission_amount ?? 0).toFixed(0)} <span className="text-[10px] font-normal text-muted-foreground">({tx.commission_percentage}%)</span>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="capitalize text-[10px]">{status}</Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              {status === 'pending' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs"
                                  onClick={async () => {
                                    await approveCommMut.mutateAsync([tx.id]);
                                    toast.success('Commission approved');
                                  }}
                                >
                                  Approve
                                </Button>
                              )}
                              {(status === 'pending' || status === 'approved') && (
                                <Button
                                  size="sm"
                                  className="h-7 text-xs bg-[#005445] text-white"
                                  onClick={() =>
                                    setPayoutModal({
                                      partnerId: tx.partner_id,
                                      partnerName: tx.referral_partners?.business_name ?? 'Partner',
                                      upiId: tx.referral_partners?.upi_id,
                                      txIds: [tx.id],
                                      total: Number(tx.commission_amount ?? 0),
                                    })
                                  }
                                >
                                  <Wallet className="h-3 w-3 mr-1" /> Pay
                                </Button>
                              )}
                              {status !== 'reversed' && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-xs text-red-600"
                                  title="Reverse on refund"
                                  onClick={async () => {
                                    await reverseCommMut.mutateAsync({ txId: tx.id, reason: 'Admin refund reversal' });
                                    toast.success('Commission reversed');
                                  }}
                                >
                                  <RotateCcw className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {payoutBatches.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Recent Payout Batches</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Paid At</TableHead>
                      <TableHead>Partner</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payoutBatches.map((b: any) => (
                      <TableRow key={b.id}>
                        <TableCell className="text-xs">{format(new Date(b.paid_at), 'dd MMM yyyy')}</TableCell>
                        <TableCell className="text-sm font-medium">{b.referral_partners?.business_name ?? '—'}</TableCell>
                        <TableCell className="text-xs uppercase">{b.payout_method}</TableCell>
                        <TableCell className="font-mono text-xs">{b.payout_reference || '—'}</TableCell>
                        <TableCell className="text-sm font-bold text-green-700">₹{Number(b.amount).toFixed(0)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ── 4. COMMISSION RULES ───────────────────────────────────────── */}
        <TabsContent value="rules" className="mt-4">
          <Card>
            <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Partner Type Commission, Cookie Days &amp; Visibility Rules</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Edit default commission %, customer cookie attribution days, and partner dashboard visibility, then click Save. Partner QR codes remain permanent once assigned.
                </p>
              </div>
              <Button
                size="sm"
                onClick={handleSaveAllRules}
                disabled={Object.keys(ruleDrafts).length === 0 || savingRuleKey === 'ALL'}
                className="bg-[#005445] text-white hover:bg-[#005445]/90"
              >
                <Save className="h-3.5 w-3.5 mr-1.5" />
                {savingRuleKey === 'ALL' ? 'Saving…' : 'Save All Changes'}
              </Button>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Partner Type</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>Code Prefix</TableHead>
                    <TableHead>Default Rate (%)</TableHead>
                    <TableHead>Cookie Days</TableHead>
                    <TableHead>Show Signups to Partner</TableHead>
                    <TableHead>Active</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rules.map((r: any) => (
                      <TableRow key={r.partner_type}>
                        <TableCell className="font-medium text-sm">{r.display_name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize text-[10px]">{r.channel}</Badge>
                        </TableCell>
                        <TableCell>
                          <Input
                            value={getRuleVal(r, 'code_prefix') ?? ''}
                            maxLength={5}
                            className="w-20 h-8 text-xs font-mono uppercase"
                            onChange={(e) => setRuleField(r.partner_type, 'code_prefix', e.target.value.toUpperCase())}
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="0.5"
                            min="0"
                            max="25"
                            value={getRuleVal(r, 'default_commission_rate') ?? ''}
                            className="w-20 h-8 text-xs"
                            onChange={(e) => setRuleField(r.partner_type, 'default_commission_rate', e.target.value)}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Input
                              type="number"
                              min="1"
                              max="365"
                              value={getRuleVal(r, 'attribution_window_days') ?? ''}
                              className="w-16 h-8 text-xs"
                              onChange={(e) => setRuleField(r.partner_type, 'attribution_window_days', e.target.value)}
                            />
                            <span className="text-[11px] text-muted-foreground">d</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={!!getRuleVal(r, 'show_registrations_to_partner')}
                            onCheckedChange={(checked) => setRuleField(r.partner_type, 'show_registrations_to_partner', checked)}
                          />
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={getRuleVal(r, 'is_active') !== false}
                            onCheckedChange={(checked) => setRuleField(r.partner_type, 'is_active', checked)}
                          />
                        </TableCell>
                      </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── 5. FRAUD FLAGS ────────────────────────────────────────────── */}
        <TabsContent value="fraud" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-600" /> Fraud Review Queue
              </CardTitle>
              <p className="text-xs text-muted-foreground">Self-referral and duplicate anomaly flags. Confirming fraud automatically reverses the commission.</p>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {fraudLoading ? (
                <div className="p-6"><Skeleton className="h-32 w-full" /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Partner</TableHead>
                      <TableHead>Flag Type</TableHead>
                      <TableHead>Details</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fraudFlags.length === 0 && (
                      <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">No fraud flags detected.</TableCell></TableRow>
                    )}
                    {fraudFlags.map((f: any) => (
                      <TableRow key={f.id}>
                        <TableCell className="text-xs">{format(new Date(f.created_at), 'dd MMM yyyy')}</TableCell>
                        <TableCell className="text-sm font-medium">{f.referral_partners?.business_name ?? '—'}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px] capitalize">{String(f.flag_type).replace('_', ' ')}</Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-xs">{f.details}</TableCell>
                        <TableCell>
                          <Badge variant={f.status === 'confirmed_fraud' ? 'destructive' : 'outline'} className="text-[10px] capitalize">
                            {f.status.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {f.status === 'open' && (
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm" variant="outline" className="h-7 text-xs"
                                onClick={() => resolveFraudMut.mutate({ id: f.id, status: 'dismissed' })}
                              >
                                <CheckCircle2 className="h-3 w-3 mr-1" /> Dismiss
                              </Button>
                              <Button
                                size="sm" variant="destructive" className="h-7 text-xs"
                                onClick={() => resolveFraudMut.mutate({ id: f.id, status: 'confirmed_fraud', transactionId: f.transaction_id })}
                              >
                                <XCircle className="h-3 w-3 mr-1" /> Confirm Fraud
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── 6. DEMO & CLIENT PITCH POTENTIAL ─────────────────────────────── */}
        <TabsContent value="demo" className="mt-4">
          <ReferralDemoTab />
        </TabsContent>
      </Tabs>

      {/* Modals & Sheets */}
      <QRSheet
        hub={qrHub}
        open={!!qrHub}
        onClose={() => setQrHub(null)}
        onOpenPoster={(h) => setPosterHub(h)}
        isDemo={isPartnerMarkedDemo(qrHub, demoPartnerIds)}
        demoState={demoState}
      />
      <QRPosterModal partner={posterHub} open={!!posterHub} onClose={() => setPosterHub(null)} />
      <ReferralHistorySheet
        hub={historyHub}
        open={!!historyHub}
        onClose={() => setHistoryHub(null)}
        isDemo={isPartnerMarkedDemo(historyHub, demoPartnerIds)}
        demoState={demoState}
      />

      {/* Payout Modal */}
      <Dialog open={!!payoutModal} onOpenChange={(o) => !o && setPayoutModal(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Record Partner Payout</DialogTitle>
          </DialogHeader>
          {payoutModal && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-xl bg-muted/50 text-sm">
                <p className="font-bold">{payoutModal.partnerName}</p>
                <p className="text-xs text-muted-foreground">UPI: {payoutModal.upiId || 'Not set'}</p>
                <p className="text-lg font-black text-[#005445] mt-1">₹{payoutModal.total.toFixed(0)}</p>
              </div>
              <div className="space-y-1">
                <Label>Payout Method</Label>
                <Select value={payoutMethod} onValueChange={setPayoutMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upi">UPI</SelectItem>
                    <SelectItem value="bank_transfer">Bank Transfer (IMPS/NEFT)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>UTR / Transaction Reference</Label>
                <Input placeholder="e.g. UTR123456789" value={payoutRef} onChange={(e) => setPayoutRef(e.target.value)} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayoutModal(null)}>Cancel</Button>
            <Button onClick={handleConfirmPayout} disabled={createPayoutMut.isPending} className="bg-[#005445] text-white">
              {createPayoutMut.isPending ? 'Processing…' : 'Mark as Paid'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={!!deleteConfirmId} onOpenChange={(o) => !o && setDeleteConfirmId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Referral Partner?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Are you sure you want to delete this referral partner? This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirmId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleteMut.isPending}>
              {deleteMut.isPending ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Advanced Partner Onboarding & Edit Modals */}
      <PartnerOnboardingModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        mode="create"
        rules={rules}
        isSubmitting={createMut.isPending}
        onSubmit={handleCreateSubmit}
      />

      <PartnerOnboardingModal
        open={!!editHub}
        onClose={() => setEditHub(null)}
        mode="edit"
        initialPartner={editHub}
        rules={rules}
        isSubmitting={updateMut.isPending}
        onSubmit={handleUpdateSubmit}
      />
    </div>
  );
}
