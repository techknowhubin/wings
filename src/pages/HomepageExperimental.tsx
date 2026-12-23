import Header from "@/components/Header";
import BackButton from "@/components/BackButton";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import CustomerTestimonials from "@/components/CustomerTestimonials";
import HomeFAQ from "@/components/HomeFAQ";
import CabFareSection from "@/components/CabFareSection";
import LocalAirportCabsSection from "@/components/LocalAirportCabsSection";
import ExperiencesSection from "@/components/ExperiencesSection";
import CabPackagesHomeSection from "@/components/CabPackagesHomeSection";
import OffersSection from "@/components/OffersSection";
import MobileExclusiveCarousel from "@/components/MobileExclusiveCarousel";
import PremiumCabsSplitShowcase from "@/components/PremiumCabsSplitShowcase";
import JourneyCTA from "@/components/JourneyCTA";
import { motion } from "framer-motion";
import { useState, useEffect, useMemo } from "react";
import { ChevronRight, ChevronLeft, Calendar, User, BookOpen } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import heroBannerXplorwing from "@/assets/xplorwing-hero-banner-23535.jpg";
import heroBannerAdiyogi from "@/assets/xplorwing-hero-banner-344652.jpg";
import heroBannerBangalore from "@/assets/xplorwing-hero-banner-3464565.jpg";
import heroBannerFourth from "@/assets/xplorwing-hero-banner-346456239.jpg";
import { format } from "date-fns";
import { Helmet } from "react-helmet-async";
import SEOHead from "@/components/SEOHead";

