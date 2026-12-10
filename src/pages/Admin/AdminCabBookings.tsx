import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDistanceToNow, format } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Car, MapPin, User, IndianRupee } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { safeDecrypt } from '@/lib/crypto';
import { DEFAULT_ORDER_NUMBER_CONFIG, fetchOrderNumberConfig, formatOrderNumber } from '@/lib/orderNumber';

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-700',
  confirmed: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};

export default function AdminCabBookings() {
  const navigate = useNavigate();
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedBooking, setSelectedBooking] = useState<any>(null);

  const { data: orderConfig } = useQuery({
    queryKey: ['admin', 'order-number-config'],
    queryFn: () => fetchOrderNumberConfig(true),
  });

  const formatCabOrderNo = (b: any) =>
    formatOrderNumber(
      {
        id: b?.booking_id || b?.id,
        listing_type: b?.booking_source || 'cab',
        booking_source: b?.booking_source,
        booking_channel: b?.bookings?.booking_channel,
        notes: b?.bookings?.notes,
        created_at: b?.created_at,
      },
      orderConfig || DEFAULT_ORDER_NUMBER_CONFIG
    );

  const { data: bookings, isLoading } = useQuery({
    queryKey: ['admin', 'cab-bookings', typeFilter, statusFilter],
    queryFn: async () => {
      let query = supabase
        .from('cab_bookings')
        .select('*, bookings(notes)')
        .not('booking_type', 'ilike', '%Outstation%')
        .order('created_at', { ascending: false });

      if (typeFilter && typeFilter !== 'all') {
        query = query.ilike('booking_type', `%${typeFilter}%`);
      }
      if (statusFilter && statusFilter !== 'all') {
        query = query.eq('booking_status', statusFilter);
      }

      const { data, error } = await query;
      if (error) {
        console.error("Cab bookings fetch error:", error);
        return [];
      }
      
      const bookingsList = data ?? [];
      
      // Fetch related profiles and drivers
      const profileIds = [...new Set([
        ...bookingsList.map(b => b.hub_partner_id),
        ...bookingsList.map(b => b.traveller_id)
      ].filter(Boolean))];
      const driverIds = [...new Set(bookingsList.map(b => b.driver_id).filter(Boolean))];
      
      const [profilesRes, driversRes] = await Promise.all([
        profileIds.length > 0 
          ? supabase.from('profiles').select('id, full_name, email_encrypted, phone').in('id', profileIds)
          : Promise.resolve({ data: [] }),
        driverIds.length > 0
          ? supabase.from('hub_drivers').select('id, driver_name').in('id', driverIds)
          : Promise.resolve({ data: [] })
      ]);
      
      if (profilesRes.data) {
        await Promise.all(profilesRes.data.map(async (p: any) => {
          if (p.email_encrypted) {
            p.email = await safeDecrypt(p.email_encrypted, { table: 'profiles', column: 'email', recordId: p.id });
          }
        }));
      }

      const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));
      const driverMap = new Map((driversRes.data || []).map((d: any) => [d.id, d]));
      
      return bookingsList.map(b => {
        let parsedNotes = null;
        try {
          if (b.bookings?.notes) parsedNotes = typeof b.bookings.notes === 'string' ? JSON.parse(b.bookings.notes) : b.bookings.notes;
        } catch (e) {}

        return {
          ...b,
          customer_email: parsedNotes?.primaryGuest?.email || b.customer_email,
          hub_partner: profileMap.get(b.hub_partner_id) || null,
          traveller: profileMap.get(b.traveller_id) || null,
          driver: driverMap.get(b.driver_id) || null
        };
      });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
          <Car className="h-6 w-6 text-[#005445]" /> Airport & Local Rentals
        </h1>
        <p className="text-muted-foreground text-sm mt-1">Monitor all Airport and Local Rental Cab bookings.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-48"><SelectValue placeholder="Booking Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="Airport">Airport Transfer</SelectItem>
            <SelectItem value="4 Hours">4HRS Local Rental</SelectItem>
            <SelectItem value="8 Hours">8HRS Local Rental</SelectItem>
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="confirmed">Confirmed</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>

        {(typeFilter && typeFilter !== 'all' || statusFilter && statusFilter !== 'all') && (
          <Button variant="ghost" size="sm" onClick={() => { setTypeFilter(''); setStatusFilter(''); }}>
            Clear filters
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="p-6 space-y-3">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden divide-y">
                {(bookings ?? []).length === 0 ? (
                  <p className="text-center py-10 text-sm text-muted-foreground">No cab bookings match the current filters.</p>
                ) : (
                  (bookings ?? []).map((b: any) => (
                    <div
                      key={b.booking_id}
                      onClick={() => navigate(`/admin/cab-bookings/${b.booking_id}`)}
                      className="p-4 space-y-2 active:bg-muted/50 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <code className="text-[11px] font-mono text-muted-foreground">{formatCabOrderNo(b)}</code>
                            <Badge variant="outline" className="text-[10px] capitalize">{b.booking_type || 'Cab'}</Badge>
                          </div>
                          <p className="font-semibold text-sm truncate mt-0.5">{b.customer_name || b.traveller?.full_name || '—'}</p>
                          <p className="text-xs text-muted-foreground">{b.customer_phone || b.traveller?.phone || ''}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-bold text-sm text-[#005445]">₹{Number(b.fare_amount ?? 0).toLocaleString('en-IN')}</p>
                          <Badge variant="outline" className={`text-[10px] capitalize mt-0.5 ${STATUS_COLORS[b.booking_status]}`}>{b.booking_status}</Badge>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {b.pickup_location ?? '—'} → {b.drop_location ?? '—'}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                        <span>{b.cab_type ?? 'Cab'} · {formatDistanceToNow(new Date(b.created_at), { addSuffix: true })}</span>
                        <Button variant="outline" size="sm" className="h-7 text-xs">View Details</Button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Booking ID</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Pickup</TableHead>
                  <TableHead>Drop</TableHead>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Hub Partner</TableHead>
                  <TableHead>Driver</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(bookings ?? []).length === 0 && (
                  <TableRow><TableCell colSpan={12} className="text-center py-10 text-muted-foreground">No cab bookings match the current filters.</TableCell></TableRow>
                )}
                {(bookings ?? []).map((b: any) => (
                  <TableRow
                    key={b.booking_id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => navigate(`/admin/cab-bookings/${b.booking_id}`)}
                  >
                    <TableCell><code className="text-xs font-mono text-muted-foreground">{formatCabOrderNo(b)}</code></TableCell>
                    <TableCell className="text-xs font-medium">
                      <div className="flex flex-col">
                        <span>{b.customer_name || b.traveller?.full_name || '—'}</span>
                        <span className="text-[10px] text-muted-foreground">{b.customer_phone || b.traveller?.phone || ''}</span>
                        <span className="text-[10px] text-muted-foreground">{b.customer_email || b.traveller?.email || ''}</span>
                      </div>
                    </TableCell>
                    <TableCell><Badge variant="outline" className="text-[10px] capitalize">{b.booking_type || 'Cab'}</Badge></TableCell>
                    <TableCell className="text-xs max-w-[150px] truncate" title={b.pickup_location}>{b.pickup_location ?? '—'}</TableCell>
                    <TableCell className="text-xs max-w-[150px] truncate" title={b.drop_location}>{b.drop_location ?? '—'}</TableCell>
                    <TableCell className="text-xs">{b.cab_type ?? '—'}</TableCell>
                    <TableCell className="text-xs">{b.hub_partner?.full_name ?? <span className="text-muted-foreground italic">Unassigned</span>}</TableCell>
                    <TableCell className="text-xs">{b.driver?.driver_name ?? <span className="text-muted-foreground italic">Unassigned</span>}</TableCell>
                    <TableCell className="text-xs font-semibold">₹{Number(b.fare_amount ?? 0).toLocaleString('en-IN')}</TableCell>
                    <TableCell><Badge variant="outline" className={`text-[10px] capitalize ${STATUS_COLORS[b.booking_status]}`}>{b.booking_status}</Badge></TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(b.created_at), { addSuffix: true })}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                       <Button variant="outline" size="sm" className="text-xs" onClick={() => navigate(`/admin/cab-bookings/${b.booking_id}`)}>View Details</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selectedBooking} onOpenChange={(open) => !open && setSelectedBooking(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Car className="h-5 w-5 text-[#005445]" />
              Cab Booking Details
            </DialogTitle>
            <DialogDescription>
              Order ID: {selectedBooking ? formatCabOrderNo(selectedBooking) : '—'}
            </DialogDescription>
          </DialogHeader>
          
          {selectedBooking && (
            <div className="space-y-6 mt-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-3 bg-muted/30 p-4 rounded-xl border border-border">
                  <h4 className="font-semibold flex items-center gap-2 text-sm">
                    <User className="h-4 w-4 text-muted-foreground" /> Customer Info
                  </h4>
                  <div className="text-sm space-y-1">
                    <p><span className="text-muted-foreground">Name:</span> {selectedBooking.customer_name || selectedBooking.traveller?.full_name || '—'}</p>
                    <p><span className="text-muted-foreground">Phone:</span> {selectedBooking.customer_phone || selectedBooking.traveller?.phone || '—'}</p>
                    <p><span className="text-muted-foreground">Email:</span> {selectedBooking.customer_email || selectedBooking.traveller?.email || '—'}</p>
                  </div>
                </div>
                
                <div className="space-y-3 bg-muted/30 p-4 rounded-xl border border-border">
                  <h4 className="font-semibold flex items-center gap-2 text-sm">
                    <Car className="h-4 w-4 text-muted-foreground" /> Trip Information
                  </h4>
                  <div className="text-sm space-y-1">
                    <p><span className="text-muted-foreground">Trip Type:</span> {selectedBooking.booking_type || 'Cab'}</p>
                    <p><span className="text-muted-foreground">Vehicle:</span> {selectedBooking.cab_type || '—'}</p>
                    <p><span className="text-muted-foreground">Travel Date:</span> {selectedBooking.travel_date ? format(new Date(selectedBooking.travel_date), 'dd MMM yyyy, hh:mm a') : '—'}</p>
                    {selectedBooking.return_date && (
                      <p><span className="text-muted-foreground">Return Date:</span> {format(new Date(selectedBooking.return_date), 'dd MMM yyyy')}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-muted/30 p-4 rounded-xl border border-border space-y-3">
                <h4 className="font-semibold flex items-center gap-2 text-sm">
                  <MapPin className="h-4 w-4 text-muted-foreground" /> Route Details
                </h4>
                <div className="text-sm space-y-2">
                  <div className="flex gap-2 items-start">
                    <span className="text-green-600 font-bold mt-0.5">Pickup:</span>
                    <span>{selectedBooking.pickup_location || '—'}</span>
                  </div>
                  <div className="flex gap-2 items-start">
                    <span className="text-red-600 font-bold mt-0.5">Drop:</span>
                    <span>{selectedBooking.drop_location || '—'}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-muted-foreground">Distance:</span>
                    <span className="font-medium">{selectedBooking.distance_km ? `${selectedBooking.distance_km} km` : '—'}</span>
                  </div>
                </div>
                {selectedBooking.pickup_latitude && selectedBooking.pickup_longitude && (
                  <div className="mt-3 pt-3 border-t border-border">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">🗺️ Route Map Preview</p>
                    <div className="rounded-xl overflow-hidden border border-border/50 bg-background">
                      <iframe 
                        width="100%" 
                        height="180" 
                        style={{ border: 0 }} 
                        src={selectedBooking.drop_latitude && selectedBooking.drop_longitude 
                          ? `https://maps.google.com/maps?saddr=${selectedBooking.pickup_latitude},${selectedBooking.pickup_longitude}&daddr=${selectedBooking.drop_latitude},${selectedBooking.drop_longitude}&output=embed`
                          : `https://maps.google.com/maps?q=${selectedBooking.pickup_latitude},${selectedBooking.pickup_longitude}&output=embed`} 
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-3 bg-muted/30 p-4 rounded-xl border border-border">
                  <h4 className="font-semibold flex items-center gap-2 text-sm">
                    <User className="h-4 w-4 text-muted-foreground" /> Assignment
                  </h4>
                  <div className="text-sm space-y-1">
                    <p><span className="text-muted-foreground">Hub Partner:</span> {selectedBooking.hub_partner?.full_name || 'Unassigned'}</p>
                    <p><span className="text-muted-foreground">Driver:</span> {selectedBooking.driver?.driver_name || 'Unassigned'}</p>
                    <p className="mt-2"><Badge variant="outline" className={STATUS_COLORS[selectedBooking.assignment_status] || ''}>{selectedBooking.assignment_status || 'Unassigned'}</Badge></p>
                  </div>
                </div>

                <div className="space-y-3 bg-muted/30 p-4 rounded-xl border border-border">
                  <h4 className="font-semibold flex items-center gap-2 text-sm">
                    <IndianRupee className="h-4 w-4 text-muted-foreground" /> Payment Details
                  </h4>
                  <div className="text-sm space-y-1">
                    <p className="flex justify-between">
                      <span className="text-muted-foreground">Base Fare:</span> 
                      <span>₹{Number(selectedBooking.base_fare || 0).toLocaleString('en-IN')}</span>
                    </p>
                    <p className="flex justify-between">
                      <span className="text-muted-foreground">GST ({selectedBooking.gst_percentage || 0}%):</span> 
                      <span>₹{Number(selectedBooking.gst_amount || 0).toLocaleString('en-IN')}</span>
                    </p>
                    <Separator className="my-1" />
                    <p className="flex justify-between font-bold text-base mt-2">
                      <span>Total Amount:</span> 
                      <span className="text-[#005445] font-black">₹{Number(selectedBooking.fare_amount || 0).toLocaleString('en-IN')}</span>
                    </p>
                    <div className="mt-3 flex gap-2">
                      <Badge variant="outline" className={STATUS_COLORS[selectedBooking.payment_status] || ''}>Payment: {selectedBooking.payment_status || 'Pending'}</Badge>
                      <Badge variant="outline" className={STATUS_COLORS[selectedBooking.booking_status] || ''}>Status: {selectedBooking.booking_status}</Badge>
                    </div>
                  </div>
                </div>
              </div>

            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
