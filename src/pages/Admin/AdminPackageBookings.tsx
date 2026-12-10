import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Users, FileText, Link2, Loader2, RefreshCw, Copy, Share2, Download, ArrowLeft, Edit2, Save, X, PlusCircle, Trash2 } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { toast } from 'sonner';
import { generateInvoicePDF } from '@/lib/invoice';
import {
  DEFAULT_ORDER_NUMBER_CONFIG,
  OrderNumberConfig,
  fetchOrderNumberConfig,
  formatOrderNumber,
} from '@/lib/orderNumber';
import { DatePickerPopover } from '@/components/ui/date-picker';

const PAYMENT_COLOR: Record<string, string> = {
  completed: 'bg-green-100 text-green-800',
  partial:   'bg-amber-100 text-amber-800',
  pending:   'bg-gray-100 text-gray-700',
  failed:    'bg-red-100 text-red-800',
};

const STATUS_COLOR: Record<string, string> = {
  confirmed:  'bg-blue-100 text-blue-800',
  pending:    'bg-amber-100 text-amber-800',
  cancelled:  'bg-red-100 text-red-800',
  completed:  'bg-green-100 text-green-800',
};

export default function AdminPackageBookings() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [orderConfig, setOrderConfig] = useState<OrderNumberConfig>(DEFAULT_ORDER_NUMBER_CONFIG);

  useEffect(() => {
    fetchOrderNumberConfig(true).then(setOrderConfig).catch(() => {});
  }, []);
  const [creatingLink, setCreatingLink] = useState(false);
  const [linkAmount, setLinkAmount] = useState('');
  const [generatedLink, setGeneratedLink] = useState<{ id: string; url: string; amount: number } | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Lookup lists for full booking editing
  const [packagesList, setPackagesList] = useState<{ id: string; name: string; destination?: string; adult_price?: number }[]>([]);
  const [hubsList, setHubsList] = useState<{ id: string; hub_name: string }[]>([]);

  // Edit Booking Details State
  const [editingBooking, setEditingBooking] = useState(false);
  const [editPackageId, setEditPackageId] = useState('');
  const [editHubId, setEditHubId] = useState('head_office');
  const [editTravelDate, setEditTravelDate] = useState('');
  const [editPaxCount, setEditPaxCount] = useState('1');
  const [editTotalAmount, setEditTotalAmount] = useState('');
  const [editPaymentId, setEditPaymentId] = useState('');
  const [editPaymentType, setEditPaymentType] = useState('advance');
  const [editPaymentDate, setEditPaymentDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingBooking, setSavingBooking] = useState(false);

  // Edit Travellers State
  const [editingTravellers, setEditingTravellers] = useState(false);
  const [editTravellersList, setEditTravellersList] = useState<
    { id?: string; name: string; age: string; gender: string; email: string; mobile: string }[]
  >([]);
  const [savingTravellers, setSavingTravellers] = useState(false);

  const startEditBooking = () => {
    if (!selected) return;
    setEditPackageId(selected.package_id || '');
    setEditHubId(selected.hub_id || 'head_office');
    setEditTravelDate(selected.travel_date ? String(selected.travel_date).slice(0, 10) : '');
    setEditPaxCount(String(selected.pax_count || 1));
    setEditTotalAmount(String(Number(selected.total_amount || 0)));
    setEditPaymentId(String(selected.payment_id || ''));
    setEditPaymentType(String(selected.payment_type || 'advance'));
    setEditPaymentDate(selected.payment_date ? String(selected.payment_date).slice(0, 10) : new Date().toISOString().split('T')[0]);
    setEditNote(String(selected.override_note || ''));
    setEditingBooking(true);
  };

  const handleSaveBookingDetails = async () => {
    if (!selected) return;
    setSavingBooking(true);
    try {
      const amt = Number(editTotalAmount || 0);
      const pax = Math.max(1, Number(editPaxCount || 1));
      const newHubId = editHubId === 'head_office' ? null : editHubId;
      const basePatch: Record<string, any> = {
        package_id: editPackageId || selected.package_id,
        hub_id: newHubId,
        travel_date: editTravelDate || null,
        pax_count: pax,
        total_amount: amt,
        payment_id: editPaymentId.trim() || null,
        override_note: editNote.trim() || null,
      };
      const patch: Record<string, any> = {
        ...basePatch,
        payment_type: editPaymentType || null,
        payment_date: editPaymentDate || null,
      };
      let { error } = await supabase
        .from('package_bookings')
        .update(patch as any)
        .eq('id', selected.id);
      if (error) {
        const retry = await supabase
          .from('package_bookings')
          .update(basePatch as any)
          .eq('id', selected.id);
        error = retry.error;
      }
      if (error) throw error;

      const matchedPkg = packagesList.find((p) => p.id === patch.package_id);
      const matchedHub = newHubId ? hubsList.find((h) => h.id === newHubId) : null;
      const enrichedPatch = {
        ...patch,
        tour_packages: matchedPkg
          ? { ...(selected.tour_packages || {}), name: matchedPkg.name, destination: matchedPkg.destination }
          : selected.tour_packages,
        hubs: matchedHub ? { hub_name: matchedHub.hub_name } : null,
      };

      setBookings((prev) => prev.map((b) => (b.id === selected.id ? { ...b, ...enrichedPatch } : b)));
      setSelected((prev: any) => (prev ? { ...prev, ...enrichedPatch } : null));
      setLinkAmount(String(amt));
      setEditingBooking(false);
      toast.success('Booking details updated.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update booking details');
    } finally {
      setSavingBooking(false);
    }
  };

  const startEditTravellers = () => {
    if (!selected) return;
    const list: any[] = selected.package_travellers || [];
    setEditTravellersList(
      list.length > 0
        ? list.map((t) => ({
            id: t.id,
            name: t.name || '',
            age: t.age != null ? String(t.age) : '',
            gender: t.gender || '',
            email: t.email || '',
            mobile: t.mobile || '',
          }))
        : [{ name: '', age: '', gender: '', email: '', mobile: '' }]
    );
    setEditingTravellers(true);
  };

  const handleSaveTravellers = async () => {
    if (!selected) return;
    const valid = editTravellersList.filter((t) => t.name.trim());
    if (valid.length === 0) {
      toast.error('At least one traveller name is required.');
      return;
    }
    setSavingTravellers(true);
    try {
      // Replace travellers cleanly for this booking
      const { error: delErr } = await supabase
        .from('package_travellers' as any)
        .delete()
        .eq('booking_id', selected.id);
      if (delErr) throw delErr;

      const rows = valid.map((t) => ({
        booking_id: selected.id,
        name: t.name.trim(),
        age: t.age ? Number(t.age) : null,
        gender: t.gender || null,
        email: t.email.trim() || null,
        mobile: t.mobile.trim() || null,
      }));
      const { data: inserted, error: insErr } = await supabase
        .from('package_travellers' as any)
        .insert(rows)
        .select('*');
      if (insErr) throw insErr;

      await supabase
        .from('package_bookings')
        .update({ pax_count: valid.length } as any)
        .eq('id', selected.id);

      const updatedTravellers = inserted || rows;
      setBookings((prev) =>
        prev.map((b) =>
          b.id === selected.id ? { ...b, pax_count: valid.length, package_travellers: updatedTravellers } : b
        )
      );
      setSelected((prev: any) =>
        prev ? { ...prev, pax_count: valid.length, package_travellers: updatedTravellers } : null
      );
      setEditingTravellers(false);
      toast.success('Traveller details updated.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update travellers');
    } finally {
      setSavingTravellers(false);
    }
  };

  const openBookingDetails = (b: any) => {
    setSelected(b);
    setGeneratedLink(null);
    setLinkAmount(String(Number(b.total_amount || 0)));
    navigate(`/admin/package-bookings/${b.id}`);
  };

  const handleUpdateStatus = async (
    bookingId: string,
    field: 'booking_status' | 'payment_status',
    value: string
  ) => {
    setUpdatingStatus(true);
    try {
      const { error } = await supabase
        .from('package_bookings')
        .update({ [field]: value } as any)
        .eq('id', bookingId);
      if (error) throw error;
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, [field]: value } : b)));
      setSelected((prev: any) => (prev && prev.id === bookingId ? { ...prev, [field]: value } : prev));
      toast.success(`Updated ${field === 'booking_status' ? 'booking' : 'payment'} status to ${value}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  useEffect(() => {
    fetchBookings();
    Promise.all([
      supabase.from('tour_packages').select('id, name, destination, adult_price').order('name'),
      supabase.from('hubs').select('id, hub_name').order('hub_name'),
    ]).then(([pkgRes, hubRes]) => {
      if (pkgRes.data) setPackagesList(pkgRes.data as any);
      if (hubRes.data) setHubsList(hubRes.data as any);
    });
  }, []);

  useEffect(() => {
    if (!id) {
      setSelected(null);
      return;
    }
    const found = bookings.find((b) => b.id === id);
    if (found) {
      setSelected(found);
      setLinkAmount((prev) => prev || String(Number(found.total_amount || 0)));
    }
  }, [id, bookings]);

  const fetchBookings = async () => {
    let { data, error } = await supabase
      .from('package_bookings')
      .select(`
        id, booking_ref, package_id, hub_id, total_amount, payment_status, booking_status,
        travel_date, pax_count, admin_override, override_note,
        coupon_code, coupon_discount, wing_credits_used,
        created_at, payment_id, payment_type, payment_date,
        tour_packages(name, destination, max_capacity, booked_seats),
        package_travellers(id, name, email, mobile, age, gender),
        hubs(hub_name)
      `)
      .order('created_at', { ascending: false });

    if (error) {
      const retry = await supabase
        .from('package_bookings')
        .select(`
          id, booking_ref, package_id, hub_id, total_amount, payment_status, booking_status,
          travel_date, pax_count, admin_override, override_note,
          coupon_code, coupon_discount, wing_credits_used,
          created_at, payment_id,
          tour_packages(name, destination, max_capacity, booked_seats),
          package_travellers(id, name, email, mobile, age, gender),
          hubs(hub_name)
        `)
        .order('created_at', { ascending: false });
      data = retry.data as any;
      error = retry.error;
    }

    if (!error && data) setBookings(data);
    else if (error) console.error('[AdminPackageBookings]', error);
    setLoading(false);
  };

  // ── Full-Page Booking Details View ──────────────────────────────────────────
  if (id) {
    if (loading) {
      return (
        <div className="space-y-4">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      );
    }
    if (!selected) {
      return (
        <div className="space-y-4">
          <Button variant="outline" size="sm" onClick={() => navigate('/admin/package-bookings')} className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Back to Experience Bookings
          </Button>
          <Card><CardContent className="p-8 text-center text-muted-foreground">Booking not found.</CardContent></Card>
        </div>
      );
    }

    const travellers: any[] = selected.package_travellers || [];
    const orderNo = formatOrderNumber({ ...selected, is_package_booking: true }, orderConfig);

    return (
      <div className="space-y-6 max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/admin/package-bookings')}
              className="gap-1.5 rounded-xl"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
            <div>
              <h1 className="text-2xl font-black tracking-tight flex items-center gap-2 flex-wrap">
                Experience Booking Details
                <Badge variant="secondary" className="font-mono text-xs">{orderNo}</Badge>
              </h1>
              <p className="text-xs text-muted-foreground font-mono">Ref: {selected.booking_ref}</p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="gap-2 rounded-xl"
            onClick={() => generateInvoicePDF({
              ...selected,
              listing_type: 'experience',
              service_title: selected.tour_packages?.name,
              base_amount: Number(selected.total_amount || 0) + Number(selected.wing_credits_used || 0),
              wing_credits_used: Number(selected.wing_credits_used || 0),
              final_amount: Number(selected.total_amount || 0),
            })}
          >
            <FileText className="h-4 w-4" />
            Download GST Invoice
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Booking Status, Experience & Travellers */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="rounded-2xl">
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <CardTitle className="text-base">Order &amp; Status Controls</CardTitle>
                {!editingBooking ? (
                  <Button type="button" variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={startEditBooking}>
                    <Edit2 className="h-3.5 w-3.5" /> Edit Details
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button type="button" variant="ghost" size="sm" className="h-8 text-xs gap-1" onClick={() => setEditingBooking(false)}>
                      <X className="h-3.5 w-3.5" /> Cancel
                    </Button>
                    <Button type="button" size="sm" className="h-8 text-xs gap-1" disabled={savingBooking} onClick={handleSaveBookingDetails}>
                      {savingBooking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      Save
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className={`text-xs capitalize ${PAYMENT_COLOR[selected.payment_status?.toLowerCase()] ?? ''}`}>
                    Payment: {selected.payment_status}
                  </Badge>
                  <Badge variant="outline" className={`text-xs capitalize ${STATUS_COLOR[selected.booking_status?.toLowerCase()] ?? ''}`}>
                    Booking: {selected.booking_status}
                  </Badge>
                  {selected.admin_override && <Badge variant="secondary" className="text-xs">Manual / Override</Badge>}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-muted-foreground">Booking Status</p>
                    <Select
                      disabled={updatingStatus}
                      value={selected.booking_status || 'pending'}
                      onValueChange={(val) => handleUpdateStatus(selected.id, 'booking_status', val)}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="confirmed">Confirmed</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="cancelled">Cancelled</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-muted-foreground">Payment Status</p>
                    <Select
                      disabled={updatingStatus}
                      value={selected.payment_status || 'pending'}
                      onValueChange={(val) => handleUpdateStatus(selected.id, 'payment_status', val)}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="partial">Partial</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="failed">Failed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {editingBooking ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-semibold text-muted-foreground">Experience / Package</label>
                      <Select
                        value={editPackageId}
                        onValueChange={(val) => {
                          setEditPackageId(val);
                          const pkg = packagesList.find((p) => p.id === val);
                          if (pkg?.adult_price != null) {
                            const pax = Math.max(1, Number(editPaxCount || 1));
                            setEditTotalAmount(String(Number(pkg.adult_price) * pax));
                          }
                        }}
                      >
                        <SelectTrigger><SelectValue placeholder="Select experience package" /></SelectTrigger>
                        <SelectContent>
                          {packagesList.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}{p.destination ? ` — ${p.destination}` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Branch / Hub</label>
                      <Select value={editHubId} onValueChange={setEditHubId}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="head_office">Head Office</SelectItem>
                          {hubsList.map((h) => (
                            <SelectItem key={h.id} value={h.id}>{h.hub_name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Travel Date</label>
                      <DatePickerPopover value={editTravelDate} onChange={setEditTravelDate} placeholder="Select date" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Pax Count</label>
                      <Input
                        type="number"
                        min={1}
                        value={editPaxCount}
                        onChange={(e) => {
                          setEditPaxCount(e.target.value);
                          const pkg = packagesList.find((p) => p.id === editPackageId);
                          const pax = Math.max(1, Number(e.target.value || 1));
                          if (pkg?.adult_price != null) {
                            setEditTotalAmount(String(Number(pkg.adult_price) * pax));
                          }
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Total Amount (₹)</label>
                      <Input type="number" min={0} value={editTotalAmount} onChange={(e) => setEditTotalAmount(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Payment Type</label>
                      <Select value={editPaymentType} onValueChange={setEditPaymentType}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="advance">Advance</SelectItem>
                          <SelectItem value="token">Token Amount</SelectItem>
                          <SelectItem value="partial">Partial Payment</SelectItem>
                          <SelectItem value="balance">Balance / Remaining</SelectItem>
                          <SelectItem value="full">Full Payment</SelectItem>
                          <SelectItem value="refund">Refund / Adjustment</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Transaction Date</label>
                      <DatePickerPopover value={editPaymentDate} onChange={setEditPaymentDate} placeholder="Select date" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Transaction ID / UTR (UPI / Bank)</label>
                      <Input value={editPaymentId} onChange={(e) => setEditPaymentId(e.target.value)} placeholder="e.g. UTR / UPI Ref ID" />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-semibold text-muted-foreground">Note</label>
                      <Input value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Admin / override note" />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t text-xs">
                      <div>
                        <span className="text-muted-foreground">Booked On</span>
                        <p className="font-medium mt-0.5">{new Date(selected.created_at).toLocaleString()}</p>
                      </div>
                      {selected.travel_date && (
                        <div>
                          <span className="text-muted-foreground">Travel Date</span>
                          <p className="font-medium mt-0.5">
                            {new Date(selected.travel_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </p>
                        </div>
                      )}
                      {(selected.payment_id || selected.payment_type || selected.payment_date) && (
                        <div>
                          <span className="text-muted-foreground">Transaction Details</span>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {selected.payment_type && (
                              <Badge variant="secondary" className="text-[10px] capitalize">
                                {selected.payment_type}
                              </Badge>
                            )}
                            {selected.payment_date && (
                              <span className="text-[11px] text-muted-foreground">
                                {new Date(String(selected.payment_date).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                              </span>
                            )}
                          </div>
                          {selected.payment_id && (
                            <p className="font-mono font-medium mt-0.5 break-all">{selected.payment_id}</p>
                          )}
                        </div>
                      )}
                    </div>
                    {selected.override_note && (
                      <p className="text-xs text-muted-foreground bg-muted/30 p-2.5 rounded-lg">
                        <strong>Note:</strong> {selected.override_note}
                      </p>
                    )}
                  </>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Experience Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="text-base font-bold">{selected.tour_packages?.name}</p>
                <p className="text-xs text-muted-foreground">{selected.tour_packages?.destination}</p>
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground pt-1">
                  <span>Branch: <strong className="text-foreground">{selected.hubs?.hub_name || 'Head Office'}</strong></span>
                  <span>Capacity: <strong className="text-foreground">{selected.tour_packages?.max_capacity ?? '—'}</strong></span>
                  <span>Booked Seats: <strong className="text-foreground">{selected.tour_packages?.booked_seats ?? '—'}</strong></span>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <CardTitle className="text-base">Travellers ({travellers.length})</CardTitle>
                {!editingTravellers ? (
                  <Button type="button" variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={startEditTravellers}>
                    <Edit2 className="h-3.5 w-3.5" /> Edit Travellers
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs gap-1"
                      onClick={() =>
                        setEditTravellersList((prev) => [
                          ...prev,
                          { name: '', age: '', gender: '', email: '', mobile: '' },
                        ])
                      }
                    >
                      <PlusCircle className="h-3.5 w-3.5" /> Add
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="h-8 text-xs gap-1" onClick={() => setEditingTravellers(false)}>
                      <X className="h-3.5 w-3.5" /> Cancel
                    </Button>
                    <Button type="button" size="sm" className="h-8 text-xs gap-1" disabled={savingTravellers} onClick={handleSaveTravellers}>
                      {savingTravellers ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      Save
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                {editingTravellers ? (
                  editTravellersList.map((t, i) => (
                    <div key={i} className="p-4 rounded-xl border bg-muted/20 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">{i === 0 ? 'Primary Contact *' : `Traveller ${i + 1}`}</span>
                        {i > 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-destructive"
                            onClick={() => setEditTravellersList((prev) => prev.filter((_, idx) => idx !== i))}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <Input
                          placeholder="Full Name *"
                          value={t.name}
                          onChange={(e) => {
                            const next = [...editTravellersList];
                            next[i] = { ...next[i], name: e.target.value };
                            setEditTravellersList(next);
                          }}
                        />
                        <Input
                          type="number"
                          min={1}
                          placeholder="Age"
                          value={t.age}
                          onChange={(e) => {
                            const next = [...editTravellersList];
                            next[i] = { ...next[i], age: e.target.value };
                            setEditTravellersList(next);
                          }}
                        />
                        <Select
                          value={t.gender}
                          onValueChange={(v) => {
                            const next = [...editTravellersList];
                            next[i] = { ...next[i], gender: v };
                            setEditTravellersList(next);
                          }}
                        >
                          <SelectTrigger><SelectValue placeholder="Gender" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="male">Male</SelectItem>
                            <SelectItem value="female">Female</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input
                          placeholder="Mobile"
                          value={t.mobile}
                          onChange={(e) => {
                            const next = [...editTravellersList];
                            next[i] = { ...next[i], mobile: e.target.value };
                            setEditTravellersList(next);
                          }}
                        />
                        <Input
                          type="email"
                          placeholder="Email"
                          value={t.email}
                          onChange={(e) => {
                            const next = [...editTravellersList];
                            next[i] = { ...next[i], email: e.target.value };
                            setEditTravellersList(next);
                          }}
                          className="sm:col-span-2"
                        />
                      </div>
                    </div>
                  ))
                ) : travellers.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No traveller records.</p>
                ) : travellers.map((t, i) => (
                  <div key={t.id || i} className="p-4 rounded-xl border bg-muted/20 space-y-2">
                    <p className="font-semibold text-sm">{i === 0 ? '👤 Primary Contact' : `Traveller ${i + 1}`}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                      <div><span className="text-muted-foreground">Name</span><p className="font-medium">{t.name}</p></div>
                      <div><span className="text-muted-foreground">Age</span><p className="font-medium">{t.age ?? '—'}</p></div>
                      <div><span className="text-muted-foreground">Gender</span><p className="font-medium capitalize">{t.gender ?? '—'}</p></div>
                      {t.email && <div><span className="text-muted-foreground">Email</span><p className="font-medium break-all">{t.email}</p></div>}
                      {t.mobile && <div><span className="text-muted-foreground">Mobile</span><p className="font-medium">{t.mobile}</p></div>}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Payment Summary + Razorpay Link & QR */}
          <div className="space-y-6">
            <Card className="rounded-2xl">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Payment Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Amount</span>
                  <span className="text-xl font-black text-[#005445] dark:text-[#E5F76D]">
                    ₹{Number(selected.total_amount || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                {selected.coupon_code && (
                  <div className="flex justify-between text-xs text-emerald-700">
                    <span>Coupon ({selected.coupon_code})</span>
                    <span>-₹{Number(selected.coupon_discount || 0).toLocaleString('en-IN')}</span>
                  </div>
                )}
                {Number(selected.wing_credits_used || 0) > 0 && (
                  <div className="flex justify-between text-xs text-emerald-700">
                    <span>Wing Credits Used</span>
                    <span>-₹{Number(selected.wing_credits_used).toLocaleString('en-IN')}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            {selected.payment_status !== 'completed' && (
              <Card className="rounded-2xl border-primary/20">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Link2 className="h-4 w-4 text-primary-text" />
                    Razorpay Payment Link &amp; QR
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">Amount (₹)</label>
                    <Input
                      type="number"
                      min={1}
                      value={linkAmount}
                      onChange={(e) => setLinkAmount(e.target.value)}
                      placeholder="Amount (₹)"
                    />
                  </div>
                  <Button
                    type="button"
                    className="w-full gap-2"
                    disabled={creatingLink}
                    onClick={async () => {
                      const amt = Number(linkAmount || selected.total_amount || 0);
                      if (!amt || amt <= 0) {
                        toast.error('Please enter a valid amount greater than ₹0.');
                        return;
                      }
                      setCreatingLink(true);
                      try {
                        const primaryT = travellers[0];
                        const { data, error } = await supabase.functions.invoke('create-razorpay-payment-link', {
                          body: {
                            amount: amt,
                            orderNo,
                            bookingId: selected.id,
                            bookingType: 'package',
                            description: `${selected.tour_packages?.name || 'Experience'} (${orderNo})`,
                            customerName: primaryT?.name || 'Guest',
                            customerPhone: primaryT?.mobile || '',
                            customerEmail: primaryT?.email || '',
                          },
                        });
                        if (error) throw error;
                        if ((data as any)?.error) throw new Error((data as any).error);
                        setGeneratedLink({ id: (data as any).id, url: (data as any).short_url, amount: amt });
                        navigator.clipboard.writeText((data as any).short_url);
                        toast.success('Razorpay payment link & QR generated!');
                      } catch (err: any) {
                        toast.error(err?.message || 'Failed to generate payment link.');
                      } finally {
                        setCreatingLink(false);
                      }
                    }}
                  >
                    {creatingLink ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                    {generatedLink ? 'Regenerate Link & QR' : 'Generate Link & QR'}
                  </Button>

                  {generatedLink && (
                    <div className="space-y-3 pt-3 border-t">
                      <div className="flex flex-col items-center p-3 bg-white rounded-xl border">
                        <QRCodeCanvas
                          id="admin-pkg-rzp-qr"
                          value={generatedLink.url}
                          size={150}
                          level="M"
                        />
                        <p className="text-xs font-semibold text-[#005445] mt-2">
                          Scan to pay ₹{generatedLink.amount.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <p className="font-mono text-xs break-all text-primary-text bg-muted/40 p-2 rounded-lg">
                        {generatedLink.url}
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="gap-1.5 text-xs"
                          onClick={() => {
                            navigator.clipboard.writeText(generatedLink.url);
                            toast.success('Payment link copied!');
                          }}
                        >
                          <Copy className="h-3.5 w-3.5" /> Copy Link
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="gap-1.5 text-xs bg-[#25D366] hover:bg-[#128C7E] text-white"
                          onClick={() => {
                            const primaryT = travellers[0];
                            const msg = `Hi ${primaryT?.name || 'Guest'},\nHere is your Xplorwing payment link for ${selected.tour_packages?.name || 'Experience'} (Order ${orderNo}, ₹${generatedLink.amount.toLocaleString('en-IN')}):\n${generatedLink.url}`;
                            const phone = String(primaryT?.mobile || '').replace(/[^0-9]/g, '');
                            const waUrl = phone.length >= 10
                              ? `https://wa.me/${phone.length === 10 ? '91' + phone : phone}?text=${encodeURIComponent(msg)}`
                              : `https://wa.me/?text=${encodeURIComponent(msg)}`;
                            window.open(waUrl, '_blank', 'noreferrer');
                          }}
                        >
                          <Share2 className="h-3.5 w-3.5" /> WhatsApp
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="gap-1.5 text-xs"
                          onClick={() => {
                            const canvas = document.getElementById('admin-pkg-rzp-qr') as HTMLCanvasElement | null;
                            if (!canvas) return;
                            const link = document.createElement('a');
                            link.download = `QR_${selected.booking_ref}.png`;
                            link.href = canvas.toDataURL('image/png');
                            link.click();
                          }}
                        >
                          <Download className="h-3.5 w-3.5" /> Download QR
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="gap-1.5 text-xs"
                          onClick={async () => {
                            const { data } = await supabase.functions.invoke('create-razorpay-payment-link', {
                              body: {
                                action: 'check_status',
                                paymentLinkId: generatedLink.id,
                                bookingId: selected.id,
                                isPackageBooking: true,
                              },
                            });
                            if ((data as any)?.paid) {
                              toast.success('Payment received! Booking marked completed.');
                              fetchBookings();
                              setSelected((prev: any) => prev ? { ...prev, payment_status: 'completed', booking_status: 'confirmed' } : null);
                            } else {
                              toast.info(`Payment status: ${(data as any)?.status || 'pending'}`);
                            }
                          }}
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Check Status
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Experience Bookings</h1>
        <p className="text-muted-foreground text-sm mt-1">All curated experience bookings across the platform.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>All Experience Bookings ({bookings.length})</CardTitle></CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden divide-y">
                {bookings.length === 0 ? (
                  <p className="text-center py-10 text-sm text-muted-foreground">No package bookings yet.</p>
                ) : bookings.map((b) => {
                  const travellers: any[] = b.package_travellers || [];
                  const primary = travellers[0];
                  return (
                    <div
                      key={b.id}
                      onClick={() => openBookingDetails(b)}
                      className="p-4 space-y-2 active:bg-muted/50 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-semibold">{formatOrderNumber({ ...b, is_package_booking: true }, orderConfig)}</span>
                          <p className="font-semibold text-sm truncate mt-0.5">{b.tour_packages?.name}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {primary?.name || '—'} · {travellers.length} Pax · {b.hubs?.hub_name ?? 'Head Office'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-bold text-sm text-[#005445]">₹{Number(b.total_amount).toLocaleString('en-IN')}</p>
                          <p className="text-[10px] text-muted-foreground">{new Date(b.created_at).toLocaleDateString()}</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className={`text-[10px] capitalize ${PAYMENT_COLOR[b.payment_status?.toLowerCase()] ?? ''}`}>
                            Pay: {b.payment_status}
                          </Badge>
                          <Badge variant="outline" className={`text-[10px] capitalize ${STATUS_COLOR[b.booking_status?.toLowerCase()] ?? ''}`}>
                            {b.booking_status}
                          </Badge>
                        </div>
                        <Button size="sm" variant="outline" className="h-7 text-xs">Details</Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Booking Ref</TableHead>
                  <TableHead>Package</TableHead>
                  <TableHead>Hub</TableHead>
                  <TableHead>Primary Traveller</TableHead>
                  <TableHead>Travellers</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bookings.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-10 text-muted-foreground">
                      No package bookings yet.
                    </TableCell>
                  </TableRow>
                ) : bookings.map((b) => {
                  const travellers: any[] = b.package_travellers || [];
                  const primary = travellers[0];
                  return (
                    <TableRow
                      key={b.id}
                      onClick={() => openBookingDetails(b)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-mono text-xs font-semibold">{formatOrderNumber({ ...b, is_package_booking: true }, orderConfig)}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">{b.booking_ref}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">{b.tour_packages?.name}</p>
                          <p className="text-xs text-muted-foreground">{b.tour_packages?.destination}</p>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{b.hubs?.hub_name ?? <span className="text-muted-foreground">Head Office</span>}</TableCell>
                      <TableCell>
                        {primary ? (
                          <div>
                            <p className="font-medium text-sm">{primary.name}</p>
                            <p className="text-xs text-muted-foreground">{primary.email}</p>
                          </div>
                        ) : <span className="text-muted-foreground text-xs">—</span>}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1 text-sm">
                          <Users className="h-3.5 w-3.5" /> {travellers.length}
                        </span>
                      </TableCell>
                      <TableCell className="font-semibold text-sm">
                        ₹{Number(b.total_amount).toLocaleString('en-IN')}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-[10px] capitalize ${PAYMENT_COLOR[b.payment_status?.toLowerCase()] ?? ''}`}>
                          {b.payment_status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-[10px] capitalize ${STATUS_COLOR[b.booking_status?.toLowerCase()] ?? ''}`}>
                          {b.booking_status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(b.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" variant="ghost" onClick={() => openBookingDetails(b)}>Details</Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
