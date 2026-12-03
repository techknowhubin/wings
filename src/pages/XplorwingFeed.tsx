import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Send,
  Smartphone,
} from "lucide-react";
import {
  AdaptiveCtaColors,
  ExclusiveFeaturesConfig,
  XplorwingFeedPost,
  extractDominantColor,
  fetchExclusiveFeatures,
  getAspectClass,
  getContrastTextColor,
  getResolvedFeedPosts,
  parseFormattedText,
} from "@/lib/exclusiveFeatures";
import { Button } from "@/components/ui/button";
import { DynamicLogo } from "@/components/DynamicLogo";
import { useToast } from "@/hooks/use-toast";
import igIcon from "@/assets/social/instagram.png";
import fbIcon from "@/assets/social/facebook.png";
import liIcon from "@/assets/social/linkedin.png";
import waIcon from "@/assets/social/whatsapp.png";

function FeedSlideImage({
  src,
  alt,
  eager,
  aspectClass,
  index,
  total,
}: {
  src: string;
  alt: string;
  eager: boolean;
  aspectClass: string;
  index: number;
  total: number;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={`relative ${aspectClass} w-full overflow-hidden bg-slate-200/70`}>
      {!loaded && <div className="absolute inset-0 animate-pulse bg-slate-200/80" />}
      <img
        src={src}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={eager ? "high" : "auto"}
        onLoad={() => setLoaded(true)}
        className={`w-full h-full object-cover select-none block transition-opacity duration-300 ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      />
      {total > 1 && (
        <div className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-white text-[11px] font-medium tracking-wide">
          {index + 1}/{total}
        </div>
      )}
    </div>
  );
}

function FeedPostCard({
  post,
  avatarUrl,
  isFirstPost = false,
}: {
  post: XplorwingFeedPost;
  avatarUrl?: string;
  isFirstPost?: boolean;
}) {
  const { toast } = useToast();
  const [activeIndex, setActiveIndex] = useState(0);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [autoColors, setAutoColors] = useState<AdaptiveCtaColors>({
    bgColor: "#065f46",
    textColor: "#ffffff",
  });
  const scrollRef = useRef<HTMLDivElement>(null);

  const slides = post.slides.filter((s) => s.imageUrl);
  const total = slides.length;
  const aspectClass = getAspectClass(post.aspectRatio);
  const activeSlide = slides[activeIndex];
  const activeLinkUrl = activeSlide?.linkUrl?.trim() || post.linkUrl?.trim() || "";
  const activeLinkLabel = activeSlide?.linkLabel?.trim() || post.linkLabel?.trim() || "Learn more";
  const activeButtonColor = activeSlide?.buttonColor?.trim() || post.buttonColor?.trim() || "";
  const activeCaption = activeSlide?.caption?.trim() || post.caption?.trim() || "";
  const activeImageUrl = activeSlide?.imageUrl || "";

  useEffect(() => {
    if (!post.autoPlay || total <= 1) return;
    const intervalMs = Math.max(1.5, Number(post.autoPlaySeconds || 4.5)) * 1000;
    const timer = setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % total;
        const el = scrollRef.current;
        if (el) {
          el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
        }
        return next;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [post.autoPlay, post.autoPlaySeconds, total]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const nextUrl = slides[(activeIndex + 1) % slides.length]?.imageUrl;
    if (nextUrl) {
      const pre = new window.Image();
      pre.src = nextUrl;
    }
  }, [slides, activeIndex]);

  useEffect(() => {
    if (!activeLinkUrl || activeButtonColor || !activeImageUrl) return;
    let cancelled = false;
    extractDominantColor(activeImageUrl).then((colors) => {
      if (!cancelled) setAutoColors(colors);
    });
    return () => {
      cancelled = true;
    };
  }, [activeLinkUrl, activeButtonColor, activeImageUrl]);

  if (total === 0) return null;

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || total <= 1 || el.clientWidth === 0) return;
    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(total - 1, nextIdx));
    if (clamped !== activeIndex) setActiveIndex(clamped);
  };

  const scrollToSlide = (idx: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ left: idx * el.clientWidth, behavior: "smooth" });
    setActiveIndex(idx);
  };

  const ctaColors: AdaptiveCtaColors = activeButtonColor
    ? { bgColor: activeButtonColor, textColor: getContrastTextColor(activeButtonColor) }
    : autoColors;

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: post.title || "Xplorwing Feed",
          text: activeCaption || "Check this out on Xplorwing",
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast({ title: "Link copied", description: "Xplorwing Feed link copied to clipboard." });
    } catch {}
  };

  return (
    <article className="bg-background pb-3.5">
      {/* Instagram-style Post Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-700 via-teal-500 to-lime-400 p-[2px] shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt="Xplorwing"
                className="w-full h-full rounded-full object-cover bg-white border border-white/80"
              />
            ) : (
              <div className="w-full h-full rounded-full bg-emerald-950 text-white text-xs font-extrabold flex items-center justify-center border border-white/80">
                X
              </div>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <p className="text-[13.5px] font-semibold tracking-[-0.01em] text-foreground leading-tight truncate">
                Xplorwing
              </p>
              <BadgeCheck className="w-3.5 h-3.5 text-[#0095F6] shrink-0" />
            </div>
            {post.title && (
              <p className="text-[11.5px] font-normal text-muted-foreground leading-tight truncate mt-0.5">
                {post.title}
              </p>
            )}
          </div>
        </div>
        <MoreHorizontal className="w-4 h-4 text-muted-foreground shrink-0" />
      </div>

      {/* Edge-to-edge Instagram Carousel */}
      <div className="relative w-full">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex w-full overflow-x-auto overflow-y-hidden snap-x snap-mandatory hide-scrollbar"
        >
          {slides.map((slide, idx) => (
            <div key={slide.id} className="w-full shrink-0 snap-center">
              <FeedSlideImage
                src={slide.imageUrl}
                alt={post.caption || post.title || `Feed post ${idx + 1}`}
                eager={isFirstPost && idx === 0}
                aspectClass={aspectClass}
                index={idx}
                total={total}
              />
            </div>
          ))}
        </div>

        {activeIndex > 0 && (
          <button
            type="button"
            onClick={() => scrollToSlide(activeIndex - 1)}
            aria-label="Previous image"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-sm text-white flex items-center justify-center shadow-sm"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
        {activeIndex < total - 1 && (
          <button
            type="button"
            onClick={() => scrollToSlide(activeIndex + 1)}
            aria-label="Next image"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-sm text-white flex items-center justify-center shadow-sm"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Adaptive / Custom CTA Link Bar */}
      {activeLinkUrl && (() => {
        const ctaStyle: React.CSSProperties = {
          backgroundColor: ctaColors.bgColor,
          color: ctaColors.textColor,
        };
        const ctaClass =
          "flex items-center justify-between w-full px-3.5 py-2.5 text-[13px] font-semibold transition-colors duration-300 hover:brightness-95 active:brightness-90";

        return /^https?:\/\//i.test(activeLinkUrl) ? (
          <a
            href={activeLinkUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={ctaStyle}
            className={ctaClass}
          >
            <span className="truncate">{activeLinkLabel}</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </a>
        ) : (
          <Link to={activeLinkUrl} style={ctaStyle} className={ctaClass}>
            <span className="truncate">{activeLinkLabel}</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </Link>
        );
      })()}

      {/* Instagram-style Action Row: Heart / Comment / Share + Centered Dots + Bookmark */}
      <div className="relative flex items-center justify-between px-3.5 pt-2.5 pb-1">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setLiked((v) => !v)}
            aria-label={liked ? "Unlike post" : "Like post"}
            className="active:scale-90 transition-transform"
          >
            <Heart
              className={`w-[22px] h-[22px] transition-colors ${
                liked ? "fill-rose-500 text-rose-500" : "text-foreground"
              }`}
            />
          </button>
          <a
            href="https://wa.me/919492986413?text=Hi%2C%20I%20saw%20this%20on%20Xplorwing%20Feed"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Message on WhatsApp"
            className="active:scale-90 transition-transform text-foreground"
          >
            <MessageCircle className="w-[22px] h-[22px]" />
          </a>
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share post"
            className="active:scale-90 transition-transform text-foreground"
          >
            <Send className="w-[21px] h-[21px]" />
          </button>
        </div>

        {/* Centered Instagram pagination dots */}
        {total > 1 && (
          <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5">
            {slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => scrollToSlide(idx)}
                aria-label={`Go to image ${idx + 1}`}
                className={`w-1.5 h-1.5 rounded-full transition-colors duration-200 ${
                  idx === activeIndex ? "bg-[#0095F6]" : "bg-muted-foreground/30"
                }`}
              />
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setSaved((v) => !v)}
          aria-label={saved ? "Remove bookmark" : "Save post"}
          className="active:scale-90 transition-transform"
        >
          <Bookmark
            className={`w-[22px] h-[22px] transition-colors ${
              saved ? "fill-foreground text-foreground" : "text-foreground"
            }`}
          />
        </button>
      </div>

      {/* Instagram-style caption */}
      {activeCaption && (
        <p className="px-3.5 pt-1.5 text-[13.5px] text-foreground leading-[1.4] whitespace-pre-line">
          <span className="font-semibold mr-1.5">Xplorwing</span>
          {parseFormattedText(activeCaption).map((seg, i) =>
            seg.bold ? <strong key={i} className="font-bold">{seg.text}</strong> : <span key={i}>{seg.text}</span>
          )}
        </p>
      )}
      {post.isFeaturedSync && (
        <p className="px-3.5 pt-1 text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
          Featured Highlight
        </p>
      )}
    </article>
  );
}

export default function XplorwingFeed() {
  const navigate = useNavigate();
  const [config, setConfig] = useState<ExclusiveFeaturesConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchExclusiveFeatures()
      .then(({ config: loaded }) => setConfig(loaded))
      .finally(() => setLoading(false));
  }, []);

  const feed = config?.xplorwingFeed;
  const visiblePosts = config ? getResolvedFeedPosts(config) : [];

  return (
    <>
      {/* Desktop / Tablet Notice — strictly mobile-only feature */}
      <div className="hidden md:flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
        <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Smartphone className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Xplorwing Feed</h1>
          <p className="text-sm text-slate-500">
            This Instagram-style feed is designed exclusively for mobile devices. Open this page on your phone to browse.
          </p>
          <Button onClick={() => navigate("/")} className="w-full bg-[#005445] hover:bg-[#005445]/90 text-white">
            Back to Home
          </Button>
        </div>
      </div>

      {/* Mobile Feed View */}
      <div className="block md:hidden min-h-screen bg-background pb-16">
        {/* Instagram-style header with centered logo only */}
        <header className="sticky top-0 z-30 flex items-center justify-center px-3.5 h-13 py-2.5 bg-background/95 backdrop-blur-md border-b border-border relative">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="absolute left-3 p-1.5 rounded-full hover:bg-muted text-foreground"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <Link to="/" aria-label="Xplorwing Home" className="inline-flex items-center">
            <DynamicLogo lightHeightClass="h-6" />
          </Link>
        </header>

        {/* Xplorwing Feed centered intro brief + Link-in-Bio style social buttons */}
        <div className="px-5 py-4 border-b border-border/70 bg-muted/20 text-center">
          <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-foreground leading-tight">
            {feed?.feedHeading || "Xplorwing Feed"}
          </h1>
          <p className="text-[13px] font-normal text-muted-foreground mt-1.5 max-w-[320px] mx-auto leading-[1.45] whitespace-pre-line">
            {feed?.feedSubheading || "Curated travel stories, hidden stays, and weekend escapes across India."}
          </p>

          {(feed?.socialLinks?.instagram ||
            feed?.socialLinks?.facebook ||
            feed?.socialLinks?.linkedin ||
            feed?.socialLinks?.whatsapp) && (
            <div className="flex items-center justify-center gap-3.5 mt-3.5">
              {feed.socialLinks.instagram && (
                <a
                  href={feed.socialLinks.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="w-9 h-9 rounded-full flex items-center justify-center drop-shadow-[0_4px_10px_rgba(0,0,0,0.16)] hover:scale-105 active:scale-95 transition-transform"
                >
                  <img src={igIcon} alt="Instagram" className="w-full h-full object-contain" />
                </a>
              )}
              {feed.socialLinks.facebook && (
                <a
                  href={feed.socialLinks.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="w-9 h-9 rounded-full flex items-center justify-center drop-shadow-[0_4px_10px_rgba(0,0,0,0.16)] hover:scale-105 active:scale-95 transition-transform"
                >
                  <img src={fbIcon} alt="Facebook" className="w-full h-full object-contain" />
                </a>
              )}
              {feed.socialLinks.linkedin && (
                <a
                  href={feed.socialLinks.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn"
                  className="w-9 h-9 rounded-full flex items-center justify-center drop-shadow-[0_4px_10px_rgba(0,0,0,0.16)] hover:scale-105 active:scale-95 transition-transform"
                >
                  <img src={liIcon} alt="LinkedIn" className="w-full h-full object-contain" />
                </a>
              )}
              {feed.socialLinks.whatsapp && (
                <a
                  href={feed.socialLinks.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp"
                  className="w-9 h-9 rounded-full flex items-center justify-center drop-shadow-[0_4px_10px_rgba(0,0,0,0.16)] hover:scale-105 active:scale-95 transition-transform"
                >
                  <img src={waIcon} alt="WhatsApp" className="w-full h-full object-contain" />
                </a>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-20 text-center text-sm text-muted-foreground">Loading feed…</div>
        ) : !feed?.enabled || visiblePosts.length === 0 ? (
          <div className="py-20 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-foreground">No feed posts yet</p>
            <p className="text-xs text-muted-foreground">
              Check back soon for new stories and travel highlights from Xplorwing.
            </p>
            <Button variant="outline" size="sm" onClick={() => navigate("/")}>
              Back to Home
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-border/70">
            {visiblePosts.map((post, idx) => (
              <FeedPostCard key={post.id} post={post} avatarUrl={feed?.avatarUrl} isFirstPost={idx === 0} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
