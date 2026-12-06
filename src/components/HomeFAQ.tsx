import { motion } from "framer-motion";
import { useState } from "react";
import { Plus, Minus } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { FLEET_SIZE, MIN_MODEL_YEAR } from "@/constants/fleet";

const defaultFaqCategories = [
  {
    label: "Booking",
    questions: [
      {
        q: "How do I book a stay or rental on Xplorwing?",
        a: "Simply browse our listings, select your dates and destination, and complete the booking through our secure checkout. You'll receive an instant confirmation with all the details you need.",
      },
      {
        q: "Can I modify or cancel my booking?",
        a: "Yes, you can modify or cancel your booking from your account dashboard. Cancellation policies vary by listing — free cancellation is available on most stays up to 48 hours before check-in.",
      },
      {
        q: "Is it safe to pay online on Xplorwing?",
        a: "Absolutely. All transactions are processed through secure, encrypted payment gateways. We support UPI, credit/debit cards, net banking, and popular wallets.",
      },
    ],
  },
  {
    label: "Stays & Experiences",
    questions: [
      {
        q: "What types of stays are available?",
        a: "We offer homestays, boutique hotels, heritage havelis, treehouses, cottages, and luxury resorts across India. Each property is verified for quality and authenticity.",
      },
      {
        q: "How are experiences curated on Xplorwing?",
        a: "Every experience is handpicked and hosted by verified local experts. From sunrise treks to cultural workshops, each activity is reviewed for safety, quality, and authenticity.",
      },
      {
        q: "Can I book an experience without booking a stay?",
        a: "Yes! Stays and experiences are completely independent. You can book just an experience, just a stay, or combine both for a complete trip.",
      },
    ],
  },
  {
    label: "Vehicles",
    questions: [
      {
        q: "What documents do I need to rent a bike or car?",
        a: "You'll need a valid driving license, a government-issued ID proof, and a refundable security deposit. For bikes above 50cc, a motorcycle-specific license is required.",
      },
      {
        q: "Are the vehicles insured?",
        a: "Yes, all vehicles listed on Xplorwing come with basic insurance coverage. We recommend checking the specific listing for details on coverage limits and excess charges.",
      },
    ],
  },
  {
    label: "Hosting",
    questions: [
      {
        q: "How can I list my property or vehicle on Xplorwing?",
        a: "Sign up as a host from the 'Become a Host' page, fill in your listing details, upload photos, set your pricing, and submit for review. Most listings go live within 24 hours.",
      },
      {
        q: "How do hosts get paid?",
        a: "Hosts receive payouts directly to their bank account within 24–48 hours after a guest's check-in. You can track all earnings from your host dashboard.",
      },
    ],
  },
];

const outstationCabFaqCategories = [
  {
    label: "Booking",
    questions: [
      {
        q: "How do I book an outstation cab on Xplorwing?",
        a: "Choose your state, select the route card, and click Book Now. You will be redirected to WhatsApp with the route and fare pre-filled for quick confirmation.",
      },
      {
        q: "Are fares one-way or round trip?",
        a: "The fares shown on the Outstation Cabs page are for round trips, as indicated on each fare card.",
      },
      {
        q: "Can I schedule a pickup for a future date and time?",
        a: "Yes. During booking confirmation, share your preferred pickup date, time, and address, and our team will schedule your cab accordingly.",
      },
    ],
  },
  {
    label: "Pricing",
    questions: [
      {
        q: "Will I see discounted fare if available?",
        a: "Yes. When a discounted fare is available in our fare sheet, the original amount is shown struck through and the discounted price is displayed as the final payable fare.",
      },
      {
        q: "What is included in the displayed fare?",
        a: "Displayed fare covers the base route price. Any additional tolls, parking, permit charges, or extra waiting (if applicable) are confirmed at booking time.",
      },
      {
        q: "Do fares change based on season or demand?",
        a: "Yes, fares can be revised periodically. The latest rates shown on the Outstation Cabs page reflect the current pricing configured for each route.",
      },
    ],
  },
  {
    label: "Trip Support",
    questions: [
      {
        q: "Can I change my destination after booking?",
        a: "Yes, route changes are possible subject to availability. Fare difference, if any, will be communicated before confirming the update.",
      },
      {
        q: "What if I need to cancel my outstation trip?",
        a: "Cancellation requests are supported. Applicable cancellation charges depend on notice period and route logistics and are shared before final cancellation.",
      },
      {
        q: "How do I contact support during the trip?",
        a: "You can reach our support team directly on the same WhatsApp booking thread for real-time assistance during your journey.",
      },
    ],
  },
];

