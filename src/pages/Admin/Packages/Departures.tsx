import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DatePickerPopover } from '@/components/ui/date-picker';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import {
  ExperienceUrgencyConfig,
  UrgencyDisplayMode,
  computeDisplaySeatUrgency,
  fetchExperienceUrgencyConfig,
  readCachedExperienceUrgencyConfig,
  saveExperienceUrgencyConfig,
} from '@/lib/experienceUrgency';
import { Flame, Loader2, Pencil, Save, Search, Trash2, Users } from 'lucide-react';

export default function Departures() {
  const { toast } = useToast();
  const [departures, setDepartures] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [scheduleTab, setScheduleTab] = useState<'upcoming' | 'past'>('upcoming');
  const [urgencyConfig, setUrgencyConfig] = useState<ExperienceUrgencyConfig>(() =>
    readCachedExperienceUrgencyConfig()
  );
  const [savingUrgency, setSavingUrgency] = useState(false);

  // Edit dialog state
  const [editingDep, setEditingDep] = useState<any | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editCapacity, setEditCapacity] = useState(20);
  const [editStatus, setEditStatus] = useState('open');
  const [saving, setSaving] = useState(false);

  // Manifest dialog state
  const [manifestDep, setManifestDep] = useState<any | null>(null);
  const [manifestBookings, setManifestBookings] = useState<any[]>([]);
  const [loadingManifest, setLoadingManifest] = useState(false);

  useEffect(() => {
    void fetchDepartures();
    fetchExperienceUrgencyConfig().then(setUrgencyConfig);
  }, []);

  const handleSaveUrgency = async () => {
    setSavingUrgency(true);
    try {
      await saveExperienceUrgencyConfig(urgencyConfig);
      toast({
        title: 'Urgency settings saved',
        description: 'Dynamic seat display updated across all experience pages.',
      });
    } finally {
      setSavingUrgency(false);
    }
  };

  const fetchDepartures = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('package_departures')
      .select(`
        id, package_id, departure_date, capacity, booked_seats, status,
        tour_packages(name, destination)
      `)
      .order('departure_date', { ascending: true });

    if (!error && data) {
      setDepartures(data);
    }
    setLoading(false);
  };

  const openEditDialog = (dep: any) => {
    setEditingDep(dep);
    setEditDate(dep.departure_date || '');
    setEditCapacity(Number(dep.capacity || 20));
    setEditStatus(dep.status || 'open');
  };

  const handleSaveEdit = async () => {
    if (!editingDep || !editDate) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('package_departures')
        .update({
          departure_date: editDate,
          capacity: Math.max(1, Number(editCapacity) || 1),
          status: editStatus,
        })
        .eq('id', editingDep.id);

      if (error) throw error;
      toast({ title: 'Departure updated', description: `Schedule date updated to ${editDate}.` });
      setEditingDep(null);
      await fetchDepartures();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Update failed',
        description: err?.message || 'Could not update departure.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (dep: any) => {
    if (Number(dep.booked_seats || 0) > 0) {
      toast({
        variant: 'destructive',
        title: 'Cannot delete departure',
        description: 'This departure already has booked seats. Change its status to Closed instead.',
      });
      return;
    }
    const { error } = await supabase.from('package_departures').delete().eq('id', dep.id);
    if (error) {
      toast({ variant: 'destructive', title: 'Delete failed', description: error.message });
      return;
    }
    toast({ title: 'Departure removed' });
    await fetchDepartures();
  };

  const openManifest = async (dep: any) => {
    setManifestDep(dep);
    setLoadingManifest(true);
    setManifestBookings([]);
    const { data } = await supabase
      .from('package_bookings' as any)
      .select('id, booking_ref, contact_name, contact_phone, adults, children, total_amount, booking_status, payment_status')
      .eq('package_id', dep.package_id)
      .eq('departure_date', dep.departure_date)
      .order('created_at', { ascending: false });
    setManifestBookings((data as any[]) || []);
    setLoadingManifest(false);
  };

  const todayStr = new Date().toISOString().split('T')[0];

  const matchesSearch = (d: any) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (d.tour_packages?.name || '').toLowerCase().includes(q) ||
      (d.tour_packages?.destination || '').toLowerCase().includes(q) ||
      (d.departure_date || '').includes(q)
    );
  };

  const upcomingDepartures = departures.filter(
    (d) => (d.departure_date || '') >= todayStr && matchesSearch(d)
  );
  const pastDepartures = departures
    .filter((d) => (d.departure_date || '') < todayStr && matchesSearch(d))
    .sort((a, b) => (b.departure_date || '').localeCompare(a.departure_date || ''));

  const filteredDepartures = scheduleTab === 'upcoming' ? upcomingDepartures : pastDepartures;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Scheduled Departures</h1>
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search experience, destination, date..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Dynamic Seat Urgency Controls */}
      <Card className="border-amber-500/30 bg-amber-500/5">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-600" />
                Dynamic Seat Urgency (Display Only)
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Shows time-based seats booked/left next to the countdown timer without changing actual bookings.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Switch
                  checked={urgencyConfig.enabled}
                  onCheckedChange={(checked) =>
                    setUrgencyConfig((prev) => ({ ...prev, enabled: checked }))
                  }
                />
                <span className="text-xs font-medium">
                  {urgencyConfig.enabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>
              <Button size="sm" onClick={handleSaveUrgency} disabled={savingUrgency} className="gap-1.5">
                <Save className="h-3.5 w-3.5" />
                {savingUrgency ? 'Saving...' : 'Save Urgency'}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Display Mode</Label>
              <Select
                value={urgencyConfig.displayMode}
                onValueChange={(v) =>
                  setUrgencyConfig((prev) => ({ ...prev, displayMode: v as UrgencyDisplayMode }))
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="both">Both (Booked + Left)</SelectItem>
                  <SelectItem value="seats_left">Seats Left Only</SelectItem>
                  <SelectItem value="seats_booked">Seats Booked Only</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Min Seats Left Floor</Label>
              <Input
                type="number"
                min={1}
                max={10}
                value={urgencyConfig.minVisibleSeatsLeft}
                onChange={(e) =>
                  setUrgencyConfig((prev) => ({
                    ...prev,
                    minVisibleSeatsLeft: Number(e.target.value) || 2,
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Ramp Start (Days)</Label>
              <Input
                type="number"
                min={1}
                max={60}
                value={urgencyConfig.rampStartDays}
                onChange={(e) =>
                  setUrgencyConfig((prev) => ({
                    ...prev,
                    rampStartDays: Number(e.target.value) || 14,
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Early Fill (%)</Label>
              <Input
                type="number"
                min={5}
                max={90}
                value={urgencyConfig.earlyFillPct}
                onChange={(e) =>
                  setUrgencyConfig((prev) => ({
                    ...prev,
                    earlyFillPct: Number(e.target.value) || 25,
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Mid Fill (%)</Label>
              <Input
                type="number"
                min={10}
                max={95}
                value={urgencyConfig.midFillPct}
                onChange={(e) =>
                  setUrgencyConfig((prev) => ({
                    ...prev,
                    midFillPct: Number(e.target.value) || 55,
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Final 72h Fill (%)</Label>
              <Input
                type="number"
                min={20}
                max={95}
                value={urgencyConfig.lateFillPct}
                onChange={(e) =>
                  setUrgencyConfig((prev) => ({
                    ...prev,
                    lateFillPct: Number(e.target.value) || 82,
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle>
              {scheduleTab === 'upcoming'
                ? `Upcoming Departures (${upcomingDepartures.length})`
                : `Past Departures (${pastDepartures.length})`}
            </CardTitle>
            <Tabs value={scheduleTab} onValueChange={(v) => setScheduleTab(v as 'upcoming' | 'past')}>
              <TabsList>
                <TabsTrigger value="upcoming">Upcoming ({upcomingDepartures.length})</TabsTrigger>
                <TabsTrigger value="past">Past ({pastDepartures.length})</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Experience</TableHead>
                    <TableHead>Destination</TableHead>
                    <TableHead>Schedule Date</TableHead>
                    <TableHead>Capacity</TableHead>
                    <TableHead>Booked</TableHead>
                    <TableHead>Occupancy</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDepartures.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                        No departures scheduled.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredDepartures.map((dep) => {
                      const occupancy = dep.capacity > 0 ? Math.round((dep.booked_seats / dep.capacity) * 100) : 0;
                      const cutoffMs = new Date(`${dep.departure_date}T23:59:00`).getTime();
                      const previewUrgency =
                        scheduleTab === 'upcoming'
                          ? computeDisplaySeatUrgency({
                              departureId: dep.id,
                              departureDate: dep.departure_date,
                              capacity: Number(dep.capacity || 20),
                              realBookedSeats: Number(dep.booked_seats || 0),
                              cutoffMs,
                              nowMs: Date.now(),
                              config: urgencyConfig,
                            })
                          : null;
                      return (
                        <TableRow key={dep.id}>
                          <TableCell className="font-medium">{dep.tour_packages?.name}</TableCell>
                          <TableCell>{dep.tour_packages?.destination}</TableCell>
                          <TableCell className="font-medium">{dep.departure_date}</TableCell>
                          <TableCell>{dep.capacity}</TableCell>
                          <TableCell>
                            <span>{dep.booked_seats}</span>
                            {previewUrgency?.isUrgencyActive && (
                              <span className="block text-[10px] text-amber-700 font-medium">
                                Shown: {previewUrgency.displayBookedSeats}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 min-w-[100px]">
                              <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                                <div className="h-full bg-primary" style={{ width: `${Math.min(100, occupancy)}%` }} />
                              </div>
                              <span className="text-xs text-muted-foreground">{occupancy}%</span>
                            </div>
                          </TableCell>
                          <TableCell className="capitalize">{(dep.status || 'open').replace('_', ' ')}</TableCell>
                          <TableCell>
                            <div className="flex items-center justify-end gap-1.5">
                              <Button variant="outline" size="sm" onClick={() => openEditDialog(dep)} className="gap-1">
                                <Pencil className="h-3.5 w-3.5" /> Edit
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => void openManifest(dep)} className="gap-1">
                                <Users className="h-3.5 w-3.5" /> Manifest
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                onClick={() => void handleDelete(dep)}
                                title="Delete departure"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Schedule Date / Capacity / Status Dialog */}
      <Dialog open={Boolean(editingDep)} onOpenChange={(open) => !open && setEditingDep(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Scheduled Departure</DialogTitle>
            <DialogDescription>
              {editingDep?.tour_packages?.name} — update the departure date, seat capacity, or booking status.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Schedule Date</Label>
              <DatePickerPopover value={editDate} onChange={setEditDate} placeholder="Select departure date" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="dep-cap">Seat Capacity</Label>
                <Input
                  id="dep-cap"
                  type="number"
                  min={Math.max(1, Number(editingDep?.booked_seats || 0))}
                  value={editCapacity}
                  onChange={(e) => setEditCapacity(Number(e.target.value) || 1)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={editStatus} onValueChange={setEditStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="filling_fast">Filling fast</SelectItem>
                    <SelectItem value="sold_out">Sold out</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingDep(null)}>Cancel</Button>
            <Button
              onClick={() => void handleSaveEdit()}
              disabled={saving || !editDate}
              className="bg-[#005445] hover:bg-[#005445]/90 text-white"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manifest Dialog */}
      <Dialog open={Boolean(manifestDep)} onOpenChange={(open) => !open && setManifestDep(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Departure Manifest</DialogTitle>
            <DialogDescription>
              {manifestDep?.tour_packages?.name} · {manifestDep?.departure_date}
            </DialogDescription>
          </DialogHeader>

          {loadingManifest ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
          ) : manifestBookings.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              No bookings recorded for this departure date yet.
            </p>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ref</TableHead>
                    <TableHead>Traveller</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Guests</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {manifestBookings.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-mono text-xs">{b.booking_ref || b.id.slice(0, 8)}</TableCell>
                      <TableCell className="font-medium">{b.contact_name || '—'}</TableCell>
                      <TableCell className="text-xs">{b.contact_phone || '—'}</TableCell>
                      <TableCell>{Number(b.adults || 0) + Number(b.children || 0)}</TableCell>
                      <TableCell className="capitalize text-xs">{b.booking_status || b.payment_status}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
