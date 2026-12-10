import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ArrowLeft, Car, Edit2, Save, X, FileText, MapPin, User,
  Link2, Loader2, RefreshCw, Copy, Share2, Download,
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { safeDecrypt } from '@/lib/crypto';
import { generateInvoicePDF } from '@/lib/invoice';
import {
  DEFAULT_ORDER_NUMBER_CONFIG,
  OrderNumberConfig,
  fetchOrderNumberConfig,
  formatOrderNumber,
} from '@/lib/orderNumber';
import { DatePickerPopover } from '@/components/ui/date-picker';
import { TimePickerPopover } from '@/components/ui/time-picker';

const PAYMENT_COLOR: Record<string, string> = {
  completed: 'bg-green-100 text-green-800',
  partial: 'bg-amber-100 text-amber-800',
  pending: 'bg-gray-100 text-gray-700',
  failed: 'bg-red-100 text-red-800',
};

const STATUS_COLOR: Record<string, string> = {
  confirmed: 'bg-blue-100 text-blue-800',
  pending: 'bg-amber-100 text-amber-800',
  cancelled: 'bg-red-100 text-red-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
};

interface AdminCabBookingDetailsProps {
  backPath: string;
  title?: string;
}

function parseBookingNotes(rawNotes: any): Record<string, any> {
  if (!rawNotes) return {};
  try {
    return typeof rawNotes === 'string' ? JSON.parse(rawNotes) : rawNotes;
  } catch {
    return {};
  }
}