const experiencesFaqCategories = [
  {
    label: "Experiences & Trips",
    questions: [
      {
        q: "What is the difference between Group Trips and Custom Trips?",
        a: "Group Trips follow fixed departure dates in comfortable AC Tempo Travellers or Urbania vans with a dedicated trip organizer. Custom Trips let your private group choose your preferred travel date and vehicle (Sedan, MUV, or SUV).",
      },
      {
        q: "Are meals, entry tickets, and transport included?",
        a: "Each experience clearly lists what is included — such as AC transport, trip organizer, breakfast or meals, and monument entry fees — right on the package page before checkout.",
      },
      {
        q: "Where do pickups start from?",
        a: "Currently, our curated day tours and weekend experiences start from Bangalore with convenient city pickup points shown during booking.",
      },
    ],
  },
  {
    label: "Pricing & Group Savings",
    questions: [
      {
        q: "How do Group Savings and coupon codes work?",
        a: "Booking for larger groups automatically unlocks tiered group discounts, and you can also apply active promo codes or redeem eligible Wing Credits at checkout with zero hidden charges.",
      },
      {
        q: "Can I pay 50% now and the rest later?",
        a: "Eligible experiences support 50% partial payment at the time of booking, with the remaining balance payable before departure.",
      },
    ],
  },
  {
    label: "Wing Pass & Safety",
    questions: [
      {
        q: "What is KYC check-in with Wing Pass?",
        a: "Wing Pass verifies traveller details via quick KYC so boarding and check-in with your trip organizer are fast, safe, and paperless.",
      },
      {
        q: "Can I add multiple travellers in one booking?",
        a: "Yes! You can enter details for all travellers during Step 1 of checkout, and saved co-travellers are mapped to your profile for 1-tap selection on future trips.",
      },
    ],
  },
];

const startupCommunityFaqCategories = [
  {
    label: "Startup Discounts",
    questions: [
      {
        q: "How are Startup Community discounts different from regular offers?",
        a: "Startup Community members unlock higher exclusive coupon savings on team offsites, airport transfers, hourly rentals, and outstation cabs compared to standard public rates.",
      },
      {
        q: "How do I apply a Startup Community coupon?",
        a: "Copy any eligible coupon code from the Offers section above and apply it at checkout on Experiences or Cabs, or mention it directly on WhatsApp.",
      },
    ],
  },
  {
    label: "Team Offsites",
    questions: [
      {
        q: "Can we book custom group departures for our startup team?",
        a: "Yes. Whether it is a 6-person founder retreat or a 40-member company offsite, our team curates stays, transport, and activities end-to-end.",
      },
      {
        q: "Do you provide GST invoices for company reimbursements?",
        a: "Yes, every booking includes transparent fare breakdowns and GST-compliant invoicing for smooth startup finance and reimbursement workflows.",
      },
    ],
  },
];

