import { useMemo, useState } from 'react';
import { useAdminMetrics, useAdminRecentBookings, type AdminPeriodFilter } from '@/hooks/useAdmin';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DatePickerPopover } from '@/components/ui/date-picker';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import {
  TrendingUp, BookOpen, Users, Wallet, ShieldCheck, CheckSquare,
  UserCheck, Award, Clock, ArrowRight, Car, Compass, Route, Calendar,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_ORDER_NUMBER_CONFIG, fetchOrderNumberConfig, formatOrderNumber } from '@/lib/orderNumber';

const INR = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

function MetricCard({ label, value, icon: Icon, color, sub, to }: {
  label: string; value: string | number; icon: React.ElementType; color: string; sub?: string; to?: string;
}) {
  const inner = (
    <Card className={`border-border/50 ${to ? 'hover:border-[#005445]/40 transition-colors cursor-pointer' : ''}`}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-1">{label}</p>
            <p className="text-3xl font-black tracking-tight">{value}</p>
            {sub && <p className="text-xs text-muted-foreground mt-1 truncate">{sub}</p>}
          </div>
          <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
  return to ? <Link to={to} className="block">{inner}</Link> : inner;
}

const statusVariant: Record<string, 'default' | 'destructive' | 'outline' | 'secondary'> = {
  confirmed: 'default',
  pending: 'secondary',
  cancelled: 'destructive',
  failed: 'destructive',
  completed: 'outline',
};

type OverviewPeriodPreset =
  | 'this_month'
  | 'last_30_days'
  | 'previous_month'
  | 'this_week'
  | 'last_week'
  | 'today'
  | 'all_time'
  | 'custom';

export default function AdminOverview() {
  const navigate = useNavigate();
  const [periodPreset, setPeriodPreset] = useState<OverviewPeriodPreset>('this_month');
  const [customFrom, setCustomFrom] = useState<string>(() =>
    format(startOfMonth(new Date()), 'yyyy-MM-dd')
  );
  const [customTo, setCustomTo] = useState<string>(() =>
    format(new Date(), 'yyyy-MM-dd')
  );

  const { periodFilter, periodLabel } = useMemo<{
    periodFilter: AdminPeriodFilter | undefined;
    periodLabel: string;
  }>(() => {
    const now = new Date();
    switch (periodPreset) {
      case 'today': {
        const s = startOfDay(now);
        const e = endOfDay(now);
        return {
          periodFilter: { startIso: s.toISOString(), endIso: e.toISOString() },
          periodLabel: `Today (${format(now, 'dd MMM')})`,
        };
      }
      case 'this_week': {
        const s = startOfWeek(now, { weekStartsOn: 1 });
        const e = endOfDay(now);
        return {
          periodFilter: { startIso: s.toISOString(), endIso: e.toISOString() },
          periodLabel: `This Week (${format(s, 'dd MMM')} – ${format(now, 'dd MMM')})`,
        };
      }
      case 'last_week': {
        const prev = subWeeks(now, 1);
        const s = startOfWeek(prev, { weekStartsOn: 1 });
        const e = endOfWeek(prev, { weekStartsOn: 1 });
        return {
          periodFilter: { startIso: s.toISOString(), endIso: e.toISOString() },
          periodLabel: `Last Week (${format(s, 'dd MMM')} – ${format(e, 'dd MMM')})`,
        };
      }
      case 'last_30_days': {
        const s = startOfDay(subDays(now, 29));
        const e = endOfDay(now);
        return {
          periodFilter: { startIso: s.toISOString(), endIso: e.toISOString() },
          periodLabel: `Last 30 Days`,
        };
      }
      case 'previous_month': {
        const prev = subMonths(now, 1);
        const s = startOfMonth(prev);
        const e = endOfMonth(prev);
        return {
          periodFilter: { startIso: s.toISOString(), endIso: e.toISOString() },
          periodLabel: format(prev, 'MMMM yyyy'),
        };
      }
      case 'all_time':
        return { periodFilter: undefined, periodLabel: 'All Time' };
      case 'custom': {
        const s = startOfDay(new Date(`${customFrom}T00:00:00`));
        const e = endOfDay(new Date(`${customTo}T00:00:00`));
        return {
          periodFilter: {
            startIso: Number.isNaN(s.getTime()) ? undefined : s.toISOString(),
            endIso: Number.isNaN(e.getTime()) ? undefined : e.toISOString(),
          },
          periodLabel: `${customFrom} → ${customTo}`,
        };
      }
      case 'this_month':
      default: {
        const s = startOfMonth(now);
        const e = endOfDay(now);
        return {
          periodFilter: { startIso: s.toISOString(), endIso: e.toISOString() },
          periodLabel: `${format(now, 'MMMM yyyy')} (1M)`,
        };
      }
    }
  }, [periodPreset, customFrom, customTo]);

  const { data: metrics, isLoading: mLoading } = useAdminMetrics(periodFilter);
  const { data: recentBookings, isLoading: bLoading } = useAdminRecentBookings(periodFilter);
  const { data: orderConfig } = useQuery({
    queryKey: ['admin', 'order-number-config'],
    queryFn: () => fetchOrderNumberConfig(true),
  });

  return (
    <div className="space-y-8">
      {/* Header + Period Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Platform Overview</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Confirmed &amp; paid performance snapshot · <span className="font-semibold text-foreground">{periodLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={periodPreset} onValueChange={(v) => setPeriodPreset(v as OverviewPeriodPreset)}>
            <SelectTrigger className="w-44 h-9 text-xs font-semibold">
              <Calendar className="h-3.5 w-3.5 mr-1.5 text-[#005445]" />
              <SelectValue placeholder="Select period" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="this_month">This Month (Default)</SelectItem>
              <SelectItem value="last_30_days">Last 30 Days</SelectItem>
              <SelectItem value="previous_month">Previous Month</SelectItem>
              <SelectItem value="this_week">This Week</SelectItem>
              <SelectItem value="last_week">Last Week</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="all_time">All Time</SelectItem>
              <SelectItem value="custom">Custom Date Range</SelectItem>
            </SelectContent>
          </Select>

          {periodPreset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <DatePickerPopover
                value={customFrom}
                onChange={setCustomFrom}
                className="h-9 text-xs px-2.5 w-32"
              />
              <span className="text-xs text-muted-foreground">to</span>
              <DatePickerPopover
                value={customTo}
                onChange={setCustomTo}
                className="h-9 text-xs px-2.5 w-32"
              />
            </div>
          )}
        </div>
      </div>

      {/* Metric Cards */}
      {mLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i}><CardContent className="p-5"><Skeleton className="h-20 w-full" /></CardContent></Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Total GMV"
            value={INR(metrics?.totalGmv ?? 0)}
            icon={TrendingUp}
            color="bg-emerald-500/10 text-emerald-600"
            sub={`Bookings ${INR(metrics?.bookingsGmv ?? 0)} · Exp ${INR(metrics?.pkgGmv ?? 0)} · Flocks ${INR(metrics?.flockGmv ?? 0)}`}
            to="/admin/analytics"
          />
          <MetricCard
            label="Bookings Today"
            value={metrics?.todayBookings ?? 0}
            icon={BookOpen}
            color="bg-blue-500/10 text-blue-600"
            sub={`Period: ${metrics?.periodBookingsCount ?? 0} confirmed (Main ${metrics?.todayMainBookings ?? 0} · Exp ${metrics?.pkgTodayCount ?? 0} · Flocks ${metrics?.flockTodayCount ?? 0} today)`}
            to="/admin/bookings"
          />
          <MetricCard label="Active Hosts" value={metrics?.activeProviders ?? 0} icon={Users} color="bg-purple-500/10 text-purple-600" to="/admin/providers" />
          <MetricCard label="Platform Revenue" value={INR(metrics?.platformRevenue ?? 0)} icon={Wallet} color="bg-amber-500/10 text-amber-600" sub="Commission earned" to="/admin/analytics" />
          <MetricCard label="Pending KYC" value={metrics?.pendingKyc ?? 0} icon={ShieldCheck} color="bg-orange-500/10 text-orange-600" sub="Awaiting review" to="/admin/kyc" />
          <MetricCard label="Pending Listings" value={metrics?.pendingListings ?? 0} icon={CheckSquare} color="bg-red-500/10 text-red-600" sub="Awaiting approval" to="/admin/listings" />
          <MetricCard label="Registered Travelers" value={metrics?.registeredTravelers ?? 0} icon={UserCheck} color="bg-teal-500/10 text-teal-600" to="/admin/users" />
          <MetricCard label="WingIDs Issued" value={metrics?.wingIdsIssued ?? 0} icon={Award} color="bg-[#005445]/10 text-[#005445]" sub="KYC verified users" to="/admin/kyc" />
        </div>
      )}

      {/* Module Breakdown Strip: Cabs, Cab Packages, Experiences & Flock Trips */}
      {!mLoading && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Link to="/admin/cab-bookings" className="block group">
            <Card className="border-border/50 group-hover:border-[#005445]/40 transition-colors">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">Airport &amp; Local Cabs</p>
                  <p className="text-2xl font-black mt-0.5">{metrics?.localAirportCabsCount ?? 0}</p>
                  <p className="text-[11px] text-muted-foreground">View cab rentals</p>
                </div>
                <div className="h-9 w-9 rounded-xl bg-[#005445]/10 text-[#005445] flex items-center justify-center shrink-0">
                  <Car className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          </Link>
          <Link to="/admin/outstation-cabs" className="block group">
            <Card className="border-border/50 group-hover:border-[#005445]/40 transition-colors">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">Outstation &amp; Packages</p>
                  <p className="text-2xl font-black mt-0.5">{metrics?.outstationCabsCount ?? 0}</p>
                  <p className="text-[11px] text-muted-foreground">{metrics?.cabPackagesCount ?? 0} cab packages</p>
                </div>
                <div className="h-9 w-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                  <Route className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          </Link>
          <Link to="/admin/package-bookings" className="block group">
            <Card className="border-border/50 group-hover:border-[#005445]/40 transition-colors">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">Experience Bookings</p>
                  <p className="text-2xl font-black mt-0.5">{metrics?.experienceBookingsCount ?? 0}</p>
                  <p className="text-[11px] text-muted-foreground">Curated trips &amp; tours</p>
                </div>
                <div className="h-9 w-9 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                  <Compass className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          </Link>
          <Link to="/admin/flocks" className="block group">
            <Card className="border-border/50 group-hover:border-[#005445]/40 transition-colors">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">Flock Trips</p>
                  <p className="text-2xl font-black mt-0.5">{metrics?.activeFlocksCount ?? 0}</p>
                  <p className="text-[11px] text-muted-foreground">{metrics?.flockPaidSeatsCount ?? 0} paid seats</p>
                </div>
                <div className="h-9 w-9 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0">
                  <Users className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>
      )}

      {/* Tables Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Bookings */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Recent Bookings</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/admin/bookings">View all <ArrowRight className="h-3 w-3 ml-1" /></Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {bLoading ? (
              <div className="p-4 space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Traveler</TableHead>
                    <TableHead>Service</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(recentBookings ?? []).slice(0, 8).map((b: any) => (
                    <TableRow
                      key={b.id}
                      onClick={() => navigate(b.detailPath || '/admin/bookings')}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <TableCell className="text-xs font-medium">
                        <div className="flex flex-col">
                          <span>{b.profiles?.full_name ?? '—'}</span>
                          <code className="text-[10px] font-mono text-muted-foreground">
                            {formatOrderNumber(b, orderConfig || DEFAULT_ORDER_NUMBER_CONFIG)}
                          </code>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] capitalize">{b.serviceLabel || b.listing_type}</Badge>
                      </TableCell>
                      <TableCell className="text-xs font-semibold">{INR(Number(b.total_amount))}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant[b.status] ?? 'outline'} className="text-[10px] capitalize">{b.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Pending Actions */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Pending Actions</CardTitle>
            <CardDescription>Items needing immediate attention</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {metrics?.pendingKyc ? (
              <div className="flex items-center justify-between p-3 rounded-xl border border-orange-200 bg-orange-50 dark:border-orange-900/40 dark:bg-orange-950/20">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-4 w-4 text-orange-600" />
                  <div>
                    <p className="text-sm font-semibold">{metrics.pendingKyc} KYC Submissions</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> Awaiting review</p>
                  </div>
                </div>
                <Button size="sm" variant="outline" asChild className="text-orange-600 border-orange-300">
                  <Link to="/admin/kyc">Review</Link>
                </Button>
              </div>
            ) : null}
            {metrics?.pendingListings ? (
              <div className="flex items-center justify-between p-3 rounded-xl border border-blue-200 bg-blue-50 dark:border-blue-900/40 dark:bg-blue-950/20">
                <div className="flex items-center gap-3">
                  <CheckSquare className="h-4 w-4 text-blue-600" />
                  <div>
                    <p className="text-sm font-semibold">{metrics.pendingListings} Listing Approvals</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> Provider submissions</p>
                  </div>
                </div>
                <Button size="sm" variant="outline" asChild className="text-blue-600 border-blue-300">
                  <Link to="/admin/listings">Review</Link>
                </Button>
              </div>
            ) : null}
            {!metrics?.pendingKyc && !metrics?.pendingListings && (
              <div className="flex flex-col items-center py-8 text-center text-muted-foreground">
                <CheckSquare className="h-8 w-8 mb-2 text-green-500" />
                <p className="text-sm font-medium">All caught up!</p>
                <p className="text-xs">No pending actions at this time.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
