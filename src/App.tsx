import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from "react-router-dom";
import { useEffect } from "react";
import { HelmetProvider } from "react-helmet-async";
import { captureReferral, getOrCreateVisitorToken, getReferralCode, isPartnerReferralCode } from "@/lib/referral";
import { ThemeProvider } from "./components/ThemeProvider";
import { AuthProvider } from "./contexts/AuthContext";
import { CookieConsentProvider } from "./contexts/CookieConsentContext";
import CookieBanner from "./components/CookieBanner";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import MissingSupabaseConfig from "@/components/MissingSupabaseConfig";
import ScrollToTop from "./components/ScrollToTop";
import AuthRedirectHandler from "./components/AuthRedirectHandler";
import SEOSchema from "./components/SEOSchema";
import LandingPage from "./pages/LandingPage";
import Auth from "./pages/Auth";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Stays from "./pages/Stays";
import Hotels from "./pages/Hotels";
import Resorts from "./pages/Resorts";
import TourPackages from "./pages/TourPackages";
import TourPackageDetail from "./pages/TourPackageDetail";
import ExperienceDetail from "./pages/ExperienceDetail";
import PackageBookingFlow from "./pages/PackageBookingFlow";
import Homepage2 from "./pages/Homepage2";
import Index from "./pages/Index";
import XplorwingFeed from "./pages/XplorwingFeed";
import Bikes from "./pages/Bikes";
import Cars from "./pages/Cars";
import StayDetail from "./pages/StayDetail";
import BikeDetail from "./pages/BikeDetail";
import CarDetail from "./pages/CarDetail";
import AboutUs from "./pages/AboutUs";
import Careers from "./pages/Careers";
import Blog from "./pages/Blog";
import BlogDetail from "./pages/BlogDetail";
import HelpCenter from "./pages/HelpCenter";
import NotFound from "./pages/NotFound";
import LinkInBioLanding from "./pages/LinkInBioLanding";
import Destinations from "./pages/Destinations";
import DestinationDetail from "./pages/DestinationDetail";
import Offers from "./pages/Offers";
import StartupCommunity from "./pages/StartupCommunity";
import UserOnboarding from "./pages/UserOnboarding";
import HostOnboarding from "./pages/HostOnboarding";
import UserProfile from "./pages/UserProfile";
import ConfirmAndPay from "./pages/ConfirmAndPay";
import BookingConfirmation from "./pages/BookingConfirmation";
import TransactionFailed from "./pages/TransactionFailed";
import PublicLinkInBio from "./pages/PublicLinkInBio";
import Terms from "./pages/Terms";
import Privacy from "./pages/Privacy";
import CookieSettings from "./pages/CookieSettings";
import CabsBookingPage from "./pages/CabsBookingPage";
import WhatsAppButton from "./components/WhatsAppButton";
import PartnerDashboard from "./pages/PartnerDashboard";
import CreatorDashboard from "./pages/CreatorDashboard";
import Contact from "./pages/Contact";
import KYCQRForm from "./pages/KYCQRForm";
import BecomeHost from "./pages/BecomeHost";
import AirportCabs from "./pages/AirportCabs";
import SEOLandingPage from "./pages/SEOLandingPage";

import { ProtectedTravelerRoute } from "./components/ProtectedTravelerRoute";
import { RoleGuard } from "./components/RoleGuard";
import { CityProvider } from "./contexts/CityContext";
import { CitySelectionModal } from "./components/CitySelectionModal";

// Host Dashboard
import HostLayout from "./pages/HostLayout";
import HostSection from "./pages/HostSection";
import { ProtectedHostRoute } from "./components/ProtectedHostRoute";