// Premium Cabs page (/premium-cabs): airport, local and outstation in one place.
// Answers only restate rules already shown in the booking flow, the rate card
// and the cancellation policy on the payment page. Keep them in sync with those.
const premiumCabFaqCategories = [
  {
    label: "Booking",
    questions: [
      {
        q: "How do I book a premium cab on Xplorwing?",
        a: "Choose the service on this page: airport transfer, a 4-hour or 8-hour local rental, or an outstation route. Pick your vehicle (Sedan, MUV or SUV), enter your pickup and drop details, and confirm. You can complete the booking online or send the details to our team on WhatsApp.",
      },
      {
        q: "How far in advance should I book?",
        a: "Book as early as you can, especially for early-morning flights, weekends and holidays. A minimum advance-notice window applies, and the pickup time slots available to you are shown while you book.",
      },
      {
        q: "Can I schedule a cab for a future date and time?",
        a: "Yes. Choose your pickup date and time while booking, or share them with our team on WhatsApp, and the cab is scheduled for you.",
      },
      {
        q: "Which cities do your cabs operate in?",
        a: "Xplorwing cabs currently run in Bangalore and Hyderabad. Use the city selector at the top of the page to see airport transfers, local rentals and outstation fares for your city.",
      },
    ],
  },
  {
    label: "Airport & Local",
    questions: [
      {
        q: "What does the airport transfer fare include?",
        a: "The fare covers a set included distance. Anything beyond it is charged at a per-km rate for your vehicle type, and airport pickups also carry an airport parking charge. The full breakdown of base fare, extra distance and parking is shown before you confirm, so there are no surprises.",
      },
      {
        q: "Do you track my flight for airport pickups?",
        a: "Yes. We monitor flights in real time so your chauffeur can time the pickup around your actual arrival and you are not left waiting.",
      },
      {
        q: "What is the difference between the 4-hour and 8-hour local rental?",
        a: "The 4-hour package includes up to 40 km and suits a few meetings, shopping or errands. The 8-hour package includes up to 80 km and suits a full day around the city. Pick the one that matches your plan.",
      },
      {
        q: "Can I make multiple stops during a local rental?",
        a: "Yes. Local rentals are booked by the hour, so you can plan multiple stops within the hours and distance included in your package.",
      },
      {
        q: "Which vehicle should I choose: Sedan, MUV or SUV?",
        a: "Sedans seat 4 and suit solo travellers, couples and small families. MUVs seat 6 and suit larger families. SUVs seat 7 and are the most spacious option for groups and longer trips. Our fleet includes models such as the Swift Dzire, Maruti Ertiga and Toyota Innova Hycross.",
      },
    ],
  },
  {
    label: "Outstation",
    questions: [
      {
        q: "Are outstation fares one-way or round trip?",
        a: "Route cards show round-trip fares by default. Where a one-way fare is available for a route, you can switch the trip type on the card to see it.",
      },
      {
        q: "Are tolls included in the outstation fare?",
        a: "No. Tolls are not included and are paid at the plaza. The rate card on this page shows an estimated toll range by route. Parking and permit charges, where applicable, are confirmed at booking time.",
      },
      {
        q: "What is the buffer kilometre allowance?",
        a: "A buffer of 25 to 100 km, depending on the route, is already added to the fare to cover detours and city drops. Beyond the buffer, the per-km rate for your vehicle type applies, billed transparently with no penalty charges.",
      },
      {
        q: "Which outstation destinations can I book?",
        a: "From Bangalore, fares are listed for routes across Karnataka, Telangana / Andhra, Tamil Nadu, Kerala and Goa / Maharashtra. Hyderabad has its own route list. Switch city using the selector at the top, then pick a destination tab in the outstation section.",
      },
    ],
  },
  {
    label: "Fleet & Chauffeurs",
    questions: [
      {
        q: "How big is the fleet and how new are the cars?",
        a: `We have ${FLEET_SIZE} cars, and every car is a ${MIN_MODEL_YEAR} or newer model, so you ride in a clean, comfortable and reliable vehicle.`,
      },
      {
        q: "Are your chauffeurs verified?",
        a: "Yes. Our chauffeurs are background-checked, uniformed and trained for safe highway and city driving.",
      },
      {
        q: "Are the cars air-conditioned and clean?",
        a: "Yes. All vehicles are air-conditioned and are sanitized and inspected before every trip.",
      },
      {
        q: "Will I know my driver and car before pickup?",
        a: "Yes. Driver details and cab information are shared with you before your pickup.",
      },
    ],
  },
  {
    label: "Cancellation & Support",
    questions: [
      {
        q: "What is the cancellation policy for airport and local cabs?",
        a: "Cancellation is free up to 24 hours before the scheduled pickup. Within 24 hours of pickup, a 25% cancellation charge applies and 75% is refunded to your original payment method. No-shows, or cancellations after the driver has been dispatched, are not eligible for a refund.",
      },
      {
        q: "What is the cancellation policy for outstation cabs?",
        a: "Cancellation is free up to 24 hours before the scheduled pickup. Within 24 hours of pickup, the advance booking fee is non-refundable. No-shows, or cancellations after the driver has been dispatched, are not eligible for a refund.",
      },
      {
        q: "Can I change my pickup time or destination after booking?",
        a: "Changes are possible subject to availability. Message our team on WhatsApp with your booking details, and any fare difference is shared with you before the change is confirmed.",
      },
      {
        q: "How do I get help during my trip?",
        a: "Our support team is available 24/7. You can reach them on WhatsApp for help at any point during your journey.",
      },
    ],
  },
];

