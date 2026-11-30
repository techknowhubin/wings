import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Car, Compass, CheckCircle2, FileText, Loader2, PlusCircle, Building2, Link2, Copy, Share2, Trash2, Download, Users, RefreshCw } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { formatOrderNumber } from "@/lib/orderNumber";
import { generateInvoicePDF } from "@/lib/invoice";

interface AdminManualBookingsProps {
  mode?: "admin" | "hub";
  defaultTab?: "cab" | "experience";
  lockedTab?: boolean;
}

export default function AdminManualBookings({
  mode = "admin",
  defaultTab = "cab",
  lockedTab = false,
}: AdminManualBookingsProps) {
  const { user } = useAuth();
  const { uuid } = useParams<{ uuid?: string }>();
  const [activeTab, setActiveTab] = useState<"cab" | "experience">(defaultTab);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);
  const [hubsList, setHubsList] = useState<{ id: string; uuid: string; hub_name: string }[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>("main"); // "main" = Head Office, or hub id
  const [currentHub, setCurrentHub] = useState<{ id: string; uuid: string; hub_name: string } | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    orderNo: string;
    bookingData: any;
  } | null>(null);
  const [paymentLinkAmount, setPaymentLinkAmount] = useState("");
  const [generatingLink, setGeneratingLink] = useState(false);
  const [paymentLinkData, setPaymentLinkData] = useState<{
    id: string;
    short_url: string;
    amount: number;
  } | null>(null);

  // ── Manual Cab Booking State ────────────────────────────────────────────────
  const [cabServiceType, setCabServiceType] = useState<"airport_cab" | "cab" | "outstation_cab">("airport_cab");
  const [cabVehicle, setCabVehicle] = useState<"Sedan" | "MUV" | "SUV">("Sedan");
  const [pickupLocation, setPickupLocation] = useState("");
  const [dropLocation, setDropLocation] = useState("");
  const [cabDate, setCabDate] = useState(new Date().toISOString().split("T")[0]);
  const [cabTime, setCabTime] = useState("09:00");
  const [cabDistance, setCabDistance] = useState("35");
  const [cabFare, setCabFare] = useState("");
  const [cabPaymentStatus, setCabPaymentStatus] = useState<"completed" | "pending">("pending");
  const [cabBookingStatus, setCabBookingStatus] = useState<"confirmed" | "pending">("pending");
  const [cabCustomerName, setCabCustomerName] = useState("");
  const [cabCustomerPhone, setCabCustomerPhone] = useState("");
  const [cabCustomerEmail, setCabCustomerEmail] = useState("");
  const [cabCustomerState, setCabCustomerState] = useState("");
  const [cabCustomerGstin, setCabCustomerGstin] = useState("");
  const [cabNotes, setCabNotes] = useState("");
  const [submittingCab, setSubmittingCab] = useState(false);

  // ── Manual Experience Booking State ─────────────────────────────────────────
  const [experiences, setExperiences] = useState<any[]>([]);
  const [selectedExpId, setSelectedExpId] = useState("");
  const [expDate, setExpDate] = useState(new Date().toISOString().split("T")[0]);
  const [expPax, setExpPax] = useState("1");
  const [expAmount, setExpAmount] = useState("");
  const [expPaymentStatus, setExpPaymentStatus] = useState<"completed" | "partial" | "pending">("pending");
  const [expBookingStatus, setExpBookingStatus] = useState<"confirmed" | "pending">("pending");
  const [expName, setExpName] = useState("");
  const [expPhone, setExpPhone] = useState("");
  const [expEmail, setExpEmail] = useState("");
  const [expNote, setExpNote] = useState("");
  const [expTravellers, setExpTravellers] = useState<
    { name: string; age: string; gender: string; mobile: string; email: string }[]
  >([{ name: "", age: "", gender: "", mobile: "", email: "" }]);
  const [submittingExp, setSubmittingExp] = useState(false);

  useEffect(() => {
    supabase
      .from("tour_packages")
      .select("id, name, destination, adult_price, status")
      .in("status", ["published", "draft"])
      .order("name")
      .then(({ data }) => {
        if (data) setExperiences(data);
      });

    if (mode === "hub" && uuid) {
      supabase
        .from("hubs")
        .select("id, uuid, hub_name")
        .eq("uuid", uuid)
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            setCurrentHub(data as any);
            setSelectedBranch((data as any).id);
          }
        });
    } else {
      supabase
        .from("hubs")
        .select("id, uuid, hub_name")
        .order("hub_name")
        .then(({ data }) => {
          if (data) setHubsList(data as any[]);
        });
    }
  }, [mode, uuid]);

  const resolvedHub =
    mode === "hub"
      ? currentHub
      : selectedBranch === "main"
        ? null
        : hubsList.find((h) => h.id === selectedBranch) || null;
  const resolvedChannel = resolvedHub ? "hub" : "marketplace";
  const resolvedBranchLabel = resolvedHub ? resolvedHub.hub_name : "Head Office";

  const handleSelectExperience = (pkgId: string) => {
    setSelectedExpId(pkgId);
    const found = experiences.find((e) => e.id === pkgId);
    if (found) {
      const pax = Math.max(1, Number(expPax) || 1);
      setExpAmount(String(Math.round(Number(found.adult_price || 0) * pax)));
    }
  };

  const handleCreateCabBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      toast.error("Admin session not found.");
      return;
    }
    if (!pickupLocation.trim() || !cabCustomerName.trim() || !cabCustomerPhone.trim() || !cabFare) {
      toast.error("Please fill pickup location, customer name, phone, and fare amount.");
      return;
    }

    setSubmittingCab(true);
    setCreatedResult(null);
    try {
      const fare = Number(cabFare) || 0;
      const dbListingType =
        cabServiceType === "outstation_cab"
          ? "outstation"
          : cabServiceType === "airport_cab"
            ? "cab"
            : "cab";
      const bookingSource =
        cabServiceType === "outstation_cab"
          ? "outstation_cab"
          : cabServiceType === "airport_cab"
            ? "airport_cab"
            : "local_cab";

      const notesPayload = JSON.stringify({
        manualBooking: true,
        branch: resolvedBranchLabel,
        hubId: resolvedHub?.id || null,
        adminNote: cabNotes.trim() || undefined,
        primaryGuest: {
          name: cabCustomerName.trim(),
          phone: cabCustomerPhone.trim(),
          email: cabCustomerEmail.trim() || undefined,
          state: cabCustomerState.trim() || undefined,
          gstin: cabCustomerGstin.trim().toUpperCase() || undefined,
        },
      });

      const { data: bookingRow, error: bookingErr } = await supabase
        .from("bookings")
        .insert({
          user_id: user.id,
          host_id: resolvedHub?.id || user.id,
          listing_id: user.id,
          listing_type: dbListingType,
          start_date: cabDate,
          end_date: cabDate,
          guests_count: 1,
          total_price: fare,
          base_amount: fare,
          currency: "INR",
          status: cabBookingStatus,
          payment_status: cabPaymentStatus,
          booking_channel: resolvedChannel,
          notes: notesPayload,
        } as any)
        .select("*")
        .single();

      if (bookingErr) throw bookingErr;

      const { error: cabErr } = await supabase.from("cab_bookings" as any).insert({
        booking_id: bookingRow.id,
        user_id: user.id,
        pickup_location: pickupLocation.trim(),
        drop_location: dropLocation.trim() || pickupLocation.trim(),
        travel_date: cabDate,
        pickup_time: cabTime,
        cab_type: cabVehicle,
        fare_amount: fare,
        booking_source: bookingSource,
        distance_km: Number(cabDistance) || 0,
        special_instructions: cabNotes.trim() || `Manual booking (${resolvedBranchLabel})`,
        state: cabServiceType === "outstation_cab" ? "Outstation" : "Local",
        ...(resolvedHub?.uuid ? { assigned_hub_uuid: resolvedHub.uuid } : {}),
      });

      if (cabErr) throw cabErr;

      const orderNo = formatOrderNumber({
        id: bookingRow.id,
        listing_type: cabServiceType,
        booking_channel: resolvedChannel,
      });

      setPaymentLinkData(null);
      setPaymentLinkAmount(String(fare));
      setCreatedResult({
        orderNo,
        bookingData: {
          ...bookingRow,
          listing_type: cabServiceType,
          service_title: `${cabVehicle} — ${
            cabServiceType === "outstation_cab"
              ? "Outstation Cab"
              : cabServiceType === "airport_cab"
                ? "Airport Transfer"
                : "Local Rental"
          }`,
          customer_name: cabCustomerName.trim(),
          customer_phone: cabCustomerPhone.trim(),
          customer_email: cabCustomerEmail.trim(),
          customer_state: cabCustomerState.trim(),
          customer_gst_number: cabCustomerGstin.trim().toUpperCase(),
        },
      });

      toast.success(`Manual cab booking created (${orderNo})`);
      setPickupLocation("");
      setDropLocation("");
      setCabFare("");
      setCabCustomerName("");
      setCabCustomerPhone("");
      setCabCustomerEmail("");
      setCabNotes("");
    } catch (err: any) {
      console.error("Manual cab booking error:", err);
      toast.error(err.message || "Failed to create manual cab booking.");
    } finally {
      setSubmittingCab(false);
    }
  };

  const syncTravellersCount = (count: number) => {
    const target = Math.max(1, count);
    setExpTravellers((prev) => {
      if (prev.length === target) return prev;
      if (prev.length < target) {
        return [
          ...prev,
          ...Array.from({ length: target - prev.length }, () => ({
            name: "",
            age: "",
            gender: "",
            mobile: "",
            email: "",
          })),
        ];
      }
      return prev.slice(0, target);
    });
  };

  const handleGeneratePaymentLink = async () => {
    if (!createdResult) return;
    const amt = Number(paymentLinkAmount || createdResult.bookingData?.final_amount || createdResult.bookingData?.total_price || 0);
    if (!amt || amt <= 0) {
      toast.error("Please enter a valid payment amount greater than ₹0.");
      return;
    }
    setGeneratingLink(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-razorpay-payment-link", {
        body: {
          amount: amt,
          orderNo: createdResult.orderNo,
          bookingId: createdResult.bookingData?.id,
          bookingType: createdResult.bookingData?.listing_type || "booking",
          description: `${createdResult.bookingData?.service_title || "Xplorwing Booking"} (${createdResult.orderNo})`,
          customerName: createdResult.bookingData?.customer_name || "Guest",
          customerPhone: createdResult.bookingData?.customer_phone || "",
          customerEmail: createdResult.bookingData?.customer_email || "",
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setPaymentLinkData({
        id: (data as any).id,
        short_url: (data as any).short_url,
        amount: amt,
      });
      toast.success("Razorpay payment link & QR generated!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to create Razorpay payment link.");
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleCreateExperienceBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      toast.error("Admin session not found.");
      return;
    }
    const primary = expTravellers[0] || { name: expName, mobile: expPhone, email: expEmail, age: "", gender: "" };
    const primaryName = (primary.name || expName).trim();
    if (!selectedExpId || !expDate || !primaryName || !expAmount) {
      toast.error("Please select an experience, date, primary traveller name, and amount.");
      return;
    }

    setSubmittingExp(true);
    setCreatedResult(null);
    setPaymentLinkData(null);
    try {
      const refId = `XW-${Date.now().toString().slice(-6)}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
      const amount = Number(expAmount) || 0;
      const pax = Math.max(1, expTravellers.length || Number(expPax) || 1);

      const { data: pkgBooking, error: pkgErr } = await supabase
        .from("package_bookings" as any)
        .insert({
          booking_ref: refId,
          package_id: selectedExpId,
          user_id: user.id,
          hub_id: resolvedHub?.id || null,
          total_amount: amount,
          payment_status: expPaymentStatus,
          booking_status: expBookingStatus,
          travel_date: expDate,
          pax_count: pax,
          admin_override: true,
          override_note: expNote.trim() || `Manual booking (${resolvedBranchLabel})`,
        })
        .select("*")
        .single();

      if (pkgErr) throw pkgErr;

      const travellerRows = expTravellers
        .filter((t, idx) => idx === 0 || t.name.trim())
        .map((t, idx) => ({
          booking_id: (pkgBooking as any).id,
          name: (idx === 0 ? primaryName : t.name).trim(),
          age: t.age ? Number(t.age) : null,
          gender: t.gender || null,
          mobile: t.mobile.trim() || (idx === 0 ? expPhone.trim() || null : null),
          email: t.email.trim() || (idx === 0 ? expEmail.trim() || null : null),
        }));

      await supabase.from("package_travellers" as any).insert(travellerRows);

      const foundExp = experiences.find((ex) => ex.id === selectedExpId);
      const orderNo = formatOrderNumber({
        booking_ref: refId,
        is_package_booking: true,
        booking_channel: resolvedChannel,
      });

      setPaymentLinkAmount(String(amount));
      setCreatedResult({
        orderNo,
        bookingData: {
          ...(pkgBooking as any),
          is_package_booking: true,
          listing_type: "package",
          service_title: foundExp?.name || "Curated Experience",
          customer_name: primaryName,
          customer_phone: primary.mobile.trim() || expPhone.trim(),
          customer_email: primary.email.trim() || expEmail.trim(),
          base_amount: amount,
          final_amount: amount,
          travellers: travellerRows,
        },
      });

      toast.success(`Manual experience booking created (${orderNo})`);
      setExpName("");
      setExpPhone("");
      setExpEmail("");
      setExpNote("");
      setExpPax("1");
      setExpTravellers([{ name: "", age: "", gender: "", mobile: "", email: "" }]);
    } catch (err: any) {
      console.error("Manual experience booking error:", err);
      toast.error(err.message || "Failed to create manual experience booking.");
    } finally {
      setSubmittingExp(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {lockedTab
              ? activeTab === "experience"
                ? "Manual Experience Bookings"
                : "Manual Cab Bookings"
              : "Manual Bookings"}
          </h1>
          <p className="text-muted-foreground mt-1">
            {lockedTab
              ? activeTab === "experience"
                ? "Create walk-in, phone, or WhatsApp bookings directly for Curated Experiences."
                : "Create walk-in, phone, or WhatsApp bookings directly for Airport, Local & Outstation Cabs."
              : "Create walk-in, phone, or WhatsApp bookings directly for Cabs and Curated Experiences."}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Building2 className="h-4 w-4 text-primary-text" />
          {mode === "hub" ? (
            <Badge variant="secondary" className="text-xs px-3 py-1.5">
              Branch: {resolvedBranchLabel}
            </Badge>
          ) : (
            <Select value={selectedBranch} onValueChange={setSelectedBranch}>
              <SelectTrigger className="w-[230px]">
                <SelectValue placeholder="Head Office" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="main">Head Office (Default)</SelectItem>
                {hubsList.map((h) => (
                  <SelectItem key={h.id} value={h.id}>
                    Hub: {h.hub_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {createdResult && (
        <Card className="rounded-2xl border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-foreground flex items-center gap-2 flex-wrap">
                    {createdResult.bookingData?.payment_status === "completed" ? "Booking Confirmed & Paid" : "Manual Booking Created (Pending Payment)"}
                    <Badge variant="secondary" className="font-mono text-xs">
                      {createdResult.orderNo}
                    </Badge>
                    <Badge variant="outline" className="capitalize text-[10px]">
                      Payment: {createdResult.bookingData?.payment_status || "pending"}
                    </Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Saved to database. Download GST invoice or send a Razorpay Payment Link &amp; QR code.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 rounded-xl shrink-0"
                onClick={() => generateInvoicePDF(createdResult.bookingData)}
              >
                <FileText className="h-4 w-4" />
                Download GST Invoice
              </Button>
            </div>

            {/* Razorpay Payment Link + QR Generator */}
            <div className="rounded-xl border border-border/70 bg-background/80 p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="space-y-1 flex-1 max-w-[200px]">
                  <Label className="text-xs">Payment Link Amount (₹)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={paymentLinkAmount}
                    onChange={(e) => setPaymentLinkAmount(e.target.value)}
                    placeholder="Amount in ₹"
                    className="h-9"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={generatingLink}
                  onClick={handleGeneratePaymentLink}
                  className="gap-1.5 rounded-xl"
                >
                  {generatingLink ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                  {paymentLinkData ? "Regenerate Payment Link & QR" : "Generate Razorpay Payment Link & QR"}
                </Button>
              </div>

              {paymentLinkData && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 pt-2 border-t border-border/60">
                  <div className="p-2 bg-white rounded-xl border border-border shrink-0">
                    <QRCodeCanvas
                      id="manual-booking-rzp-qr"
                      value={paymentLinkData.short_url}
                      size={128}
                      level="M"
                    />
                  </div>
                  <div className="flex-1 space-y-2 min-w-0">
                    <p className="text-xs font-semibold text-foreground">
                      Razorpay Link for ₹{paymentLinkData.amount.toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs font-mono text-primary-text break-all">
                      {paymentLinkData.short_url}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1.5"
                        onClick={() => {
                          navigator.clipboard.writeText(paymentLinkData.short_url);
                          toast.success("Payment link copied!");
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy Link
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs gap-1.5 bg-[#25D366] hover:bg-[#128C7E] text-white"
                        onClick={() => {
                          const msg = `Hi ${createdResult.bookingData?.customer_name || "Guest"},\nHere is your Xplorwing payment link for Order ${createdResult.orderNo} (₹${paymentLinkData.amount.toLocaleString("en-IN")}):\n${paymentLinkData.short_url}`;
                          const phone = String(createdResult.bookingData?.customer_phone || "").replace(/[^0-9]/g, "");
                          const waUrl = phone.length >= 10
                            ? `https://wa.me/${phone.length === 10 ? "91" + phone : phone}?text=${encodeURIComponent(msg)}`
                            : `https://wa.me/?text=${encodeURIComponent(msg)}`;
                          window.open(waUrl, "_blank", "noreferrer");
                        }}
                      >
                        <Share2 className="h-3.5 w-3.5" /> Send via WhatsApp
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1.5"
                        onClick={() => {
                          const canvas = document.getElementById("manual-booking-rzp-qr") as HTMLCanvasElement | null;
                          if (!canvas) return;
                          const link = document.createElement("a");
                          link.download = `QR_${createdResult.orderNo}.png`;
                          link.href = canvas.toDataURL("image/png");
                          link.click();
                        }}
                      >
                        <Download className="h-3.5 w-3.5" /> Download QR
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-8 text-xs gap-1.5"
                        onClick={async () => {
                          const { data, error } = await supabase.functions.invoke("create-razorpay-payment-link", {
                            body: {
                              action: "check_status",
                              paymentLinkId: paymentLinkData.id,
                              bookingId: createdResult.bookingData?.id,
                              isPackageBooking: Boolean(createdResult.bookingData?.is_package_booking),
                            },
                          });
                          if (error) {
                            toast.error(error.message || "Failed to check status");
                            return;
                          }
                          if ((data as any)?.paid) {
                            toast.success("Payment received! Booking marked as completed.");
                            setCreatedResult((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    bookingData: {
                                      ...prev.bookingData,
                                      payment_status: "completed",
                                      booking_status: "confirmed",
                                      status: "confirmed",
                                    },
                                  }
                                : null
                            );
                          } else {
                            toast.info(`Current Razorpay status: ${(data as any)?.status || "pending"}`);
                          }
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Check Payment Status
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "cab" | "experience")}>
        {!lockedTab && (
          <TabsList className="grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="cab" className="gap-2">
              <Car className="h-4 w-4" />
              Cab Booking
            </TabsTrigger>
            <TabsTrigger value="experience" className="gap-2">
              <Compass className="h-4 w-4" />
              Experience Booking
            </TabsTrigger>
          </TabsList>
        )}

        {/* ── Manual Cab Booking Form ── */}
        <TabsContent value="cab" className="mt-4">
          <Card className="rounded-2xl border-border/50 shadow-sm">
            <CardHeader>
              <CardTitle>New Manual Cab Booking</CardTitle>
              <CardDescription>
                Supports Airport Transfers, Local Hourly Rentals, and Outstation Cabs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateCabBooking} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Cab Service Type</Label>
                    <Select value={cabServiceType} onValueChange={(v: any) => setCabServiceType(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="airport_cab">Airport Transfer</SelectItem>
                        <SelectItem value="cab">Local Rental (4hr / 8hr)</SelectItem>
                        <SelectItem value="outstation_cab">Outstation Cab</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Vehicle Category</Label>
                    <Select value={cabVehicle} onValueChange={(v: any) => setCabVehicle(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Sedan">Sedan</SelectItem>
                        <SelectItem value="MUV">MUV</SelectItem>
                        <SelectItem value="SUV">SUV</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Distance (km)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={cabDistance}
                      onChange={(e) => setCabDistance(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Pickup Location *</Label>
                    <Input
                      placeholder="e.g. Indiranagar, Bengaluru"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Drop Location</Label>
                    <Input
                      placeholder="e.g. Kempegowda International Airport"
                      value={dropLocation}
                      onChange={(e) => setDropLocation(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <Label>Travel Date *</Label>
                    <Input type="date" value={cabDate} onChange={(e) => setCabDate(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Pickup Time</Label>
                    <Input type="time" value={cabTime} onChange={(e) => setCabTime(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Total Fare (₹) *</Label>
                    <Input
                      type="number"
                      min={0}
                      placeholder="1099"
                      value={cabFare}
                      onChange={(e) => setCabFare(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Payment Status</Label>
                    <Select value={cabPaymentStatus} onValueChange={(v: any) => setCabPaymentStatus(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="completed">Completed (Paid)</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-border/50">
                  <div className="space-y-1.5">
                    <Label>Customer Name *</Label>
                    <Input
                      placeholder="Full name"
                      value={cabCustomerName}
                      onChange={(e) => setCabCustomerName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Customer Phone *</Label>
                    <Input
                      placeholder="+91 98765 43210"
                      value={cabCustomerPhone}
                      onChange={(e) => setCabCustomerPhone(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Customer Email</Label>
                    <Input
                      type="email"
                      placeholder="guest@example.com"
                      value={cabCustomerEmail}
                      onChange={(e) => setCabCustomerEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Customer State (Optional)</Label>
                    <Input
                      placeholder="e.g. Karnataka"
                      value={cabCustomerState}
                      onChange={(e) => setCabCustomerState(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Customer GSTIN (Optional)</Label>
                    <Input
                      placeholder="15-char GSTIN"
                      value={cabCustomerGstin}
                      onChange={(e) => setCabCustomerGstin(e.target.value.toUpperCase())}
                      maxLength={15}
                      className="uppercase font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Booking Status</Label>
                    <Select value={cabBookingStatus} onValueChange={(v: any) => setCabBookingStatus(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="confirmed">Confirmed</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Admin / Driver Notes</Label>
                  <Textarea
                    rows={2}
                    placeholder="Pickup instructions, flight number, or walk-in reference..."
                    value={cabNotes}
                    onChange={(e) => setCabNotes(e.target.value)}
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={submittingCab} className="gap-2 rounded-xl px-6">
                    {submittingCab ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
                    Create Cab Booking
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Manual Experience Booking Form ── */}
        <TabsContent value="experience" className="mt-4">
          <Card className="rounded-2xl border-border/50 shadow-sm">
            <CardHeader>
              <CardTitle>New Manual Experience Booking</CardTitle>
              <CardDescription>
                Create a confirmed or pending booking for any curated Experience.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateExperienceBooking} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Select Experience *</Label>
                    <Select value={selectedExpId} onValueChange={handleSelectExperience}>
                      <SelectTrigger><SelectValue placeholder="Choose an experience..." /></SelectTrigger>
                      <SelectContent>
                        {experiences.map((ex) => (
                          <SelectItem key={ex.id} value={ex.id}>
                            {ex.name} ({ex.destination}) — ₹{Number(ex.adult_price || 0).toLocaleString("en-IN")}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Departure / Travel Date *</Label>
                    <Input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Travellers (Pax) *</Label>
                    <Input
                      type="number"
                      min={1}
                      value={expPax}
                      onChange={(e) => {
                        setExpPax(e.target.value);
                        const pax = Math.max(1, Number(e.target.value) || 1);
                        syncTravellersCount(pax);
                        const found = experiences.find((ex) => ex.id === selectedExpId);
                        if (found) {
                          setExpAmount(String(Math.round(Number(found.adult_price || 0) * pax)));
                        }
                      }}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Total Amount (₹) *</Label>
                    <Input
                      type="number"
                      min={0}
                      placeholder="1500"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Payment Status</Label>
                    <Select value={expPaymentStatus} onValueChange={(v: any) => setExpPaymentStatus(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="completed">Completed (Paid)</SelectItem>
                        <SelectItem value="partial">Partial (50%)</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Multiple Travellers Section */}
                <div className="space-y-3 pt-2 border-t border-border/50">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold flex items-center gap-2">
                      <Users className="h-4 w-4 text-primary-text" />
                      Travellers ({expTravellers.length})
                    </Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs gap-1"
                      onClick={() => {
                        const nextCount = expTravellers.length + 1;
                        setExpPax(String(nextCount));
                        syncTravellersCount(nextCount);
                        const found = experiences.find((ex) => ex.id === selectedExpId);
                        if (found) {
                          setExpAmount(String(Math.round(Number(found.adult_price || 0) * nextCount)));
                        }
                      }}
                    >
                      <PlusCircle className="h-3.5 w-3.5" /> Add Traveller
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {expTravellers.map((traveller, idx) => (
                      <div key={idx} className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-foreground">
                            {idx === 0 ? "Primary Traveller *" : `Traveller ${idx + 1}`}
                          </span>
                          {idx > 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-destructive hover:text-destructive"
                              onClick={() => {
                                const updated = expTravellers.filter((_, i) => i !== idx);
                                setExpTravellers(updated);
                                setExpPax(String(updated.length));
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                          <Input
                            placeholder={idx === 0 ? "Full name *" : "Full name"}
                            value={traveller.name}
                            onChange={(e) => {
                              const next = [...expTravellers];
                              next[idx] = { ...next[idx], name: e.target.value };
                              setExpTravellers(next);
                              if (idx === 0) setExpName(e.target.value);
                            }}
                            required={idx === 0}
                            className="sm:col-span-2"
                          />
                          <Input
                            type="number"
                            min={1}
                            placeholder="Age"
                            value={traveller.age}
                            onChange={(e) => {
                              const next = [...expTravellers];
                              next[idx] = { ...next[idx], age: e.target.value };
                              setExpTravellers(next);
                            }}
                          />
                          <Select
                            value={traveller.gender}
                            onValueChange={(v) => {
                              const next = [...expTravellers];
                              next[idx] = { ...next[idx], gender: v };
                              setExpTravellers(next);
                            }}
                          >
                            <SelectTrigger><SelectValue placeholder="Gender" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="male">Male</SelectItem>
                              <SelectItem value="female">Female</SelectItem>
                              <SelectItem value="other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                          <Input
                            placeholder="Mobile"
                            value={traveller.mobile}
                            onChange={(e) => {
                              const next = [...expTravellers];
                              next[idx] = { ...next[idx], mobile: e.target.value };
                              setExpTravellers(next);
                              if (idx === 0) setExpPhone(e.target.value);
                            }}
                          />
                          {idx === 0 && (
                            <Input
                              type="email"
                              placeholder="Primary Email"
                              value={traveller.email}
                              onChange={(e) => {
                                const next = [...expTravellers];
                                next[idx] = { ...next[idx], email: e.target.value };
                                setExpTravellers(next);
                                setExpEmail(e.target.value);
                              }}
                              className="sm:col-span-2"
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Booking Status</Label>
                    <Select value={expBookingStatus} onValueChange={(v: any) => setExpBookingStatus(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="confirmed">Confirmed</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Admin Note</Label>
                    <Input
                      placeholder="Walk-in / WhatsApp / Custom rate note"
                      value={expNote}
                      onChange={(e) => setExpNote(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={submittingExp} className="gap-2 rounded-xl px-6">
                    {submittingExp ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
                    Create Experience Booking
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