// Admin Dashboard
import AdminLayout from "./components/admin/AdminLayout";
import { ProtectedAdminRoute } from "./components/ProtectedAdminRoute";
import AdminOverview from "./pages/Admin/AdminOverview";
import KYCReview from "./pages/Admin/KYCReview";
import AdminWingPass from "./pages/Admin/AdminWingPass";
import AdminWingPassSettings from "./pages/Admin/AdminWingPassSettings";
import ListingApprovals from "./pages/Admin/ListingApprovals";
import AdminProviders from "./pages/Admin/AdminProviders";
import AdminUsers from "./pages/Admin/AdminUsers";
import AdminBookings from "@/pages/Admin/AdminBookings";
import AdminMarketplaceBookings from "@/pages/Admin/AdminMarketplaceBookings";
import AdminManualBookings from "@/pages/Admin/AdminManualBookings";
import AdminCabBookings from "@/pages/Admin/AdminCabBookings";
import AdminOutstationCabs from "@/pages/Admin/AdminOutstationCabs";
import AdminCabBookingDetails from "@/pages/Admin/AdminCabBookingDetails";
import AdminHubs from "./pages/Admin/AdminHubs";
import AdminReferrals from "./pages/Admin/AdminReferrals";
import AdminPayouts from "./pages/Admin/AdminPayouts";
import AdminAnalytics from "./pages/Admin/AdminAnalytics";
import AdminListingRevenue from "./pages/Admin/AdminListingRevenue";
import AdminSettings from "./pages/Admin/AdminSettings";
import AdminBlogPosts from "./pages/Admin/AdminBlogPosts";
import AdminWalletManagement from "./pages/Admin/AdminWalletManagement";
import AdminSecurityDashboard from "./pages/Admin/AdminSecurityDashboard";
import SEODashboard from "./pages/Admin/SEODashboard";
import AdminGSTSettings from "./pages/Admin/AdminGSTSettings";
import AdminCoupons from "./pages/Admin/AdminCoupons";
import AdminFeatureRequests from "./pages/Admin/FeatureRequests";
import AdminQRRequests from "./pages/Admin/AdminQRRequests";
import AdminTravellerKYC from "./pages/Admin/AdminTravellerKYC";
import CreatePackage from "./pages/Admin/Packages/CreatePackage";
import EditPackage from "./pages/Admin/Packages/EditPackage";
import PackageList from "./pages/Admin/Packages/PackageList";
import PackageAssignments from "./pages/Admin/Packages/PackageAssignments";
import Departures from "./pages/Admin/Packages/Departures";
import PackageCoupons from "./pages/Admin/Packages/PackageCoupons";
import AdminCities from "./pages/Admin/AdminCities";
import AdminPackageBookings from "./pages/Admin/AdminPackageBookings";
import AdminStartupCommunity from "./pages/Admin/StartupCommunity/AdminStartupCommunity";
import AdminLiveTraffic from "./pages/Admin/AdminLiveTraffic";
import AdminMobileOps from "./pages/Admin/AdminMobileOps";
import AdminExclusiveFeatures from "./pages/Admin/AdminExclusiveFeatures";
import AdminXplorwingFeed from "./pages/Admin/AdminXplorwingFeed";
import AdminThemeSettings from "./pages/Admin/AdminThemeSettings";
import AdminCabManagement from "./pages/Admin/AdminCabManagement";
import AdminCabPackages from "./pages/Admin/AdminCabPackages";
import AdminDestinationImages from "./pages/Admin/AdminDestinationImages";
import CabPackages from "./pages/CabPackages";
import CabPackageDetail from "./pages/CabPackageDetail";
import Flocks from "./pages/Flocks";
import FlockDetail from "./pages/FlockDetail";
import FlockPropose from "./pages/FlockPropose";
import FlockTerms from "./pages/FlockTerms";
import OrganizerFlocks from "./pages/OrganizerFlocks";
import AdminFlocks from "./pages/Admin/AdminFlocks";
import { TrafficTracker } from "./components/TrafficTracker";

// Hub Partner Dashboard
import { ProtectedHubRoute } from "./components/ProtectedHubRoute";
import HubLayout from "./pages/HubPartner/HubLayout";
import HubOverview from "./pages/HubPartner/HubOverview";
import HubHosts from "./pages/HubPartner/HubHosts";
import HubListings from "./pages/HubPartner/HubListings";
import HubBookings from "./pages/HubPartner/HubBookings";
import HubLocalCabs from "./pages/HubPartner/HubLocalCabs";
import HubBookingRequests from "./pages/HubPartner/HubBookingRequests";
import HubMarketplaceBookings from "./pages/HubPartner/HubMarketplaceBookings";
import HubWalkInEnquiries from "./pages/HubPartner/HubWalkInEnquiries";
import HubTravellerAssistance from "./pages/HubPartner/HubTravellerAssistance";
import HubReviews from "./pages/HubPartner/HubReviews";
import HubTravellers from "./pages/HubPartner/HubTravellers";
import HubDrivers from "./pages/HubPartner/HubDrivers";
import HubMap from "./pages/HubPartner/HubMap";
import HubSupport from "./pages/HubPartner/HubSupport";
import HubReports from "./pages/HubPartner/HubReports";
import HubEarnings from "./pages/HubPartner/HubEarnings";
import HubListingRevenue from "./pages/HubPartner/HubListingRevenue";
import HubPayouts from "./pages/HubPartner/HubPayouts";
import HubProfile from "./pages/HubPartner/HubProfile";
import HubSettings from "./pages/HubPartner/HubSettings";
import HubCoupons from "./pages/HubPartner/HubCoupons";
import AssignedPackages from "./pages/HubPartner/Packages/AssignedPackages";
import HubBookingsPackages from "./pages/HubPartner/Packages/HubBookings";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes: prevents redundant PostgREST refetches on route/tab switches
      gcTime: 15 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