interface HomeFAQProps {
  variant?: "default" | "outstation-cabs" | "premium-cabs" | "experiences" | "startup-community";
  /** Emit FAQPage JSON-LD for every question in this variant (not only the open tab). */
  withSchema?: boolean;
}

const HomeFAQ = ({ variant = "default", withSchema = false }: HomeFAQProps) => {
  const [activeCategory, setActiveCategory] = useState(0);
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const faqCategories =
    variant === "outstation-cabs"
      ? outstationCabFaqCategories
      : variant === "premium-cabs"
        ? premiumCabFaqCategories
        : variant === "experiences"
          ? experiencesFaqCategories
          : variant === "startup-community"
            ? startupCommunityFaqCategories
            : defaultFaqCategories;

  const questions = faqCategories[activeCategory].questions;

  const faqSchema = withSchema
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqCategories.flatMap((cat) =>
          cat.questions.map((item) => ({
            "@type": "Question",
            name: item.q,
            acceptedAnswer: { "@type": "Answer", text: item.a },
          })),
        ),
      }
    : null;

  return (
    <section className="container mx-auto px-4 py-16">
      {faqSchema && (
        <Helmet>
          <script type="application/ld+json">{JSON.stringify(faqSchema)}</script>
        </Helmet>
      )}
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
        viewport={{ once: true }}
      >
        {/* Header */}
        <div className="text-center mb-10">
          <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-3">
            Frequently Asked Questions
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            Everything you need to know before your next adventure
          </p>
        </div>

        <div className="max-w-3xl mx-auto">
          {/* Category Pills */}
          <div className="flex flex-wrap gap-2 justify-center mb-8">
            {faqCategories.map((cat, i) => (
              <button
                key={cat.label}
                onClick={() => {
                  setActiveCategory(i);
                  setOpenIndex(0);
                }}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 ${
                  activeCategory === i
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Accordion */}
          <div className="divide-y divide-border border-t border-b border-border">
            {questions.map((item, i) => {
              const isOpen = openIndex === i;
              return (
                <div key={`${activeCategory}-${i}`}>
                  <button
                    onClick={() => setOpenIndex(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between py-5 px-1 text-left group"
                  >
                    <span className="text-base font-medium text-foreground pr-4 group-hover:text-primary-text transition-colors">
                      {item.q}
                    </span>
                    <div
                      className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-200 ${
                        isOpen
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {isOpen ? (
                        <Minus className="h-4 w-4" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                    </div>
                  </button>
                  <motion.div
                    initial={false}
                    animate={{
                      height: isOpen ? "auto" : 0,
                      opacity: isOpen ? 1 : 0,
                    }}
                    transition={{ duration: 0.25, ease: "easeInOut" }}
                    className="overflow-hidden"
                  >
                    <p className="text-sm text-muted-foreground leading-relaxed pb-5 px-1 pr-12">
                      {item.a}
                    </p>
                  </motion.div>
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>
    </section>
  );
};

export default HomeFAQ;
