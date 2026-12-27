import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Moon, Sun, Menu, User, Heart, X, Home, Car, Bike, Compass, MapPin, ChevronRight, Building, Palmtree, LogOut, LayoutDashboard, Settings, Tag, Info, Phone } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const GoldCoinIcon = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="10" fill="url(#goldCoinGrad)" stroke="#B45309" strokeWidth="1.5" />
    <circle cx="12" cy="12" r="7" stroke="#FEF3C7" strokeOpacity="0.75" strokeWidth="1.2" />
    <path
      d="M12 7.5V16.5M9.5 10.2C9.5 9.1 10.5 8.5 12 8.5C13.5 8.5 14.3 9.1 14.3 10C14.3 11 13.3 11.4 12 11.7C10.7 12 9.5 12.5 9.5 13.7C9.5 14.8 10.5 15.5 12 15.5C13.5 15.5 14.5 14.8 14.5 13.8"
      stroke="#78350F"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <defs>
      <linearGradient id="goldCoinGrad" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FDE68A" />
        <stop offset="0.5" stopColor="#F59E0B" />
        <stop offset="1" stopColor="#D97706" />
      </linearGradient>
    </defs>
  </svg>
);
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/ThemeProvider";
import { motion, AnimatePresence } from "framer-motion";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { DynamicLogo } from "./DynamicLogo";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useListings";
import { useCity } from "@/contexts/CityContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import ButtonWithIcon from "@/components/ui/button-with-icon";
import { OfferSealIcon } from "@/components/ui/offer-seal-icon";
import { useAvailableServices, type ServiceKey } from "@/hooks/useAvailableServices";

const desktopNavLinks: { label: string; to: string; serviceKey?: ServiceKey; hasOfferBadge?: boolean }[] = [
  { label: "Home", to: "/" },
  { label: "Home Stays", to: "/stays", serviceKey: "stays" },
  { label: "Hotels", to: "/hotels", serviceKey: "hotels" },
  { label: "Resorts", to: "/resorts", serviceKey: "resorts" },
  { label: "Bike Rentals", to: "/bikes", serviceKey: "bikes" },
  { label: "Car Rentals", to: "/cars", serviceKey: "cars" },
  { label: "Experiences", to: "/experiences" },
  { label: "Cabs", to: "/premium-cabs" },
  { label: "Cab Packages", to: "/cab-packages" },
  { label: "Offers", to: "/offers", hasOfferBadge: true },
  { label: "About", to: "/about" },
  { label: "Contact Us", to: "/contact" },
];

const mobileNavLinks: { label: string; icon: typeof Home; to: string; serviceKey?: ServiceKey; hasOfferBadge?: boolean }[] = [
  { label: "Home", icon: Home, to: "/" },
  { label: "Home Stays", icon: Home, to: "/stays", serviceKey: "stays" },
  { label: "Hotels", icon: Building, to: "/hotels", serviceKey: "hotels" },
  { label: "Resorts", icon: Palmtree, to: "/resorts", serviceKey: "resorts" },
  { label: "Packages/Experiences", icon: Compass, to: "/experiences" },
  { label: "Cabs", icon: Car, to: "/premium-cabs" },
  { label: "Cab Packages", icon: Compass, to: "/cab-packages" },
  { label: "Offers", icon: Tag, to: "/offers", hasOfferBadge: true },
  { label: "Bike Rentals", icon: Bike, to: "/bikes", serviceKey: "bikes" },
  { label: "Car Rentals", icon: Car, to: "/cars", serviceKey: "cars" },
  { label: "Destinations", icon: MapPin, to: "/destinations" },
  { label: "About", icon: Info, to: "/about" },
  { label: "Contact Us", icon: Phone, to: "/contact" },
];

