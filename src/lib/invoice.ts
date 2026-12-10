import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import xplorwingLogo from "@/assets/logo.png";
import { formatOrderNumber, formatInvoiceNumber, OrderNumberConfig, InvoiceNumberConfig } from "@/lib/orderNumber";

async function loadLogoPng(src: string): Promise<{ dataUrl: string; aspect: number } | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || 400;
          canvas.height = img.naturalHeight || 120;
          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve(null);
          ctx.drawImage(img, 0, 0);
          resolve({
            dataUrl: canvas.toDataURL("image/png"),
            aspect: canvas.width / Math.max(1, canvas.height),
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    } catch {
      resolve(null);
    }
  });
}

export function isBookingInvoiceEligible(booking: any): boolean {
  if (!booking) return false;
  const payStatus = String(booking.payment_status || "").toLowerCase().trim();
  const bookStatus = String(booking.booking_status || "").toLowerCase().trim();
  const isPaid = ["paid", "completed", "captured", "success"].includes(payStatus);
  const isConfirmed = ["confirmed", "completed"].includes(bookStatus);
  return isPaid && isConfirmed;
}

export async function generateInvoicePDF(booking: any) {
  if (!isBookingInvoiceEligible(booking)) {
    throw new Error("GST invoice is only available after payment is confirmed.");
  }
  const doc = new jsPDF();

  // Fetch company GSTIN, state & invoice template from GLOBAL gst_settings if not already attached
  let companyGstin = booking.company_gst_number || "";
  let companyState = booking.company_state || "Karnataka";
  let defaultSupplyType = booking.default_supply_type || "auto";
  let companyLegalName = booking.company_legal_name || "XPLORWING";
  let invoicePrefix = booking.invoice_prefix || "XW-INV-";
  let companyAddress = booking.company_address || "";
  let sacCode = booking.sac_code || "998552";
  let footerNote =
    booking.invoice_footer_note ||
    "This is a computer-generated GST Tax Invoice.";
  let orderNumberConfig: Partial<OrderNumberConfig> | null = booking.order_number_config || null;
  let invoiceNumberConfig: Partial<InvoiceNumberConfig> | null = booking.invoice_number_config || null;

  if (!companyGstin || !booking.company_state || !booking.company_legal_name || !orderNumberConfig || !invoiceNumberConfig) {
    try {
      const { data: globalGst } = await supabase
        .from("gst_settings" as any)
        .select("*")
        .eq("listing_type", "GLOBAL")
        .maybeSingle();
      if (globalGst) {
        const g: any = globalGst;
        companyGstin = companyGstin || g.company_gst_number || "";
        companyState = booking.company_state || g.company_state || companyState;
        defaultSupplyType = booking.default_supply_type || g.default_supply_type || defaultSupplyType;
        companyLegalName = booking.company_legal_name || g.company_legal_name || companyLegalName;
        invoicePrefix = booking.invoice_prefix || g.invoice_prefix || invoicePrefix;
        companyAddress = booking.company_address || g.company_address || companyAddress;
        sacCode = booking.sac_code || g.sac_code || sacCode;
        footerNote = booking.invoice_footer_note || g.invoice_footer_note || footerNote;
        orderNumberConfig = orderNumberConfig || g.order_number_config || null;
        invoiceNumberConfig = invoiceNumberConfig || g.invoice_number_config || null;
      }
    } catch {
      /* non-fatal */
    }
  }

  // Parse customer details from notes / traveller / metadata
  let customerName = booking.customer_name || booking.traveller?.full_name || "Guest";
  let customerPhone = booking.customer_phone || booking.traveller?.phone || "";
  let customerEmail = booking.customer_email || booking.traveller?.email || "";
  let customerState = booking.customer_state || "";
  let customerGstin = booking.customer_gst_number || "";

  if (booking.notes) {
    try {
      const parsed = typeof booking.notes === "string" ? JSON.parse(booking.notes) : booking.notes;
      if (parsed?.primaryGuest) {
        customerName = parsed.primaryGuest.name || customerName;
        customerPhone = parsed.primaryGuest.phone || customerPhone;
        customerEmail = parsed.primaryGuest.email || customerEmail;
        customerState = parsed.primaryGuest.state || customerState;
        customerGstin = parsed.primaryGuest.gstin || customerGstin;
      }
    } catch {
      /* ignore */
    }
  } else if (Array.isArray(booking.travellers) && booking.travellers[0]) {
    customerName = booking.travellers[0].name || customerName;
    customerPhone = booking.travellers[0].mobile || customerPhone;
    customerEmail = booking.travellers[0].email || customerEmail;
  }

  const bookingRef = booking.booking_ref || booking.id || booking.booking_id || "-";
  const orderNo = formatOrderNumber(booking, orderNumberConfig);
  const effectiveInvoiceCfg: Partial<InvoiceNumberConfig> = {
    ...(invoiceNumberConfig || {}),
    prefix: invoiceNumberConfig?.prefix || invoicePrefix.replace(/-+$/, "") || "XW-INV",
  };
  const invoiceNo = formatInvoiceNumber(booking, effectiveInvoiceCfg);
  const invoiceDate = booking.created_at ? format(new Date(booking.created_at), "dd MMM yyyy") : format(new Date(), "dd MMM yyyy");

  // Header
  doc.setFontSize(20);
  doc.setTextColor(1, 50, 32); // #013220
  doc.text(String(companyLegalName).toUpperCase(), 14, 20);

  doc.setFontSize(9.5);
  doc.setTextColor(90);
  doc.text("TAX INVOICE", 14, 27);
  let headerY = 32;
  if (companyGstin) {
    doc.text(`GSTIN: ${companyGstin}`, 14, headerY);
    headerY += 5;
  }
  doc.text(`Origin State: ${companyState}`, 14, headerY);
  headerY += 5;
  if (companyAddress) {
    const addrLines = doc.splitTextToSize(companyAddress, 105);
    doc.text(addrLines, 14, headerY);
    headerY += addrLines.length * 4.5;
  }

  doc.text(`Invoice No: ${invoiceNo}`, 132, 27);
  doc.text(`Order No: ${orderNo}`, 132, 32);
  doc.text(`Invoice Date: ${invoiceDate}`, 132, 37);
  if (sacCode) doc.text(`SAC Code: ${sacCode}`, 132, 42);
  if (customerState) doc.text(`Place of Supply: ${customerState}`, 132, 47);

  // Bill To
  const billStartY = Math.max(headerY + 6, 54);
  doc.setFontSize(11);
  doc.setTextColor(0);
  doc.text("Bill To:", 14, billStartY);
  doc.setFontSize(10);
  doc.setTextColor(80);
  doc.text(customerName, 14, billStartY + 6);
  let billY = billStartY + 11;
  if (customerPhone) {
    doc.text(`Phone: ${customerPhone}`, 14, billY);
    billY += 5;
  }
  if (customerEmail) {
    doc.text(`Email: ${customerEmail}`, 14, billY);
    billY += 5;
  }
  if (customerGstin) {
    doc.text(`Customer GSTIN: ${customerGstin}`, 14, billY);
    billY += 5;
  }

  // Section 15 CGST Act Amounts
  const grossAmount = Number(booking.base_amount ?? booking.total_amount ?? booking.total_price ?? booking.amount ?? 0);
  const couponDiscount = Number(booking.coupon_discount ?? 0);
  const wingCreditsUsed = Number(booking.wing_credits_used ?? booking.credits_used ?? 0);
  const totalDiscounts = couponDiscount + wingCreditsUsed;
  const gstPercent = Number(booking.gst_percentage ?? 0);
  const isInclusive = Boolean(booking.gst_inclusive);

  const taxableValue =
    booking.taxable_value !== undefined
      ? Number(booking.taxable_value)
      : Math.max(grossAmount - totalDiscounts, 0);

  const gstAmount =
    booking.gst_amount !== undefined && booking.gst_amount !== null
      ? Number(booking.gst_amount)
      : gstPercent > 0
        ? isInclusive
          ? Math.round(((taxableValue * gstPercent) / (100 + gstPercent)) * 100) / 100
          : Math.round(((taxableValue * gstPercent) / 100) * 100) / 100
        : 0;

  const isInterState =
    booking.is_inter_state !== undefined
      ? Boolean(booking.is_inter_state)
      : defaultSupplyType === "inter_state"
        ? true
        : defaultSupplyType === "intra_state"
          ? false
          : Boolean(customerState && companyState && customerState.trim().toLowerCase() !== companyState.trim().toLowerCase());

  const cgstAmount = isInterState ? 0 : Math.floor((gstAmount / 2) * 100) / 100;
  const sgstAmount = isInterState ? 0 : Math.round((gstAmount - cgstAmount) * 100) / 100;
  const igstAmount = isInterState ? gstAmount : 0;

  const finalTotal =
    booking.final_amount !== undefined
      ? Number(booking.final_amount)
      : isInclusive
        ? taxableValue
        : Math.round((taxableValue + gstAmount) * 100) / 100;

  const serviceTitle =
    booking.tour_packages?.name ||
    booking.service_title ||
    booking.listing_type ||
    booking.cab_type ||
    "Booking";
  const travelDate = booking.start_date || booking.departure_date || booking.travel_date;
  const formattedDate = travelDate ? format(new Date(travelDate), "dd MMM yyyy") : "-";

  const tableData: any[] = [[serviceTitle, formattedDate, `Rs. ${grossAmount.toFixed(2)}`]];
  if (couponDiscount > 0) {
    tableData.push(["Coupon Discount", "-", `-Rs. ${couponDiscount.toFixed(2)}`]);
  }
  if (wingCreditsUsed > 0) {
    tableData.push(["Wing Credits Discount", "-", `-Rs. ${wingCreditsUsed.toFixed(2)}`]);
  }

  autoTable(doc, {
    startY: Math.max(billY + 5, 76),
    head: [["Description", "Travel Date", "Amount"]],
    body: tableData,
    theme: "grid",
    headStyles: { fillColor: [1, 50, 32] },
    styles: { fontSize: 9.5 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 110;
  let y = finalY + 10;

  doc.setFontSize(10);
  doc.setTextColor(60);
  doc.text("Taxable Value:", 125, y);
  doc.text(`Rs. ${taxableValue.toFixed(2)}`, 170, y);
  y += 6;

  if (gstPercent > 0 && gstAmount > 0) {
    if (isInterState) {
      doc.text(`${isInclusive ? "Incl. " : ""}IGST (${gstPercent}%):`, 125, y);
      doc.text(`Rs. ${igstAmount.toFixed(2)}`, 170, y);
      y += 6;
    } else {
      doc.text(`${isInclusive ? "Incl. " : ""}CGST (${gstPercent / 2}%):`, 125, y);
      doc.text(`Rs. ${cgstAmount.toFixed(2)}`, 170, y);
      y += 6;
      doc.text(`${isInclusive ? "Incl. " : ""}SGST (${gstPercent / 2}%):`, 125, y);
      doc.text(`Rs. ${sgstAmount.toFixed(2)}`, 170, y);
      y += 6;
    }
  }

  doc.setFontSize(12);
  doc.setTextColor(0);
  doc.text("Total Paid:", 125, y + 3);
  doc.text(`Rs. ${finalTotal.toFixed(2)}`, 170, y + 3);

  try {
    const logoInfo = await loadLogoPng(xplorwingLogo);
    if (logoInfo) {
      const logoH = 9;
      const logoW = Math.min(55, logoH * logoInfo.aspect);
      doc.addImage(logoInfo.dataUrl, "PNG", 105 - logoW / 2, 256, logoW, logoH);
    }
  } catch {
    /* non-fatal */
  }

  doc.setFontSize(8.5);
  doc.setTextColor(130);
  const footerLines = doc.splitTextToSize(footerNote, 180);
  doc.text(footerLines, 105, 270, { align: "center" });
  doc.text("Thank you for choosing Xplorwing!", 105, 282, { align: "center" });

  doc.save(`TaxInvoice_${bookingRef}.pdf`);
}