export default function HomepageExperimental() {
  const [blogs, setBlogs] = useState<any[]>([]);
  const [heroSlide, setHeroSlide] = useState(0);

  const heroSlides = useMemo(
    () => [
      {
        src: heroBannerXplorwing,
        alt: "Xplorwing HSR Layout Bangalore – Airport, Local/Tourist & Outstation Cabs",
      },
      {
        src: heroBannerAdiyogi,
        alt: "Experience Adiyogi – Cabs Available 24/7",
      },
      {
        src: heroBannerBangalore,
        alt: "Bangalore – One City. Many Destinations.",
      },
      {
        src: heroBannerFourth,
        alt: "Xplorwing – Featured Travel & Cab Offers",
      },
    ],
    []
  );
  const heroImages = heroSlides.map((s) => s.src);

  useEffect(() => {
    heroSlides.forEach(({ src }) => {
      const img = new Image();
      img.src = src;
    });
  }, [heroSlides]);

  useEffect(() => {
    const interval = setInterval(() => {
      setHeroSlide((p) => (p + 1) % heroImages.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [heroImages.length]);

  useEffect(() => {
    supabase
      .from("blog_posts")
      .select("id, title, excerpt, featured_image, published_at, slug, tags, status")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(4)
      .then(({ data }) => {
        if (Array.isArray(data)) {
          setBlogs(
            data.map((p: any) => ({
              id: p.id,
              title: p.title,
              excerpt: p.excerpt,
              image: p.featured_image,
              date: p.published_at ? format(new Date(p.published_at), "MMMM d, yyyy") : "",
              author: "Xplorwing Team",
              category: Array.isArray(p.tags) && p.tags.length > 0 ? p.tags[0] : "Travel",
              slug: p.slug,
            }))
          );
        }
      });
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title="Xplorwing – Experimental Homepage Preview"
        description="Book curated experiences, airport, local hourly and outstation cabs on Xplorwing."
        canonicalPath="/homepage"
      />
      <Helmet>
        {heroSlides.map((slide, idx) => (
          <link
            key={slide.src}
            rel="preload"
            as="image"
            href={slide.src}
            fetchPriority={idx === 0 ? "high" : "auto"}
          />
        ))}
      </Helmet>
      <Marquee />
      <Header />
      <BackButton />

      <MobileExclusiveCarousel />

      <PremiumCabsSplitShowcase
        layoutVariant="floating"
        stickyLeftCard={false}
        showRightFeaturesAndRules={false}
        hideSlideCopy={true}
        containerClassName="w-[96%] max-w-[1620px] mx-auto px-2 sm:px-4"
        customHeroSlider={
          <div className="relative w-full max-w-[min(1620px,calc((100dvh-116px)*2))] mx-auto aspect-[2/1] rounded-3xl overflow-hidden shadow-medium">
            {heroSlides.map((slide, i) => (
              <motion.div
                key={slide.src}
                initial={false}
                animate={{ opacity: i === heroSlide ? 1 : 0 }}
                transition={{ duration: 1.2, ease: "easeInOut" }}
                className="absolute inset-0"
              >
                <img
                  src={slide.src}
                  alt={slide.alt}
                  loading="eager"
                  decoding="async"
                  fetchPriority={i === 0 ? "high" : "auto"}
                  className="w-full h-full object-cover"
                />
              </motion.div>
            ))}

            <button
              onClick={() => setHeroSlide((heroSlide - 1 + heroImages.length) % heroImages.length)}
              aria-label="Previous slide"
              className="absolute left-4 top-1/2 -translate-y-1/2 z-20 bg-black/30 hover:bg-black/50 text-white rounded-full p-2 backdrop-blur-sm transition-all duration-200"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              onClick={() => setHeroSlide((heroSlide + 1) % heroImages.length)}
              aria-label="Next slide"
              className="absolute right-4 top-1/2 -translate-y-1/2 z-20 bg-black/30 hover:bg-black/50 text-white rounded-full p-2 backdrop-blur-sm transition-all duration-200"
            >
              <ChevronRight className="h-6 w-6" />
            </button>

            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-20 flex gap-2">
              {heroImages.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setHeroSlide(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    i === heroSlide ? "w-6 bg-white" : "w-2 bg-white/50"
                  }`}
                />
              ))}
            </div>
          </div>
        }
      />

      <main className="flex-grow flex flex-col">
        <CabPackagesHomeSection />
        <ExperiencesSection />
        <LocalAirportCabsSection showAutomatedCalculator={false} />
        <div className="pt-2 md:pt-16">
          <CabFareSection showAutomatedCalculator={false} useLiveCalculator={true} initialVisibleCount={6} />
        </div>
      </main>

      <OffersSection />

      {blogs.length > 0 && (
        <section className="container mx-auto px-4 py-16">
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} transition={{ duration: 0.5 }} viewport={{ once: true }}>
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-3xl font-bold text-foreground">From Our Blog</h2>
              <Link to="/blog" className="flex items-center gap-1 text-sm font-medium text-primary-text hover:underline">
                Read more <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {blogs.map((post, index) => (
                <Link key={post.id} to={`/blog/${post.slug}`}>
                  <motion.article
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: index * 0.1 }}
                    viewport={{ once: true }}
                    className="glass-effect rounded-2xl overflow-hidden hover-lift cursor-pointer group h-full"
                  >
                    <div className="relative h-48 overflow-hidden bg-muted">
                      {post.image ? (
                        <img src={post.image} alt={post.title} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110" loading="lazy" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <BookOpen className="h-10 w-10 text-muted-foreground/40" />
                        </div>
                      )}
                      <div className="absolute top-4 left-4">
                        <span className="bg-primary text-primary-foreground px-3 py-1 rounded-full text-xs font-semibold">{post.category}</span>
                      </div>
                    </div>
                    <div className="p-5">
                      <h3 className="text-lg font-bold text-foreground mb-2 group-hover:text-primary-text transition-colors line-clamp-2">{post.title}</h3>
                      <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{post.excerpt}</p>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><User className="h-3.5 w-3.5" />{post.author}</span>
                        <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{post.date}</span>
                      </div>
                    </div>
                  </motion.article>
                </Link>
              ))}
            </div>
          </motion.div>
        </section>
      )}

      <CustomerTestimonials variant="outstation-cabs" />
      <HomeFAQ variant="outstation-cabs" />

      <section className="container mx-auto px-4 py-24">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} viewport={{ once: true }}>
          <JourneyCTA />
        </motion.div>
      </section>

      <Footer />
    </div>
  );
}
