// Builds the staff pricing breakdown PDF right in the browser, from the numbers
// already loaded on the screen. No server render, so it downloads in about a second.
// (The old way opened a hidden browser on the server and took 10–60 seconds.)

const INK = [38, 40, 39];       // charcoal, same as the guest page
const GREEN = [31, 107, 67];
const MUTED = [110, 114, 112];
const LINE = [222, 224, 221];
const SOFT = [244, 245, 243];

const PAGE_W = 210;             // A4, millimetres
const PAGE_H = 297;
const M = 16;                   // page margin
const BOTTOM = PAGE_H - 18;     // keep clear of the footer

const CATEGORY_LABEL = {
  ACCOMMODATION: "Accommodation",
  PARK_FEE: "Park & rescue fee",
  CONCESSION: "Concession fee",
  ACTIVITY: "Activity",
  OPTIONAL_MEAL: "Optional meal",
  VEHICLE: "Vehicle",
  COMMISSION: "Commission",
};

const money = (n) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(Number(n) || 0);

/**
 * @param {object} p  pricing data from /itinerary/pricing-breakdown/
 * @param {object} info client_info from the guest page data
 * @returns {Promise<{blob: Blob, filename: string}>}
 */
export async function buildPricingPdf(p, info = {}) {
  const { jsPDF } = await import("jspdf"); // loaded only when someone downloads
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = 0;

  const setText = (size, color = INK, style = "normal") => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const ensure = (h) => {
    if (y + h > BOTTOM) {
      doc.addPage();
      y = M;
    }
  };

  /* ---------- header ---------- */
  const guest = [info.salutation, info.first_name, info.last_name].filter(Boolean).join(" ");
  const days = Number(info.tour_length) || 0;
  const nights = Math.max(0, days - 1);
  const facts = [
    days ? `${days} Days · ${nights} Night${nights === 1 ? "" : "s"}` : null,
    info.total_travellers || null,
    info.tour_code ? `Ref ${info.tour_code}` : null,
  ].filter(Boolean).join("   ·   ");

  doc.setFillColor(...INK);
  doc.rect(0, 0, PAGE_W, 50, "F");
  setText(9, [200, 204, 201]);
  doc.text(`Pricing breakdown · internal use only${info.company_name ? ` · ${info.company_name}` : ""}`, M, 13);
  setText(10, [235, 236, 234], "bold");
  if (guest) doc.text(guest, M, 21);
  setText(18, [255, 255, 255], "bold");
  const title = doc.splitTextToSize(info.tour_title || "Safari itinerary", PAGE_W - 2 * M);
  doc.text(title.slice(0, 2), M, 30);
  setText(9, [200, 204, 201]);
  doc.text(facts, M, 30 + title.slice(0, 2).length * 7 + 2);
  y = 62;

  /* ---------- cost summary ---------- */
  setText(13, INK, "bold");
  doc.text("Cost summary", M, y);
  y += 4;

  const summary = [
    ["Accommodation", p.total_accommodation],
    ["Park & rescue fees", p.total_park_fees],
    ["Concession fees", p.total_concession_fees],
    ["Transport vehicle", p.total_transport_vehicle],
    ["Activities", p.total_activities],
    ["Optional meals", p.total_optional_meals],
  ];
  setText(10);
  summary.forEach(([label, value]) => {
    y += 7;
    doc.text(label, M, y);
    doc.text(money(value), PAGE_W - M, y, { align: "right" });
    doc.setDrawColor(...LINE);
    doc.line(M, y + 2.5, PAGE_W - M, y + 2.5);
  });

  y += 9;
  setText(10, INK, "bold");
  doc.text("Subtotal (net)", M, y);
  doc.text(money(p.subtotal_net), PAGE_W - M, y, { align: "right" });
  y += 7;
  setText(10);
  doc.text(`Commission (${Number(p.commission_percentage) || 0}%)`, M, y);
  doc.text(money(p.commission_amount), PAGE_W - M, y, { align: "right" });

  y += 6;
  doc.setFillColor(...GREEN);
  doc.rect(M, y, PAGE_W - 2 * M, 16, "F");
  setText(10, [255, 255, 255]);
  doc.text("Grand total", M + 5, y + 6.5);
  doc.text("Price per person", PAGE_W - M - 5, y + 6.5, { align: "right" });
  setText(13, [255, 255, 255], "bold");
  doc.text(money(p.grand_total), M + 5, y + 12.5);
  doc.text(money(p.price_per_person), PAGE_W - M - 5, y + 12.5, { align: "right" });
  y += 28;

  /* ---------- day by day ---------- */
  ensure(20);
  setText(13, INK, "bold");
  doc.text("Day-by-day breakdown", M, y);
  y += 3;

  const groups = [];
  (p.breakdown_items || []).forEach((item) => {
    const key = item.day_number === 0 ? "general" : `d${item.day_number}`;
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = {
        key,
        day: item.day_number,
        label: item.day_number === 0 ? "Whole tour" : `Day ${item.day_number}`,
        date: item.day_number === 0 ? "" : item.date_display || "",
        items: [],
      };
      groups.push(g);
    }
    g.items.push(item);
  });
  // days in order, "Whole tour" (vehicle, commission…) last
  groups.sort((a, b) => (a.day === 0) - (b.day === 0) || a.day - b.day);

  const COL_CAT = M + 3;
  const COL_ITEM = M + 40;
  const ITEM_W = PAGE_W - M - 32 - COL_ITEM;

  groups.forEach((g) => {
    const subtotal = g.items.reduce((s, it) => s + (Number(it.line_total) || 0), 0);
    ensure(20);
    y += 7;
    doc.setFillColor(...SOFT);
    doc.rect(M, y - 5, PAGE_W - 2 * M, 8, "F");
    setText(10, INK, "bold");
    doc.text(g.date ? `${g.label}  ·  ${g.date}` : g.label, M + 3, y);
    doc.text(money(subtotal), PAGE_W - M - 3, y, { align: "right" });
    y += 3;

    g.items.forEach((it) => {
      setText(9.5, INK, "bold");
      const titleLines = doc.splitTextToSize(it.item_title || "", ITEM_W);
      setText(8.5, MUTED);
      const descLines = it.item_description ? doc.splitTextToSize(it.item_description, ITEM_W) : [];
      const calc = `${money(it.unit_price)} × ${it.quantity ?? ""} ${it.unit_label || ""}`.trim();
      const h = titleLines.length * 4.2 + descLines.length * 3.8 + 4.2 + 3;

      ensure(h + 2);
      y += 4.5;
      setText(8.5, MUTED);
      doc.text(CATEGORY_LABEL[it.category] || String(it.category || "").replace(/_/g, " "), COL_CAT, y);
      setText(9.5, INK, "bold");
      doc.text(titleLines, COL_ITEM, y);
      doc.text(money(it.line_total), PAGE_W - M - 3, y, { align: "right" });
      let yy = y + titleLines.length * 4.2;
      if (descLines.length) {
        setText(8.5, MUTED);
        doc.text(descLines, COL_ITEM, yy);
        yy += descLines.length * 3.8;
      }
      setText(8.5, MUTED);
      doc.text(calc, COL_ITEM, yy);
      y = yy + 2.5;
      doc.setDrawColor(...LINE);
      doc.line(M, y, PAGE_W - M, y);
    });
    y += 2;
  });

  /* ---------- footer on every page ---------- */
  const pages = doc.getNumberOfPages();
  const footLeft = [info.company_name, info.tour_code && `Ref ${info.tour_code}`, guest].filter(Boolean).join("  ·  ");
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(...LINE);
    doc.line(M, PAGE_H - 12, PAGE_W - M, PAGE_H - 12);
    setText(8, MUTED);
    doc.text(footLeft, M, PAGE_H - 7);
    doc.text(`Page ${i} of ${pages}`, PAGE_W - M, PAGE_H - 7, { align: "right" });
  }

  const safe = (s) => String(s || "").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "");
  const filename = `Pricing_${safe(info.tour_title) || "Safari"}_${safe(info.tour_code) || "Proposal"}.pdf`;
  return { blob: doc.output("blob"), filename };
}