// Captures ?ref=CODE from any page, stores 30-day last-touch cookie, and records server attribution
function ReferralCapture() {
  const [params] = useSearchParams();
  useEffect(() => {
    const ref = params.get('ref');
    if (!ref) return;

    captureReferral(ref);
    const clean = ref.trim().toUpperCase();
    if (!isPartnerReferralCode(clean)) return;

    const trackScan = async () => {
      try {
        const visitorToken = getOrCreateVisitorToken();
        const { data: sessionData } = await supabase.auth.getSession();
        const userId = sessionData?.session?.user?.id ?? null;

        const { data: attrData, error } = await (supabase as any).rpc('record_partner_attribution', {
          p_code: clean,
          p_visitor_token: visitorToken,
          p_user_id: userId,
          p_landing_path: window.location.pathname + window.location.search,
          p_count_scan: true,
        });
        if (attrData?.ok && attrData?.window_days) {
          captureReferral(clean, Number(attrData.window_days));
        }
        if (error) {
          // Backwards-compatible fallback if migration hasn't been applied yet
          await supabase.rpc('increment_partner_qr_scans_by_code', { ref_code: clean });
        }
      } catch (err) {
        console.error('Exception tracking referral attribution:', err);
      }
    };
    trackScan();
  }, [params]);
  return null;
}

// Binds anonymous 30-day partner attribution to authenticated user for cross-device support
function ReferralAuthSync() {
  useEffect(() => {
    const syncUserAttribution = async (userId: string | null) => {
      if (!userId) return;
      try {
        const visitorToken = getOrCreateVisitorToken();
        const { data } = await (supabase as any).rpc('bind_partner_attribution_to_user', {
          p_visitor_token: visitorToken,
          p_user_id: userId,
          p_is_new_signup: false,
        });
        if (data?.ok && data?.referral_code && !getReferralCode()) {
          captureReferral(data.referral_code);
        }
      } catch {
        // Non-fatal if RPC is not yet deployed
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      syncUserAttribution(data?.session?.user?.id ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user?.id) {
        syncUserAttribution(session.user.id);
      }
    });
    return () => sub?.subscription?.unsubscribe();
  }, []);
  return null;
}

