import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { TourPackage } from '@/types/tour-packages';
import { Loader2, Plus, Pencil, Trash2, Archive, CheckCircle2, FileEdit, Eye } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type PackageStatus = 'draft' | 'published' | 'archived';
type StatusFilter = 'all' | PackageStatus;

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-800 border-gray-200',
  assigned: 'bg-blue-100 text-blue-800 border-blue-200',
  published: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'booking open': 'bg-green-100 text-green-800 border-green-200',
  'sold out': 'bg-red-100 text-red-800 border-red-200',
  completed: 'bg-teal-100 text-teal-800 border-teal-200',
  archived: 'bg-amber-100 text-amber-800 border-amber-200',
  inactive: 'bg-orange-100 text-orange-800 border-orange-200',
};

export default function PackageList() {
  const [packages, setPackages] = useState<TourPackage[]>([]);
  const [departuresByPkg, setDeparturesByPkg] = useState<
    Record<string, { departure_date: string; status: string }[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    fetchPackages();
  }, []);

  const fetchPackages = async () => {
    const [{ data, error }, { data: depData }] = await Promise.all([
      supabase.from('tour_packages').select('*').order('created_at', { ascending: false }),
      supabase
        .from('package_departures')
        .select('package_id, departure_date, status')
        .order('departure_date', { ascending: true }),
    ]);

    if (!error && data) {
      setPackages(data as TourPackage[]);
    }
    if (depData) {
      const todayStr = new Date().toISOString().split('T')[0];
      const grouped: Record<string, { departure_date: string; status: string }[]> = {};
      const seenDates: Record<string, Set<string>> = {};
      for (const d of depData as any[]) {
        if (!d.package_id || d.status === 'cancelled' || (d.departure_date || '') < todayStr) continue;
        if (!grouped[d.package_id]) {
          grouped[d.package_id] = [];
          seenDates[d.package_id] = new Set();
        }
        if (seenDates[d.package_id].has(d.departure_date)) continue;
        seenDates[d.package_id].add(d.departure_date);
        grouped[d.package_id].push({
          departure_date: d.departure_date,
          status: d.status || 'open',
        });
      }
      setDeparturesByPkg(grouped);
    }
    setLoading(false);
  };

  const filteredPackages = useMemo(() => {
    if (statusFilter === 'all') return packages;
    return packages.filter((p) => p.status?.toLowerCase() === statusFilter);
  }, [packages, statusFilter]);

  const counts = useMemo(() => {
    const c = { all: packages.length, published: 0, draft: 0, archived: 0 };
    packages.forEach((p) => {
      const s = p.status?.toLowerCase();
      if (s === 'published') c.published += 1;
      else if (s === 'draft') c.draft += 1;
      else if (s === 'archived') c.archived += 1;
    });
    return c;
  }, [packages]);

  const allVisibleSelected =
    filteredPackages.length > 0 && filteredPackages.every((p) => selectedIds.has(p.id));
  const someVisibleSelected =
    filteredPackages.some((p) => selectedIds.has(p.id)) && !allVisibleSelected;

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        filteredPackages.forEach((p) => next.delete(p.id));
      } else {
        filteredPackages.forEach((p) => next.add(p.id));
      }
      return next;
    });
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleStatusChange = async (ids: string[], newStatus: PackageStatus) => {
    if (ids.length === 0) return;
    setUpdatingStatus(true);
    try {
      const { error } = await supabase
        .from('tour_packages')
        .update({ status: newStatus })
        .in('id', ids);
      if (error) throw error;

      const idSet = new Set(ids);
      setPackages((prev) =>
        prev.map((p) => (idSet.has(p.id) ? { ...p, status: newStatus } : p))
      );
      toast.success(
        ids.length === 1
          ? `Package marked as ${newStatus}`
          : `${ids.length} packages marked as ${newStatus}`
      );
      if (ids.length > 1) setSelectedIds(new Set());
    } catch (err: any) {
      toast.error(err.message || 'Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Single or Bulk delete confirmation dialog state
  const [packagesToRemove, setPackagesToRemove] = useState<string[]>([]);
  const [removing, setRemoving] = useState(false);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [totalBookingsFound, setTotalBookingsFound] = useState<number>(0);
  const [isCheckingBookings, setIsCheckingBookings] = useState(false);

  const handleInitiateDelete = async (ids: string[]) => {
    if (ids.length === 0) return;
    setPackagesToRemove(ids);
    setIsCheckingBookings(true);
    setBlockedIds([]);
    setTotalBookingsFound(0);
    try {
      const { data, error } = await supabase
        .from('package_bookings')
        .select('package_id')
        .in('package_id', ids);

      if (error) throw error;
      const rows = data || [];
      setTotalBookingsFound(rows.length);
      setBlockedIds(Array.from(new Set(rows.map((r: any) => r.package_id))));
    } catch (err: any) {
      toast.error('Failed to check bookings: ' + err.message);
    } finally {
      setIsCheckingBookings(false);
    }
  };

  const handleArchiveBlocked = async () => {
    if (packagesToRemove.length === 0) return;
    setRemoving(true);
    try {
      const { error } = await supabase
        .from('tour_packages')
        .update({ status: 'archived' })
        .in('id', packagesToRemove);
      if (error) throw error;

      const idSet = new Set(packagesToRemove);
      setPackages((prev) =>
        prev.map((p) => (idSet.has(p.id) ? { ...p, status: 'archived' } : p))
      );
      setSelectedIds((prev) => {
        const next = new Set(prev);
        packagesToRemove.forEach((id) => next.delete(id));
        return next;
      });
      toast.success(
        packagesToRemove.length === 1
          ? 'Package archived successfully'
          : `${packagesToRemove.length} packages archived successfully`
      );
      setPackagesToRemove([]);
    } catch (err: any) {
      toast.error(err.message || 'Failed to archive');
    } finally {
      setRemoving(false);
    }
  };

  const handleDeletePackages = async () => {
    const deletableIds = packagesToRemove.filter((id) => !blockedIds.includes(id));
    if (deletableIds.length === 0) return;
    setRemoving(true);
    try {
      const { error } = await supabase
        .from('tour_packages')
        .delete()
        .in('id', deletableIds);
      if (error) throw error;

      const delSet = new Set(deletableIds);
      setPackages((prev) => prev.filter((p) => !delSet.has(p.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        deletableIds.forEach((id) => next.delete(id));
        return next;
      });
      toast.success(
        deletableIds.length === 1
          ? 'Package deleted successfully'
          : `${deletableIds.length} packages deleted successfully`
      );
      setPackagesToRemove([]);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete');
    } finally {
      setRemoving(false);
    }
  };

  const selectedArray = Array.from(selectedIds);
  const deletableCount = packagesToRemove.filter((id) => !blockedIds.includes(id)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">All Experiences</h1>
        <Button asChild>
          <Link to="/admin/experiences/create">
            <Plus className="h-4 w-4 mr-2" />
            Create Experience
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Manage Experiences</CardTitle>

            {/* Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'published', label: 'Published' },
                  { key: 'draft', label: 'Draft' },
                  { key: 'archived', label: 'Archived' },
                ] as { key: StatusFilter; label: string }[]
              ).map(({ key, label }) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={statusFilter === key ? 'default' : 'outline'}
                  className="h-8 text-xs"
                  onClick={() => setStatusFilter(key)}
                >
                  {label} ({counts[key]})
                </Button>
              ))}
            </div>
          </div>

          {/* Bulk Management Toolbar above the list */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2">
            <div className="flex items-center gap-2 text-xs md:text-sm text-muted-foreground">
              <span className="font-medium text-foreground">
                {selectedArray.length} selected
              </span>
              {selectedArray.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-xs text-primary-text hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selectedArray.length === 0 || updatingStatus}
                onClick={() => handleStatusChange(selectedArray, 'draft')}
                className="h-8 text-xs"
              >
                <FileEdit className="h-3.5 w-3.5 mr-1.5" />
                Draft
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selectedArray.length === 0 || updatingStatus}
                onClick={() => handleStatusChange(selectedArray, 'published')}
                className="h-8 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                Publish
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selectedArray.length === 0 || updatingStatus}
                onClick={() => handleStatusChange(selectedArray, 'archived')}
                className="h-8 text-xs border-amber-300 text-amber-700 hover:bg-amber-50"
              >
                <Archive className="h-3.5 w-3.5 mr-1.5" />
                Archive
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={selectedArray.length === 0 || updatingStatus}
                onClick={() => handleInitiateDelete(selectedArray)}
                className="h-8 text-xs"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Delete{selectedArray.length > 0 ? ` (${selectedArray.length})` : ''}
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Select all packages"
                      checked={allVisibleSelected ? true : someVisibleSelected ? 'indeterminate' : false}
                      onCheckedChange={toggleSelectAll}
                    />
                  </TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Destination</TableHead>
                  <TableHead>Departure Dates</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPackages.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      {packages.length === 0 ? 'No packages created yet.' : `No ${statusFilter} packages found.`}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredPackages.map((pkg) => {
                    const isChecked = selectedIds.has(pkg.id);
                    const statusStyle = STATUS_STYLES[pkg.status?.toLowerCase()] || STATUS_STYLES.draft;
                    return (
                      <TableRow key={pkg.id} data-state={isChecked ? 'selected' : undefined}>
                        <TableCell>
                          <Checkbox
                            aria-label={`Select ${pkg.name}`}
                            checked={isChecked}
                            onCheckedChange={() => toggleSelectOne(pkg.id)}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{pkg.name}</TableCell>
                        <TableCell>{pkg.destination}</TableCell>
                        <TableCell>
                          {(() => {
                            const deps = departuresByPkg[pkg.id] || [];
                            if (deps.length === 0) {
                              return pkg.start_date && pkg.end_date ? (
                                <span className="text-xs text-muted-foreground">
                                  {pkg.start_date} to {pkg.end_date}
                                </span>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              );
                            }
                            return (
                              <div className="flex flex-wrap gap-1 max-w-[260px]">
                                {deps.map((d, idx) => (
                                  <span
                                    key={`${d.departure_date}-${idx}`}
                                    className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/80 whitespace-nowrap"
                                  >
                                    {d.departure_date}
                                  </span>
                                ))}
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell>{pkg.duration}</TableCell>
                        <TableCell>
                          <Select
                            value={pkg.status?.toLowerCase() || 'draft'}
                            onValueChange={(val) => handleStatusChange([pkg.id], val as PackageStatus)}
                            disabled={updatingStatus}
                          >
                            <SelectTrigger className={`h-7 w-[120px] rounded-full text-xs font-medium border px-2.5 ${statusStyle}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="draft">Draft</SelectItem>
                              <SelectItem value="published">Published</SelectItem>
                              <SelectItem value="archived">Archived</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Button variant="outline" size="sm" asChild>
                              <Link to={`/admin/experiences/assignments?packageId=${pkg.id}`}>Assign</Link>
                            </Button>
                            <Button variant="ghost" size="sm" asChild title="Preview package">
                              <a
                                href={`/experiences/${pkg.slug || pkg.id}?preview=1`}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Preview ${pkg.name}`}
                              >
                                <Eye className="h-4 w-4 text-[#005445]" />
                              </a>
                            </Button>
                            <Button variant="ghost" size="sm" asChild title="Edit package">
                              <Link to={`/admin/experiences/edit/${pkg.id}`}>
                                <Pencil className="h-4 w-4" />
                              </Link>
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Delete package"
                              className="text-destructive hover:text-destructive"
                              onClick={() => handleInitiateDelete([pkg.id])}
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
          )}
        </CardContent>
      </Card>

      <AlertDialog open={packagesToRemove.length > 0} onOpenChange={(open) => !open && setPackagesToRemove([])}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isCheckingBookings
                ? 'Checking Experience Status...'
                : blockedIds.length > 0 && deletableCount === 0
                  ? `Cannot Delete ${packagesToRemove.length === 1 ? 'Experience' : 'Experiences'}`
                  : `Delete ${packagesToRemove.length === 1 ? 'Experience' : `${packagesToRemove.length} Experiences`}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isCheckingBookings ? (
                <div className="flex items-center gap-2 mt-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Checking for existing bookings...
                </div>
              ) : blockedIds.length > 0 && deletableCount === 0 ? (
                `Cannot delete because ${totalBookingsFound} existing booking(s) are linked to ${blockedIds.length === 1 ? 'this experience' : `${blockedIds.length} selected experiences`}. You may archive instead to hide from users while preserving booking records.`
              ) : blockedIds.length > 0 ? (
                `${blockedIds.length} selected experience(s) have existing bookings and cannot be deleted (${totalBookingsFound} bookings found). You can delete the remaining ${deletableCount} experience(s) without bookings, or archive all selected.`
              ) : (
                `Are you sure you want to permanently delete ${packagesToRemove.length === 1 ? 'this experience' : `these ${packagesToRemove.length} experiences`}? This action cannot be undone.`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing || isCheckingBookings}>Cancel</AlertDialogCancel>
            {!isCheckingBookings && blockedIds.length > 0 && (
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  handleArchiveBlocked();
                }}
                disabled={removing}
                className="bg-amber-600 text-white hover:bg-amber-700 focus:ring-amber-600"
              >
                {removing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Archive {packagesToRemove.length > 1 ? `All (${packagesToRemove.length})` : 'Experience'}
              </AlertDialogAction>
            )}
            {!isCheckingBookings && deletableCount > 0 && (
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  handleDeletePackages();
                }}
                disabled={removing}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {removing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Delete {deletableCount > 1 ? `(${deletableCount})` : 'Permanently'}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
