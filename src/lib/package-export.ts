import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { PackageFormState } from "@/pages/Admin/Packages/components/PackageFormTypes";
import { slugifyTitle } from "@/lib/package-helpers";

function escHtml(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getFileBase(state: PackageFormState): string {
  return slugifyTitle(state.slug || state.name || "xplorwing-package") || "xplorwing-package";
}

function getPrimaryPrices(state: PackageFormState) {
  const validVariants = state.variants.filter((v) => v.name.trim());
  const first = validVariants[0];
  const perPerson = first
    ? Number(first.discounted_price && Number(first.discounted_price) > 0 ? first.discounted_price : first.regular_price)
    : 0;
  return { validVariants, perPerson };
}

function getTravelDatesLabel(state: PackageFormState): string {
  const open = state.departures
    .filter((d) => d.status !== "cancelled" && d.status !== "closed")
    .slice(0, 3)
    .map((d) => d.departure_date);
  return open.length > 0 ? open.join(", ") : "To be confirmed";
}

function getTransportLabel(state: PackageFormState): string {
  const inc = state.inclusions.find(
    (i) => i.type === "include" && /(bus|cab|tempo|traveller|vehicle|transport)/i.test(i.text)
  );
  if (inc) return inc.text;
  return state.custom_enabled ? "Private / Group vehicle" : "Private group vehicle";
}

/**
 * Exports the current PackageFormState as a formatted Xplorwing Quotation / Brochure PDF.
 */
export function exportPackageAsPdf(state: PackageFormState, fileNameOverride?: string) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 38;
  let y = 0;

  // Brand header banner matching Xplorwing theme
  doc.setFillColor(13, 35, 24); // #0d2318
  doc.rect(0, 0, pageWidth, 88, "F");

  doc.setTextColor(229, 247, 109); // #E5F76D
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("XPLORWING", margin, 24);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  const titleLines = doc.splitTextToSize((state.name || "UNTITLED EXPERIENCE").toUpperCase(), pageWidth - margin * 2);
  doc.text(titleLines, margin, 46);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(229, 247, 109);
  const subTitle = `${(state.duration || "CUSTOM DURATION").toUpperCase()}  |  ${(state.category || "GROUP TOUR QUOTATION").toUpperCase()}`;
  doc.text(subTitle, margin, 72);

  y = 104;

  // Quotation & Tour Details 4-column table
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    headStyles: { fillColor: [13, 35, 24], textColor: [229, 247, 109], fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 5, textColor: [31, 41, 55] },
    head: [["Quotation Details", "Information", "Tour Details", "Information"]],
    body: [
      ["Prepared By", "Xplorwing", "Travel Dates", getTravelDatesLabel(state)],
      [
        "Destination",
        [state.destination, state.state].filter(Boolean).join(", ") || "To be confirmed",
        "Group Size",
        `Up to ${state.max_capacity || 25} guests`,
      ],
      ["Departure", state.departure_city || "Bengaluru", "Transport", getTransportLabel(state)],
      ["Category", state.category || "Group Tour", "Difficulty", state.difficulty || "Easy"],
    ],
  });
  y = (doc as any).lastAutoTable.finalY + 18;

  const ensureSpace = (needed = 60) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 40) {
      doc.addPage();
      y = 40;
    }
  };

  const addSectionHeading = (title: string) => {
    ensureSpace(36);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(13, 35, 24);
    doc.text(title, margin, y);
    y += 5;
    doc.setDrawColor(229, 247, 109);
    doc.setLineWidth(2);
    doc.line(margin, y, margin + 55, y);
    y += 12;
  };

  const addParagraph = (text: string) => {
    if (!text?.trim()) return;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(55, 65, 81);
    const lines = doc.splitTextToSize(text.trim(), pageWidth - margin * 2);
    for (const line of lines) {
      ensureSpace(15);
      doc.text(line, margin, y);
      y += 13;
    }
    y += 4;
  };

  // Package Overview
  if (state.tagline || state.description) {
    addSectionHeading("Package Overview");
    if (state.tagline) addParagraph(state.tagline);
    if (state.description) addParagraph(state.description);
  }

  // Highlights
  const validHighlights = state.highlights.filter((h) => h.text.trim());
  if (validHighlights.length > 0) {
    addSectionHeading("Trip Highlights");
    validHighlights.forEach((h) => addParagraph(`• ${h.text.trim()}`));
  }

  // Day-by-Day Itinerary (Time | Duration | Plan table per day)
  if (state.days.length > 0) {
    for (const day of state.days) {
      addSectionHeading(`Day ${day.day_number} – ${day.title || "Schedule"}`);
      if (day.description) addParagraph(day.description);

      const items = (day.items || []).filter((i) => i.text?.trim());
      if (items.length > 0) {
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: "grid",
          headStyles: { fillColor: [13, 35, 24], textColor: [229, 247, 109], fontSize: 9 },
          styles: { fontSize: 8.8, cellPadding: 4.5, textColor: [31, 41, 55] },
          columnStyles: { 0: { cellWidth: 95 }, 1: { cellWidth: 75 } },
          head: [["Time", "Duration", "Plan"]],
          body: items.map((it) => [
            it.time || "—",
            "—",
            `${it.text.trim()}${it.self_sponsored ? " (Self-sponsored)" : ""}`,
          ]),
        });
        y = (doc as any).lastAutoTable.finalY + 12;
      }

      if (day.stay_details) addParagraph(`Stay: ${day.stay_details}`);
      if (day.meals && day.meals.length > 0) addParagraph(`Meals: ${day.meals.join(", ")}`);
    }
  }

  // Package Cost & Quotation
  const { validVariants, perPerson } = getPrimaryPrices(state);
  addSectionHeading("Package Cost & Quotation");
  const costRows: string[][] = [
    ["Group size", `Up to ${state.max_capacity || 25} guests`],
  ];
  if (validVariants.length > 0) {
    validVariants.forEach((v) => {
      const eff = v.discounted_price && Number(v.discounted_price) > 0 ? Number(v.discounted_price) : Number(v.regular_price);
      costRows.push([
        `Package cost (${v.name})`,
        eff > 0 ? `INR ${eff.toLocaleString("en-IN")} per person` : "INR __________",
      ]);
    });
  } else {
    costRows.push(["Package cost per person", perPerson > 0 ? `INR ${perPerson.toLocaleString("en-IN")}` : "INR __________"]);
  }
  costRows.push(["Advance amount", "50% on booking confirmation"]);
  costRows.push(["Balance payment", "50% before departure"]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    headStyles: { fillColor: [13, 35, 24], textColor: [229, 247, 109], fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 5, textColor: [31, 41, 55] },
    head: [["Cost Details", "Amount / Details"]],
    body: costRows,
  });
  y = (doc as any).lastAutoTable.finalY + 16;

  // Package Inclusions & Exclusions
  const inc = state.inclusions.filter((i) => i.type === "include" && i.text.trim());
  const exc = state.inclusions.filter((i) => i.type === "exclude" && i.text.trim());
  if (inc.length > 0) {
    addSectionHeading("Package Inclusions");
    inc.forEach((i) => addParagraph(`• ${i.text.trim()}`));
  }
  if (exc.length > 0) {
    addSectionHeading("Exclusions / Important Conditions");
    exc.forEach((e) => addParagraph(`• ${e.text.trim()}`));
  }

  // Pickups & Things to Carry
  const validPickups = state.pickups.filter((p) => p.name.trim());
  if (validPickups.length > 0) {
    addSectionHeading("Pickup Points");
    validPickups.forEach((p) =>
      addParagraph(`• ${p.name}${p.time ? ` (${p.time})` : ""}${p.landmark ? ` — ${p.landmark}` : ""}`)
    );
  }
  const validCarry = state.carry_items.filter((c) => c.text.trim());
  if (validCarry.length > 0) {
    addSectionHeading("Things to Carry");
    validCarry.forEach((c) => addParagraph(`• ${c.text.trim()}`));
  }

  // Policies
  if (state.cancellation_policy || state.refund_policy || state.terms_notes) {
    addSectionHeading("Policies");
    if (state.cancellation_policy) addParagraph(`Cancellation Policy:\n${state.cancellation_policy}`);
    if (state.refund_policy) addParagraph(`Refund Policy:\n${state.refund_policy}`);
    if (state.terms_notes) addParagraph(`Terms & Notes:\n${state.terms_notes}`);
  }

  // Footer
  ensureSpace(30);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(13, 35, 24);
  doc.text("Xplorwing | HSR Layout, Bengaluru", margin, y + 8);

  doc.save(fileNameOverride || `${getFileBase(state)}.pdf`);
}

