import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { QRCodeCanvas } from 'qrcode.react';
import { format } from 'date-fns';
import {
  TrendingUp, Users, IndianRupee, Clock, Copy, Download,
  QrCode, CheckCircle2, AlertCircle, BarChart3, Printer, MapPin,
} from 'lucide-react';
import { toast } from 'sonner';
import { DynamicLogo } from '@/components/DynamicLogo';
import { PARTNER_TYPE_MAP, buildReferralLink } from '@/lib/referral';
import { QRPosterModal } from '@/components/admin/QRPosterModal';
import {
  REFERRAL_DEMO_UPDATED_EVENT,
  isPartnerMarkedDemo,
  loadDemoPartnerIds,
  loadReferralDemoState,
} from '@/lib/referralDemoData';

interface HubPartner {
  id: string;
  business_name: string;
  partner_name: string;
  partner_phone: string;
  partner_email: string;
  city: string;
  state: string;
  hub_type?: string;
  partner_type?: string;
  commission_rate: number;
  referral_id: string;
  referral_link: string;
  total_referrals: number;
  total_revenue: number;
  total_commission: number;
  is_active: boolean;
  created_at: string;
  qr_scans?: number;
  upi_id?: string | null;
  maps_url?: string | null;
  channel?: string | null;
  placement_type?: string | null;
  creator_handle?: string | null;
  show_registrations_override?: boolean | null;
}

interface Transaction {
  id: string;
  booking_amount: number;
  commission_amount: number;
  commission_percentage: number;
  payment_status: string;
  approval_status?: string;
  booking_source?: string;
  created_at: string;
  bookings: { listing_type: string; start_date: string; base_amount: number; gst_amount: number; total_price: number; discount_amount?: number; used_wing_credits?: number; fare_value?: number; wing_credits_used?: number } | null;
}

const APPROVAL_STYLE: Record<string, { bg: string; icon: typeof CheckCircle2; label: string }> = {
  paid:     { bg: 'bg-green-100 text-green-700',  icon: CheckCircle2, label: 'Paid' },
  approved: { bg: 'bg-blue-100 text-blue-700',    icon: CheckCircle2, label: 'Approved' },
  pending:  { bg: 'bg-amber-100 text-amber-700',  icon: Clock,        label: 'Pending' },
  reversed: { bg: 'bg-red-100 text-red-700',      icon: AlertCircle,  label: 'Reversed' },
};

function downloadQR(referralId: string) {
  const canvas = document.getElementById(`partner-qr-${referralId}`) as HTMLCanvasElement | null;
  if (!canvas) return;
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `QR-${referralId}.png`;
  a.click();
}