const Header = () => {
  const { theme, toggleTheme, themeConfig } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signOut, getUserRole } = useAuth();
  const { data: profile } = useProfile(user?.id);
  const { selectedCity, setShowCityPicker } = useCity();
  const availableServices = useAvailableServices();
  const visibleDesktopLinks = desktopNavLinks.filter(
    (item) => !item.serviceKey || availableServices[item.serviceKey]
  );
  const visibleMobileLinks = mobileNavLinks.filter(
    (item) => !item.serviceKey || availableServices[item.serviceKey]
  );
  const [role, setRole] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const { data: userWallet } = useQuery({
    queryKey: ["user-wallet-balance", user?.id],
    queryFn: async () => {
      if (!user) return null;
      try {
        const { error: rpcErr } = await supabase.rpc("expire_due_wallet_credits" as any, {
          p_user_id: user.id,
        });
        if (rpcErr) {
          await supabase.functions.invoke("expire-wallet-credits");
        }
      } catch {
        /* non-fatal */
      }
      const { data, error } = await supabase
        .from("wallets")
        .select("id, balance")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error && error.code !== "PGRST116") throw error;
      return data || { id: null, balance: 0 };
    },
    enabled: !!user,
    staleTime: 30 * 1000,
  });

  const wingCreditsBalance = Number(userWallet?.balance ?? 0);



  // Detect WhatsApp users by their derived email domain — not from metadata
  const isWhatsAppUser = user?.email?.endsWith("@wa.xplorwing.com") ?? false;
  const displayName = profile?.display_name
    || profile?.full_name
    || (isWhatsAppUser ? profile?.phone : user?.email?.split("@")[0])
    || "My Account";
  const displaySubtitle = isWhatsAppUser
    ? (profile?.phone || "")
    : (user?.email || "");
  const avatarLetter = (profile?.display_name || profile?.full_name || "").charAt(0).toUpperCase() || null;

  useEffect(() => {
    if (user) {
      getUserRole().then(setRole);
    } else {
      setRole(null);
    }
  }, [user, getUserRole]);

  const handleSignOut = async () => {
    await signOut();
    window.location.href = '/';
  };

  return (
    <>
      <header className="sticky top-8 z-[90] glass-effect">
        <div className="container mx-auto px-4 py-4 min-h-[72px] flex flex-col justify-center">
          <div className="flex items-center justify-between gap-2">
            {/* Logo */}
            <div className="flex justify-start shrink-0">
              <Link to="/" className="flex items-center gap-2">
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="transition-all duration-300"
                >
                  <DynamicLogo />
                </motion.div>
              </Link>
            </div>

            {/* Navigation */}
            <nav className="hidden xl:flex flex-1 min-w-0 items-center justify-center gap-0.5 2xl:gap-1">
              {visibleDesktopLinks.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="inline-flex items-center justify-center gap-1 text-[13px] 2xl:text-sm font-medium text-foreground hover:text-primary-text transition-colors px-1.5 2xl:px-2.5 py-1.5 rounded-lg nav-link-hover whitespace-nowrap leading-tight"
                >
                  <span>{item.label}</span>
                  {item.hasOfferBadge && <OfferSealIcon className="h-4 w-4" />}
                </Link>
              ))}
            </nav>

            {/* Right Side Actions */}
            <div className="flex items-center justify-end gap-1.5 shrink-0">
              {themeConfig.allowUserToggle && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={toggleTheme}
                  className="rounded-full"
                  aria-label={theme === "light" ? "Switch to Dark" : "Switch to Light"}
                  title={theme === "light" ? "Switch to Dark" : "Switch to Light"}
                >
                  {theme === "light" ? (
                    <Moon className="h-5 w-5" />
                  ) : (
                    <Sun className="h-5 w-5" />
                  )}
                </Button>
              )}

              <Button
                variant="ghost"
                size="icon"
                className="md:hidden rounded-full text-[#005445] dark:text-[#E5F76E]"
                onClick={() => setShowCityPicker(true)}
                aria-label="Change city"
                title="Change city"
              >
                <MapPin className="h-5 w-5" />
              </Button>

              <Button
                variant="ghost"
                size="icon"
                className="rounded-full hidden md:flex"
                aria-label="Wishlist"
              >
                <Heart className="h-5 w-5" />
              </Button>

              {user ? (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <Link
                    to="/profile/wallet"
                    aria-label={`Balance ₹${wingCreditsBalance.toLocaleString("en-IN")}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/30 px-2.5 py-1 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors shrink-0"
                  >
                    <GoldCoinIcon className="h-4 w-4 shrink-0" />
                    <span className="tabular-nums">₹{wingCreditsBalance.toLocaleString("en-IN")}</span>
                  </Link>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" className="gap-2 rounded-full p-1 pr-1 md:pr-3 hover:bg-muted/60 transition-all">
                        <Avatar className="h-8 w-8 border border-border">
                          <AvatarImage src={profile?.profile_image || user?.user_metadata?.avatar_url || ""} />
                          <AvatarFallback className="bg-primary/10 text-primary-text text-xs">
                            {avatarLetter || <User className="h-4 w-4" />}
                          </AvatarFallback>
                        </Avatar>
                        <span className="hidden md:inline text-sm font-medium text-foreground max-w-[80px] 2xl:max-w-[100px] truncate">
                          {displayName}
                        </span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="z-[100] w-56 mt-1 rounded-xl shadow-xl border-border/50 backdrop-blur-md">
                      <DropdownMenuLabel className="font-normal">
                        <div className="flex flex-col space-y-1">
                          <p className="text-sm font-semibold leading-none text-foreground">
                            {displayName}
                          </p>
                          <p className="text-xs leading-none text-muted-foreground truncate">
                            {displaySubtitle}
                          </p>
                        </div>
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild className="rounded-lg cursor-pointer focus:bg-primary/10 focus:text-primary-dark">
                        <Link to="/profile/wallet" className="flex w-full items-center justify-between">
                          <span className="flex items-center">
                            <GoldCoinIcon className="mr-2 h-4 w-4 shrink-0" />
                            <span>Wallet</span>
                          </span>
                          <span className="text-xs font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                            ₹{wingCreditsBalance.toLocaleString("en-IN")}
                          </span>
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild className="rounded-lg cursor-pointer focus:bg-primary/10 focus:text-primary-dark">
                        <Link to="/profile" className="flex w-full items-center">
                          <User className="mr-2 h-4 w-4" />
                          <span>My Profile</span>
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild className="rounded-lg cursor-pointer focus:bg-primary/10 focus:text-primary-dark">
                        <Link
                          to={
                            role === "admin" || role === "super_admin"
                              ? "/admin"
                              : role === "host"
                                ? "/host"
                                : "/profile/bookings"
                          }
                          className="flex w-full items-center"
                        >
                          <LayoutDashboard className="mr-2 h-4 w-4" />
                          <span>Dashboard</span>
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild className="rounded-lg cursor-pointer focus:bg-primary/10 focus:text-primary-dark">
                        <Link to="/profile/security" className="flex w-full items-center">
                          <Settings className="mr-2 h-4 w-4" />
                          <span>Settings</span>
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={handleSignOut}
                        className="rounded-lg cursor-pointer text-destructive focus:bg-destructive/10 focus:text-destructive"
                      >
                        <LogOut className="mr-2 h-4 w-4" />
                        <span>Log out</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ) : (
                <>
                  <Link to="/auth" className="hidden md:flex">
                    <Button
                      variant="outline"
                      className="rounded-full px-5 transition-all font-semibold border-border text-foreground hover:bg-muted/50 hover:text-foreground"
                    >
                      Login/Signup
                    </Button>
                  </Link>
                  <div className="hidden md:flex ml-2">
                    <Link to={user ? "/onboarding/host" : "/host/signup"}>
                      <ButtonWithIcon label="Become a host" />
                    </Link>
                  </div>
                </>
              )}

              <Button
                variant="ghost"
                className="hidden md:flex items-center gap-1 rounded-full px-2 2xl:px-3 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-all group"
                onClick={() => setShowCityPicker(true)}
                title="Click to change city"
              >
                <MapPin className="h-4 w-4 shrink-0" />
                <span className="text-xs 2xl:text-sm font-medium capitalize truncate max-w-[88px] 2xl:max-w-[120px]">
                  {selectedCity || "Select City"}
                </span>
              </Button>

              <Button
                variant="ghost"
                size="icon"
                className="md:hidden rounded-full"
                aria-label="Menu"
                onClick={() => setMobileOpen(!mobileOpen)}
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-[100] bg-foreground/20 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />

            {/* Slide-in panel */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="fixed top-0 right-0 bottom-0 z-[110] w-[80vw] max-w-sm bg-card border-l border-border shadow-2xl flex flex-col"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-border">
                <span className="text-sm font-bold tracking-tight text-foreground/70 uppercase px-2">Menu</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full"
                  onClick={() => setMobileOpen(false)}
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              {/* Nav links */}
              <div className="flex-1 overflow-y-auto py-4 px-3">
                <div className="space-y-1">
                  {visibleMobileLinks.map((link, i) => (
                    <motion.div
                      key={link.to}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 + 0.1 }}
                    >
                      <Link
                        to={link.to}
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-3 px-4 py-3.5 rounded-xl hover:bg-muted/60 transition-colors group"
                      >
                        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                          <link.icon className="h-4 w-4 text-primary-text group-hover:text-primary-foreground transition-colors" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-foreground group-hover:text-primary-text transition-colors">
                            {link.label}
                          </span>
                          {link.hasOfferBadge && <OfferSealIcon className="h-4 w-4" />}
                        </div>
                        <ChevronRight className="h-4 w-4 ml-auto text-muted-foreground group-hover:text-primary-text transition-colors" />
                      </Link>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Bottom actions */}
              <div className="p-4 border-t border-border flex flex-col gap-3">
                {user ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/30 border border-border/50">
                      <Avatar className="h-10 w-10 border border-border">
                        <AvatarImage src={profile?.profile_image || user.user_metadata?.avatar_url || ""} />
                        <AvatarFallback className="bg-primary/10 text-primary-text">
                          {avatarLetter || <User className="h-4 w-4" />}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col overflow-hidden">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {displayName}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {displaySubtitle}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Link to="/profile" className="w-full" onClick={() => setMobileOpen(false)}>
                        <Button variant="outline" className="w-full rounded-xl text-xs gap-2 py-5">
                          <User className="h-4 w-4" />
                          Profile
                        </Button>
                      </Link>
                      <Link to={role === "host" || role === "admin" ? "/host/dashboard" : "/profile/bookings"} className="w-full" onClick={() => setMobileOpen(false)}>
                        <Button variant="outline" className="w-full rounded-xl text-xs gap-2 py-5">
                          <LayoutDashboard className="h-4 w-4" />
                          Dashboard
                        </Button>
                      </Link>
                    </div>
                    <Button
                      variant="ghost"
                      onClick={() => { handleSignOut(); setMobileOpen(false); }}
                      className="w-full rounded-xl text-destructive hover:bg-destructive/10 gap-2 py-5"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <Link to="/auth" className="w-full" onClick={() => setMobileOpen(false)}>
                      <Button variant="gradient" className="w-full rounded-full gap-2 py-6">
                        <User className="h-4 w-4" />
                        Login / Sign Up
                      </Button>
                    </Link>
                    <Link to="/auth?role=host" className="w-full" onClick={() => setMobileOpen(false)}>
                      <ButtonWithIcon label="Become a Host" className="w-full h-12" />
                    </Link>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export default Header;