export default function AdminCabBookingDetails({
  backPath,
  title = 'Cab Booking Details',
}: AdminCabBookingDetailsProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [hubsList, setHubsList] = useState<{ id: string; uuid?: string; hub_name: string }[]>([]);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [orderConfig, setOrderConfig] = useState<OrderNumberConfig>(DEFAULT_ORDER_NUMBER_CONFIG);

  useEffect(() => {
    fetchOrderNumberConfig(true).then(setOrderConfig).catch(() => {});
  }, []);

  // Payment link state
  const [creatingLink, setCreatingLink] = useState(false);
  const [linkAmount, setLinkAmount] = useState('');
  const [generatedLink, setGeneratedLink] = useState<{ id: string; url: string; amount: number } | null>(null);

  // Edit Trip & Fare Details
  const [editingTrip, setEditingTrip] = useState(false);
  const [savingTrip, setSavingTrip] = useState(false);
  const [editServiceType, setEditServiceType] = useState('local_cab');
  const [editBookingType, setEditBookingType] = useState('');
  const [editCabType, setEditCabType] = useState('Sedan');
  const [editHubId, setEditHubId] = useState('head_office');
  const [editPickup, setEditPickup] = useState('');
  const [editDrop, setEditDrop] = useState('');
  const [editTravelDate, setEditTravelDate] = useState('');
  const [editReturnDate, setEditReturnDate] = useState('');
  const [editPickupTime, setEditPickupTime] = useState('');
  const [editDistance, setEditDistance] = useState('');
  const [editFare, setEditFare] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Edit Customer Details
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [editCustName, setEditCustName] = useState('');
  const [editCustPhone, setEditCustPhone] = useState('');
  const [editCustEmail, setEditCustEmail] = useState('');
  const [editCustState, setEditCustState] = useState('');
  const [editCustGstin, setEditCustGstin] = useState('');

  const fetchBooking = async () => {
    if (!id) return;
    setLoading(true);
    try {
      let { data, error } = await supabase
        .from('cab_bookings')
        .select('*, bookings(*)')
        .eq('booking_id', id)
        .maybeSingle();

      if (!data && !error) {
        const res = await supabase
          .from('cab_bookings')
          .select('*, bookings(*)')
          .eq('id', id)
          .maybeSingle();
        data = res.data;
        error = res.error;
      }

      if (error || !data) {
        setBooking(null);
        setLoading(false);
        return;
      }

      const profileIds = [data.hub_partner_id, data.traveller_id].filter(Boolean);
      const [profilesRes, driverRes] = await Promise.all([
        profileIds.length > 0
          ? supabase.from('profiles').select('id, full_name, email_encrypted, phone').in('id', profileIds)
          : Promise.resolve({ data: [] }),
        data.driver_id
          ? supabase.from('hub_drivers').select('id, driver_name').eq('id', data.driver_id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      if (profilesRes.data) {
        await Promise.all(
          profilesRes.data.map(async (p: any) => {
            if (p.email_encrypted) {
              p.email = await safeDecrypt(p.email_encrypted, { table: 'profiles', column: 'email', recordId: p.id });
            }
          })
        );
      }

      const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));
      const parsedNotes = parseBookingNotes(data.bookings?.notes);

      const enriched = {
        ...data,
        parsedNotes,
        customer_name: data.customer_name || parsedNotes?.primaryGuest?.name || profileMap.get(data.traveller_id)?.full_name || '',
        customer_phone: data.customer_phone || parsedNotes?.primaryGuest?.phone || profileMap.get(data.traveller_id)?.phone || '',
        customer_email: parsedNotes?.primaryGuest?.email || data.customer_email || profileMap.get(data.traveller_id)?.email || '',
        customer_state: parsedNotes?.primaryGuest?.state || '',
        customer_gstin: parsedNotes?.primaryGuest?.gstin || '',
        booking_status: data.booking_status || data.bookings?.status || 'pending',
        payment_status: data.payment_status || data.bookings?.payment_status || 'pending',
        fare_amount: Number(data.fare_amount ?? data.bookings?.total_price ?? 0),
        hub_partner: profileMap.get(data.hub_partner_id) || null,
        traveller: profileMap.get(data.traveller_id) || null,
        driver: driverRes.data || null,
      };

      setBooking(enriched);
      setLinkAmount(String(enriched.fare_amount || 0));
    } catch (err) {
      console.error('[AdminCabBookingDetails]', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBooking();
    supabase
      .from('hubs')
      .select('id, uuid, hub_name')
      .order('hub_name')
      .then(({ data }) => {
        if (data) setHubsList(data as any);
      });
  }, [id]);

  const handleUpdateStatus = async (field: 'booking_status' | 'payment_status', value: string) => {
    if (!booking) return;
    setUpdatingStatus(true);
    try {
      const cabPatch = { [field]: value };
      const bookingsField = field === 'booking_status' ? 'status' : 'payment_status';
      const [cabRes, bookRes] = await Promise.all([
        supabase.from('cab_bookings').update(cabPatch as any).eq('id', booking.id),
        booking.booking_id
          ? supabase.from('bookings').update({ [bookingsField]: value } as any).eq('id', booking.booking_id)
          : Promise.resolve({ error: null }),
      ]);
      if (cabRes.error) throw cabRes.error;
      if (bookRes.error) throw bookRes.error;

      setBooking((prev: any) => (prev ? { ...prev, [field]: value } : null));
      toast.success(`Updated ${field === 'booking_status' ? 'booking' : 'payment'} status to ${value}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const startEditTrip = () => {
    if (!booking) return;
    const notesObj = booking.parsedNotes || {};
    setEditServiceType(booking.booking_source || 'local_cab');
    setEditBookingType(booking.booking_type || '');
    setEditCabType(booking.cab_type || 'Sedan');
    setEditHubId(notesObj.hubId || 'head_office');
    setEditPickup(booking.pickup_location || '');
    setEditDrop(booking.drop_location || '');
    setEditTravelDate(booking.travel_date ? String(booking.travel_date).slice(0, 10) : '');
    setEditReturnDate(booking.return_date ? String(booking.return_date).slice(0, 10) : '');
    setEditPickupTime(booking.pickup_time || '');
    setEditDistance(booking.distance_km != null ? String(booking.distance_km) : '');
    setEditFare(String(Number(booking.fare_amount || 0)));
    setEditNotes(notesObj.adminNote || booking.special_instructions || '');
    setEditingTrip(true);
  };

  const handleSaveTrip = async () => {
    if (!booking) return;
    setSavingTrip(true);
    try {
      const fare = Number(editFare || 0);
      const dist = editDistance ? Number(editDistance) : 0;
      const matchedHub = editHubId !== 'head_office' ? hubsList.find((h) => h.id === editHubId) : null;
      const branchLabel = matchedHub ? matchedHub.hub_name : 'Head Office';

      const updatedNotes = {
        ...(booking.parsedNotes || {}),
        branch: branchLabel,
        hubId: matchedHub?.id || null,
        adminNote: editNotes.trim() || undefined,
      };

      const cabPatch: Record<string, any> = {
        booking_source: editServiceType,
        booking_type: editBookingType.trim() || (editServiceType === 'outstation_cab' ? 'Outstation' : editServiceType === 'airport_cab' ? 'Airport' : 'Local'),
        cab_type: editCabType.trim() || 'Sedan',
        pickup_location: editPickup.trim(),
        drop_location: editDrop.trim() || editPickup.trim(),
        travel_date: editTravelDate || null,
        return_date: editReturnDate || null,
        pickup_time: editPickupTime.trim() || null,
        distance_km: dist,
        fare_amount: fare,
        special_instructions: editNotes.trim() || null,
        state: editServiceType === 'outstation_cab' ? 'Outstation' : 'Local',
        assigned_hub_uuid: matchedHub?.uuid || null,
      };

      const bookingsPatch: Record<string, any> = {
        listing_type: editServiceType,
        start_date: editTravelDate || booking.bookings?.start_date,
        end_date: editReturnDate || editTravelDate || booking.bookings?.end_date,
        total_price: fare,
        base_amount: fare,
        notes: JSON.stringify(updatedNotes),
      };

      const [cabRes, bookRes] = await Promise.all([
        supabase.from('cab_bookings').update(cabPatch as any).eq('id', booking.id),
        booking.booking_id
          ? supabase.from('bookings').update(bookingsPatch as any).eq('id', booking.booking_id)
          : Promise.resolve({ error: null }),
      ]);
      if (cabRes.error) throw cabRes.error;
      if (bookRes.error) throw bookRes.error;

      setBooking((prev: any) =>
        prev ? { ...prev, ...cabPatch, parsedNotes: updatedNotes, bookings: { ...(prev.bookings || {}), ...bookingsPatch } } : null
      );
      setLinkAmount(String(fare));
      setEditingTrip(false);
      toast.success('Cab booking details updated.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update cab booking details');
    } finally {
      setSavingTrip(false);
    }
  };

  const startEditCustomer = () => {
    if (!booking) return;
    setEditCustName(booking.customer_name || '');
    setEditCustPhone(booking.customer_phone || '');
    setEditCustEmail(booking.customer_email || '');
    setEditCustState(booking.customer_state || '');
    setEditCustGstin(booking.customer_gstin || '');
    setEditingCustomer(true);
  };

  const handleSaveCustomer = async () => {
    if (!booking) return;
    if (!editCustName.trim()) {
      toast.error('Customer name is required.');
      return;
    }
    setSavingCustomer(true);
    try {
      const updatedNotes = {
        ...(booking.parsedNotes || {}),
        primaryGuest: {
          name: editCustName.trim(),
          phone: editCustPhone.trim(),
          email: editCustEmail.trim() || undefined,
          state: editCustState.trim() || undefined,
          gstin: editCustGstin.trim().toUpperCase() || undefined,
        },
      };

      const [cabRes, bookRes] = await Promise.all([
        supabase
          .from('cab_bookings')
          .update({
            customer_name: editCustName.trim(),
            customer_phone: editCustPhone.trim() || null,
            customer_email: editCustEmail.trim() || null,
          } as any)
          .eq('id', booking.id),
        booking.booking_id
          ? supabase.from('bookings').update({ notes: JSON.stringify(updatedNotes) } as any).eq('id', booking.booking_id)
          : Promise.resolve({ error: null }),
      ]);
      if (cabRes.error) throw cabRes.error;
      if (bookRes.error) throw bookRes.error;

      setBooking((prev: any) =>
        prev
          ? {
              ...prev,
              customer_name: editCustName.trim(),
              customer_phone: editCustPhone.trim(),
              customer_email: editCustEmail.trim(),
              customer_state: editCustState.trim(),
              customer_gstin: editCustGstin.trim().toUpperCase(),
              parsedNotes: updatedNotes,
            }
          : null
      );
      setEditingCustomer(false);
      toast.success('Customer details updated.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update customer details');
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleGeneratePaymentLink = async () => {
    if (!booking) return;
    const amt = Number(linkAmount);
    if (!amt || amt <= 0) {
      toast.error('Enter a valid amount to generate a payment link');
      return;
    }
    setCreatingLink(true);
    try {
      const orderNo = formatOrderNumber(
        {
          id: booking.booking_id || booking.id,
          listing_type: booking.booking_source || 'local_cab',
          booking_source: booking.booking_source,
          booking_channel: booking.bookings?.booking_channel,
          notes: booking.bookings?.notes,
          created_at: booking.created_at,
        },
        orderConfig
      );
      const { data, error } = await supabase.functions.invoke('create-razorpay-payment-link', {
        body: {
          booking_id: booking.booking_id || booking.id,
          booking_type: 'cab',
          amount: amt,
          customer_name: booking.customer_name || 'Guest',
          customer_email: booking.customer_email || undefined,
          customer_phone: booking.customer_phone || undefined,
          description: `Cab Booking ${orderNo} — ${booking.pickup_location || ''} to ${booking.drop_location || ''}`,
        },
      });
      if (error || !data?.short_url) {
        throw new Error(error?.message || data?.error || 'Could not create payment link');
      }
      setGeneratedLink({ id: data.payment_link_id, url: data.short_url, amount: amt });
      toast.success('Razorpay payment link & QR generated!');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate Razorpay payment link');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleCheckPaymentStatus = async () => {
    if (!generatedLink?.id || !booking) return;
    setCreatingLink(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-razorpay-payment-link', {
        body: {
          action: 'check_status',
          payment_link_id: generatedLink.id,
          booking_id: booking.booking_id || booking.id,
          booking_type: 'cab',
        },
      });
      if (error) throw error;
      if (data?.status === 'paid') {
        await supabase
          .from('cab_bookings')
          .update({ payment_status: 'completed', booking_status: 'confirmed' } as any)
          .eq('id', booking.id);
        setBooking((prev: any) =>
          prev ? { ...prev, payment_status: 'completed', booking_status: 'confirmed' } : null
        );
        toast.success('Payment received! Cab booking marked as completed & confirmed.');
      } else {
        toast.info(`Current Razorpay link status: ${data?.status || 'created'}`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to check payment status');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleCopyLink = () => {
    if (!generatedLink?.url) return;
    navigator.clipboard.writeText(generatedLink.url);
    toast.success('Payment link copied!');
  };

  const handleWhatsAppShare = () => {
    if (!generatedLink?.url || !booking) return;
    const orderNo = formatOrderNumber(
      {
        id: booking.booking_id || booking.id,
        listing_type: booking.booking_source || 'local_cab',
        booking_source: booking.booking_source,
        booking_channel: booking.bookings?.booking_channel,
        notes: booking.bookings?.notes,
        created_at: booking.created_at,
      },
      orderConfig
    );
    const rawPhone = String(booking.customer_phone || '').replace(/\D/g, '');
    const waPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const text = encodeURIComponent(
      `Hi ${booking.customer_name || 'Guest'},\n\nPlease complete your payment of ₹${generatedLink.amount.toLocaleString('en-IN')} for your Wings Cab Booking (${orderNo}).\nRoute: ${booking.pickup_location || '—'} → ${booking.drop_location || '—'}\n\nPayment Link: ${generatedLink.url}\n\nThank you for travelling with Wings!`
    );
    window.open(waPhone ? `https://wa.me/${waPhone}?text=${text}` : `https://wa.me/?text=${text}`, '_blank');
  };

  const handleDownloadQR = () => {
    const canvas = document.getElementById('cab-booking-qr-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `cab-payment-qr-${booking?.booking_id?.slice(0, 8) || 'booking'}.png`;
    a.click();
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" onClick={() => navigate(backPath)} className="gap-2">
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <Card><CardContent className="p-8 text-center text-muted-foreground">Cab booking not found.</CardContent></Card>
      </div>
    );
  }

  const orderNo = formatOrderNumber(
    {
      id: booking.booking_id || booking.id,
      listing_type: booking.booking_source || 'local_cab',
      booking_source: booking.booking_source,
      booking_channel: booking.bookings?.booking_channel,
      notes: booking.bookings?.notes,
      created_at: booking.created_at,
    },
    orderConfig
  );

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate(backPath)} className="gap-1.5 rounded-xl">
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
          <div>
            <h1 className="text-2xl font-black tracking-tight flex items-center gap-2 flex-wrap">
              {title}
              <Badge variant="secondary" className="font-mono text-xs">{orderNo}</Badge>
            </h1>
            <p className="text-xs text-muted-foreground font-mono">
              ID: {booking.booking_id?.slice(0, 8).toUpperCase()}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          className="gap-2 rounded-xl"
          onClick={() =>
            generateInvoicePDF({
              ...booking,
              id: booking.booking_id || booking.id,
              listing_type: booking.booking_source || 'local_cab',
              service_title: `${booking.cab_type || 'Cab'} — ${booking.pickup_location || ''} to ${booking.drop_location || ''}`,
              base_amount: Number(booking.fare_amount || 0),
              final_amount: Number(booking.fare_amount || 0),
              notes: booking.bookings?.notes,
            })
          }
        >
          <FileText className="h-4 w-4" />
          Download GST Invoice
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Order & Status Controls + Trip Editor */}
          <Card className="rounded-2xl">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base">Order &amp; Status Controls</CardTitle>
              {!editingTrip ? (
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={startEditTrip}>
                  <Edit2 className="h-3.5 w-3.5" /> Edit Details
                </Button>
              ) : (
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" size="sm" className="h-8 text-xs gap-1" onClick={() => setEditingTrip(false)}>
                    <X className="h-3.5 w-3.5" /> Cancel
                  </Button>
                  <Button type="button" size="sm" className="h-8 text-xs gap-1" disabled={savingTrip} onClick={handleSaveTrip}>
                    {savingTrip ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Save
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className={`text-xs capitalize ${PAYMENT_COLOR[booking.payment_status?.toLowerCase()] ?? ''}`}>
                  Payment: {booking.payment_status}
                </Badge>
                <Badge variant="outline" className={`text-xs capitalize ${STATUS_COLOR[booking.booking_status?.toLowerCase()] ?? ''}`}>
                  Booking: {booking.booking_status}
                </Badge>
                {booking.parsedNotes?.branch && (
                  <Badge variant="secondary" className="text-xs">{booking.parsedNotes.branch}</Badge>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">Booking Status</p>
                  <Select
                    disabled={updatingStatus}
                    value={booking.booking_status || 'pending'}
                    onValueChange={(val) => handleUpdateStatus('booking_status', val)}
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
                    value={booking.payment_status || 'pending'}
                    onValueChange={(val) => handleUpdateStatus('payment_status', val)}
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

              {editingTrip ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Cab Service Type</label>
                    <Select value={editServiceType} onValueChange={setEditServiceType}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="local_cab">Local Rental</SelectItem>
                        <SelectItem value="airport_cab">Airport Transfer</SelectItem>
                        <SelectItem value="outstation_cab">Outstation Cab</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Vehicle Type</label>
                    <Input value={editCabType} onChange={(e) => setEditCabType(e.target.value)} placeholder="Sedan / SUV / Innova" />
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
                    <label className="text-xs font-semibold text-muted-foreground">Trip Label</label>
                    <Input value={editBookingType} onChange={(e) => setEditBookingType(e.target.value)} placeholder="One Way / Round Trip / Local" />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-semibold text-muted-foreground">Pickup Location</label>
                    <Input value={editPickup} onChange={(e) => setEditPickup(e.target.value)} />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-semibold text-muted-foreground">Drop Location</label>
                    <Input value={editDrop} onChange={(e) => setEditDrop(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Travel Date</label>
                    <DatePickerPopover value={editTravelDate} onChange={setEditTravelDate} placeholder="Select date" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Return Date (Optional)</label>
                    <DatePickerPopover value={editReturnDate} onChange={setEditReturnDate} placeholder="Optional" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Pickup Time</label>
                    <TimePickerPopover value={editPickupTime} onChange={setEditPickupTime} placeholder="Pick time" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Distance (km)</label>
                    <Input type="number" min={0} value={editDistance} onChange={(e) => setEditDistance(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Total Fare (₹)</label>
                    <Input type="number" min={0} value={editFare} onChange={(e) => setEditFare(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Notes / Instructions</label>
                    <Input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t text-xs">
                  <div>
                    <span className="text-muted-foreground">Vehicle</span>
                    <p className="font-medium mt-0.5">{booking.cab_type || '—'}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Trip Type</span>
                    <p className="font-medium mt-0.5">{booking.booking_type || booking.booking_source || 'Cab'}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Total Fare</span>
                    <p className="font-bold text-primary mt-0.5">₹{Number(booking.fare_amount || 0).toLocaleString('en-IN')}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Travel Date</span>
                    <p className="font-medium mt-0.5">
                      {booking.travel_date ? format(new Date(booking.travel_date), 'dd MMM yyyy') : '—'}
                      {booking.pickup_time ? ` · ${booking.pickup_time}` : ''}
                    </p>
                  </div>
                  {booking.return_date && (
                    <div>
                      <span className="text-muted-foreground">Return Date</span>
                      <p className="font-medium mt-0.5">{format(new Date(booking.return_date), 'dd MMM yyyy')}</p>
                    </div>
                  )}
                  <div>
                    <span className="text-muted-foreground">Distance</span>
                    <p className="font-medium mt-0.5">{booking.distance_km ? `${booking.distance_km} km` : '—'}</p>
                  </div>
                  {(booking.parsedNotes?.adminNote || booking.special_instructions) && (
                    <div className="col-span-full">
                      <span className="text-muted-foreground">Notes:</span>{' '}
                      <span>{booking.parsedNotes?.adminNote || booking.special_instructions}</span>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Route & Assignment Card */}
          <Card className="rounded-2xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" /> Route &amp; Assignment
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex gap-2 items-start">
                <span className="text-green-600 font-bold min-w-[56px]">Pickup:</span>
                <span>{booking.pickup_location || '—'}</span>
              </div>
              <div className="flex gap-2 items-start">
                <span className="text-red-600 font-bold min-w-[56px]">Drop:</span>
                <span>{booking.drop_location || '—'}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t text-xs">
                <div>
                  <span className="text-muted-foreground">Hub Partner</span>
                  <p className="font-medium mt-0.5">{booking.hub_partner?.full_name || 'Unassigned'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Driver</span>
                  <p className="font-medium mt-0.5">{booking.driver?.driver_name || 'Unassigned'}</p>
                </div>
              </div>
              {booking.pickup_latitude && booking.pickup_longitude && (
                <div className="pt-2 border-t">
                  <iframe
                    width="100%"
                    height="180"
                    className="rounded-xl border"
                    src={
                      booking.drop_latitude && booking.drop_longitude
                        ? `https://maps.google.com/maps?saddr=${booking.pickup_latitude},${booking.pickup_longitude}&daddr=${booking.drop_latitude},${booking.drop_longitude}&output=embed`
                        : `https://maps.google.com/maps?q=${booking.pickup_latitude},${booking.pickup_longitude}&output=embed`
                    }
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Customer Details Card */}
          <Card className="rounded-2xl">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <User className="h-4 w-4 text-primary" /> Customer &amp; Billing Info
              </CardTitle>
              {!editingCustomer ? (
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={startEditCustomer}>
                  <Edit2 className="h-3.5 w-3.5" /> Edit Customer
                </Button>
              ) : (
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" size="sm" className="h-8 text-xs gap-1" onClick={() => setEditingCustomer(false)}>
                    <X className="h-3.5 w-3.5" /> Cancel
                  </Button>
                  <Button type="button" size="sm" className="h-8 text-xs gap-1" disabled={savingCustomer} onClick={handleSaveCustomer}>
                    {savingCustomer ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Save
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="text-sm">
              {editingCustomer ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Name *</label>
                    <Input value={editCustName} onChange={(e) => setEditCustName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Phone</label>
                    <Input value={editCustPhone} onChange={(e) => setEditCustPhone(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Email</label>
                    <Input value={editCustEmail} onChange={(e) => setEditCustEmail(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">State</label>
                    <Input value={editCustState} onChange={(e) => setEditCustState(e.target.value)} />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-semibold text-muted-foreground">GSTIN (Optional)</label>
                    <Input value={editCustGstin} onChange={(e) => setEditCustGstin(e.target.value)} />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-muted-foreground">Name</span>
                    <p className="font-medium mt-0.5">{booking.customer_name || '—'}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Phone</span>
                    <p className="font-medium mt-0.5">{booking.customer_phone || '—'}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Email</span>
                    <p className="font-medium mt-0.5">{booking.customer_email || '—'}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">State / GSTIN</span>
                    <p className="font-medium mt-0.5">
                      {booking.customer_state || '—'}
                      {booking.customer_gstin ? ` · ${booking.customer_gstin}` : ''}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Payment Link & QR Code */}
        <div className="space-y-6">
          <Card className="rounded-2xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Link2 className="h-4 w-4 text-primary" /> Payment Link &amp; QR
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground">Amount (₹)</p>
                <Input
                  type="number"
                  min={1}
                  value={linkAmount}
                  onChange={(e) => setLinkAmount(e.target.value)}
                  placeholder="Enter amount"
                />
              </div>

              <Button
                type="button"
                className="w-full gap-2"
                disabled={creatingLink}
                onClick={handleGeneratePaymentLink}
              >
                {creatingLink ? <Loader2 className="h-4 w-4 animate-spin" /> : <Car className="h-4 w-4" />}
                Generate Payment Link &amp; QR
              </Button>

              {generatedLink && (
                <div className="space-y-3 pt-3 border-t">
                  <div className="flex flex-col items-center p-4 bg-white rounded-xl border">
                    <QRCodeCanvas
                      id="cab-booking-qr-canvas"
                      value={generatedLink.url}
                      size={170}
                      includeMargin
                    />
                    <p className="text-xs text-gray-600 mt-2 font-medium">
                      Scan to pay ₹{generatedLink.amount.toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2 text-xs">
                    <span className="truncate flex-1 font-mono">{generatedLink.url}</span>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={handleCopyLink}>
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-green-700 border-green-200 hover:bg-green-50"
                      onClick={handleWhatsAppShare}
                    >
                      <Share2 className="h-3.5 w-3.5" /> WhatsApp
                    </Button>
                    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={handleDownloadQR}>
                      <Download className="h-3.5 w-3.5" /> Save QR
                    </Button>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full gap-1.5"
                    disabled={creatingLink}
                    onClick={handleCheckPaymentStatus}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Check Payment Status
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