const App = () =>
  !isSupabaseConfigured ? (
    <MissingSupabaseConfig />
  ) : (
    <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CityProvider>
        <CookieConsentProvider>
        <ThemeProvider defaultTheme="light">
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <TrafficTracker />
          <ReferralCapture />
          <ReferralAuthSync />
          <AuthRedirectHandler />
          <CitySelectionModal />
          <SEOSchema />
          <Routes>
            <Route path="/" element={<RoleGuard><Index /></RoleGuard>} />
            <Route path="/homepage" element={<Navigate to="/" replace />} />
            <Route path="/homepage-2" element={<RoleGuard><Homepage2 /></RoleGuard>} />
            <Route path="/feed" element={<XplorwingFeed />} />
            <Route path="/landing-page" element={<LandingPage />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/host/signup" element={<Auth />} />
            <Route path="/host/signin" element={<Auth />} />
            <Route path="/login" element={<Navigate to="/auth" replace />} />
            <Route path="/signup" element={<Navigate to="/auth" replace />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Primary category pages */}
            <Route path="/stays" element={<Stays />} />
            <Route path="/stays/:id" element={<StayDetail tableType="stays" />} />
            <Route path="/hotels" element={<Hotels />} />
            <Route path="/hotels/:id" element={<StayDetail tableType="hotels" />} />
            <Route path="/resorts" element={<Resorts />} />
            <Route path="/resorts/:id" element={<StayDetail tableType="resorts" />} />
            {/* Legacy /local-experiences redirected to unified /experiences */}
            <Route path="/local-experiences" element={<Navigate to="/experiences" replace />} />
            <Route path="/local-experiences/:id" element={<Navigate to="/experiences" replace />} />
            <Route path="/experiences" element={<TourPackages />} />
            <Route path="/experiences/:id" element={<TourPackageDetail />} />
            <Route path="/experiences/:id/book" element={<PackageBookingFlow />} />
            <Route path="/troops" element={<Flocks />} />
            <Route path="/troops/propose" element={<FlockPropose />} />
            <Route path="/troops/terms" element={<FlockTerms />} />
            <Route path="/troops/:id" element={<FlockDetail />} />
            <Route path="/organizer/troops" element={<OrganizerFlocks />} />
            <Route path="/tour-packages/:id" element={<ExperienceDetail />} />
            <Route path="/bikes" element={<Bikes />} />
            <Route path="/bikes/:id" element={<BikeDetail />} />
            <Route path="/cars" element={<Cars />} />
            <Route path="/cars/:id" element={<CarDetail />} />

            {/* SEO-friendly URL aliases for sitelinks */}
            <Route path="/home-stays" element={<Stays />} />
            <Route path="/bike-rentals" element={<Bikes />} />
            <Route path="/car-rentals" element={<Cars />} />
            <Route path="/outstation-cabs" element={<Navigate to="/" replace />} />
            <Route path="/premium-cabs" element={<AirportCabs />} />
            <Route path="/cab-packages" element={<CabPackages />} />
            <Route path="/cab-packages/:slug" element={<CabPackageDetail />} />
            <Route path="/airport-cabs" element={<Navigate to="/premium-cabs" replace />} />
            <Route path="/packages" element={<Navigate to="/experiences" replace />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/kyc/verify/:token" element={<KYCQRForm />} />
            <Route path="/become-host" element={<BecomeHost />} />

            {/* Specific SEO Location Pages */}
            <Route path="/hotels-in-hyderabad" element={<SEOLandingPage type="hotels" city="hyderabad" title="Hotels in Hyderabad" />} />
            <Route path="/resorts-in-goa" element={<SEOLandingPage type="resorts" city="goa" title="Resorts in Goa" />} />
            <Route path="/home-stays-in-vizag" element={<SEOLandingPage type="stays" city="vizag" title="Homestays in Vizag" />} />
            <Route path="/outstation-cabs-hyderabad" element={<SEOLandingPage type="outstation-cabs" city="hyderabad" title="Outstation Cabs from Hyderabad" />} />
            <Route path="/airport-cabs-hyderabad" element={<SEOLandingPage type="airport-cabs" city="hyderabad" title="Airport Cabs in Hyderabad" />} />

            {/* Cab booking */}
            <Route path="/cabs-booking" element={<CabsBookingPage />} />

            {/* Info & content pages */}
            <Route path="/about" element={<AboutUs />} />
            <Route path="/careers" element={<Careers />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogDetail />} />
            <Route path="/help" element={<HelpCenter />} />
            <Route path="/link-in-bio" element={<LinkInBioLanding />} />
            <Route path="/p/:slug" element={<PublicLinkInBio />} />
            <Route path="/destinations" element={<Destinations />} />
            <Route path="/destinations-all" element={<Destinations showAllUnfiltered />} />
            <Route path="/destinations/:name" element={<DestinationDetail />} />
            <Route path="/offers" element={<Offers />} />
            <Route path="/startup-community" element={<StartupCommunity />} />
            <Route path="/onboarding" element={<Navigate to="/onboarding/user" replace />} />
            <Route path="/onboarding/user" element={<UserOnboarding />} />
            <Route path="/onboarding/host" element={<HostOnboarding />} />
            <Route path="/host/onboarding" element={<HostOnboarding />} />
            
            {/* Traveler Dashboard & Profile */}
            <Route path="/traveler/dashboard" element={<Navigate to="/profile" replace />} />
            <Route path="/profile" element={<ProtectedTravelerRoute><UserProfile /></ProtectedTravelerRoute>} />
            <Route path="/profile/:section" element={<ProtectedTravelerRoute><UserProfile /></ProtectedTravelerRoute>} />
            
            <Route path="/confirm-and-pay" element={<ConfirmAndPay />} />
            <Route path="/booking-confirmation" element={<BookingConfirmation />} />
            <Route path="/transaction-failed" element={<TransactionFailed />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/cookie-settings" element={<CookieSettings />} />
            <Route path="/partner-dashboard/:referralId" element={<PartnerDashboard />} />
            <Route path="/partner/:partnerId" element={<PartnerDashboard />} />
            <Route path="/creator/dashboard" element={<CreatorDashboard />} />
            
            {/* Dashboard Aliases */}
            <Route path="/host/dashboard" element={<Navigate to="/host" replace />} />
            <Route path="/admin/dashboard" element={<Navigate to="/admin" replace />} />
            <Route path="/super-admin/dashboard" element={<Navigate to="/admin" replace />} />
            
            {/* Host Dashboard — shared layout, only content transitions */}
            <Route 
              path="/host" 
              element={
                <ProtectedHostRoute>
                  <HostLayout />
                </ProtectedHostRoute>
              }
            >
              <Route index element={<HostSection />} />
              <Route path="stays/add" element={<Navigate to="/host/stays?mode=add" replace />} />
              <Route path="hotels/add" element={<Navigate to="/host/hotels?mode=add" replace />} />
              <Route path="resorts/add" element={<Navigate to="/host/resorts?mode=add" replace />} />
              <Route path="cars/add" element={<Navigate to="/host/cars?mode=add" replace />} />
              <Route path="cabs/add" element={<Navigate to="/host/cabs?mode=add" replace />} />
              <Route path="bikes/add" element={<Navigate to="/host/bikes?mode=add" replace />} />
              <Route path="experiences/add" element={<Navigate to="/host/experiences?mode=add" replace />} />
              <Route path=":section" element={<HostSection />} />
            </Route>

            {/* Admin Dashboard — completely separate from host dashboard */}
            <Route
              path="/admin"
              element={
                <ProtectedAdminRoute>
                  <AdminLayout />
                </ProtectedAdminRoute>
              }
            >
              <Route index element={<AdminOverview />} />
              <Route path="ops" element={<AdminMobileOps />} />
              <Route path="kyc" element={<KYCReview />} />
              <Route path="wing-pass" element={<AdminWingPass />} />
              <Route path="wing-pass/settings" element={<AdminWingPassSettings />} />
              <Route path="wing-pass-settings" element={<Navigate to="/admin/wing-pass/settings" replace />} />
              <Route path="listings" element={<ListingApprovals />} />
              <Route path="providers" element={<AdminProviders />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="bookings" element={<AdminBookings />} />
              <Route path="marketplace-bookings" element={<AdminMarketplaceBookings />} />
              <Route path="manual-bookings" element={<AdminManualBookings defaultTab="cab" lockedTab />} />
              <Route path="outstation-cabs" element={<AdminOutstationCabs />} />
              <Route path="outstation-cabs/:id" element={<AdminCabBookingDetails backPath="/admin/outstation-cabs" title="Outstation Cab Details" />} />
              <Route path="cab-bookings" element={<AdminCabBookings />} />
              <Route path="cab-bookings/:id" element={<AdminCabBookingDetails backPath="/admin/cab-bookings" title="Cab Booking Details" />} />
              <Route path="hubs" element={<AdminHubs />} />
              <Route path="referrals" element={<AdminReferrals />} />
              <Route path="payouts" element={<AdminPayouts />} />
              <Route path="analytics" element={<AdminAnalytics />} />
              <Route path="listing-revenue" element={<AdminListingRevenue />} />
              <Route path="wing-credits" element={<AdminWalletManagement />} />
              <Route path="blog-posts" element={<AdminBlogPosts />} />
              <Route path="security" element={<AdminSecurityDashboard />} />
              <Route path="live-traffic" element={<AdminLiveTraffic />} />
              <Route path="seo" element={<SEODashboard />} />
              <Route path="gst" element={<AdminGSTSettings />} />
              <Route path="coupons" element={<AdminCoupons />} />
              <Route path="settings" element={<AdminSettings />} />
              <Route path="theme" element={<AdminThemeSettings />} />
              <Route path="cab-management" element={<AdminCabManagement />} />
              <Route path="cab-packages" element={<AdminCabPackages />} />
              <Route path="destination-images" element={<AdminDestinationImages />} />
              <Route path="exclusive-features" element={<Navigate to="/admin/exclusive-features/carousel" replace />} />
              <Route path="exclusive-features/carousel" element={<AdminExclusiveFeatures />} />
              <Route path="exclusive-features/feed" element={<AdminXplorwingFeed />} />
              <Route path="cities" element={<AdminCities />} />
              <Route path="troops" element={<AdminFlocks />} />
              <Route path="feature-requests" element={<AdminFeatureRequests />} />
              <Route path="qr-requests" element={<AdminQRRequests />} />
              <Route path="traveller-kyc" element={<Navigate to="/admin/wing-pass" replace />} />

              <Route path="experiences" element={<PackageList />} />
              <Route path="experiences/create" element={<CreatePackage />} />
              <Route path="experiences/edit/:id" element={<EditPackage />} />
              <Route path="experiences/assignments" element={<PackageAssignments />} />
              <Route path="experiences/departures" element={<Departures />} />
              <Route path="experiences/coupons" element={<PackageCoupons />} />
              <Route path="package-bookings" element={<AdminPackageBookings />} />
              <Route path="package-bookings/:id" element={<AdminPackageBookings />} />
              <Route path="experiences/manual-bookings" element={<AdminManualBookings defaultTab="experience" lockedTab />} />

              {/* Startup Community Admin Category (single persistent route for smooth switching) */}
              <Route path="startup-community/*" element={<AdminStartupCommunity />} />
            </Route>

            {/* Hub Partner Dashboard */}
            <Route
              path="/hub/:uuid"
              element={
                <ProtectedHubRoute>
                  <HubLayout />
                </ProtectedHubRoute>
              }
            >
              <Route index element={<HubOverview />} />
              {/* Operations */}
              <Route path="booking-requests" element={<HubBookingRequests />} />
              <Route path="outstation-cabs" element={<HubBookings />} />
              <Route path="local-cabs" element={<HubLocalCabs />} />
              <Route path="marketplace-bookings" element={<HubMarketplaceBookings />} />
              <Route path="manual-bookings" element={<AdminManualBookings mode="hub" defaultTab="cab" lockedTab />} />
              <Route path="walkin-enquiries" element={<HubWalkInEnquiries />} />
              <Route path="traveller-assistance" element={<HubTravellerAssistance />} />
              {/* Network */}
              <Route path="hosts" element={<HubHosts />} />
              <Route path="listings" element={<HubListings />} />
              <Route path="drivers" element={<HubDrivers />} />
              <Route path="vehicles" element={<HubDrivers />} />
              {/* Customers */}
              <Route path="travellers" element={<HubTravellers />} />
              <Route path="reviews" element={<HubReviews />} />
              {/* Finance */}
              <Route path="earnings" element={<HubEarnings />} />
              <Route path="listing-revenue" element={<HubListingRevenue />} />
              <Route path="payouts" element={<HubPayouts />} />
              {/* Platform */}
              <Route path="bookings" element={<HubBookingRequests />} /> {/* backwards compat */}
              <Route path="map" element={<HubMap />} />
              <Route path="support" element={<HubSupport />} />
              <Route path="reports" element={<HubReports />} />
              <Route path="coupons" element={<HubCoupons />} />
              <Route path="profile" element={<HubProfile />} />
              <Route path="settings" element={<HubSettings />} />
              
              <Route path="experiences" element={<AssignedPackages />} />
              <Route path="experiences/bookings" element={<HubBookingsPackages />} />
              <Route path="experiences/manual-bookings" element={<AdminManualBookings mode="hub" defaultTab="experience" lockedTab />} />
            </Route>

            {/* Backwards compatibility for old Hub Partner URL */}
            <Route path="/hubpartner" element={<Navigate to="/profile" replace />} />

            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          <WhatsAppButton />
          <CookieBanner />
        </BrowserRouter>
      </TooltipProvider>
        </ThemeProvider>
        </CookieConsentProvider>
        </CityProvider>
      </AuthProvider>
    </QueryClientProvider>
    </HelmetProvider>
  );

export default App;
