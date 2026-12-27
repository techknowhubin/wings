import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useAdminMetrics } from '@/hooks/useAdmin';
import { useProfile } from '@/hooks/useListings';
import { DynamicLogo } from '@/components/DynamicLogo';
import NotificationBell from '@/components/NotificationBell';
import {
  LayoutDashboard, ShieldCheck, CheckSquare, Store, Users,
  CalendarCheck, Building2, Wallet, BarChart3, Settings,
  LogOut, FileText, Menu, X, Bell, Search, Mail, Lock, QrCode, Map, Globe, Receipt, Tag, Car, ShoppingBag, Activity, Smartphone, PlusCircle, Compass, Sparkles, Image as ImageIcon, Palette, Rocket, Gift, CreditCard, UserCheck
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';

type NavItem = {
  label: string;
  to: string;
  icon: React.ElementType;
  badge?: number;
};

type NavSection = {
  title: string;
  items: NavItem[];
};

export default function AdminLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { data: metrics } = useAdminMetrics();
  const { data: profile } = useProfile(user?.id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSearchIdx, setActiveSearchIdx] = useState(0);
  const searchRef = useRef<HTMLDivElement>(null);

  const sections: NavSection[] = [
    {
      title: 'Overview',
      items: [
        { label: 'Platform Overview', to: '/admin', icon: LayoutDashboard },
        { label: 'Daily Ops (Mobile)', to: '/admin/ops', icon: Smartphone },
      ],
    },
    {
      title: 'Wing Pass',
      items: [
        { label: 'Wing Pass & Traveller KYC', to: '/admin/wing-pass', icon: ShieldCheck },
        { label: 'Wing Pass Settings', to: '/admin/wing-pass/settings', icon: Settings },
      ],
    },
    {
      title: 'Approvals',
      items: [
        { label: 'Host & Partner KYC', to: '/admin/kyc', icon: ShieldCheck, badge: metrics?.pendingKyc },
        { label: 'Listing Approvals', to: '/admin/listings', icon: CheckSquare, badge: metrics?.pendingListings },
        { label: 'Feature Requests', to: '/admin/feature-requests', icon: ShieldCheck },
      ],
    },
    {
      title: 'Management',
      items: [
        { label: 'Hosts', to: '/admin/providers', icon: Store, badge: metrics?.pendingListingTypesCount },
        { label: 'Travelers', to: '/admin/users', icon: Users },
        { label: 'All Bookings', to: '/admin/bookings', icon: CalendarCheck },
        { label: 'Marketplace Bookings', to: '/admin/marketplace-bookings', icon: ShoppingBag },
        { label: 'Hub Partners', to: '/admin/hubs', icon: Building2 },
        { label: 'Referrals', to: '/admin/referrals', icon: QrCode },
        { label: 'VIP Coupons', to: '/admin/coupons', icon: Tag },
      ],
    },
    {
      title: 'Cab Management',
      items: [
        { label: 'Cab Studio & Fleet', to: '/admin/cab-management', icon: Car },
        { label: 'Cab Packages & Rates', to: '/admin/cab-packages', icon: Compass },
        { label: 'Outstation Cabs', to: '/admin/outstation-cabs', icon: Compass },
        { label: 'Airport & Local Rentals', to: '/admin/cab-bookings', icon: CalendarCheck },
        { label: 'Manual Cab Bookings', to: '/admin/manual-bookings', icon: PlusCircle },
      ],
    },
    {
      title: 'Experiences',
      items: [
        { label: 'Create Experience', to: '/admin/experiences/create', icon: Map },
        { label: 'All Experiences', to: '/admin/experiences', icon: Map },
        { label: 'Assignments', to: '/admin/experiences/assignments', icon: Map },
        { label: 'Departures', to: '/admin/experiences/departures', icon: Map },
        { label: 'Experience Coupons', to: '/admin/experiences/coupons', icon: Tag },
        { label: 'Experience Bookings', to: '/admin/package-bookings', icon: CalendarCheck },
        { label: 'Manual Experience Bookings', to: '/admin/experiences/manual-bookings', icon: CalendarCheck },
      ],
    },
    {
      title: 'Wing Troops',
      items: [
        { label: 'Create a Troop', to: '/admin/troops?tab=flocks', icon: PlusCircle },
        { label: 'Existing Troops', to: '/admin/troops?tab=existing-flocks', icon: Users },
        { label: 'Proposals', to: '/admin/troops?tab=proposals', icon: Compass },
        { label: 'Organizers', to: '/admin/troops?tab=verification', icon: UserCheck },
        { label: 'Refunds & Payouts', to: '/admin/troops?tab=refunds', icon: Wallet },
        { label: 'Troop Settings', to: '/admin/troops?tab=settings', icon: Settings },
      ],
    },
    {
      title: 'Startup Community',
      items: [
        { label: 'Overview', to: '/admin/startup-community', icon: Rocket },
        { label: 'Organisations', to: '/admin/startup-community/organisations', icon: Building2 },
        { label: 'Members', to: '/admin/startup-community/members', icon: UserCheck },
        { label: 'Membership Plans', to: '/admin/startup-community/plans', icon: Tag },
        { label: 'Subscriptions', to: '/admin/startup-community/subscriptions', icon: CreditCard },
        { label: 'Verification', to: '/admin/startup-community/verification', icon: ShieldCheck },
        { label: 'Member Benefits', to: '/admin/startup-community/benefits', icon: Gift },
        { label: 'Team Management', to: '/admin/startup-community/teams', icon: Users },
        { label: 'Community Activities', to: '/admin/startup-community/activities', icon: CalendarCheck },
        { label: 'Community Reports', to: '/admin/startup-community/reports', icon: BarChart3 },
        { label: 'Configuration', to: '/admin/startup-community/settings', icon: Settings },
      ],
    },
    {
      title: 'Finance',
      items: [
        { label: 'Payouts', to: '/admin/payouts', icon: Wallet },
        { label: 'Wing Credits', to: '/admin/wing-credits', icon: Store },
        { label: 'Tax & GST', to: '/admin/gst', icon: Receipt },
        { label: 'Revenue Analytics', to: '/admin/analytics', icon: BarChart3 },
        { label: 'Listing Revenue', to: '/admin/listing-revenue', icon: Wallet },
      ],
    },
    {
      title: 'Security',
      items: [
        { label: 'Security Dashboard', to: '/admin/security', icon: Lock },
      ],
    },
    {
      title: 'Exclusive Features',
      items: [
        { label: 'Featured Carousel', to: '/admin/exclusive-features/carousel', icon: ImageIcon },
        { label: 'Xplorwing Feed', to: '/admin/exclusive-features/feed', icon: Sparkles },
      ],
    },
    {
      title: 'Platform',
      items: [
        { label: 'Blog Posts', to: '/admin/blog-posts', icon: FileText },
        { label: 'Live Traffic', to: '/admin/live-traffic', icon: Activity },
        { label: 'SEO Dashboard', to: '/admin/seo', icon: Globe },
        { label: 'Service Cities', to: '/admin/cities', icon: Map },
        { label: 'Destination Images', to: '/admin/destination-images', icon: ImageIcon },
        { label: 'Settings', to: '/admin/settings', icon: Settings },
        { label: 'Theme & Appearance', to: '/admin/theme', icon: Palette },
      ],
    },
  ];

  const handleSignOut = async () => {
    await signOut();
    toast({ title: 'Signed out', description: 'You have been signed out of the admin panel.' });
    navigate('/auth');
  };

  const searchableItems = useMemo(
    () =>
      sections.flatMap((section) =>
        section.items.map((item) => ({
          ...item,
          sectionTitle: section.title,
        }))
      ),
    [sections]
  );

  const filteredSearchItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return searchableItems;
    return searchableItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.sectionTitle.toLowerCase().includes(q) ||
        item.to.toLowerCase().includes(q)
    );
  }, [searchableItems, searchQuery]);

  useEffect(() => {
    setActiveSearchIdx(0);
  }, [searchQuery]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const openSearchItem = (to: string) => {
    navigate(to);
    setSearchOpen(false);
    setSearchQuery('');
  };

  const isActivePath = (path: string) => {
    if (path === '/admin') return location.pathname === '/admin';
    if (path.includes('?')) {
      const [basePath, query] = path.split('?');
      if (location.pathname !== basePath) return false;
      if (!location.search) {
        if (basePath === '/admin/kyc') return query === 'tab=traveller';
        return query === 'tab=flocks';
      }
      return location.search === `?${query}`;
    }
    if (location.pathname === path) return true;
    
    const allPaths = sections.flatMap(s => s.items.map(i => i.to));
    if (allPaths.includes(location.pathname)) {
        return false;
    }
    
    return location.pathname.startsWith(path + '/');
  };

  const renderNavGroup = (section: NavSection) => (
    <div key={section.title} className="mb-2">
      <p className="px-4 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
        {section.title}
      </p>
      <ul className="space-y-0.5">
        {section.items.map((item) => {
          const isActive = isActivePath(item.to);
          return (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.to === '/admin'}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  'flex items-center gap-3 px-4 py-2.5 mx-2 rounded-xl text-sm transition-all duration-200 relative',
                  isActive
                    ? 'bg-primary text-primary-foreground font-medium shadow-md'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                )}
              >
                <item.icon className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={cn(
                      'ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center',
                      isActive
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-destructive text-destructive-foreground'
                    )}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Logo + Admin Badge */}
      <div className="px-5 pt-6 pb-4">
        <NavLink to="/" className="flex items-center gap-2.5">
          <DynamicLogo />
        </NavLink>
        <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent/10 dark:bg-primary/10 border border-accent/20 dark:border-primary/20">
          <ShieldCheck className="h-3 w-3 text-accent dark:text-primary" />
          <span className="text-[10px] font-bold text-accent dark:text-primary uppercase tracking-widest">Admin Panel</span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto hide-scrollbar py-2">
        {sections.map((section) => renderNavGroup(section))}
      </nav>

      {/* Sign Out */}
      <div className="p-3 mx-2 mb-3">
        <Button
          variant="ghost"
          className="w-full justify-start rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10 text-sm h-11"
          onClick={handleSignOut}
        >
          <LogOut className="h-[18px] w-[18px] mr-3" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-muted/30 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-[240px] bg-card border-r border-border fixed left-0 top-0 h-screen z-40">
        {sidebarContent}
      </aside>

      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 h-14 bg-card border-b border-border z-50 flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="rounded-xl" onClick={() => setMobileMenuOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
          <DynamicLogo lightHeightClass="h-7" darkHeightClass="h-[36px]" />
        </div>
        <div className="flex items-center gap-1">
          <NotificationBell />
          <Avatar className="h-8 w-8">
            <AvatarImage src={profile?.profile_image || ''} />
            <AvatarFallback className="bg-primary text-primary-foreground text-sm font-medium">
              {profile?.full_name?.charAt(0) || user?.email?.[0]?.toUpperCase() || 'A'}
            </AvatarFallback>
          </Avatar>
        </div>
      </div>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="lg:hidden fixed inset-0 bg-background/80 backdrop-blur-sm z-50"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: -240 }}
              animate={{ x: 0 }}
              exit={{ x: -240 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="lg:hidden fixed left-0 top-0 h-full w-[240px] bg-card border-r border-border z-50 shadow-2xl"
            >
              <div className="absolute top-4 right-3">
                <Button variant="ghost" size="icon" className="rounded-xl h-8 w-8" onClick={() => setMobileMenuOpen(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 min-w-0 min-h-screen pt-14 lg:pt-0 lg:ml-[240px]">
        {/* Desktop Top Bar */}
        <div className="hidden lg:flex items-center justify-between h-16 px-8 bg-card border-b border-border sticky top-0 z-30">
          <div ref={searchRef} className="relative w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSearchOpen(true);
                  setActiveSearchIdx((prev) =>
                    filteredSearchItems.length > 0 ? (prev + 1) % filteredSearchItems.length : 0
                  );
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSearchOpen(true);
                  setActiveSearchIdx((prev) =>
                    filteredSearchItems.length > 0
                      ? (prev - 1 + filteredSearchItems.length) % filteredSearchItems.length
                      : 0
                  );
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  const target = filteredSearchItems[activeSearchIdx] || filteredSearchItems[0];
                  if (target) openSearchItem(target.to);
                } else if (e.key === 'Escape') {
                  setSearchOpen(false);
                }
              }}
              placeholder="Search…"
              className="pl-10 pr-8 h-10 bg-muted/40 border-border rounded-xl text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(true);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {searchOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-border bg-card shadow-xl z-50 overflow-hidden">
                <div className="max-h-80 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredSearchItems.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                      No matching admin sections found
                    </div>
                  ) : (
                    filteredSearchItems.map((item, idx) => {
                      const Icon = item.icon;
                      const active = idx === activeSearchIdx;
                      return (
                        <button
                          key={`${item.sectionTitle}-${item.to}`}
                          type="button"
                          onMouseEnter={() => setActiveSearchIdx(idx)}
                          onClick={() => openSearchItem(item.to)}
                          className={cn(
                            'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors',
                            active
                              ? 'bg-[#005445] text-[#E5F76D]'
                              : 'hover:bg-muted text-foreground'
                          )}
                        >
                          <span className="flex items-center gap-2 min-w-0 font-medium">
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span
                            className={cn(
                              'text-[10px] px-1.5 py-0.5 rounded shrink-0',
                              active
                                ? 'bg-white/15 text-[#E5F76D]'
                                : 'bg-muted text-muted-foreground'
                            )}
                          >
                            {item.sectionTitle}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="rounded-xl relative h-10 w-10">
              <Mail className="h-[18px] w-[18px] text-muted-foreground" />
            </Button>
            <NotificationBell />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
              <span>System operational</span>
            </div>
            <div className="w-px h-8 bg-border mx-1" />
            <div className="flex items-center gap-3 pl-1">
              <Avatar className="h-9 w-9 border-2 border-border">
                <AvatarImage src={profile?.profile_image || ''} />
                <AvatarFallback className="bg-primary text-primary-foreground text-sm font-medium">
                  {profile?.full_name?.charAt(0) || user?.email?.[0]?.toUpperCase() || 'A'}
                </AvatarFallback>
              </Avatar>
              <div className="hidden xl:block">
                <p className="text-sm font-semibold text-foreground leading-tight">{profile?.full_name || 'Admin'}</p>
                <p className="text-xs text-muted-foreground leading-tight">Super Admin</p>
              </div>
            </div>
          </div>
        </div>

        {/* Page Content */}
        <div className="p-4 pb-24 lg:p-8 lg:pb-8">
          <Outlet />
        </div>

        {/* Mobile Bottom Operations Bar */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-card/95 backdrop-blur-md border-t border-border px-2 py-1.5 flex items-center justify-around">
          {[
            { label: 'Ops', to: '/admin/ops', icon: Smartphone, exact: true },
            { label: 'Cabs', to: '/admin/cab-bookings', icon: Car },
            { label: 'Experiences', to: '/admin/package-bookings', icon: Compass },
            { label: 'New Book', to: '/admin/experiences/manual-bookings', icon: PlusCircle },
            { label: 'Traffic', to: '/admin/live-traffic', icon: Activity },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.exact}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold transition-colors',
                    isActive ? 'text-[#005445] bg-[#E5F76D]/50' : 'text-muted-foreground'
                  )
                }
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </main>
    </div>
  );
}