export default function PartnerDashboard() {
  const { referralId, partnerId } = useParams<{ referralId?: string; partnerId?: string }>();
  const lookupKey = partnerId || referralId;
  const [partner, setPartner] = useState<HubPartner | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [isDemoHub, setIsDemoHub] = useState(false);
  const [demoOverview, setDemoOverview] = useState<{
    scans: number;
    bookings: number;
    revenue: number;
    paidCommission: number;
    pendingCommission: number;
  } | null>(null);

  const referralLink = partner
    ? (partner.referral_link || buildReferralLink(partner.referral_id))
    : '';

  useEffect(() => {
    if (!lookupKey) return;

    async function load() {
      setLoading(true);
      let hub: any = null;

      // Check if lookupKey matches a UUID format
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lookupKey);

      if (isUuid) {
        const { data: byId } = await (supabase as any)
          .from('referral_partners')
          .select('*')
          .eq('id', lookupKey)
          .maybeSingle();
        hub = byId;
      }

      if (!hub) {
        const code = lookupKey.toUpperCase();

        // Try referral_id first, then fall back to qr_tracking_id for older partners
        const { data: byReferralId } = await (supabase as any)
          .from('referral_partners')
          .select('*')
          .eq('referral_id', code)
          .maybeSingle();

        if (byReferralId) {
          hub = byReferralId;
        } else {
          const { data: byQrId } = await (supabase as any)
            .from('referral_partners')
            .select('*')
            .eq('qr_tracking_id', code)
            .maybeSingle();
          hub = byQrId;
        }
      }

      if (!hub) { setNotFound(true); setLoading(false); return; }

      const demoFlag = isPartnerMarkedDemo(hub, loadDemoPartnerIds());
      setIsDemoHub(demoFlag);

      if (demoFlag) {
        const applyDemo = () => {
          const demo = loadReferralDemoState();
          setPartner({
            ...hub,
            commission_rate: demo.commissionRate,
            qr_scans: demo.scans,
            total_referrals: demo.bookings,
            total_revenue: demo.revenue,
            total_commission: demo.paidCommission + demo.pendingCommission,
          });
          setDemoOverview({
            scans: demo.scans,
            bookings: demo.bookings,
            revenue: demo.revenue,
            paidCommission: demo.paidCommission,
            pendingCommission: demo.pendingCommission,
          });
          setTransactions(
            demo.transactions.map((tx, idx) => {
              const netExclGst = Math.round(tx.bookingAmount / 1.05);
              const netCommission = Math.round(((netExclGst * demo.commissionRate) / 100) * 100) / 100;
              return {
                id: tx.id,
                booking_amount: netExclGst,
                commission_amount: netCommission,
                commission_percentage: demo.commissionRate,
                payment_status: tx.status === 'paid' ? 'paid' : 'completed',
                approval_status: tx.status,
                booking_source: tx.category,
                created_at: new Date(Date.now() - idx * 86400_000).toISOString(),
                bookings: {
                  listing_type: `${tx.category} (${tx.routeOrPackage})`,
                  start_date: new Date().toISOString(),
                  base_amount: netExclGst,
                  gst_amount: tx.bookingAmount - netExclGst,
                  total_price: tx.bookingAmount,
                  fare_value: tx.fareValue ?? tx.bookingAmount,
                  wing_credits_used: tx.wingCreditsUsed ?? Math.max(0, (tx.fareValue ?? tx.bookingAmount) - tx.bookingAmount),
                },
              };
            })
          );
          setPayouts([
            {
              id: 'demo-payout-1',
              amount: demo.paidCommission,
              transaction_count: Math.max(1, Math.round(demo.bookings * 0.7)),
              payout_method: 'upi',
              payout_reference: 'DEMO-UTR-88421',
              paid_at: new Date().toISOString(),
            },
          ]);
        };
        applyDemo();
        setLoading(false);
        return;
      }

      setDemoOverview(null);
      setPartner(hub);

      const [{ data: txns }, { data: batchRows }] = await Promise.all([
        (supabase as any)
          .from('referral_transactions')
          .select('id, booking_amount, commission_amount, commission_percentage, payment_status, approval_status, booking_source, created_at, bookings(listing_type, start_date, base_amount, gst_amount, total_price, discount_amount, used_wing_credits)')
          .eq('partner_id', hub.id)
          .order('created_at', { ascending: false })
          .limit(50),
        (supabase as any)
          .from('partner_payout_batches')
          .select('id, amount, transaction_count, payout_method, payout_reference, paid_at')
          .eq('partner_id', hub.id)
          .order('paid_at', { ascending: false })
          .limit(20),
      ]);

      setTransactions(txns ?? []);
      setPayouts(batchRows ?? []);
      setLoading(false);
    }

    load();
  }, [lookupKey]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005445]" />
      </div>
    );
  }

  if (notFound || !partner) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-6">
        <DynamicLogo lightHeightClass="h-10" className="mb-6" />
        <h1 className="text-2xl font-bold text-gray-800 mb-2">Partner Not Found</h1>
        <p className="text-gray-500 text-center max-w-xs">
          The partner identifier <span className="font-mono font-semibold">{lookupKey}</span> does not match any active partner.
        </p>
        <Link to="/" className="mt-6 text-sm text-[#005445] underline underline-offset-4">Go to Xplorwing</Link>
      </div>
    );
  }

  const validTx        = transactions.filter(t => t.approval_status !== 'reversed' && t.payment_status !== 'refunded');
  const txEarned       = validTx.reduce((s, t) => s + Number(t.commission_amount ?? 0), 0);
  const txPending      = validTx.filter(t => !t.approval_status || t.approval_status === 'pending').reduce((s, t) => s + Number(t.commission_amount ?? 0), 0);
  const approvedAmount = validTx.filter(t => t.approval_status === 'approved').reduce((s, t) => s + Number(t.commission_amount ?? 0), 0);
  const txPaid         = validTx.filter(t => t.approval_status === 'paid').reduce((s, t) => s + Number(t.commission_amount ?? 0), 0);

  const totalEarned    = isDemoHub && demoOverview ? (demoOverview.paidCommission + demoOverview.pendingCommission) : txEarned;
  const pendingAmount  = isDemoHub && demoOverview ? demoOverview.pendingCommission : txPending;
  const paidAmount     = isDemoHub && demoOverview ? demoOverview.paidCommission : txPaid;
  const totalBookings  = isDemoHub && demoOverview ? demoOverview.bookings : validTx.length;

  const txBaseRevenue     = validTx.reduce((s, t) => s + Math.max(0, Number(t.bookings?.total_price ?? t.booking_amount) - Number(t.bookings?.gst_amount ?? 0)), 0);
  const txGstCollected    = validTx.reduce((s, t) => s + Number(t.bookings?.gst_amount ?? 0), 0);
  const totalRevenueShown = isDemoHub && demoOverview ? demoOverview.revenue : (txBaseRevenue + txGstCollected);
  const totalBaseRevenue  = isDemoHub && demoOverview ? Math.round(demoOverview.revenue / 1.05) : txBaseRevenue;

  const stats = [
    { label: 'QR Scans',        value: (partner.qr_scans ?? 0).toLocaleString('en-IN'), icon: QrCode,        color: 'text-indigo-600 bg-indigo-50', suffix: '' },
    { label: 'Total Bookings',  value: totalBookings.toLocaleString('en-IN'), icon: Users,       color: 'text-blue-600 bg-blue-50',   suffix: '' },
    { label: 'Net Paid (Excl. GST)', value: Math.round(totalBaseRevenue).toLocaleString('en-IN'), icon: BarChart3, color: 'text-purple-600 bg-purple-50', prefix: '₹' },
    { label: 'Total Paid',      value: Math.round(totalRevenueShown).toLocaleString('en-IN'), icon: BarChart3, color: 'text-slate-700 bg-slate-100', prefix: '₹' },
    { label: 'Commission Earned', value: totalEarned.toLocaleString('en-IN', { maximumFractionDigits: 2 }), icon: IndianRupee, color: 'text-emerald-700 bg-emerald-50', prefix: '₹' },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top bar */}
      <header className="bg-[#005445] text-white border-b border-white/10 sticky top-0 z-30 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 shrink-0">
            <DynamicLogo forceTheme="dark" darkHeightClass="h-7 sm:h-8" />
          </Link>
          <div className="flex items-center gap-2.5 min-w-0">
            {isDemoHub && (
              <span className="inline-flex items-center rounded-full bg-amber-500 text-white px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide shrink-0">
                DEMO
              </span>
            )}
            <span className="hidden sm:inline-flex items-center rounded-full bg-[#E5F76D] text-[#005445] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide shrink-0">
              Partner Portal
            </span>
            <div className="text-right min-w-0">
              <p className="text-sm font-bold text-white truncate">{partner.business_name}</p>
              <p className="text-[11px] font-mono text-white/75 truncate">{partner.referral_id}</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">

        {/* Partner Info */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold text-gray-900">{partner.business_name}</h1>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${partner.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                {partner.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>
            <p className="text-sm text-gray-500 flex flex-wrap items-center gap-1.5">
              <span>{partner.partner_name}{partner.partner_phone ? ` · ${partner.partner_phone}` : ''} · {partner.city}{partner.state ? `, ${partner.state}` : ''}</span>
              {partner.maps_url && (
                <a href={partner.maps_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-xs text-[#005445] underline">
                  <MapPin className="h-3 w-3" /> Map
                </a>
              )}
            </p>
            <p className="text-xs text-gray-400 mt-0.5">
              {PARTNER_TYPE_MAP[partner.partner_type ?? partner.hub_type ?? '']?.label ?? partner.partner_type ?? partner.hub_type}
              {partner.placement_type ? ` · ${partner.placement_type}` : ''}
              {partner.creator_handle ? ` · ${partner.creator_handle}` : ''}
              {` · ${partner.commission_rate}% commission per booking`}
            </p>
          </div>
          <div className="text-sm text-gray-500 text-left sm:text-right">
            <p>Partner since {format(new Date(partner.created_at), 'MMM yyyy')}</p>
            <p className="font-mono text-xs mt-0.5 text-gray-400">
              {partner.referral_id}
            </p>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {stats.map(s => (
            <div key={s.label} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex items-center gap-4">
              <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${s.color}`}>
                <s.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium">{s.label}</p>
                <p className="text-xl font-bold text-gray-900">
                  {s.prefix ?? ''}{s.value}{s.suffix ?? ''}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* QR Code */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col items-center">
            <h2 className="text-base font-semibold text-gray-800 mb-4 self-start flex items-center gap-2">
              <QrCode className="h-4 w-4 text-[#005445]" /> Your QR Code
            </h2>
            <div className="p-4 bg-white rounded-xl border border-gray-200 mb-3">
              <QRCodeCanvas
                id={`partner-qr-${partner.referral_id}`}
                value={referralLink}
                size={200}
                bgColor="#ffffff"
                fgColor="#005445"
                level="H"
                includeMargin
              />
            </div>
            <p className="text-xs font-mono text-gray-400 mb-4">{partner.referral_id}</p>
            <p className="text-xs text-gray-500 text-center mb-4">
              Display this QR at your location. Every customer who scans it and books on Xplorwing earns you <span className="font-semibold text-[#005445]">{partner.commission_rate}% commission</span>.
            </p>
            <div className="flex flex-wrap gap-2 w-full">
              <button
                onClick={() => { downloadQR(partner.referral_id); toast.success('QR downloaded!'); }}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 bg-[#005445] text-white text-xs sm:text-sm font-medium rounded-xl hover:bg-[#005445]/90 transition"
              >
                <Download className="h-4 w-4" /> PNG
              </button>
              <button
                onClick={() => setPosterOpen(true)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 bg-[#E5F76D] text-[#005445] text-xs sm:text-sm font-bold rounded-xl hover:opacity-90 transition"
              >
                <Printer className="h-4 w-4" /> Poster
              </button>
              <button
                onClick={() => { navigator.clipboard.writeText(referralLink); toast.success('Referral link copied!'); }}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 border border-gray-200 text-gray-700 text-xs sm:text-sm font-medium rounded-xl hover:bg-gray-50 transition"
              >
                <Copy className="h-4 w-4" /> Copy Link
              </button>
            </div>
          </div>

          {/* Commission breakdown */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-base font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <IndianRupee className="h-4 w-4 text-[#005445]" /> Commission Breakdown
            </h2>

            <div className="space-y-3 mb-6">
              {[
                { label: 'Total commission earned', value: totalEarned, color: 'text-gray-900' },
                { label: 'Pending approval',        value: pendingAmount, color: 'text-amber-600' },
                { label: 'Approved (ready for payout)', value: approvedAmount, color: 'text-blue-600' },
                { label: 'Paid out',                value: paidAmount,  color: 'text-green-600' },
              ].map(row => (
                <div key={row.label} className="flex items-center justify-between py-2 border-b border-gray-50">
                  <span className="text-sm text-gray-600">{row.label}</span>
                  <span className={`text-sm font-bold ${row.color}`}>₹{row.value.toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-[#005445]/5 rounded-xl border border-[#005445]/10">
              <p className="text-xs text-[#005445] font-semibold mb-1">How it works</p>
              <p className="text-xs text-gray-600 leading-relaxed">
                When a customer scans your QR code and completes a booking on Xplorwing, you earn <strong>{partner.commission_rate}%</strong> commission strictly on the <strong>net amount actually paid</strong> by the customer (after subtracting GST, promo discounts, and Wing Credits). Commissions are reviewed and paid out periodically by the Xplorwing team.
              </p>
            </div>
          </div>
        </div>

        {/* Transaction History */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="text-base font-semibold text-gray-800">Booking History</h2>
            <p className="text-xs text-gray-400 mt-0.5">All bookings made through your referral link</p>
          </div>

          {transactions.length === 0 ? (
            <div className="py-16 text-center">
              <BarChart3 className="h-10 w-10 text-gray-200 mx-auto mb-3" />
              <p className="text-sm text-gray-500 font-medium">No bookings yet</p>
              <p className="text-xs text-gray-400 mt-1">Share your QR code to start earning commissions.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                    <th className="px-6 py-3">Booking / Service</th>
                    <th className="px-4 py-3 text-right">Fare Value</th>
                    <th className="px-4 py-3 text-right">Credits / Disc.</th>
                    <th className="px-4 py-3 text-right">Customer Paid</th>
                    <th className="px-4 py-3 text-right">Net (After GST &amp; Discounts)</th>
                    <th className="px-4 py-3 text-right">Commission Earned</th>
                    <th className="px-6 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {transactions.map(tx => {
                    const st = APPROVAL_STYLE[tx.approval_status || (tx.payment_status === 'refunded' ? 'reversed' : 'pending')] ?? APPROVAL_STYLE['pending'];
                    const Icon = st.icon;
                    const grossPaid = Number(tx.bookings?.total_price ?? tx.booking_amount);
                    const fareVal = Number(
                      tx.bookings?.fare_value ??
                      ((tx.bookings?.base_amount || tx.bookings?.gst_amount)
                        ? Number(tx.bookings?.base_amount ?? 0) + Number(tx.bookings?.gst_amount ?? 0)
                        : grossPaid)
                    );
                    const creditsUsed = Number(
                      tx.bookings?.wing_credits_used ??
                      ((Number(tx.bookings?.used_wing_credits ?? 0) + Number(tx.bookings?.discount_amount ?? 0)) ||
                        Math.max(0, fareVal - grossPaid))
                    );
                    const netPaid = Math.max(0, grossPaid - Number(tx.bookings?.gst_amount ?? 0));
                    return (
                      <tr key={tx.id} className="hover:bg-gray-50/80 transition">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-xl bg-[#005445]/8 flex items-center justify-center shrink-0">
                              <TrendingUp className="h-4 w-4 text-[#005445]" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-gray-800 capitalize">
                                {(tx.bookings?.listing_type ?? tx.booking_source ?? 'Booking').replace('_', ' ')}
                              </p>
                              <p className="text-xs text-gray-400">
                                {format(new Date(tx.created_at), 'dd MMM yyyy, hh:mm a')}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-right text-sm text-gray-500">
                          ₹{fareVal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="px-4 py-4 text-right text-sm text-amber-600 font-medium">
                          {creditsUsed > 0 ? `-₹${creditsUsed.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—'}
                        </td>
                        <td className="px-4 py-4 text-right text-sm font-medium text-gray-700">
                          ₹{grossPaid.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="px-4 py-4 text-right text-sm font-semibold text-gray-900">
                          ₹{netPaid.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="px-4 py-4 text-right">
                          <span className="text-sm font-bold text-emerald-700">
                            +₹{Number(tx.commission_amount).toFixed(2)}
                          </span>
                          <span className="block text-[10px] text-gray-400">
                            {tx.commission_percentage}% on net
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium ${st.bg}`}>
                            <Icon className="h-3 w-3" />{st.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Payout Settlements */}
        {payouts.length > 0 && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100">
              <h2 className="text-base font-semibold text-gray-800">Payout Settlements</h2>
              <p className="text-xs text-gray-400 mt-0.5">Completed commission payouts sent to your account</p>
            </div>
            <div className="divide-y divide-gray-50">
              {payouts.map((p: any) => (
                <div key={p.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-gray-800 uppercase">{p.payout_method || 'UPI'}</p>
                    <p className="text-xs text-gray-400">
                      {format(new Date(p.paid_at), 'dd MMM yyyy')} · {p.transaction_count} booking{p.transaction_count === 1 ? '' : 's'}
                      {p.payout_reference ? ` · Ref: ${p.payout_reference}` : ''}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-green-700">₹{Number(p.amount).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="text-center text-xs text-gray-400 pb-4">
          Questions about your commissions? Contact us at <a href="mailto:hello@xplorwing.com" className="underline">hello@xplorwing.com</a>
        </p>
      </main>
      <QRPosterModal partner={partner} open={posterOpen} onClose={() => setPosterOpen(false)} />
    </div>
  );
}
