import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import Footer from "@/components/Footer";
import CabPackageSplitCover from "@/components/CabPackageSplitCover";
import {
  CabFleetConfig,
  fetchCabFleetConfig,
  getCategoryModelMeta,
  readCachedCabFleetConfig,
} from "@/lib/cabFleetConfig";
import { useTransparentCarSrc } from "@/lib/transparentCarImage";
import { fetchCabPackageCatalog } from "@/lib/cabPackageStorage";
import type { CabItineraryPackage } from "@/lib/cabPackageEstimator";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ArrowLeft,
  BedDouble,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  CreditCard,
  Heart,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  MessageSquareText,
  Pencil,
  Receipt,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getReferralCode } from "@/lib/referral";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useListings";
import { WingPassModal } from "@/components/flock/WingPassModal";
import { formatWingPassId } from "@/lib/wing-pass";
import { FlockChatPanel } from "@/components/flock/FlockChatPanel";
import sedanImg from "@/assets/sedan-dzire.jpeg";
import muvImg from "@/assets/MUV-Ertiga.jpeg";
import suvImg from "@/assets/SUV-Innova.jpeg";
import {
  buildDepartureBookingReference,
  computeCurrentPerPersonShare,
  computeDynamicPriceRange,
  computeEffectivePoolCost,
  computeFlockPriceTiers,
  DEFAULT_FLOCK_SETTINGS,
  enrichRosterWithProfiles,
  extractDepartureDateFromReference,
  extractIncludedMiscCost,
  fetchFlockSettings,
  flockDb,
  formatINR,
  getFlockDateLockState,
  getLocalTodayIso,
  parseDeparturesBackup,
  parseIncludedMiscBreakdown,
  parseVehicleTiers,
  resolveDynamicVehicleTier,
  resolveVehicleCostForHeadcount,
  serializeDeparturesBackup,
  type FlockDeparture,
  type FlockMemberRecord,
  type FlockPublicRosterMember,
  type FlockRecord,
  type FlockSettings,
  type FlockWingPass,
} from "@/lib/flock";

interface RazorpayWindow {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
}

function loadRazorpayCheckout(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as unknown as RazorpayWindow).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (val?: string | null): val is string => Boolean(val && UUID_PATTERN.test(val));

function TroopFleetCarImg({
  src,
  fallbackSrc,
  alt,
  className,
}: {
  src?: string | null;
  fallbackSrc: string;
  alt: string;
  className?: string;
}) {
  const { resolvedSrc, hadCorsFallback } = useTransparentCarSrc(src || fallbackSrc);
  return (
    <img
      src={resolvedSrc || src || fallbackSrc}
      alt={alt}
      loading="eager"
      className={`${className || ""} ${hadCorsFallback ? "mix-blend-multiply dark:mix-blend-normal" : ""}`}
      onError={(e) => {
        if (src && e.currentTarget.src !== src) {
          e.currentTarget.src = src;
        } else if (fallbackSrc && e.currentTarget.src !== fallbackSrc) {
          e.currentTarget.src = fallbackSrc;
        }
      }}
    />
  );
}