/**
 * Exports the current PackageFormState as a Word-compatible .doc matching the Xplorwing Quotation template.
 */
export function exportPackageAsDoc(state: PackageFormState, fileNameOverride?: string) {
  const { validVariants, perPerson } = getPrimaryPrices(state);
  const inc = state.inclusions.filter((i) => i.type === "include" && i.text.trim());
  const exc = state.inclusions.filter((i) => i.type === "exclude" && i.text.trim());
  const validHighlights = state.highlights.filter((h) => h.text.trim());
  const validPickups = state.pickups.filter((p) => p.name.trim());
  const validCarry = state.carry_items.filter((c) => c.text.trim());
  const validFaqs = state.faqs.filter((f) => f.question.trim() && f.answer.trim());

  const costRowsHtml = [
    `<tr><td>Group size</td><td>Up to ${state.max_capacity || 25} guests</td></tr>`,
    ...(validVariants.length > 0
      ? validVariants.map((v) => {
          const eff = v.discounted_price && Number(v.discounted_price) > 0 ? Number(v.discounted_price) : Number(v.regular_price);
          return `<tr><td>Package cost (${escHtml(v.name)})</td><td>${eff > 0 ? `₹${eff.toLocaleString("en-IN")} per person` : "₹ __________"}</td></tr>`;
        })
      : [`<tr><td>Package cost per person</td><td>${perPerson > 0 ? `₹${perPerson.toLocaleString("en-IN")}` : "₹ __________"}</td></tr>`]),
    `<tr><td>Advance amount</td><td>50% on booking confirmation</td></tr>`,
    `<tr><td>Balance payment</td><td>50% before departure</td></tr>`,
  ].join("");

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escHtml(state.name || "Xplorwing Package")}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #1f2937; line-height: 1.45; font-size: 10.5pt; }
    .banner { background: #0d2318; color: #ffffff; padding: 16px 20px; margin-bottom: 14px; }
    .brand { color: #E5F76D; font-weight: bold; font-size: 10pt; letter-spacing: 1px; margin: 0 0 4px 0; }
    .title { color: #ffffff; font-size: 17pt; font-weight: bold; margin: 0 0 4px 0; text-transform: uppercase; }
    .subtitle { color: #E5F76D; font-size: 9.5pt; font-weight: bold; margin: 0; text-transform: uppercase; }
    h2 { color: #0d2318; border-bottom: 2px solid #E5F76D; padding-bottom: 3px; margin-top: 18px; margin-bottom: 8px; font-size: 12.5pt; }
    h3 { color: #0d2318; margin-top: 14px; margin-bottom: 4px; font-size: 11pt; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; margin-bottom: 10px; }
    th { background: #0d2318; color: #E5F76D; text-align: left; padding: 6px 8px; font-size: 9.5pt; border: 1px solid #0d2318; }
    td { border: 1px solid #d1d5db; padding: 6px 8px; font-size: 9.5pt; vertical-align: top; }
    ul { margin-top: 4px; padding-left: 18px; }
    li { margin-bottom: 3px; }
    .footer { margin-top: 20px; padding-top: 8px; border-top: 1px solid #d1d5db; font-weight: bold; color: #0d2318; font-size: 9.5pt; }
  </style>
</head>
<body>
  <div class="banner">
    <p class="brand">XPLORWING</p>
    <p class="title">${escHtml((state.name || "Untitled Experience").toUpperCase())}</p>
    <p class="subtitle">${escHtml((state.duration || "Custom Duration").toUpperCase())} &nbsp;|&nbsp; ${escHtml((state.category || "Group Tour Quotation").toUpperCase())}</p>
  </div>

  <table>
    <thead>
      <tr><th>Quotation Details</th><th>Information</th><th>Tour Details</th><th>Information</th></tr>
    </thead>
    <tbody>
      <tr><td>Prepared By</td><td>Xplorwing</td><td>Travel Dates</td><td>${escHtml(getTravelDatesLabel(state))}</td></tr>
      <tr><td>Destination</td><td>${escHtml([state.destination, state.state].filter(Boolean).join(", ") || "To be confirmed")}</td><td>Group Size</td><td>Up to ${state.max_capacity || 25} guests</td></tr>
      <tr><td>Departure</td><td>${escHtml(state.departure_city || "Bengaluru")}</td><td>Transport</td><td>${escHtml(getTransportLabel(state))}</td></tr>
      <tr><td>Category</td><td>${escHtml(state.category || "Group Tour")}</td><td>Difficulty</td><td>${escHtml(state.difficulty || "Easy")}</td></tr>
    </tbody>
  </table>

  ${state.tagline || state.description ? `<h2>Package Overview</h2>${state.tagline ? `<p><strong>${escHtml(state.tagline)}</strong></p>` : ""}${state.description ? `<p>${escHtml(state.description).replace(/\n/g, "<br/>")}</p>` : ""}` : ""}

  ${validHighlights.length > 0 ? `<h2>Trip Highlights</h2><ul>${validHighlights.map((h) => `<li>${escHtml(h.text)}</li>`).join("")}</ul>` : ""}

  ${state.days.length > 0 ? state.days.map((d) => {
    const items = (d.items || []).filter((i) => i.text.trim());
    return `
      <h3>Day ${d.day_number} – ${escHtml(d.title || "Schedule")}</h3>
      ${d.description ? `<p>${escHtml(d.description)}</p>` : ""}
      ${items.length > 0 ? `
        <table>
          <thead><tr><th style="width:22%">Time</th><th style="width:16%">Duration</th><th>Plan</th></tr></thead>
          <tbody>
            ${items.map((i) => `<tr><td>${escHtml(i.time || "—")}</td><td>—</td><td>${escHtml(i.text)}${i.self_sponsored ? " <em>(Self-sponsored)</em>" : ""}</td></tr>`).join("")}
          </tbody>
        </table>` : ""}
      ${d.stay_details ? `<p><strong>Stay:</strong> ${escHtml(d.stay_details)}</p>` : ""}
      ${d.meals && d.meals.length > 0 ? `<p><strong>Meals:</strong> ${escHtml(d.meals.join(", "))}</p>` : ""}
    `;
  }).join("") : ""}

  <h2>Package Cost &amp; Quotation</h2>
  <table>
    <thead><tr><th>Cost Details</th><th>Amount / Details</th></tr></thead>
    <tbody>${costRowsHtml}</tbody>
  </table>

  ${inc.length > 0 ? `<h2>Package Inclusions</h2><ul>${inc.map((i) => `<li>${escHtml(i.text)}</li>`).join("")}</ul>` : ""}
  ${exc.length > 0 ? `<h2>Exclusions / Important Conditions</h2><ul>${exc.map((e) => `<li>${escHtml(e.text)}</li>`).join("")}</ul>` : ""}
  ${validPickups.length > 0 ? `<h2>Pickup Points</h2><ul>${validPickups.map((p) => `<li>${escHtml(p.name)}${p.time ? ` (${escHtml(p.time)})` : ""}${p.landmark ? ` — ${escHtml(p.landmark)}` : ""}</li>`).join("")}</ul>` : ""}
  ${validCarry.length > 0 ? `<h2>Things to Carry</h2><ul>${validCarry.map((c) => `<li>${escHtml(c.text)}</li>`).join("")}</ul>` : ""}
  ${validFaqs.length > 0 ? `<h2>FAQs</h2>${validFaqs.map((f) => `<p><strong>Q: ${escHtml(f.question)}</strong><br/>A: ${escHtml(f.answer)}</p>`).join("")}` : ""}

  ${state.cancellation_policy || state.refund_policy || state.terms_notes ? `
    <h2>Policies</h2>
    ${state.cancellation_policy ? `<p><strong>Cancellation Policy:</strong><br/>${escHtml(state.cancellation_policy).replace(/\n/g, "<br/>")}</p>` : ""}
    ${state.refund_policy ? `<p><strong>Refund Policy:</strong><br/>${escHtml(state.refund_policy).replace(/\n/g, "<br/>")}</p>` : ""}
    ${state.terms_notes ? `<p><strong>Terms &amp; Notes:</strong><br/>${escHtml(state.terms_notes).replace(/\n/g, "<br/>")}</p>` : ""}
  ` : ""}

  <p class="footer">Xplorwing | HSR Layout, Bengaluru</p>
</body>
</html>`.trim();

  const blob = new Blob(["\ufeff", html], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileNameOverride || `${getFileBase(state)}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