export default function FlockDetail() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const inviteCodeFromUrl = (searchParams.get("invite") || "").trim();
  const preferredDateFromUrl = (searchParams.get("date") || "").trim().slice(0, 10);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);

  const [flock, setFlock] = useState<FlockRecord | null>(null);
  const [departures, setDepartures] = useState<FlockDeparture[]>([]);
  const [selectedDepartureId, setSelectedDepartureId] = useState<string | null>(null);
  const [popupDeparture, setPopupDeparture] = useState<FlockDeparture | null>(null);
  const [isInvitedUser, setIsInvitedUser] = useState(false);
  const [invitedList, setInvitedList] = useState<Array<{ id: string; invited_email: string | null }>>([]);
  const [inviteEmailInput, setInviteEmailInput] = useState("");
  const [invitingEmail, setInvitingEmail] = useState(false);
  const [settings, setSettings] = useState<FlockSettings>(DEFAULT_FLOCK_SETTINGS);
  const [cabPackages, setCabPackages] = useState<CabItineraryPackage[]>([]);
  const [cabFleetConfig, setCabFleetConfig] = useState<CabFleetConfig>(() =>
    readCachedCabFleetConfig()
  );

  useEffect(() => {
    let cancelled = false;
    fetchCabPackageCatalog()
      .then((catalog) => {
        if (!cancelled && Array.isArray(catalog?.packages)) {
          setCabPackages(catalog.packages);
        }
      })
      .catch(() => {});
    fetchCabFleetConfig()
      .then(({ config }) => {
        if (!cancelled && config) setCabFleetConfig(config);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const [roster, setRoster] = useState<FlockPublicRosterMember[]>([]);
  const [myMembersList, setMyMembersList] = useState<FlockMemberRecord[]>([]);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [wingPass, setWingPass] = useState<FlockWingPass | null>(null);
  const [loading, setLoading] = useState(true);

  const [privateRoom, setPrivateRoom] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [deletingFlock, setDeletingFlock] = useState(false);
  const [wingPassOpen, setWingPassOpen] = useState(false);

  type FlockTab = "overview" | "feed" | "members" | "budget";
  const [activeTab, setActiveTab] = useState<FlockTab>("overview");

  interface FeedComment {
    id: string;
    author: string;
    text: string;
    createdAt: string;
  }
  interface FeedPost {
    id: string;
    authorId: string;
    authorName: string;
    authorRole: string;
    category: "Update" | "Question" | "Tip" | "Spot";
    content: string;
    createdAt: string;
    likes: string[];
    comments: FeedComment[];
    poll?: {
      question: string;
      yesVotes: string[];
      noVotes: string[];
    };
  }

  const [feedPosts, setFeedPosts] = useState<FeedPost[]>([]);
  const [feedFilter, setFeedFilter] = useState<"All" | FeedPost["category"]>("All");
  const [newPostCategory, setNewPostCategory] = useState<FeedPost["category"]>("Update");
  const [newPostText, setNewPostText] = useState("");
  const [includeSpotPoll, setIncludeSpotPoll] = useState(false);
  const [spotPollQuestion, setSpotPollQuestion] = useState("");
  const [openCommentsFor, setOpenCommentsFor] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [itineraryOutlineMode, setItineraryOutlineMode] = useState<"detailed" | "summary">("detailed");
  const [collapsedItineraryDays, setCollapsedItineraryDays] = useState<Record<number, boolean>>({});
  const [finalizedByOwner, setFinalizedByOwner] = useState<boolean>(false);

  useEffect(() => {
    if (!id) return;
    try {
      setFinalizedByOwner(localStorage.getItem(`xplorwing_flock_finalized_${id}`) === "true");
    } catch {
      setFinalizedByOwner(false);
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    try {
      const raw = localStorage.getItem(`xplorwing_flock_feed_${id}`);
      if (raw) {
        setFeedPosts(JSON.parse(raw) as FeedPost[]);
      } else {
        setFeedPosts([
          {
            id: "welcome-1",
            authorId: "system",
            authorName: "Xplorwing Trip Team",
            authorRole: "Host",
            category: "Update",
            content:
              "Welcome to the Troop Community Feed! Introduce yourself, ask questions about packing, pickup points, or sightseeing stops before departure.",
            createdAt: new Date().toISOString(),
            likes: [],
            comments: [],
          },
        ]);
      }
    } catch {
      setFeedPosts([]);
    }
  }, [id]);

  const persistFeed = (next: FeedPost[]) => {
    setFeedPosts(next);
    if (!id) return;
    try {
      localStorage.setItem(`xplorwing_flock_feed_${id}`, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleAddFeedPost = () => {
    if (!user) {
      toast.error("Please sign in to post in the Community Feed.");
      return;
    }
    const text = newPostText.trim();
    if (!text) return;
    const post: FeedPost = {
      id: `post-${Date.now()}`,
      authorId: user.id,
      authorName: profile?.full_name || user.email?.split("@")[0] || "Explorer",
      authorRole: flock?.organizer_id === user.id ? "Organizer" : "Explorer",
      category: newPostCategory,
      content: text,
      createdAt: new Date().toISOString(),
      likes: [],
      comments: [],
      ...(newPostCategory === "Spot" && includeSpotPoll
        ? {
            poll: {
              question: spotPollQuestion.trim() || "Should we include this spot in our trip?",
              yesVotes: [],
              noVotes: [],
            },
          }
        : {}),
    };
    persistFeed([post, ...feedPosts]);
    setNewPostText("");
    setIncludeSpotPoll(false);
    setSpotPollQuestion("");
    toast.success("Posted to Community Feed");
  };

  const handleVoteSpotPoll = (postId: string, choice: "yes" | "no") => {
    if (!user) {
      toast.error("Please sign in to vote on this poll.");
      return;
    }
    persistFeed(
      feedPosts.map((p) => {
        if (p.id !== postId || !p.poll) return p;
        const alreadyYes = p.poll.yesVotes.includes(user.id);
        const alreadyNo = p.poll.noVotes.includes(user.id);
        let yesVotes = p.poll.yesVotes.filter((uid) => uid !== user.id);
        let noVotes = p.poll.noVotes.filter((uid) => uid !== user.id);
        if (choice === "yes" && !alreadyYes) yesVotes = [...yesVotes, user.id];
        if (choice === "no" && !alreadyNo) noVotes = [...noVotes, user.id];
        return {
          ...p,
          poll: {
            ...p.poll,
            yesVotes,
            noVotes,
          },
        };
      })
    );
  };

  const handleToggleLike = (postId: string) => {
    if (!user) {
      toast.error("Sign in to like posts.");
      return;
    }
    persistFeed(
      feedPosts.map((p) => {
        if (p.id !== postId) return p;
        const liked = p.likes.includes(user.id);
        return {
          ...p,
          likes: liked ? p.likes.filter((uid) => uid !== user.id) : [...p.likes, user.id],
        };
      })
    );
  };

  const handleAddComment = (postId: string) => {
    if (!user) {
      toast.error("Sign in to comment.");
      return;
    }
    const text = (commentDrafts[postId] || "").trim();
    if (!text) return;
    const c: FeedComment = {
      id: `c-${Date.now()}`,
      author: profile?.full_name || user.email?.split("@")[0] || "Explorer",
      text,
      createdAt: new Date().toISOString(),
    };
    persistFeed(
      feedPosts.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, c] } : p))
    );
    setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
  };

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [{ data: initialFlockData }, settingsRes, rosterRes] = await Promise.all([
        flockDb.from<FlockRecord>("flocks").select("*").eq("id", id).maybeSingle<FlockRecord>(),
        fetchFlockSettings(),
        flockDb.rpc<FlockPublicRosterMember[]>("get_flock_public_roster", { p_flock_id: id }),
      ]);
      let rosterData: Array<FlockPublicRosterMember & { booking_reference?: string | null }> | null =
        rosterRes.data;
      if (rosterRes.error || !Array.isArray(rosterData)) {
        const { data: fallbackMembers } = await flockDb
          .from<Array<{ id: string; departure_id?: string | null; booking_reference?: string | null; user_id: string; status: FlockMemberRecord["status"]; queue_position: number }>>("flock_members")
          .select("id, departure_id, booking_reference, user_id, status, queue_position")
          .eq("flock_id", id)
          .in("status", ["queued", "waitlisted", "awaiting_payment", "paid"])
          .order("queue_position", { ascending: true });
        if (Array.isArray(fallbackMembers)) {
          rosterData = fallbackMembers.map((m) => ({
            member_id: m.id,
            departure_id: m.departure_id ?? null,
            booking_reference: m.booking_reference ?? null,
            user_id: m.user_id,
            status: m.status,
            queue_position: m.queue_position,
            first_name: "Explorer",
            age_band: "25-34",
            profile_photo_url: null,
            short_bio: null,
          }));
        }
      }

      let flockData = initialFlockData ?? null;
      if (!flockData && inviteCodeFromUrl && user?.id) {
        const { data: invitedFlockRows } = await flockDb.rpc<FlockRecord[]>("get_private_flock_by_invite", {
          p_flock_id: id,
          p_invite_code: inviteCodeFromUrl,
        });
        if (Array.isArray(invitedFlockRows) && invitedFlockRows.length > 0) {
          flockData = invitedFlockRows[0];
        }
      }

      const enrichedRoster = await enrichRosterWithProfiles(
        rosterData ?? [],
        user?.id
          ? {
              id: user.id,
              avatarUrl:
                profile?.profile_image ||
                (user.user_metadata?.avatar_url as string | undefined) ||
                null,
              fullName: profile?.full_name || null,
            }
          : undefined
      );
      setFlock(flockData);
      setSettings(settingsRes.settings);
      setRoster(enrichedRoster);

      // Load independent departures for this Troop (hiding past dates on public page)
      const nowDt = new Date();
      const todayIso = `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, "0")}-${String(nowDt.getDate()).padStart(2, "0")}`;
      const depRes = await flockDb
        .from<FlockDeparture[]>("flock_departures")
        .select("*")
        .eq("flock_id", id)
        .order("departure_date", { ascending: true });
      let rawDeps: FlockDeparture[] = [];
      if (!depRes.error && Array.isArray(depRes.data) && depRes.data.length > 0) {
        rawDeps = depRes.data;
      } else {
        const hasBackupMarker =
          typeof flockData?.terms_version === "string" && flockData.terms_version.includes("|DEPS:");
        if (hasBackupMarker) {
          rawDeps = parseDeparturesBackup(flockData?.terms_version, id);
        } else {
          try {
            const cached = localStorage.getItem("xplorwing_flock_departures_cache");
            rawDeps = cached ? (JSON.parse(cached) as FlockDeparture[]).filter((d) => d.flock_id === id) : [];
          } catch {
            rawDeps = [];
          }
          // Auto-backfill Supabase flocks.terms_version when departures exist only in this browser's cache
          if (rawDeps.length > 0 && user?.id) {
            void (async () => {
              try {
                await flockDb
                  .from("flocks")
                  .update({ terms_version: serializeDeparturesBackup(rawDeps) })
                  .eq("id", id);
              } catch {
                // ignore if non-admin or update blocked by RLS
              }
            })();
          }
        }
      }
      const upcomingDeps = rawDeps.filter((d) => d.departure_date >= todayIso);
      const finalDeps = upcomingDeps.length > 0 ? upcomingDeps : rawDeps;
      const depIdByDate = new Map<string, string>();
      for (const d of finalDeps) {
        depIdByDate.set(d.departure_date.slice(0, 10), d.id);
      }
      const resolveNormalizedDepId = (
        depId: string | null | undefined,
        bookingRef: string | null | undefined
      ): string | null => {
        if (depId) return depId;
        const parsedDate = extractDepartureDateFromReference(bookingRef);
        return (parsedDate && depIdByDate.get(parsedDate)) || null;
      };
      if (finalDeps.length > 0) {
        const normalizedRoster = enrichedRoster.map((m) => {
          const bookingRef = (m as FlockPublicRosterMember & { booking_reference?: string | null }).booking_reference;
          const resolvedDepId = resolveNormalizedDepId(m.departure_id, bookingRef);
          return resolvedDepId !== m.departure_id ? { ...m, departure_id: resolvedDepId } : m;
        });
        setRoster(normalizedRoster);
      }
      setDepartures(finalDeps);
      if (finalDeps.length > 0) {
        const matchedDep = preferredDateFromUrl
          ? finalDeps.find((d) => d.departure_date.slice(0, 10) === preferredDateFromUrl)
          : undefined;
        setSelectedDepartureId((prev) => prev || matchedDep?.id || finalDeps[0].id);
      }

      if (user?.id && flockData?.visibility === "private") {
        const { data: inviteRows } = await flockDb
          .from<Array<{ id: string; invited_email: string | null; invited_user_id: string | null }>>("flock_invites")
          .select("id, invited_email, invited_user_id")
          .eq("flock_id", id);
        const rows = inviteRows ?? [];
        setInvitedList(rows.map((r) => ({ id: r.id, invited_email: r.invited_email })));
        const userEmailLower = (user.email || "").toLowerCase();
        setIsInvitedUser(
          rows.some(
            (r) =>
              r.invited_user_id === user.id ||
              (r.invited_email && userEmailLower && r.invited_email.toLowerCase() === userEmailLower)
          )
        );
      } else {
        setInvitedList([]);
        setIsInvitedUser(false);
      }

      if (user?.id) {
        // Trigger non-blocking stale reservation expiration check in DB (0-arg RPC)
        try {
          await flockDb.rpc("expire_stale_flock_reservations");
        } catch {
          // ignore if migration not yet applied
        }

        const [{ data: memRows }, { data: wpData }] = await Promise.all([
          flockDb
            .from<FlockMemberRecord[]>("flock_members")
            .select("*")
            .eq("flock_id", id)
            .eq("user_id", user.id),
          flockDb
            .from<FlockWingPass>("flock_wing_pass")
            .select("*")
            .eq("user_id", user.id)
            .maybeSingle<FlockWingPass>(),
        ]);

        const existingRows = Array.isArray(memRows) ? memRows : [];
        // Ensure Troop creator/owner is automatically joined in flock_members
        if (existingRows.length === 0 && flockData?.creator_user_id === user.id) {
          const defaultDepId = isUuid(finalDeps[0]?.id) ? finalDeps[0].id : null;
          const { data: insertedOwner } = await flockDb
            .from("flock_members")
            .insert({
              flock_id: id,
              departure_id: defaultDepId,
              user_id: user.id,
              status: "queued",
              queue_position: 1,
              amount_due: flockData.current_per_person_price || flockData.per_person_max_price || 0,
            })
            .select("*")
            .maybeSingle<FlockMemberRecord>();
          setMyMembersList(insertedOwner ? [insertedOwner] : []);
          const { data: refreshedRoster } = await flockDb.rpc<FlockPublicRosterMember[]>(
            "get_flock_public_roster",
            { p_flock_id: id }
          );
          if (refreshedRoster) {
            const enrichedRefreshed = await enrichRosterWithProfiles(refreshedRoster, {
              id: user.id,
              avatarUrl:
                profile?.profile_image ||
                (user.user_metadata?.avatar_url as string | undefined) ||
                null,
              fullName: profile?.full_name || null,
            });
            setRoster(enrichedRefreshed);
          }
        } else {
          const normalizedRows = existingRows.map((row) => {
            const resolvedDepId = resolveNormalizedDepId(row.departure_id, row.booking_reference);
            return resolvedDepId !== row.departure_id ? { ...row, departure_id: resolvedDepId } : row;
          });
          setMyMembersList(normalizedRows);
        }
        const userPhoto =
          profile?.profile_image ||
          (user.user_metadata?.avatar_url as string | undefined) ||
          null;
        if (wpData && !wpData.profile_photo_url && userPhoto) {
          void flockDb
            .from("flock_wing_pass")
            .update({ profile_photo_url: userPhoto })
            .eq("user_id", user.id);
          setWingPass({ ...wpData, profile_photo_url: userPhoto });
        } else {
          setWingPass(wpData ?? null);
        }
      } else {
        setMyMembersList([]);
        setWingPass(null);
      }
    } finally {
      setLoading(false);
    }
  }, [id, user?.id, user?.email, inviteCodeFromUrl, preferredDateFromUrl, profile?.profile_image, profile?.full_name, user?.user_metadata?.avatar_url]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Realtime sync on flock, departures & members
  useEffect(() => {
    if (!id) return;
    const channel = supabase
      .channel(`flock-detail-${id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "flocks", filter: `id=eq.${id}` },
        () => void loadData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "flock_departures", filter: `flock_id=eq.${id}` },
        () => void loadData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "flock_members", filter: `flock_id=eq.${id}` },
        () => void loadData()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [id, loadData]);

  const activeDepartureId =
    selectedDepartureId && !selectedDepartureId.startsWith("primary-") ? selectedDepartureId : null;
  const primaryDepId = departures[0]?.id ?? null;
  const isViewingPrimaryDep = !activeDepartureId || activeDepartureId === primaryDepId;
  const myMember: FlockMemberRecord | null = activeDepartureId
    ? myMembersList.find(
        (m) => m.departure_id === activeDepartureId && m.status !== "cancelled" && m.status !== "expired"
      ) ??
      (isViewingPrimaryDep
        ? myMembersList.find(
            (m) => m.departure_id == null && m.status !== "cancelled" && m.status !== "expired"
          ) ?? null
        : null)
    : myMembersList.find((m) => m.status !== "cancelled" && m.status !== "expired") ?? null;
  const joinedDepartureIds = myMembersList
    .filter((m) => ["queued", "waitlisted", "awaiting_payment", "paid"].includes(m.status))
    .map((m) => m.departure_id || primaryDepId || (flock ? `primary-${flock.id}` : ""))
    .filter(Boolean);

  const invokeJoinFlockRpc = async (
    flockId: string,
    departureId: string | null,
    departureDate?: string | null
  ): Promise<{ status: string; booking_reference?: string } | null> => {
    const validDbDepartureId = isUuid(departureId) ? departureId : null;
    const targetDepDate =
      departureDate ||
      departures.find((d) => d.id === departureId)?.departure_date ||
      flock?.departure_date ||
      null;
    const baseParams: Record<string, unknown> = {
      p_flock_id: flockId,
      p_private_room: privateRoom,
    };
    const threeArgParams: Record<string, unknown> = {
      ...baseParams,
      p_invite_code: inviteCodeFromUrl || null,
    };
    // Pass all 4 named parameters first so PostgreSQL unambiguously resolves
    // the 4-argument overload instead of failing with "Could not choose the best candidate function"
    const fourArgParams: Record<string, unknown> = {
      ...threeArgParams,
      p_departure_id: validDbDepartureId,
    };

    let res = await flockDb.rpc<{ status: string; booking_reference?: string }>("join_flock", fourArgParams);
    if (res.error && /schema cache|Could not find the function/i.test(res.error.message || "")) {
      res = await flockDb.rpc<{ status: string; booking_reference?: string }>("join_flock", threeArgParams);
    }
    if (res.error && /schema cache|Could not find the function/i.test(res.error.message || "")) {
      res = await flockDb.rpc<{ status: string; booking_reference?: string }>("join_flock", baseParams);
    }

    // Allow users to join multiple Troops even when travel dates overlap,
    // or fall back to direct flock_members insert if RPC overloads collide or
    // recalculate_flock_state(uuid) is missing on the remote database
    if (
      res.error &&
      /overlapping travel dates|Could not choose the best candidate function|recalculate_flock_state.*does not exist/i.test(
        res.error.message || ""
      ) &&
      user?.id &&
      flock
    ) {
      const nextCount = activeMembers.length + 1;
      const initialStatus =
        nextCount > depMaxMembers
          ? "waitlisted"
          : nextCount >= depMinMembers || flock.status === "confirming" || flock.status === "confirmed"
            ? "awaiting_payment"
            : "queued";
      const dueAt =
        initialStatus === "awaiting_payment"
          ? new Date(Date.now() + (settings.payment_window_hours || 48) * 3_600_000).toISOString()
          : null;
      const bookingRef = buildDepartureBookingReference(targetDepDate);
      const payload: Record<string, unknown> = {
        flock_id: flockId,
        user_id: user.id,
        status: initialStatus,
        queue_position: nextCount,
        private_room: privateRoom,
        amount_due: currentMaxShare,
        payment_due_at: dueAt,
        booking_reference: bookingRef,
      };
      if (validDbDepartureId) payload.departure_id = validDbDepartureId;

      let directRes = await flockDb
        .from<Array<{ status: string; booking_reference?: string }>>("flock_members")
        .insert(payload)
        .select("status, booking_reference");

      if (directRes.error && validDbDepartureId && /departure_id|schema cache/i.test(directRes.error.message || "")) {
        const { departure_id: _omit, ...withoutDep } = payload;
        directRes = await flockDb
          .from<Array<{ status: string; booking_reference?: string }>>("flock_members")
          .insert(withoutDep)
          .select("status, booking_reference");
      }

      if (directRes.error && /duplicate|unique/i.test(directRes.error.message || "")) {
        let updateQuery = flockDb
          .from<Array<{ status: string; booking_reference?: string }>>("flock_members")
          .update({
            status: initialStatus,
            private_room: privateRoom,
            amount_due: currentMaxShare,
            payment_due_at: dueAt,
            booking_reference: bookingRef,
            cancelled_at: null,
            cancellation_reason: null,
          })
          .eq("flock_id", flockId)
          .eq("user_id", user.id);
        updateQuery = validDbDepartureId
          ? updateQuery.eq("departure_id", validDbDepartureId)
          : updateQuery.is("departure_id", null);

        let updateRes = await updateQuery.select("status, booking_reference");
        if (updateRes.error && /departure_id|schema cache/i.test(updateRes.error.message || "")) {
          updateRes = await flockDb
            .from<Array<{ status: string; booking_reference?: string }>>("flock_members")
            .update({
              status: initialStatus,
              private_room: privateRoom,
              amount_due: currentMaxShare,
              payment_due_at: dueAt,
              booking_reference: bookingRef,
              cancelled_at: null,
              cancellation_reason: null,
            })
            .eq("flock_id", flockId)
            .eq("user_id", user.id)
            .select("status, booking_reference");
        }
        if (updateRes.error) throw new Error(updateRes.error.message || "Could not join Troop");
        return (
          (Array.isArray(updateRes.data) ? updateRes.data[0] : updateRes.data) ?? {
            status: initialStatus,
            booking_reference: bookingRef,
          }
        );
      }

      if (directRes.error) throw new Error(directRes.error.message || "Could not join Troop");
      return (
        (Array.isArray(directRes.data) ? directRes.data[0] : directRes.data) ?? {
          status: initialStatus,
          booking_reference: bookingRef,
        }
      );
    }

    if (res.error) throw new Error(res.error.message || "Could not join Troop");
    return res.data;
  };

  const handleJoin = async () => {
    if (!flock || !user) return;
    if (activeMembers.length >= depMaxMembers) {
      toast.error("This departure is already full. Please select another open departure date.");
      return;
    }
    if (!termsAccepted) {
      toast.error("Please accept the Troop Terms and Conditions to join.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await invokeJoinFlockRpc(
        flock.id,
        activeDepartureId,
        activeDep?.departure_date || flock.departure_date
      );

      const refNote = data?.booking_reference ? ` (Ref: ${data.booking_reference})` : "";
      toast.success(
        data?.status === "awaiting_payment"
          ? `Minimum headcount reached! Payment window is now open.${refNote}`
          : data?.status === "waitlisted"
            ? `Added to the Troop waitlist.${refNote}`
            : `Joined the Troop queue for free!${refNote}`
      );
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to join Troop");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaveOrCancel = async () => {
    if (!flock || !myMember) return;
    const confirmMsg =
      myMember.status === "paid"
        ? "Cancel your paid seat? Refunds follow the departure window slabs unless a waitlisted explorer takes your seat."
        : "Leave this Troop queue?";
    if (!window.confirm(confirmMsg)) return;

    setSubmitting(true);
    try {
      const { data, error } = await flockDb.rpc<{ refund_amount?: number }>("leave_or_cancel_flock", {
        p_flock_id: flock.id,
        p_reason: "User requested cancellation",
      });
      if (error) {
        if (/recalculate_flock_state.*does not exist|Could not find the function|schema cache/i.test(error.message || "")) {
          const { error: updErr } = await flockDb
            .from("flock_members")
            .update({
              status: "cancelled",
              cancelled_at: new Date().toISOString(),
              cancellation_reason: "User requested cancellation",
            })
            .eq("id", myMember.id);
          if (updErr) throw new Error(updErr.message || "Cancellation failed");
          toast.success("Removed from Troop.");
          await loadData();
          return;
        }
        throw new Error(error.message || "Cancellation failed");
      }

      toast.success(
        data?.refund_amount && data.refund_amount > 0
          ? `Seat cancelled. Refund of ${formatINR(data.refund_amount)} queued to your original payment method.`
          : "Removed from Troop."
      );
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not cancel");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayNow = async () => {
    if (!flock || !myMember) return;
    setPaying(true);
    try {
      const { data: orderData, error: orderErr } = await supabase.functions.invoke("flock-payment", {
        body: { action: "create-order", flockId: flock.id },
      });

      if (orderErr || !orderData?.id) {
        throw new Error(orderErr?.message || orderData?.error || "Could not initialize payment");
      }

      const verifyAndComplete = async (paymentRes: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        const { data: vData, error: vErr } = await supabase.functions.invoke("flock-payment", {
          body: {
            action: "verify-payment",
            flockId: flock.id,
            referral_code: getReferralCode() || undefined,
            ...paymentRes,
          },
        });
        if (vErr || !vData?.success) {
          throw new Error(vErr?.message || vData?.error || "Payment verification failed");
        }
        toast.success("Seat confirmed! Welcome to the Troop.");
        await loadData();
      };

      if (orderData.mock) {
        const ok = window.confirm(
          `[TEST MODE] Simulate Troop seat payment of ${formatINR(orderData.amount / 100)}?`
        );
        if (!ok) {
          setPaying(false);
          return;
        }
        await verifyAndComplete({
          razorpay_order_id: orderData.id,
          razorpay_payment_id: `pay_mock_${Math.random().toString(36).slice(2, 10)}`,
          razorpay_signature: `sig_mock_${Math.random().toString(36).slice(2, 10)}`,
        });
        return;
      }

      const loaded = await loadRazorpayCheckout();
      if (!loaded) throw new Error("Failed to load Razorpay script");

      const Rzp = (window as unknown as RazorpayWindow).Razorpay;
      if (!Rzp) throw new Error("Razorpay unavailable");

      const rzp = new Rzp({
        key: orderData.key || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "Xplorwing Troop",
        description: flock.title,
        order_id: orderData.id,
        prefill: {
          name: wingPass?.full_name || profile?.full_name || "",
          email: user?.email || "",
          contact: wingPass?.phone || profile?.phone || "",
        },
        handler: async (res: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await verifyAndComplete(res);
          } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Verification failed");
          } finally {
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
        theme: { color: "#005445" },
      });
      rzp.open();
      return;
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Payment failed");
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Marquee />
        <Header />
        <div className="flex-1 flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-[#005445]" />
        </div>
        <Footer />
      </div>
    );
  }

  if (!flock) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Marquee />
        <Header />
        <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3 px-4 text-center">
          <Lock className="h-10 w-10 text-muted-foreground" />
          <h1 className="text-2xl font-bold">Trip Unavailable or Private</h1>
          <p className="text-sm text-muted-foreground max-w-md">
            This trip either does not exist or is a private trip accessible only to the creator and authorized invited members.
          </p>
          <Button asChild variant="outline">
            <Link to="/troops">Back to All Troops</Link>
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  const isPrivateFlock = flock.visibility === "private";
  const hasValidInviteCode = Boolean(
    inviteCodeFromUrl && flock.invite_code && inviteCodeFromUrl === flock.invite_code
  );
  const isAuthorizedPrivate =
    !isPrivateFlock ||
    Boolean(user?.id && flock.creator_user_id === user.id) ||
    Boolean(myMember) ||
    isInvitedUser ||
    hasValidInviteCode;

  if (!isAuthorizedPrivate) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Marquee />
        <Header />
        <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3 px-4 text-center">
          <Lock className="h-10 w-10 text-[#005445]" />
          <h1 className="text-2xl font-bold">Private Trip — Access Restricted</h1>
          <p className="text-sm text-muted-foreground max-w-md">
            Only the trip creator and authorized invited members can view or join this private Troop.
          </p>
          <Button asChild variant="outline">
            <Link to="/troops">Browse Public Troops</Link>
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  const activeDep = departures.find((d) => d.id === selectedDepartureId) ?? null;
  const activeDepDateStr = activeDep?.departure_date || flock.departure_date;
  const joinCutoffDays = flock.join_cutoff_days_before ?? settings.cutoff_days_before_departure ?? 3;
  const payCutoffDays = flock.payment_cutoff_days_before ?? settings.payment_cutoff_days_before ?? 2;
  const depLockState = getFlockDateLockState(
    activeDepDateStr,
    getLocalTodayIso(),
    joinCutoffDays,
    payCutoffDays
  );
  const baseScopedRoster = activeDepartureId
    ? roster.filter((m) =>
        m.departure_id != null
          ? m.departure_id === activeDepartureId
          : isViewingPrimaryDep
      )
    : roster;
  const scopedRoster: FlockPublicRosterMember[] = (() => {
    if (
      myMember &&
      ["queued", "waitlisted", "awaiting_payment", "paid"].includes(myMember.status) &&
      !baseScopedRoster.some((m) => m.user_id === myMember.user_id || m.member_id === myMember.id)
    ) {
      const selfPhoto =
        wingPass?.profile_photo_url ||
        profile?.profile_image ||
        (user?.user_metadata?.avatar_url as string | undefined) ||
        null;
      const selfFirstName =
        wingPass?.first_name ||
        profile?.full_name?.trim().split(/\s+/)[0] ||
        (user?.email ? user.email.split("@")[0] : "Explorer");
      return [
        ...baseScopedRoster,
        {
          member_id: myMember.id,
          departure_id: myMember.departure_id ?? null,
          user_id: myMember.user_id,
          status: myMember.status,
          queue_position: myMember.queue_position || 1,
          first_name: selfFirstName,
          age_band: wingPass?.age_band || "25-34",
          profile_photo_url: selfPhoto,
          short_bio: wingPass?.short_bio ?? null,
        },
      ];
    }
    return baseScopedRoster;
  })();
  const activeMembers = scopedRoster.filter(
    (m) => m.status === "queued" || m.status === "awaiting_payment" || m.status === "paid"
  );
  const paidMembers = scopedRoster.filter((m) => m.status === "paid");
  const rawMinMembers = Math.max(1, activeDep?.min_capacity ?? flock.min_members);
  const rawMaxMembers = Math.max(rawMinMembers, activeDep?.max_capacity ?? flock.max_members);
  const dynamicRange = computeDynamicPriceRange(flock, rawMinMembers, rawMaxMembers);
  const depMinMembers = dynamicRange.isDynamic ? Math.max(3, rawMinMembers) : rawMinMembers;
  const depMaxMembers = Math.max(depMinMembers, rawMaxMembers);
  const dynamicTier = resolveDynamicVehicleTier(flock, activeMembers.length);
  const splitHeadcount = Math.min(depMaxMembers, Math.max(depMinMembers, activeMembers.length));
  const activeVehicleCost = resolveVehicleCostForHeadcount(flock, splitHeadcount);
  const basePoolCost = computeEffectivePoolCost(flock, splitHeadcount);
  const effectivePoolCost = basePoolCost;
  const tiers = (() => {
    const out: Array<{ headcount: number; perPerson: number }> = [];
    for (let hc = depMinMembers; hc <= depMaxMembers; hc++) {
      const hcDivisor = dynamicRange.isDynamic ? Math.max(3, hc) : Math.max(1, hc);
      const hcPool = computeEffectivePoolCost(flock, hcDivisor);
      out.push({ headcount: hc, perPerson: Math.round(hcPool / hcDivisor) });
    }
    return out;
  })();
  const fullCapacityPool = computeEffectivePoolCost(flock, depMaxMembers);
  const fullCapacityShare =
    dynamicRange.isDynamic
      ? dynamicRange.minShare
      : fullCapacityPool > 0
        ? Math.round(fullCapacityPool / depMaxMembers)
        : flock.current_per_person_price || flock.per_person_max_price;
  const currentMaxShare =
    effectivePoolCost > 0
      ? Math.round(effectivePoolCost / splitHeadcount)
      : flock.current_per_person_price || flock.per_person_max_price;
  const lockedShare =
    myMember?.status === "paid"
      ? Number(myMember.locked_price ?? myMember.amount_paid ?? currentMaxShare)
      : null;
  const liveAmountDue = Math.max(
    0,
    (lockedShare ?? currentMaxShare) - (Number(myMember?.discount_applied) || 0)
  );
  const isParticipant = myMember?.status === "paid" || flock.organizer_id === user?.id;
  const isFlockOwner = Boolean(user?.id && flock.creator_user_id === user.id);
  const hasJoinedFlock =
    isFlockOwner ||
    flock.organizer_id === user?.id ||
    Boolean(
      myMember &&
        (myMember.status === "queued" ||
          myMember.status === "waitlisted" ||
          myMember.status === "awaiting_payment" ||
          myMember.status === "paid")
    );
  const isFinalized = finalizedByOwner || flock.status === "confirming" || flock.status === "confirmed";
  const allMembersJoined =
    activeMembers.length >= depMaxMembers ||
    (isFinalized && activeMembers.length >= depMinMembers);

  const handleOwnerDeleteFlock = async () => {
    if (!isFlockOwner || !flock || !user?.id) return;
    const msg =
      paidMembers.length > 0
        ? `"${flock.title}" has ${paidMembers.length} paid member(s). Are you sure you want to permanently delete this Troop?`
        : `Permanently delete "${flock.title}"?`;
    if (!window.confirm(msg)) return;

    setDeletingFlock(true);
    try {
      if (flock.proposal_id) {
        await flockDb
          .from("flock_proposals")
          .update({ created_flock_id: null })
          .eq("id", flock.proposal_id);
      }
      await flockDb.from("flock_members").delete().eq("flock_id", flock.id);
      const { error } = await flockDb
        .from("flocks")
        .delete()
        .eq("id", flock.id)
        .eq("creator_user_id", user.id);
      if (error) throw new Error(error.message || "Could not delete Troop");
      toast.success(`"${flock.title}" deleted`);
      navigate("/troops");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete Troop");
    } finally {
      setDeletingFlock(false);
    }
  };

  const handleFinalizeFlock = async () => {
    if (!isFlockOwner) return;
    if (activeMembers.length < depMinMembers) {
      toast.error(
        `Minimum ${depMinMembers} members required to finalize (currently ${activeMembers.length}/${depMinMembers}).`
      );
      return;
    }
    if (flock.status === "forming") {
      const { error } = await flockDb
        .from("flocks")
        .update({ status: "confirming" })
        .eq("id", flock.id);
      if (error) {
        toast.error(error.message || "Could not finalize Troop right now.");
        return;
      }
      setFlock((prev) => (prev ? { ...prev, status: "confirming" } : prev));
    }
    setFinalizedByOwner(true);
    try {
      localStorage.setItem(`xplorwing_flock_finalized_${flock.id}`, "true");
    } catch {
      // ignore
    }
    toast.success(
      `Flock finalized with ${activeMembers.length} member(s)! Payment is now enabled.`
    );
  };

  const dynamicVehicleLabel = dynamicTier
    ? dynamicTier.vehicleName === "Sedan"
      ? "1 × Dzire (Sedan · up to 3)"
      : dynamicTier.vehicleName === "MUV"
        ? "1 × Ertiga (MUV · up to 5)"
        : "1 × Innova (SUV · up to 7)"
    : flock.vehicle_type;

  const goToCabBookingCheckout = (overrideDep?: FlockDeparture) => {
    const chosenDepDate = overrideDep?.departure_date || flock.departure_date;
    const chosenRetDate = overrideDep?.return_date || flock.return_date || chosenDepDate;
    const chosenPrice = liveAmountDue > 0 ? liveAmountDue : Number(overrideDep?.pricing) || 0;
    const depDt = new Date(`${chosenDepDate}T00:00:00`);
    const retDt = new Date(`${chosenRetDate}T00:00:00`);
    const daysCount =
      !Number.isNaN(depDt.getTime()) && !Number.isNaN(retDt.getTime())
        ? Math.max(1, Math.round((retDt.getTime() - depDt.getTime()) / 86_400_000) + 1)
        : 1;
    const vehTotal = activeVehicleCost;
    const stTotal = flock.stay_included !== false ? Number(flock.stay_cost) || 0 : 0;

    const flockBooking = {
      listingId: flock.id,
      listingType: "experience" as const,
      listingCouponType: "experiences" as const,
      bookingChannel: "marketplace" as const,
      listingTitle: flock.title,
      listingImage: flock.cover_image || undefined,
      packageType: `${flock.flock_type === "led" ? "Large Troop" : "Small Troop"} · Equal Split (${splitHeadcount} pax)`,
      currencySymbol: "₹",
      unitLabel: "person",
      unitPrice: chosenPrice,
      quantity: 1,
      startDate: chosenDepDate,
      endDate: chosenRetDate,
      description: `${flock.origin_city} → ${flock.destination} · ${daysCount} Day${daysCount === 1 ? "" : "s"} · ${splitHeadcount}/${flock.max_members} joined`,
      subtotal: chosenPrice,
      discount: 0,
      serviceFee: 0,
      total: chosenPrice,
      flockDetails: {
        flockId: flock.id,
        originCity: flock.origin_city,
        destination: flock.destination,
        departureDate: chosenDepDate,
        departureTime: flock.departure_time || "06:00 AM",
        returnDate: chosenRetDate,
        returnTime: flock.return_time || "09:00 PM",
        daysCount,
        joinedCount: splitHeadcount,
        maxMembers: overrideDep?.max_capacity || flock.max_members,
        vehicleIncluded: flock.vehicle_included !== false,
        vehicleType: overrideDep?.vehicle_allocation || dynamicVehicleLabel || "Cab",
        vehicleTotalCost: vehTotal,
        vehiclePerPerson: Math.round(vehTotal / Math.max(1, splitHeadcount)),
        stayIncluded: flock.stay_included !== false,
        stayType: flock.stay_type || "Stay",
        stayOccupancy: flock.stay_occupancy || "Shared occupancy",
        stayTotalCost: stTotal,
        stayPerPerson: Math.round(stTotal / Math.max(1, splitHeadcount)),
        platformFeeTotal: 0,
        platformFeePerPerson: 0,
        totalPoolCost: effectivePoolCost,
        perPersonShare: chosenPrice,
        itineraryPlaces: Array.isArray(flock.itinerary) ? flock.itinerary : [],
      },
      cabDetails:
        flock.vehicle_included !== false
          ? {
              pickup_location: flock.origin_city,
              drop_location: flock.destination,
              travel_date: chosenDepDate,
              pickup_time: flock.departure_time || "06:00",
              return_date: chosenRetDate,
              cab_type: overrideDep?.vehicle_allocation || dynamicVehicleLabel || "Cab",
              fare_amount: chosenPrice,
              state: "Karnataka",
              distance_km: flock.distance_km || undefined,
              booking_source: "outstation_cab" as const,
            }
          : undefined,
    };

    try {
      localStorage.setItem(
        "pending_booking",
        JSON.stringify({ booking: flockBooking, timestamp: Date.now() })
      );
    } catch {
      // ignore storage errors
    }

    navigate("/confirm-and-pay", {
      state: { booking: flockBooking, flockId: flock.id },
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Marquee />
      <Header />

      <main className="flex-1 container mx-auto max-w-6xl px-4 py-8 space-y-6">
        {/* Top Breadcrumb + Title */}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link
            to="/troops"
            className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground font-medium"
          >
            <ArrowLeft className="h-4 w-4" /> Discover
          </Link>
          <span className="text-muted-foreground">/</span>
          <span className="font-bold text-[#005445] text-base sm:text-lg">{flock.title}</span>
        </div>

        {/* Navigation Pill Bar (Overview, Community Feed, Members, Budget Breakdown) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar border-b border-border/60">
          {(
            [
              { key: "overview", label: "Overview", icon: Compass },
              { key: "feed", label: "Community Feed", icon: MessageSquareText },
              { key: "members", label: "Members", icon: Users },
              { key: "budget", label: "Budget Breakdown", icon: Receipt },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors shrink-0 ${
                  active
                    ? "bg-[#005445] text-white shadow-xs"
                    : "text-muted-foreground hover:text-[#005445] hover:bg-muted/60"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          {isFlockOwner && (
            <div className="ml-auto flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => navigate(`/troops/propose?editFlockId=${encodeURIComponent(flock.id)}`)}
                className="rounded-full border-[#005445]/30 text-[#005445] hover:bg-[#005445]/5 text-xs sm:text-sm font-semibold h-9 px-4"
              >
                <Pencil className="h-3.5 w-3.5 mr-1.5" />
                Edit Troop
              </Button>
              <button
                type="button"
                onClick={() => void handleFinalizeFlock()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition-colors shrink-0 border ${
                  isFinalized
                    ? "bg-emerald-50 text-[#005445] border-emerald-300"
                    : "bg-[#E5F76D] text-[#005445] border-[#005445]/25 hover:bg-[#E5F76D]/90"
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isFinalized ? "Troop Finalized" : "Finalize Troop"}</span>
              </button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deletingFlock}
                onClick={() => void handleOwnerDeleteFlock()}
                className="rounded-full border-destructive/30 text-destructive hover:bg-destructive/10 text-xs sm:text-sm font-semibold h-9 px-4"
              >
                {deletingFlock ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                )}
                Delete Troop
              </Button>
            </div>
          )}
        </div>

        {activeTab === "overview" && (
          <>

        {/* Top Banner — Cab Package Style Interactive Split Cover Collage */}
        <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-border/60 min-h-[260px] sm:min-h-[340px] lg:min-h-[420px] xl:min-h-[450px] flex flex-col justify-end bg-[#003b30] text-white">
          <div className="absolute inset-0 z-0">
            {(() => {
              const titleLower = (flock.title || "").toLowerCase();
              const slugLower = (flock.slug || "").toLowerCase();
              const destLower = (flock.destination || "").toLowerCase();
              const matchedPkg =
                cabPackages.find(
                  (p) => p.slug.toLowerCase() === slugLower || slugLower.includes(p.slug.toLowerCase())
                ) ||
                cabPackages.find(
                  (p) =>
                    titleLower.includes(p.name.toLowerCase()) ||
                    p.name.toLowerCase().includes(titleLower)
                ) ||
                cabPackages.find(
                  (p) =>
                    destLower &&
                    p.stops.some(
                      (s) =>
                        (s.destination?.name || "").toLowerCase() === destLower ||
                        (s.destination?.city || "").toLowerCase() === destLower
                    )
                );
              const coverPlaces = matchedPkg
                ? matchedPkg.stops.map((s) => ({
                    id: s.id,
                    name: s.destination?.name || matchedPkg.name,
                    imageUrl: s.destination?.image_url,
                    subtitle: s.destination?.city
                      ? `${s.destination.city}${s.destination.state ? `, ${s.destination.state}` : ""}`
                      : null,
                    bestTime: s.destination?.best_time_to_visit || null,
                  }))
                : [];
              return (
                <CabPackageSplitCover
                  places={coverPlaces}
                  fallbackImage={
                    flock.cover_image ||
                    matchedPkg?.image_url ||
                    "/cab-spots/fallback-bangalore.jpg"
                  }
                  packageName={flock.title}
                  interactive={true}
                />
              );
            })()}
          </div>
          <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
          <div className="pointer-events-none relative z-20 p-4 sm:p-6 space-y-2">
            <div className="flex flex-wrap gap-2">
              <Badge className="bg-[#E5F76D] text-[#005445] capitalize">{flock.status}</Badge>
              <Badge variant="outline" className="border-white/30 text-white">
                {flock.flock_type === "led" ? "Led Troop (With Organizer)" : "Small Troop (Driver Only)"}
              </Badge>
              <Badge variant="outline" className="border-white/30 text-white capitalize">
                {flock.trip_scope === "day_trip" ? "Same-Day Excursion" : flock.trip_scope === "local" ? "Local City Trip" : "Outstation Trip"}
              </Badge>
              {isPrivateFlock && (
                <Badge className="bg-amber-400 text-slate-950 gap-1">
                  <Lock className="h-3 w-3" /> Private · Invite Only
                </Badge>
              )}
              {flock.women_only && <Badge className="bg-pink-600 text-white">Women-Only</Badge>}
              {flock.age_band_restriction && (
                <Badge variant="outline" className="border-white/30 text-white">
                  Age {flock.age_band_restriction}
                </Badge>
              )}
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{flock.title}</h1>
            <div className="flex flex-wrap gap-4 text-xs sm:text-sm text-white/85">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#E5F76D]" />
                {flock.origin_city} → {flock.destination}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#E5F76D]" />
                {flock.departure_date} ({flock.departure_time || "06:00"}) to {flock.return_date} ({flock.return_time || "21:00"})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#E5F76D]" />
                Cutoff: {new Date(flock.cutoff_at).toLocaleDateString()}
              </span>
            </div>
          </div>
        </div>

        {/* Prominent Departure Date Cards (Admin / In-house Troops only) */}
        {!flock.creator_user_id && !flock.proposal_id && (() => {
          const fallbackPrimary: FlockDeparture = {
            id: `primary-${flock.id}`,
            flock_id: flock.id,
            itinerary_id: flock.slug || flock.id,
            departure_date: flock.departure_date,
            return_date: flock.return_date,
            max_capacity: flock.max_members,
            joined_members: activeMembers.length,
            available_capacity: Math.max(0, flock.max_members - activeMembers.length),
            pricing: liveAmountDue,
            departure_status:
              flock.status === "cancelled"
                ? "Cancelled"
                : flock.status === "completed"
                  ? "Completed"
                  : activeMembers.length >= flock.max_members
                    ? "Full"
                    : "Open",
            vehicle_allocation: flock.vehicle_type || "Xplorwing Cab",
            booking_status: activeMembers.length >= flock.max_members ? "closed" : "open",
          };
          const hasPrimaryInDb = departures.some((d) => d.departure_date === flock.departure_date);
          const displayDepartures = (
            departures.length > 0
              ? hasPrimaryInDb
                ? departures
                : [fallbackPrimary, ...departures]
              : [fallbackPrimary]
          ).sort((a, b) => a.departure_date.localeCompare(b.departure_date));

          const activeRosterAll = roster.filter(
            (m) => m.status === "queued" || m.status === "awaiting_payment" || m.status === "paid"
          );
          const getDepartureMetrics = (dep: FlockDeparture) => {
            const isPrimary =
              dep.id === primaryDepId ||
              (dep.id.startsWith("primary-") && displayDepartures.length === 1);
            const depRoster = activeRosterAll.filter((m) =>
              m.departure_id != null
                ? m.departure_id === dep.id
                : isPrimary
            );
            const maxCap = Math.max(1, Number(dep.max_capacity) || flock.max_members);
            const joinedCount = Math.max(Number(dep.joined_members) || 0, depRoster.length);
            const seatsLeft = Math.max(0, maxCap - joinedCount);
            const effectiveStatus =
              dep.departure_status === "Cancelled" || dep.departure_status === "Completed"
                ? dep.departure_status
                : dep.departure_status === "Full" || seatsLeft <= 0
                  ? "Full"
                  : "Open";
            return { depRoster, maxCap, joinedCount, seatsLeft, effectiveStatus };
          };

          const handleJoinDepartureCard = async (dep: FlockDeparture) => {
            if (!user) {
              navigate("/auth");
              return;
            }
            const { seatsLeft, effectiveStatus } = getDepartureMetrics(dep);
            if (effectiveStatus === "Full" || seatsLeft <= 0) {
              toast.error("This departure is full. Please select another open departure date.");
              return;
            }
            setSelectedDepartureId(dep.id);
            const isPrimary =
              dep.id === primaryDepId ||
              (dep.id.startsWith("primary-") && displayDepartures.length === 1);
            const existingDepMember = myMembersList.find(
              (m) =>
                ["queued", "waitlisted", "awaiting_payment", "paid"].includes(m.status) &&
                (m.departure_id != null ? m.departure_id === dep.id : isPrimary)
            );

            if (existingDepMember) {
              setPopupDeparture(null);
              goToCabBookingCheckout(dep);
              return;
            }

            setSubmitting(true);
            try {
              const data = await invokeJoinFlockRpc(
                flock.id,
                !dep.id.startsWith("primary-") ? dep.id : null,
                dep.departure_date
              );

              setPopupDeparture(null);
              setActiveTab("overview");
              await loadData();
              const refNote = data?.booking_reference ? ` (Ref: ${data.booking_reference})` : "";
              toast.success(`Joined departure!${refNote} Overview, Community Feed, Members & Payment are now open.`);
            } catch (err: unknown) {
              toast.error(err instanceof Error ? err.message : "Could not join departure");
            } finally {
              setSubmitting(false);
            }
          };

          return (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-bold text-[#005445] flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Upcoming Departures ({displayDepartures.length})
                </h2>
                <span className="text-xs text-muted-foreground">
                  Select a departure date to view details or join directly
                </span>
              </div>

              {/* Compact Inline Departure Cards (Experiences-style date tiles for all days + fill bar + avatars + Join) */}
              <div className="flex flex-wrap gap-2.5">
                {displayDepartures.map((dep) => {
                  const depDt = new Date(`${dep.departure_date}T00:00:00`);
                  const retDt = dep.return_date ? new Date(`${dep.return_date}T00:00:00`) : depDt;
                  const isValidDep = !Number.isNaN(depDt.getTime());
                  const isValidRet = !Number.isNaN(retDt.getTime()) && retDt.getTime() >= depDt.getTime();
                  const dayTiles: Array<{ dayName: string; dayNum: number | string; month: string }> = [];
                  if (isValidDep) {
                    const endDt = isValidRet ? retDt : depDt;
                    const cur = new Date(depDt);
                    let guard = 0;
                    while (cur <= endDt && guard < 10) {
                      dayTiles.push({
                        dayName: cur.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase(),
                        dayNum: cur.getDate(),
                        month: cur.toLocaleDateString("en-US", { month: "short" }).toUpperCase(),
                      });
                      cur.setDate(cur.getDate() + 1);
                      guard++;
                    }
                  } else {
                    dayTiles.push({ dayName: "DAY", dayNum: dep.departure_date, month: "" });
                  }
                  const daysToCutoff = Math.max(
                    0,
                    Math.ceil((new Date(flock.cutoff_at).getTime() - Date.now()) / 86_400_000)
                  );
                  const {
                    depRoster,
                    maxCap,
                    joinedCount,
                    seatsLeft,
                    effectiveStatus,
                  } = getDepartureMetrics(dep);
                  const isJoinedDep =
                    joinedDepartureIds.includes(dep.id) ||
                    (displayDepartures.length === 1 && Boolean(myMember));
                  const isUnavailable =
                    effectiveStatus === "Full" ||
                    effectiveStatus === "Cancelled" ||
                    effectiveStatus === "Completed" ||
                    seatsLeft <= 0;
                  const depTodayIso = getLocalTodayIso();
                  const depJoinCutoff =
                    flock.join_cutoff_days_before ??
                    settings.cutoff_days_before_departure ??
                    3;
                  const depPayCutoff =
                    flock.payment_cutoff_days_before ??
                    settings.payment_cutoff_days_before ??
                    2;
                  const depCardLock = getFlockDateLockState(
                    dep.departure_date,
                    depTodayIso,
                    depJoinCutoff,
                    depPayCutoff
                  );
                  const daysLeftToJoin = Math.max(
                    0,
                    depCardLock.daysUntilDeparture - depCardLock.joinCutoffDays
                  );
                  const daysLeftToPay = Math.max(
                    0,
                    depCardLock.daysUntilDeparture - depCardLock.paymentCutoffDays
                  );
                  const isDateDisabled =
                    (isUnavailable || depCardLock.isJoiningClosed || depCardLock.isPastDate) &&
                    !isJoinedDep;
                  const displayStatusLabel = depCardLock.isPastDate
                    ? "Past Date"
                    : depCardLock.isJoiningClosed
                      ? "Joining Closed"
                      : effectiveStatus;
                  const fillPct = Math.min(
                    100,
                    Math.max(0, Math.round((joinedCount / Math.max(1, maxCap)) * 100))
                  );
                  const visibleAvatars = Math.min(4, joinedCount);
                  const extraCount = Math.max(0, joinedCount - 4);
                  const statusClass =
                    depCardLock.isPastDate || depCardLock.isJoiningClosed
                      ? "bg-slate-100 text-slate-600 border-slate-200"
                      : effectiveStatus === "Open"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : effectiveStatus === "Full"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-slate-100 text-slate-700 border-slate-200";

                  return (
                    <div
                      key={dep.id}
                      role="button"
                      tabIndex={isDateDisabled ? -1 : 0}
                      aria-disabled={isDateDisabled}
                      onClick={() => {
                        if (isDateDisabled) return;
                        setSelectedDepartureId(dep.id);
                      }}
                      onKeyDown={(e) => {
                        if (isDateDisabled) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedDepartureId(dep.id);
                        }
                      }}
                      className={`rounded-2xl p-2.5 text-left transition-all space-y-2 min-w-[185px] border ${
                        isDateDisabled
                          ? "border-border/50 bg-muted/40 opacity-55 grayscale-[40%] cursor-not-allowed"
                          : selectedDepartureId === dep.id
                            ? "border-transparent bg-[#E5F76D]/30 shadow-sm cursor-pointer"
                            : "border-[#005445]/15 bg-[#E5F76D]/18 hover:border-[#005445]/30 hover:bg-[#E5F76D]/25 hover:shadow-sm cursor-pointer"
                      }`}
                    >
                      {/* Top Row: All Trip Date Tiles + Status Badge */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {dayTiles.map((tile, idx) => (
                            <div key={idx} className="flex flex-col items-center">
                              <span className={`text-[9px] font-bold leading-none ${isDateDisabled ? "text-muted-foreground" : "text-[#005445]/80"}`}>
                                {tile.dayName}
                              </span>
                              <div className={`mt-0.5 w-10 h-10 rounded-lg flex flex-col items-center justify-center shadow-xs ${isDateDisabled ? "bg-muted text-muted-foreground" : "bg-[#E5F76D] text-[#005445]"}`}>
                                <span className="text-sm font-black leading-none">{tile.dayNum}</span>
                                <span className="text-[9px] font-bold leading-tight">{tile.month}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[9.5px] font-semibold border shrink-0 ${statusClass}`}>
                          {displayStatusLabel}
                        </span>
                      </div>

                      {/* Middle Row: Joined Count + Slim Horizontal Fill Bar + Join/Pay Window */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="font-bold text-foreground">
                            {joinedCount}/{maxCap} joined
                          </span>
                          <span className="text-muted-foreground font-medium">
                            {effectiveStatus === "Open" ? `${seatsLeft} left` : `${fillPct}%`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#005445]/15 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#005445] transition-all duration-300"
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                        {!depCardLock.isPastDate && (
                          <div className="flex items-center justify-between gap-1 text-[9.5px] font-semibold">
                            {isJoinedDep ? (
                              <span className={depCardLock.isPaymentClosed ? "text-red-600" : "text-amber-700"}>
                                {myMember?.status === "paid"
                                  ? "Spot paid"
                                  : depCardLock.isPaymentClosed
                                    ? "Payment closed"
                                    : `${daysLeftToPay}d left to pay`}
                              </span>
                            ) : (
                              <span className={depCardLock.isJoiningClosed ? "text-amber-700" : "text-[#005445]"}>
                                {depCardLock.isJoiningClosed
                                  ? "Joining closed"
                                  : `${daysLeftToJoin}d left to join`}
                              </span>
                            )}
                            {!depCardLock.isPaymentClosed && (
                              <span className="text-muted-foreground font-medium">
                                Pay: {daysLeftToPay}d
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Bottom Row: Small Joined Avatars + Compact Join Button */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center min-w-0">
                          {joinedCount > 0 ? (
                            <div className="flex items-center -space-x-1.5">
                              {Array.from({ length: visibleAvatars }).map((_, idx) => {
                                const rosterMem = depRoster[idx];
                                return (
                                  <Avatar key={idx} className="h-5 w-5 border border-background" title={rosterMem?.first_name || "Explorer"}>
                                    {rosterMem?.profile_photo_url && (
                                      <AvatarImage
                                        src={rosterMem.profile_photo_url}
                                        alt={rosterMem.first_name}
                                        className="object-cover"
                                      />
                                    )}
                                    <AvatarFallback className="bg-[#005445] text-[#E5F76D] text-[8px] font-bold">
                                      {((rosterMem?.first_name || "X").trim().charAt(0) || "X").toUpperCase()}
                                    </AvatarFallback>
                                  </Avatar>
                                );
                              })}
                              {extraCount > 0 && (
                                <span className="h-5 px-1.5 rounded-full bg-muted border border-background text-[9px] font-bold text-foreground inline-flex items-center justify-center">
                                  +{extraCount}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted-foreground truncate">
                              0 joined
                            </span>
                          )}
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          disabled={submitting || isDateDisabled}
                          className="h-6 px-2.5 text-[11px] bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 disabled:opacity-50 font-semibold shrink-0 rounded-lg"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isDateDisabled) return;
                            setSelectedDepartureId(dep.id);
                            void handleJoinDepartureCard(dep);
                          }}
                        >
                          {!user
                            ? "Sign In"
                            : isJoinedDep
                              ? "Joined"
                              : depCardLock.isPastDate
                                ? "Past"
                                : depCardLock.isJoiningClosed
                                  ? "Closed"
                                  : isUnavailable
                                    ? effectiveStatus
                                    : "Join"}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Departure Join Popup Modal */}
              <Dialog open={!!popupDeparture} onOpenChange={(open) => !open && setPopupDeparture(null)}>
                <DialogContent className="max-w-md">
                  {popupDeparture && (() => {
                    const dep = popupDeparture;
                    const dt = new Date(`${dep.departure_date}T00:00:00`);
                    const formattedDate = Number.isNaN(dt.getTime())
                      ? dep.departure_date
                      : dt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
                    const isJoinedDep =
                      joinedDepartureIds.includes(dep.id) ||
                      (displayDepartures.length === 1 && Boolean(myMember));
                    const {
                      depRoster,
                      maxCap,
                      joinedCount,
                      seatsLeft: availSeats,
                      effectiveStatus,
                    } = getDepartureMetrics(dep);
                    const isUnavailable =
                      effectiveStatus === "Full" ||
                      effectiveStatus === "Cancelled" ||
                      effectiveStatus === "Completed" ||
                      availSeats <= 0;
                    const visibleAvatars = Math.min(3, joinedCount);
                    const extraCount = Math.max(0, joinedCount - 3);
                    const statusClass =
                      effectiveStatus === "Open"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : effectiveStatus === "Full"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-slate-100 text-slate-700 border-slate-200";

                    const depStartingShare =
                      computeCurrentPerPersonShare(flock, maxCap, depMinMembers, maxCap) ||
                      dep.pricing ||
                      liveAmountDue;
                    const depCurrentShare =
                      computeCurrentPerPersonShare(
                        flock,
                        Math.max(depMinMembers, joinedCount),
                        depMinMembers,
                        maxCap
                      ) || liveAmountDue;

                    return (
                      <>
                        <DialogHeader>
                          <div className="flex items-center justify-between gap-2 pr-6">
                            <DialogTitle className="text-base font-bold text-[#005445]">
                              {formattedDate}
                            </DialogTitle>
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusClass}`}>
                              {effectiveStatus}
                            </span>
                          </div>
                          <DialogDescription className="text-xs">
                            {flock.title} · {dep.vehicle_allocation}
                          </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4 pt-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 p-3">
                            <div>
                              <span className="font-bold text-sm text-foreground block">
                                {joinedCount} Member{joinedCount === 1 ? "" : "s"} Joined
                              </span>
                              <span className="text-muted-foreground">
                                Capacity: {maxCap} explorers
                              </span>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                              {availSeats > 0 ? `${availSeats} seat${availSeats === 1 ? "" : "s"} left` : "Full"}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {joinedCount > 0 ? (
                              <div className="flex items-center -space-x-2">
                                {Array.from({ length: visibleAvatars }).map((_, idx) => {
                                  const rosterMem = depRoster[idx];
                                  return (
                                    <Avatar key={idx} className="h-8 w-8 border-2 border-background">
                                      {rosterMem?.profile_photo_url && (
                                        <AvatarImage
                                          src={rosterMem.profile_photo_url}
                                          alt={rosterMem.first_name}
                                          className="object-cover"
                                        />
                                      )}
                                      <AvatarFallback className="bg-[#005445] text-[#E5F76D] text-[10px] font-bold">
                                        {((rosterMem?.first_name || "X").trim().charAt(0) || "X").toUpperCase()}
                                      </AvatarFallback>
                                    </Avatar>
                                  );
                                })}
                                {extraCount > 0 && (
                                  <span className="h-8 px-2.5 rounded-full bg-muted border-2 border-background text-[11px] font-bold text-foreground inline-flex items-center justify-center">
                                    +{extraCount}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">
                                Be the first explorer to join this departure!
                              </span>
                            )}
                          </div>

                          <div className="pt-3 border-t border-border flex items-center justify-between gap-3">
                            <div>
                              <span className="text-[11px] text-muted-foreground block">Starting from</span>
                              <span className="text-xl font-extrabold text-[#005445]">
                                {formatINR(depStartingShare)}
                              </span>
                              <span className="text-[11px] text-muted-foreground block">
                                Current share: {formatINR(depCurrentShare)}/person
                              </span>
                            </div>
                            <Button
                              type="button"
                              disabled={submitting || (isUnavailable && !isJoinedDep)}
                              className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 font-semibold"
                              onClick={() => void handleJoinDepartureCard(dep)}
                            >
                              {!user
                                ? "Sign In to Join"
                                : isJoinedDep
                                  ? "Joined"
                                  : isUnavailable
                                    ? effectiveStatus
                                    : "Join"}
                            </Button>
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </DialogContent>
              </Dialog>
            </div>
          );
        })()}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Details, Pricing Tiers, Roster, Chat */}
          <div className="lg:col-span-7 space-y-6">
            {isFlockOwner && isPrivateFlock && (
              <Card className="border-amber-300/60 bg-amber-50/40 dark:bg-amber-950/20">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-bold flex items-center gap-2 text-[#005445] dark:text-[#E5F76D]">
                    <Lock className="h-4 w-4" />
                    Private Trip — Invite Members
                  </CardTitle>
                  <CardDescription className="text-xs">
                    This trip is hidden from public listings and search. Share your private invite link or invite explorers by email. You can change visibility anytime via Edit Troop.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pt-1">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-[#005445]/30 text-[#005445] text-xs"
                      onClick={() => {
                        const url = `${window.location.origin}/troops/${flock.id}${flock.invite_code ? `?invite=${encodeURIComponent(flock.invite_code)}` : ""}`;
                        void navigator.clipboard?.writeText(url);
                        toast.success("Private invite link copied!");
                      }}
                    >
                      <Copy className="h-3.5 w-3.5 mr-1.5" />
                      Copy Private Invite Link
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      type="email"
                      value={inviteEmailInput}
                      onChange={(e) => setInviteEmailInput(e.target.value)}
                      placeholder="Invite member by email..."
                      className="h-9 text-xs bg-background"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={invitingEmail || !inviteEmailInput.trim()}
                      className="h-9 bg-[#005445] text-[#E5F76D] text-xs shrink-0"
                      onClick={async () => {
                        const email = inviteEmailInput.trim().toLowerCase();
                        if (!email.includes("@")) {
                          toast.error("Please enter a valid email address.");
                          return;
                        }
                        setInvitingEmail(true);
                        try {
                          const { error } = await flockDb.from("flock_invites").insert({
                            flock_id: flock.id,
                            invited_email: email,
                            invited_by: user?.id ?? null,
                          });
                          if (error) throw new Error(error.message || "Could not send invite");
                          setInviteEmailInput("");
                          toast.success(`Invited ${email} to this private trip.`);
                          await loadData();
                        } catch (err: unknown) {
                          toast.error(err instanceof Error ? err.message : "Invite failed");
                        } finally {
                          setInvitingEmail(false);
                        }
                      }}
                    >
                      <UserPlus className="h-3.5 w-3.5 mr-1" />
                      {invitingEmail ? "Inviting..." : "Invite"}
                    </Button>
                  </div>
                  {invitedList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {invitedList.map((inv) => (
                        <Badge key={inv.id} variant="outline" className="text-[11px]">
                          {inv.invited_email}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
            {/* Supply & Overview */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Trip Setup &amp; Equal-Split Inclusions</CardTitle>
                {flock.description && <CardDescription>{flock.description}</CardDescription>}
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {flock.vehicle_included !== false && (
                    <div className="p-3 rounded-xl bg-muted/40 border border-border flex items-start gap-2.5">
                      <Car className="h-4 w-4 text-[#005445] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Vehicle Assignment</p>
                        <p className="text-muted-foreground">{dynamicVehicleLabel}</p>
                        {dynamicRange.isDynamic && (
                          <p className="text-[11px] text-[#005445] font-medium mt-1">
                            Min 3 explorers required · Auto-assigned by joined count: 3 → Sedan · 4–5 → MUV · 6–7 → SUV (split equally among joined explorers)
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  {flock.stay_included !== false ? (
                    <div className="p-3 rounded-xl bg-muted/40 border border-border flex items-start gap-2.5">
                      <BedDouble className="h-4 w-4 text-[#005445] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Stay &amp; Occupancy</p>
                        <p className="text-muted-foreground">
                          {flock.stay_type} · {flock.stay_occupancy}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-muted/40 border border-border flex items-start gap-2.5">
                      <BedDouble className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Stay, Food &amp; Entry Tickets</p>
                        <p className="text-muted-foreground">
                          Self-managed on your own — this Troop covers shared cab transport only so solo &amp; group travelers can network and split the ride.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {flock.stay_included === false && (
                  <div className="rounded-xl bg-[#005445]/5 border border-[#005445]/20 px-3.5 py-2.5 text-xs text-foreground/90 flex items-start gap-2.5">
                    <Users className="h-4 w-4 text-[#005445] shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong className="text-[#005445]">Shared Ride &amp; Networking:</strong>{" "}
                      Wing Troops connects solo travelers and small groups heading to the same destination. We assign the cab based on final headcount (Sedan for up to 3, MUV for 4–5, SUV for 6–7) and split only the vehicle cost equally — stay, meals, and entry tickets are managed independently by each traveler.
                    </p>
                  </div>
                )}

                {(() => {
                  const displayInclusions = (flock.inclusions ?? []).filter((item) =>
                    flock.stay_included === false ? !/stay\s*accommodation/i.test(item) : true
                  );
                  const rawExclusions = flock.exclusions ?? [];
                  const displayExclusions =
                    flock.stay_included === false &&
                    !rawExclusions.some((item) => /\bstay\b|accommodation/i.test(item))
                      ? ["Stay accommodation", ...rawExclusions]
                      : rawExclusions;
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="font-semibold mb-1.5 text-emerald-700">Included in Equal Split</p>
                        <ul className="space-y-1 text-muted-foreground list-disc pl-4">
                          {displayInclusions.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold mb-1.5 text-amber-700">Not Included</p>
                        <ul className="space-y-1 text-muted-foreground list-disc pl-4">
                          {displayExclusions.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  );
                })()}

                {(flock.itinerary ?? []).length > 0 && (() => {
                  const daysList = flock.itinerary;
                  const allExpanded = daysList.every((d) => !collapsedItineraryDays[d.day]);
                  return (
                    <div className="space-y-3 pt-3 border-t border-border">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#005445]">Itinerary</p>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 rounded-full text-xs"
                            onClick={() => {
                              const next: Record<number, boolean> = {};
                              daysList.forEach((d) => {
                                next[d.day] = allExpanded;
                              });
                              setCollapsedItineraryDays(next);
                            }}
                          >
                            {allExpanded ? "Collapse all" : "Expand all"}
                          </Button>
                          <div className="inline-flex rounded-full border p-0.5 bg-muted/40">
                            <button
                              type="button"
                              className={`px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${
                                itineraryOutlineMode === "detailed"
                                  ? "bg-[#005445] text-[#E5F76D]"
                                  : "text-muted-foreground"
                              }`}
                              onClick={() => setItineraryOutlineMode("detailed")}
                            >
                              Detailed
                            </button>
                            <button
                              type="button"
                              className={`px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${
                                itineraryOutlineMode === "summary"
                                  ? "bg-[#005445] text-[#E5F76D]"
                                  : "text-muted-foreground"
                              }`}
                              onClick={() => setItineraryOutlineMode("summary")}
                            >
                              Summary
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {daysList.map((d) => {
                          const isOpen = !collapsedItineraryDays[d.day];
                          const lines = (d.details || "")
                            .split("\n")
                            .map((l) => l.trim())
                            .filter(Boolean);
                          const steps = lines.map((l) => {
                            const sepIdx = l.indexOf(" | ");
                            if (sepIdx !== -1) {
                              return {
                                time: l.slice(0, sepIdx).trim(),
                                activity: l.slice(sepIdx + 3).trim(),
                              };
                            }
                            return { time: "", activity: l };
                          });

                          return (
                            <div key={d.day} className="rounded-xl border border-border bg-background overflow-hidden">
                              <button
                                type="button"
                                className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-muted/30 transition-colors"
                                onClick={() =>
                                  setCollapsedItineraryDays((prev) => ({
                                    ...prev,
                                    [d.day]: !prev[d.day],
                                  }))
                                }
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="px-2 py-0.5 rounded-full bg-[#005445] text-[#E5F76D] text-[10px] font-bold shrink-0">
                                    DAY {d.day}
                                  </span>
                                  <span className="font-semibold text-xs sm:text-sm text-[#005445] truncate">
                                    {d.title}
                                  </span>
                                </div>
                                <span className="text-muted-foreground text-xs shrink-0 ml-2">
                                  {isOpen ? "▲" : "▼"}
                                </span>
                              </button>

                              {isOpen && itineraryOutlineMode === "detailed" && steps.length > 0 && (
                                <div className="px-4 pb-4 pt-3 border-t border-border/60">
                                  <div className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-emerald-200">
                                    {steps.map((step, sIdx) => (
                                      <div key={sIdx} className="relative flex flex-wrap items-start gap-2.5">
                                        <span className="absolute -left-6 top-1 h-3.5 w-3.5 rounded-full border-2 border-[#005445] bg-[#E5F76D]" />
                                        <span className="pt-0.5 text-xs text-foreground leading-snug">
                                          {step.activity}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            {/* Equal-Split Pricing Tiers (Part A2) */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Transparent Equal-Split Pricing</CardTitle>
                <CardDescription className="text-xs">
                  {(() => {
                    const miscPart = extractIncludedMiscCost(flock.inclusions);
                    const parts = [
                      flock.vehicle_included !== false ? `Vehicle ${formatINR(activeVehicleCost)}` : null,
                      flock.stay_included !== false ? `Stay ${formatINR(flock.stay_cost)}` : null,
                      miscPart > 0 ? `Tickets/Activities ${formatINR(miscPart)}` : null,
                      flock.flock_type === "led" && Number(flock.organizer_cost) > 0
                        ? `Organizer ${formatINR(flock.organizer_cost)}`
                        : null,
                    ].filter(Boolean);
                    return `Total pool (${formatINR(effectivePoolCost)}${parts.length > 0 ? ` = ${parts.join(" + ")}` : ""}) split equally. ${
                      dynamicRange.isDynamic
                        ? "Minimum 3 explorers required to confirm a vehicle. Vehicle scales automatically (3 pax → Sedan, 4–5 pax → MUV, 6–7 pax → SUV) and the fare splits equally among the joined explorers."
                        : "The price shown at join is the most you will pay."
                    }`;
                  })()}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* 3-Vehicle Showcase with Images & Capacities */}
                {flock.vehicle_included !== false && (() => {
                  const parsedTiers = parseVehicleTiers(flock.terms_version);
                  const currentTierName = dynamicTier?.vehicleName ?? (
                    (flock.vehicle_type || "").toLowerCase().includes("muv") ||
                    (flock.vehicle_type || "").toLowerCase().includes("ertiga")
                      ? "MUV"
                      : (flock.vehicle_type || "").toLowerCase().includes("suv") ||
                          (flock.vehicle_type || "").toLowerCase().includes("innova")
                        ? "SUV"
                        : "Sedan"
                  );
                  const vehicles = [
                    {
                      key: "Sedan" as const,
                      sub: "up to 3 pax",
                      meta: getCategoryModelMeta(cabFleetConfig, "Sedan"),
                      fallback: sedanImg,
                      cost: parsedTiers?.sedan || activeVehicleCost,
                    },
                    {
                      key: "MUV" as const,
                      sub: "up to 5 pax",
                      meta: getCategoryModelMeta(cabFleetConfig, "MUV"),
                      fallback: muvImg,
                      cost: parsedTiers?.muv || activeVehicleCost,
                    },
                    {
                      key: "SUV" as const,
                      sub: "up to 7 pax",
                      meta: getCategoryModelMeta(cabFleetConfig, "SUV"),
                      fallback: suvImg,
                      cost: parsedTiers?.suv || activeVehicleCost,
                    },
                  ];
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {vehicles.map((v) => {
                        const isActive = currentTierName === v.key;
                        return (
                          <div
                            key={v.key}
                            className={`flex flex-col items-center justify-center py-2.5 px-2 rounded-2xl text-center transition-all ${
                              isActive
                                ? "bg-[#E5F76D]/45 dark:bg-[#005445]/35 border-2 border-[#005445] shadow-sm"
                                : "bg-[#E5F76D]/20 dark:bg-[#005445]/20 border border-[#005445]/20"
                            }`}
                          >
                            <TroopFleetCarImg
                              src={v.meta.img}
                              fallbackSrc={v.fallback}
                              alt={v.meta.name || v.key}
                              className="h-10 sm:h-11 w-20 object-contain mb-1.5 drop-shadow-sm"
                            />
                            <span className="text-sm sm:text-[15px] font-black text-[#005445] dark:text-[#E5F76D] leading-tight">
                              {formatINR(v.cost)}
                            </span>
                            <div className="flex items-center justify-center gap-1.5 mt-0.5">
                              <span className="text-[11px] font-bold text-muted-foreground leading-tight">
                                {v.key} · {v.sub}
                              </span>
                              {isActive && (
                                <Badge className="bg-[#005445] text-[#E5F76D] text-[9px] px-1.5 py-0 h-4 border-0">
                                  Active
                                </Badge>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Equal-Split Pricing Breakdown Table */}
                {(() => {
                  const hasExtraPoolCosts =
                    (flock.stay_included !== false && Number(flock.stay_cost) > 0) ||
                    extractIncludedMiscCost(flock.inclusions) > 0 ||
                    (flock.flock_type === "led" && Number(flock.organizer_cost) > 0);
                  const showVehicleCostCol = flock.vehicle_included !== false && hasExtraPoolCosts;
                  return (
                    <div className="overflow-x-auto rounded-xl border border-border">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                          <tr>
                            <th className="text-left font-semibold px-3 py-2">Joined</th>
                            <th className="text-left font-semibold px-3 py-2">Vehicle</th>
                            {showVehicleCostCol && (
                              <th className="text-right font-semibold px-3 py-2">Vehicle Cost</th>
                            )}
                            <th className="text-right font-semibold px-3 py-2">
                              {hasExtraPoolCosts ? "Total Pool" : "Vehicle Cost"}
                            </th>
                            <th className="text-right font-semibold px-3 py-2">Per Person</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/70">
                          {tiers.map((t) => {
                            const tierForRow = resolveDynamicVehicleTier(flock, t.headcount);
                            const rowDivisor = dynamicRange.isDynamic ? Math.max(3, t.headcount) : Math.max(1, t.headcount);
                            const rowVehCost = resolveVehicleCostForHeadcount(flock, rowDivisor);
                            const rowPoolCost = computeEffectivePoolCost(flock, rowDivisor);
                            const isCurrentRow =
                              t.headcount === Math.min(depMaxMembers, Math.max(depMinMembers, activeMembers.length));
                            const rowVehicleLabel = tierForRow
                              ? tierForRow.vehicleName
                              : flock.vehicle_type || "Cab";
                            return (
                              <tr
                                key={t.headcount}
                                className={
                                  isCurrentRow
                                    ? "bg-[#005445]/8 font-semibold text-foreground"
                                    : "hover:bg-muted/30"
                                }
                              >
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <span>{t.headcount} Explorers</span>
                                  {isCurrentRow && (
                                    <Badge className="ml-1.5 bg-[#E5F76D] text-[#005445] text-[9px] px-1.5 py-0 h-4 border-0">
                                      Current
                                    </Badge>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">
                                  {rowVehicleLabel}
                                </td>
                                {showVehicleCostCol && (
                                  <td className="px-3 py-2 text-right whitespace-nowrap">
                                    {formatINR(rowVehCost)}
                                  </td>
                                )}
                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                  {formatINR(rowPoolCost)}
                                </td>
                                <td className="px-3 py-2 text-right font-black text-[#005445] whitespace-nowrap">
                                  {formatINR(t.perPerson)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            {/* Privacy-safe Explorer Roster (Part A6) */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#005445]" />
                    Troop Explorers ({activeMembers.length} / {depMaxMembers})
                  </CardTitle>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                      {paidMembers.length} Confirmed
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                      {Math.max(0, activeMembers.length - paidMembers.length)} Queued/Reserved
                    </span>
                  </div>
                </div>
                <CardDescription className="text-xs">
                  Privacy-protected roster: members only see first name, age band, photo, and short bio.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {scopedRoster.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    Be the first verified explorer to join this departure!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {scopedRoster.map((m) => {
                      const badgeLabel =
                        m.status === "paid"
                          ? "Confirmed"
                          : m.status === "awaiting_payment"
                            ? "Reserved (48h)"
                            : m.status === "queued"
                              ? "Queued"
                              : "Waitlisted";
                      const badgeClass =
                        m.status === "paid"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : m.status === "awaiting_payment"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : m.status === "queued"
                              ? "bg-sky-50 text-sky-700 border-sky-200"
                              : "bg-slate-100 text-slate-700 border-slate-200";
                      return (
                        <div
                          key={m.member_id}
                          className="flex items-center gap-3 p-2.5 rounded-xl border border-border bg-muted/20"
                        >
                          <Avatar className="h-9 w-9 shrink-0">
                            <AvatarImage src={m.profile_photo_url ?? undefined} />
                            <AvatarFallback className="bg-[#005445] text-[#E5F76D] text-xs">
                              {m.first_name.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold truncate">{m.first_name}</span>
                              <span className="text-[10px] text-muted-foreground">({m.age_band})</span>
                              <Badge variant="outline" className={`text-[9px] ml-auto ${badgeClass}`}>
                                {badgeLabel}
                              </Badge>
                            </div>
                            {m.short_bio && (
                              <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                                {m.short_bio}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

          </div>

          {/* Right: Join / Checkout / Cancellation Card */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
            <Card className="border-2 border-[#005445]/20">
              <CardHeader className="pb-3 space-y-2.5">
                {(() => {
                  const activeDep = departures.find((d) => d.id === selectedDepartureId);
                  const depDateStr = activeDep?.departure_date || flock.departure_date;
                  const retDateStr = activeDep?.return_date || flock.return_date;
                  const depDt = new Date(`${depDateStr}T00:00:00`);
                  const retDt = retDateStr ? new Date(`${retDateStr}T00:00:00`) : depDt;
                  const formattedDep = !Number.isNaN(depDt.getTime())
                    ? depDt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
                    : depDateStr;
                  const formattedRet =
                    !Number.isNaN(retDt.getTime()) && retDateStr && retDateStr !== depDateStr
                      ? retDt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
                      : null;
                  return (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#005445]/5 border border-[#005445]/15 px-3 py-2 text-xs">
                      <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#005445]" />
                        Selected Departure
                      </span>
                      <span className="font-bold text-[#005445]">
                        {formattedDep}{formattedRet ? ` → ${formattedRet}` : ""}
                      </span>
                    </div>
                  );
                })()}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      {lockedShare != null
                        ? "Locked Confirmed Price"
                        : allMembersJoined
                          ? "Your Equal-Split Share"
                          : "Current Estimated Share"}
                    </p>
                    <div className="flex items-baseline gap-1.5">
                      <p className="text-3xl font-black text-[#005445]">
                        {formatINR(lockedShare ?? currentMaxShare)}
                      </p>
                      <span className="text-xs text-muted-foreground font-medium">/ person</span>
                    </div>
                    {lockedShare == null && dynamicRange.isDynamic && dynamicRange.maxShare > dynamicRange.minShare ? (
                      <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                        Dynamic range: {formatINR(dynamicRange.minShare)} – {formatINR(dynamicRange.maxShare)}/pax · Assigned: {dynamicTier?.vehicleName} (up to {dynamicTier?.capacity} pax)
                      </p>
                    ) : lockedShare == null && fullCapacityShare < currentMaxShare ? (
                      <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                        Full-capacity share: {formatINR(fullCapacityShare)}/pax ({depMaxMembers} explorers)
                      </p>
                    ) : null}
                  </div>
                  <div className="text-right space-y-1">
                    <Badge variant="outline" className="text-xs bg-muted/40">
                      {Math.min(activeMembers.length, depMaxMembers)}/{depMaxMembers} joined
                    </Badge>
                    <p className="text-[10.5px] font-semibold text-amber-700">
                      {Math.max(0, depMaxMembers - activeMembers.length)} seat
                      {Math.max(0, depMaxMembers - activeMembers.length) === 1 ? "" : "s"} left
                    </p>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {activeMembers.length > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center -space-x-1.5">
                        {activeMembers.slice(0, 5).map((mem, idx) => (
                          <Avatar
                            key={mem.member_id || mem.user_id || idx}
                            className="h-6 w-6 border-2 border-background"
                            title={mem.first_name || "Explorer"}
                          >
                            {mem.profile_photo_url && (
                              <AvatarImage
                                src={mem.profile_photo_url}
                                alt={mem.first_name || "Explorer"}
                                className="object-cover"
                              />
                            )}
                            <AvatarFallback className="bg-[#005445] text-[#E5F76D] text-[10px] font-bold">
                              {((mem.first_name || "X").trim().charAt(0) || "X").toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        ))}
                        {activeMembers.length > 5 && (
                          <span className="h-6 px-1.5 rounded-full bg-muted border-2 border-background text-[10px] font-bold text-foreground inline-flex items-center justify-center">
                            +{activeMembers.length - 5}
                          </span>
                        )}
                      </div>
                      <span className="text-[10.5px] font-semibold text-[#005445]">
                        {Math.min(100, Math.round((activeMembers.length / Math.max(depMaxMembers, 1)) * 100))}% filled
                      </span>
                    </div>
                  )}
                  <Progress
                    value={Math.min(100, Math.round((activeMembers.length / Math.max(depMaxMembers, 1)) * 100))}
                    className="h-2"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[10.5px] pt-0.5">
                  <div className="rounded-lg bg-muted/40 px-2 py-1.5 text-center">
                    <span className="text-muted-foreground block">Total Pool</span>
                    <span className="font-bold text-foreground">{formatINR(effectivePoolCost)}</span>
                  </div>
                  <div className="rounded-lg bg-muted/40 px-2 py-1.5 text-center">
                    <span className="text-muted-foreground block">Split By</span>
                    <span className="font-bold text-foreground">{splitHeadcount} pax</span>
                  </div>
                  <div className="rounded-lg bg-muted/40 px-2 py-1.5 text-center">
                    <span className="text-muted-foreground block">Pay Window</span>
                    <span className="font-bold text-foreground">
                      {activeDep?.payment_window_hours ?? settings.payment_window_hours}h
                    </span>
                  </div>
                </div>
                {myMember?.booking_reference && (
                  <div className="flex items-center justify-between text-[11px] rounded-lg bg-muted/30 border border-border px-2.5 py-1.5">
                    <span className="text-muted-foreground">Booking Reference</span>
                    <span className="font-mono font-bold text-[#005445]">{myMember.booking_reference}</span>
                  </div>
                )}
              </CardHeader>

              <CardContent className="space-y-4">
                {depLockState.statusLabel && (
                  <Alert className={depLockState.isPastDate ? "border-slate-300 bg-slate-50" : "border-amber-300 bg-amber-50/70"}>
                    <Clock className="h-4 w-4" />
                    <AlertTitle className="text-xs font-bold flex items-center gap-2">
                      <span>{depLockState.statusLabel}</span>
                    </AlertTitle>
                    <AlertDescription className="text-[11px] text-muted-foreground">
                      {depLockState.isPastDate
                        ? "This departure date has already passed. Joining and payment are closed."
                        : depLockState.isPaymentClosed
                          ? `Joining closes ${joinCutoffDays}d before departure and payment closes ${payCutoffDays}d before departure.`
                          : `New joins closed ${joinCutoffDays}d before departure. Existing members must complete payment at least ${payCutoffDays}d before departure.`}
                    </AlertDescription>
                  </Alert>
                )}

                {user && wingPass?.verification_status === "verified" && (() => {
                  const wpId = formatWingPassId(wingPass);
                  return wpId ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#005445] text-white text-xs">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#E5F76D]" />
                        Wing Pass Verified
                      </span>
                      <span className="font-mono font-black tracking-wide text-[#E5F76D]">{wpId}</span>
                    </div>
                  ) : null;
                })()}

                {!user ? (
                  depLockState.isJoiningClosed ? (
                    <div className="rounded-xl border border-border bg-muted/40 p-3 text-center text-xs text-muted-foreground font-medium">
                      {depLockState.statusLabel} — Joining is no longer open for this date.
                    </div>
                  ) : (
                    <Button asChild className="w-full bg-[#005445] text-[#E5F76D]">
                      <Link to="/auth">Sign In to Join Troop</Link>
                    </Button>
                  )
                ) : !wingPass || wingPass.verification_status !== "verified" ? (
                  <Alert>
                    <ShieldCheck className="h-4 w-4" />
                    <AlertTitle className="text-sm">
                      {wingPass
                        ? `Wing Pass KYC: ${wingPass.verification_status.toUpperCase()}`
                        : "Wing Pass KYC Verification Required"}
                    </AlertTitle>
                    <AlertDescription className="space-y-2 text-xs">
                      <p>
                        {wingPass?.verification_status === "pending"
                          ? "Your KYC documents are under review. Your XW-PASS will be issued once verified by an Admin."
                          : "Upload your Government ID (stored securely in R2) to get your verified XW-PASS and join any Troop."}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setWingPassOpen(true)}
                        className="bg-[#005445] text-[#E5F76D]"
                      >
                        {wingPass ? "View / Update KYC" : "Submit Wing Pass KYC"}
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : myMember && myMember.status === "paid" ? (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" /> Seat Confirmed &amp; Paid
                      </p>
                      <p>Amount paid: {formatINR(myMember.amount_paid)}</p>
                      {myMember.tier_drop_refund_amount > 0 && (
                        <p className="font-semibold">
                          Tier-drop difference refund: {formatINR(myMember.tier_drop_refund_amount)} (
                          {myMember.tier_drop_refund_status} ·{" "}
                          {settings.tier_drop_refund_mode === "original_payment"
                            ? "original payment method"
                            : "Wing Credits"}
                          )
                        </p>
                      )}
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={submitting}
                      onClick={handleLeaveOrCancel}
                      className="w-full text-destructive border-destructive/30 hover:bg-destructive/5"
                    >
                      <XCircle className="h-4 w-4 mr-1.5" /> Cancel Seat
                    </Button>
                  </div>
                ) : myMember && myMember.status === "awaiting_payment" ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-950 text-xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-amber-700" />
                          Payment Window Open
                        </span>
                        {myMember.payment_due_at && (() => {
                          const msLeft = new Date(myMember.payment_due_at).getTime() - nowTick;
                          const hrsLeft = Math.max(0, Math.floor(msLeft / 3_600_000));
                          const minsLeft = Math.max(0, Math.floor((msLeft % 3_600_000) / 60_000));
                          return (
                            <span className="text-[10.5px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                              {msLeft > 0 ? `${hrsLeft}h ${minsLeft}m left` : "Expired"}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="border-t border-amber-200/80 pt-2 space-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-amber-900/80">Total Trip Cost</span>
                          <span className="font-semibold">{formatINR(effectivePoolCost)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-amber-900/80">Equal Split ({splitHeadcount} explorers)</span>
                          <span className="font-semibold">÷ {splitHeadcount}</span>
                        </div>
                        {myMember.discount_applied > 0 && (
                          <div className="flex justify-between text-emerald-700 font-semibold">
                            <span>Creator Seat Discount</span>
                            <span>-{formatINR(myMember.discount_applied)}</span>
                          </div>
                        )}
                        <div className="flex justify-between border-t border-amber-200/80 pt-1 text-xs font-extrabold text-[#005445]">
                          <span>Your Payable Amount</span>
                          <span>{formatINR(liveAmountDue)}</span>
                        </div>
                      </div>
                      <p className="text-[10.5px] text-amber-900/80 leading-snug">
                        Equal-split guarantee: your cab &amp; trip booking confirms as soon as members complete payment.
                      </p>
                    </div>

                    {!depLockState.isPaymentClosed && (
                      <Button
                        type="button"
                        disabled={!allMembersJoined}
                        onClick={() => goToCabBookingCheckout(departures.find((d) => d.id === selectedDepartureId))}
                        className="w-full bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 disabled:opacity-50"
                      >
                        <CreditCard className="h-4 w-4 mr-1.5" />
                        {allMembersJoined
                          ? `Proceed to Payment (${formatINR(liveAmountDue)})`
                          : `Payment Locked (${activeMembers.length}/${flock.max_members} joined)`}
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={submitting}
                      onClick={handleLeaveOrCancel}
                      className="w-full text-xs text-muted-foreground"
                    >
                      Release Spot Free
                    </Button>
                  </div>
                ) : (myMember && (myMember.status === "queued" || myMember.status === "waitlisted")) || isFlockOwner ? (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 text-xs space-y-1">
                      <p className="font-bold capitalize">
                        {isFlockOwner
                          ? "Troop Creator · Joined (Host)"
                          : `Status: ${myMember?.status} (Position #${myMember?.queue_position})`}
                      </p>
                      <p>
                        {isFlockOwner
                          ? `You created this Troop and are already joined. Payment unlocks once ${flock.max_members} explorers join or when you click Finalize Troop (min ${flock.min_members}).`
                          : myMember?.status === "waitlisted"
                          ? "You will automatically enter the payment queue if an earlier spot opens."
                          : `You won't be charged until ${flock.min_members} explorers join.`}
                      </p>
                    </div>
                    {!depLockState.isPaymentClosed && (
                      <Button
                        type="button"
                        disabled={!allMembersJoined}
                        onClick={() => goToCabBookingCheckout(departures.find((d) => d.id === selectedDepartureId))}
                        className="w-full bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 disabled:opacity-50"
                      >
                        <CreditCard className="h-4 w-4 mr-1.5" />
                        {allMembersJoined
                          ? `Proceed to Payment (${formatINR(currentMaxShare)})`
                          : `Payment Locked (${activeMembers.length}/${depMaxMembers} joined)`}
                      </Button>
                    )}
                    {!isFlockOwner && myMember && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={submitting}
                        onClick={handleLeaveOrCancel}
                        className="w-full"
                      >
                        Leave {myMember.status === "waitlisted" ? "Waitlist" : "Queue"} (Free)
                      </Button>
                    )}
                  </div>
                ) : depLockState.isJoiningClosed ? (
                  <div className="rounded-xl border border-border bg-muted/40 p-3 text-center text-xs text-muted-foreground font-medium">
                    {depLockState.statusLabel} — Joining and payment are closed for this date.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {flock.stay_included !== false && flock.private_room_enabled && flock.private_room_supplement > 0 && (
                      <div className="flex items-start gap-2 p-2.5 rounded-lg border border-border text-xs">
                        <Checkbox
                          id="private-room"
                          checked={privateRoom}
                          onCheckedChange={(v) => setPrivateRoom(Boolean(v))}
                        />
                        <Label htmlFor="private-room" className="leading-snug cursor-pointer">
                          Request Private Room Supplement (+{formatINR(flock.private_room_supplement)}, separate from equal split)
                        </Label>
                      </div>
                    )}

                    <div className="flex items-start gap-2 text-xs">
                      <Checkbox
                        id="accept-terms"
                        checked={termsAccepted}
                        onCheckedChange={(v) => setTermsAccepted(Boolean(v))}
                      />
                      <Label htmlFor="accept-terms" className="leading-snug cursor-pointer text-muted-foreground">
                        I agree to the{" "}
                        <Link to="/troops/terms" className="underline text-[#005445] font-medium">
                          Troop Terms and Conditions
                        </Link>
                        .
                      </Label>
                    </div>

                    <Button
                      type="button"
                      disabled={submitting || !termsAccepted}
                      onClick={handleJoin}
                      className="w-full bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                    >
                      {submitting && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                      {activeMembers.length >= depMaxMembers
                        ? "Join Waitlist (Free)"
                        : flock.status === "confirming" || flock.status === "confirmed"
                          ? "Join & Proceed to Payment"
                          : "Join Troop Queue (Free)"}
                    </Button>
                  </div>
                )}

                {/* Cancellation policy summary */}
                {(() => {
                  const targetDepDate = activeDep?.departure_date || flock.departure_date;
                  const daysUntilDep = Math.ceil(
                    (new Date(`${targetDepDate}T00:00:00`).getTime() - nowTick) / 86_400_000
                  );
                  const eligiblePct =
                    daysUntilDep >= 15
                      ? settings.refund_15_plus_days_pct
                      : daysUntilDep >= 7
                        ? settings.refund_7_to_14_days_pct
                        : settings.refund_under_7_days_pct;
                  return (
                    <div className="pt-3 border-t border-border text-[11px] text-muted-foreground space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-foreground">Cancellation &amp; Refund Policy</p>
                        {!Number.isNaN(daysUntilDep) && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Current slab: {eligiblePct}% refund
                          </span>
                        )}
                      </div>
                      <p>• Before payment: Free to leave anytime</p>
                      <p>• 15+ days before departure: {settings.refund_15_plus_days_pct}% refund</p>
                      <p>• 7–14 days before departure: {settings.refund_7_to_14_days_pct}% refund</p>
                      <p>• &lt; 7 days / no-show: {settings.refund_under_7_days_pct}% (100% less gateway fee if waitlisted seat fills)</p>
                    </div>
                  );
                })()}
              </CardContent>
            </Card>
          </div>
        </div>
          </>
        )}

        {/* ── MEMBERS-ONLY GATE FOR NON-MEMBERS (FEED / MEMBERS) ── */}
        {(activeTab === "feed" || activeTab === "members") && !hasJoinedFlock && (
          <Card className="border-[#005445]/25 bg-[#005445]/[0.03]">
            <CardContent className="py-12 px-6 text-center max-w-lg mx-auto space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-[#005445]/10 text-[#005445] flex items-center justify-center mx-auto">
                <Lock className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base sm:text-lg font-extrabold text-[#005445]">
                  Join this Troop to Access{" "}
                  {activeTab === "feed" ? "Community Feed" : "Members"}
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  Community Feed and Members roster are exclusively available to explorers who have joined this Troop. Join the Troop to view member details and connect with fellow travelers.
                </p>
              </div>
              {!user ? (
                <Button asChild className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90">
                  <Link to="/auth">Sign In to Join Troop</Link>
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => setActiveTab("overview")}
                  className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                >
                  Join Troop to Unlock
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── COMMUNITY FEED TAB ── */}
        {activeTab === "feed" && hasJoinedFlock && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              {/* Composer */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <MessageSquareText className="h-4 w-4 text-[#005445]" />
                    Share with the Troop Community
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Post trip updates, packing questions, sightseeing tips, or meetup notes.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(["Update", "Question", "Tip", "Spot"] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNewPostCategory(cat)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                          newPostCategory === cat
                            ? "bg-[#005445] text-[#E5F76D] border-[#005445]"
                            : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <Textarea
                    rows={3}
                    value={newPostText}
                    onChange={(e) => setNewPostText(e.target.value)}
                    placeholder={
                      newPostCategory === "Spot"
                        ? `Suggest a sightseeing spot or stop for ${flock.title}...`
                        : `Write a ${newPostCategory.toLowerCase()} for ${flock.title}...`
                    }
                  />
                  {newPostCategory === "Spot" && (
                    <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="spot-poll-toggle"
                          checked={includeSpotPoll}
                          onCheckedChange={(v) => setIncludeSpotPoll(Boolean(v))}
                        />
                        <Label htmlFor="spot-poll-toggle" className="text-xs font-medium cursor-pointer">
                          Add Poll (Yes / No) so members can vote on this spot
                        </Label>
                      </div>
                      {includeSpotPoll && (
                        <Input
                          value={spotPollQuestion}
                          onChange={(e) => setSpotPollQuestion(e.target.value)}
                          placeholder="Poll question (e.g. Should we include this spot in our trip?)"
                          className="h-8 text-xs bg-background"
                        />
                      )}
                    </div>
                  )}
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      disabled={!newPostText.trim()}
                      onClick={handleAddFeedPost}
                      className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                    >
                      <Send className="h-3.5 w-3.5 mr-1.5" />
                      Post to Feed
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Filter Bar */}
              <div className="flex flex-wrap items-center gap-2">
                {(["All", "Update", "Question", "Tip", "Spot"] as const).map((f) => (
                  <Button
                    key={f}
                    type="button"
                    size="sm"
                    variant={feedFilter === f ? "default" : "outline"}
                    className={feedFilter === f ? "bg-[#005445] text-[#E5F76D]" : ""}
                    onClick={() => setFeedFilter(f)}
                  >
                    {f === "All" ? `All Posts (${feedPosts.length})` : f}
                  </Button>
                ))}
              </div>

              {/* Feed Posts */}
              <div className="space-y-3">
                {feedPosts
                  .filter((p) => feedFilter === "All" || p.category === feedFilter)
                  .map((post) => {
                    const likedByMe = user ? post.likes.includes(user.id) : false;
                    const commentsOpen = !!openCommentsFor[post.id];
                    return (
                      <Card key={post.id}>
                        <CardContent className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <Avatar className="h-9 w-9">
                                <AvatarFallback className="bg-[#005445] text-[#E5F76D] text-xs font-bold">
                                  {post.authorName.slice(0, 2).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-bold">{post.authorName}</span>
                                  <Badge variant="outline" className="text-[10px]">
                                    {post.authorRole}
                                  </Badge>
                                  <Badge className="bg-[#E5F76D]/40 text-[#005445] hover:bg-[#E5F76D]/40 text-[10px]">
                                    {post.category}
                                  </Badge>
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                  {new Date(post.createdAt).toLocaleString()}
                                </p>
                              </div>
                            </div>
                            {user && post.authorId === user.id && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-destructive"
                                onClick={() =>
                                  persistFeed(feedPosts.filter((p) => p.id !== post.id))
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>

                          <p className="text-sm leading-relaxed whitespace-pre-wrap">
                            {post.content}
                          </p>

                          {post.poll && (() => {
                            const totalVotes = post.poll.yesVotes.length + post.poll.noVotes.length;
                            const yesPct = totalVotes > 0 ? Math.round((post.poll.yesVotes.length / totalVotes) * 100) : 0;
                            const noPct = totalVotes > 0 ? Math.round((post.poll.noVotes.length / totalVotes) * 100) : 0;
                            const votedYes = user ? post.poll.yesVotes.includes(user.id) : false;
                            const votedNo = user ? post.poll.noVotes.includes(user.id) : false;
                            return (
                              <div className="rounded-xl border border-[#005445]/20 bg-[#005445]/[0.03] p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-bold text-[#005445]">
                                    Poll: {post.poll.question}
                                  </p>
                                  <span className="text-[11px] text-muted-foreground">
                                    {totalVotes} vote{totalVotes === 1 ? "" : "s"}
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleVoteSpotPoll(post.id, "yes")}
                                    className={`relative overflow-hidden rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                                      votedYes
                                        ? "border-[#005445] bg-[#005445] text-[#E5F76D]"
                                        : "border-border bg-background hover:bg-muted/50 text-foreground"
                                    }`}
                                  >
                                    <div className="relative z-10 flex items-center justify-between">
                                      <span>Yes</span>
                                      <span>{post.poll.yesVotes.length} ({yesPct}%)</span>
                                    </div>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleVoteSpotPoll(post.id, "no")}
                                    className={`relative overflow-hidden rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                                      votedNo
                                        ? "border-destructive bg-destructive text-destructive-foreground"
                                        : "border-border bg-background hover:bg-muted/50 text-foreground"
                                    }`}
                                  >
                                    <div className="relative z-10 flex items-center justify-between">
                                      <span>No</span>
                                      <span>{post.poll.noVotes.length} ({noPct}%)</span>
                                    </div>
                                  </button>
                                </div>
                              </div>
                            );
                          })()}

                          <div className="flex items-center gap-4 pt-1 border-t border-border/60 text-xs">
                            <button
                              type="button"
                              onClick={() => handleToggleLike(post.id)}
                              className={`inline-flex items-center gap-1.5 font-medium transition-colors ${
                                likedByMe ? "text-rose-600" : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <Heart className={`h-3.5 w-3.5 ${likedByMe ? "fill-current" : ""}`} />
                              <span>{post.likes.length} Like{post.likes.length === 1 ? "" : "s"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenCommentsFor((prev) => ({
                                  ...prev,
                                  [post.id]: !prev[post.id],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              <span>
                                {post.comments.length} Comment{post.comments.length === 1 ? "" : "s"}
                              </span>
                            </button>
                          </div>

                          {commentsOpen && (
                            <div className="pt-2 space-y-2 border-t border-border/60">
                              {post.comments.map((c) => (
                                <div key={c.id} className="rounded-lg bg-muted/40 p-2.5 text-xs space-y-0.5">
                                  <div className="flex items-center justify-between">
                                    <span className="font-semibold text-[#005445]">{c.author}</span>
                                    <span className="text-[10px] text-muted-foreground">
                                      {new Date(c.createdAt).toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}
                                    </span>
                                  </div>
                                  <p className="text-foreground">{c.text}</p>
                                </div>
                              ))}
                              <div className="flex gap-2">
                                <Input
                                  value={commentDrafts[post.id] || ""}
                                  onChange={(e) =>
                                    setCommentDrafts((prev) => ({
                                      ...prev,
                                      [post.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Write a reply..."
                                  className="h-8 text-xs"
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleAddComment(post.id);
                                    }
                                  }}
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-8 bg-[#005445] text-[#E5F76D]"
                                  onClick={() => handleAddComment(post.id)}
                                >
                                  Reply
                                </Button>
                              </div>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Troop Quick Info</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  <p>
                    <strong className="text-foreground">Route:</strong> {flock.origin_city} → {flock.destination}
                  </p>
                  <p>
                    <strong className="text-foreground">Dates:</strong> {flock.departure_date} to {flock.return_date}
                  </p>
                  <p>
                    <strong className="text-foreground">Spots:</strong> {activeMembers.length}/{flock.max_members} explorers
                  </p>
                  <p>
                    <strong className="text-foreground">Current Share:</strong>{" "}
                    <span className="font-bold text-[#005445]">{formatINR(currentMaxShare)}</span>
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* ── MEMBERS TAB ── */}
        {activeTab === "members" && hasJoinedFlock && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#005445]" />
                  Troop Explorers ({activeMembers.length} / {depMaxMembers})
                </CardTitle>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                    {paidMembers.length} Confirmed
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                    {Math.max(0, activeMembers.length - paidMembers.length)} Queued/Reserved
                  </span>
                </div>
              </div>
              <CardDescription className="text-xs">
                Privacy-protected roster: members only see first name, age band, photo, and short bio.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {scopedRoster.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  Be the first verified explorer to join this departure!
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {scopedRoster.map((m) => {
                    const badgeLabel =
                      m.status === "paid"
                        ? "Confirmed"
                        : m.status === "awaiting_payment"
                          ? "Reserved (48h)"
                          : m.status === "queued"
                            ? "Queued"
                            : "Waitlisted";
                    const badgeClass =
                      m.status === "paid"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : m.status === "awaiting_payment"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : m.status === "queued"
                            ? "bg-sky-50 text-sky-700 border-sky-200"
                            : "bg-slate-100 text-slate-700 border-slate-200";
                    return (
                      <div
                        key={m.member_id}
                        className="flex items-center gap-3 p-3 rounded-xl border border-border bg-muted/20"
                      >
                        <Avatar className="h-10 w-10 shrink-0">
                          <AvatarImage src={m.profile_photo_url ?? undefined} />
                          <AvatarFallback className="bg-[#005445] text-[#E5F76D] text-xs">
                            {m.first_name.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold truncate">{m.first_name}</span>
                            <span className="text-[10px] text-muted-foreground">({m.age_band})</span>
                            <Badge variant="outline" className={`text-[9px] ml-auto ${badgeClass}`}>
                              {badgeLabel}
                            </Badge>
                          </div>
                          {m.short_bio && (
                            <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                              {m.short_bio}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── BUDGET BREAKDOWN TAB ── */}
        {activeTab === "budget" && (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Receipt className="h-4 w-4 text-[#005445]" />
                      Budget Breakdown (Per-Person by Group Size)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Scales as members join ({depMinMembers} to {depMaxMembers} pax)
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {(() => {
                  const tableMinPax = dynamicRange.isDynamic ? 3 : depMinMembers;
                  const tableMaxPax = dynamicRange.isDynamic
                    ? depMaxMembers >= 6
                      ? 7
                      : depMaxMembers >= 4
                        ? 5
                        : 3
                    : depMaxMembers;
                  const vehCost = activeVehicleCost;
                  const minVehCost = resolveVehicleCostForHeadcount(flock, tableMinPax);
                  const maxVehCost = resolveVehicleCostForHeadcount(flock, tableMaxPax);
                  const stCost = flock.stay_included !== false ? Number(flock.stay_cost) || 0 : 0;
                  const orgCost = flock.flock_type === "led" ? Number(flock.organizer_cost) || 0 : 0;
                  const pool = effectivePoolCost;
                  const parsedMiscBreakdown = parseIncludedMiscBreakdown(flock.inclusions);
                  const parsedMiscTotal =
                    parsedMiscBreakdown.entryTicketsTotal + parsedMiscBreakdown.activitiesTotal;
                  const extraMisc =
                    parsedMiscTotal > 0 ? 0 : Math.max(0, pool - (vehCost + stCost + orgCost));
                  const totalMisc = parsedMiscTotal + extraMisc;
                  const minPool = minVehCost + stCost + orgCost + totalMisc;
                  const maxPool = maxVehCost + stCost + orgCost + totalMisc;
                  const ticketNames = parsedMiscBreakdown.entryTickets.map((t) => t.name).join(", ");
                  const activityNames = parsedMiscBreakdown.activities.map((a) => a.name).join(", ");
                  return (
                    <div className="rounded-xl border bg-background p-4 space-y-2.5">
                      <div className="grid grid-cols-4 gap-2 text-[11px] font-semibold text-muted-foreground border-b pb-1.5">
                        <span>Component</span>
                        <span className="text-right">Total Cost</span>
                        <span className="text-right">At {tableMinPax} Pax</span>
                        <span className="text-right">At {tableMaxPax} Pax</span>
                      </div>
                      {flock.vehicle_included !== false && (
                        <div className="grid grid-cols-4 gap-2 text-xs">
                          <span className="font-medium">Cab / Vehicle</span>
                          <span className="text-right font-semibold">{formatINR(vehCost)}</span>
                          <span className="text-right">
                            {formatINR(Math.round(minVehCost / Math.max(1, tableMinPax)))}/pax
                          </span>
                          <span className="text-right text-emerald-700 font-semibold">
                            {formatINR(Math.round(maxVehCost / Math.max(1, tableMaxPax)))}/pax
                          </span>
                        </div>
                      )}
                      {flock.stay_included !== false && (
                        <div className="grid grid-cols-4 gap-2 text-xs">
                          <span className="font-medium">Stay</span>
                          <span className="text-right font-semibold">{formatINR(stCost)}</span>
                          <span className="text-right">
                            {formatINR(Math.round(stCost / Math.max(1, tableMinPax)))}/pax
                          </span>
                          <span className="text-right text-emerald-700 font-semibold">
                            {formatINR(Math.round(stCost / Math.max(1, tableMaxPax)))}/pax
                          </span>
                        </div>
                      )}
                      {orgCost > 0 && (
                        <div className="grid grid-cols-4 gap-2 text-xs">
                          <span className="font-medium">Organizer Cost</span>
                          <span className="text-right font-semibold">{formatINR(orgCost)}</span>
                          <span className="text-right">
                            {formatINR(Math.round(orgCost / Math.max(1, tableMinPax)))}/pax
                          </span>
                          <span className="text-right text-emerald-700 font-semibold">
                            {formatINR(Math.round(orgCost / Math.max(1, tableMaxPax)))}/pax
                          </span>
                        </div>
                      )}
                      {parsedMiscBreakdown.entryTickets.length > 0 && (
                        <div className="grid grid-cols-4 gap-2 text-xs">
                          <span className="font-medium truncate" title={ticketNames}>
                            Entry Tickets{ticketNames ? ` (${ticketNames})` : ""}
                          </span>
                          <span className="text-right font-semibold">
                            {formatINR(parsedMiscBreakdown.entryTicketsTotal)}
                          </span>
                          <span className="text-right">
                            {formatINR(
                              Math.round(
                                parsedMiscBreakdown.entryTicketsTotal / Math.max(1, tableMinPax)
                              )
                            )}
                            /pax
                          </span>
                          <span className="text-right text-emerald-700 font-semibold">
                            {formatINR(
                              Math.round(
                                parsedMiscBreakdown.entryTicketsTotal / Math.max(1, tableMaxPax)
                              )
                            )}
                            /pax
                          </span>
                        </div>
                      )}
                      {parsedMiscBreakdown.activities.length > 0 && (
                        <div className="grid grid-cols-4 gap-2 text-xs">
                          <span className="font-medium truncate" title={activityNames}>
                            Activities{activityNames ? ` (${activityNames})` : ""}
                          </span>
                          <span className="text-right font-semibold">
                            {formatINR(parsedMiscBreakdown.activitiesTotal)}
                          </span>
                          <span className="text-right">
                            {formatINR(
                              Math.round(
                                parsedMiscBreakdown.activitiesTotal / Math.max(1, tableMinPax)
                              )
                            )}
                            /pax
                          </span>
                          <span className="text-right text-emerald-700 font-semibold">
                            {formatINR(
                              Math.round(
                                parsedMiscBreakdown.activitiesTotal / Math.max(1, tableMaxPax)
                              )
                            )}
                            /pax
                          </span>
                        </div>
                      )}
                      {extraMisc > 0 && (
                        <div className="grid grid-cols-4 gap-2 text-xs">
                          <span className="font-medium">Included Tickets / Activities</span>
                          <span className="text-right font-semibold">{formatINR(extraMisc)}</span>
                          <span className="text-right">
                            {formatINR(Math.round(extraMisc / Math.max(1, tableMinPax)))}/pax
                          </span>
                          <span className="text-right text-emerald-700 font-semibold">
                            {formatINR(Math.round(extraMisc / Math.max(1, tableMaxPax)))}/pax
                          </span>
                        </div>
                      )}
                      <div className="grid grid-cols-4 gap-2 text-xs font-extrabold text-[#005445] border-t pt-2">
                        <span>Total Pool</span>
                        <span className="text-right">{formatINR(pool)}</span>
                        <span className="text-right">
                          {formatINR(Math.round(minPool / Math.max(1, tableMinPax)))}/pax
                        </span>
                        <span className="text-right">
                          {formatINR(Math.round(maxPool / Math.max(1, tableMaxPax)))}/pax
                        </span>
                      </div>
                    </div>
                  );
                })()}

                <div className="rounded-xl border border-[#005445]/25 bg-[#005445]/5 p-3.5 flex items-start gap-2.5 text-xs">
                  <ShieldCheck className="h-4 w-4 text-[#005445] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-[#005445]">Note: </span>
                    <span className="text-muted-foreground">
                      As the number of persons increases in this troop, the per-person price changes dynamically — more members joining lowers the cost per person.
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      <Footer />

      {user && (
        <WingPassModal
          open={wingPassOpen}
          onOpenChange={setWingPassOpen}
          userId={user.id}
          existingPass={wingPass}
          defaultName={profile?.full_name || ""}
          defaultPhone={profile?.phone || ""}
          defaultPhoto={
            profile?.profile_image ||
            (user.user_metadata?.avatar_url as string | undefined) ||
            ""
          }
          onSubmitted={(saved) => setWingPass(saved)}
        />
      )}
    </div>
  );
}
