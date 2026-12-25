// Everything the guest PDF shows, worked out once from the print API data
// (`itinerary/preview/client/safari/data/<client>/<version>/`). The three PDF looks
// (PdfStyled.jsx) only decide how it looks; the content is the same in all of them.
import { dayParts, placeOf, prettyTag, alternativePrice } from "../../DigitalPage/Layouts/shared";
import { approx, approxNote } from "../../currency";
import { activityOffset, dayRangeLabel, formatLongDate, money, nightsLabel, routeStops } from "../../DigitalPage/Cinematic/cinematic";

// Used only when the print data has no `quote_terms` (backend Itinerary/quote_terms.py builds the real
// ones from the quote and the company's Quote terms).
export const INCLUDED = [
  "All accommodation during the safari itinerary as specified",
  "Professional, English-speaking safari guide and driver",
  "Private 4x4 safari vehicle with a pop-up roof for game viewing",
  "All national park entrance fees and conservation fees",
  "Meals as specified in the day-by-day plan",
  "Complimentary bottled drinking water inside the safari vehicle",
];

export const EXCLUDED = [
  "Additional accommodation before and at the end of the tour",
  "International and domestic flights (unless specified otherwise)",
  "Entry visas for the destination country",
  "Tips and gratuities for the safari guide and camp staff",
  "Comprehensive travel, medical, and baggage insurance",
  "Premium alcoholic beverages and soft drinks at the lodges",
];

export const TERMS = [
  {
    title: "Deposit",
    text: "A deposit of 30% of the total safari cost is required at the time of booking confirmation. It secures park permits, accommodation and guide availability. Your reservation is secured once the deposit has been received.",
  },
  {
    title: "Final payment",
    text: "The remaining balance is due at least 30 days before your arrival date. For bookings made within 30 days of arrival, full payment is required on confirmation.",
  },
  {
    title: "Payment methods",
    text: "Bank wire transfer (details provided with the invoice) or credit / debit card through a secure online payment.",
  },
  {
    title: "Currency & changes",
    text: "All prices are in US Dollars (USD) unless stated otherwise. Changes to a confirmed itinerary depend on availability and may change the price or bring supplier cancellation fees.",
  },
  {
    title: "Late payments & cancellations",
    text: "If payments are not made by the dates above, the booking and reserved accommodation may be cancelled, subject to the suppliers' cancellation policies.",
  },
];

const PER_LABEL = { "Per Personal": "per person", "Per Group": "per group", "Per Vehicle": "per vehicle" };

const addDays = (iso, n) => {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + n);
  // local date parts (toISOString would shift to UTC and lose a day east of Greenwich)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const paragraphs = (text) => (text || "").split(/\n+/).map((p) => p.trim()).filter(Boolean);

// Time-of-day groups for a day's included activities, in the order of the day.
const MOMENT_ORDER = ["5_FULL_DAY", "1_MORNING", "2_AFTERNOON", "3_EVENING", "4_NIGHT"];
const MOMENT_LABEL = { "5_FULL_DAY": "Full day", "1_MORNING": "Morning", "2_AFTERNOON": "Afternoon", "3_EVENING": "Evening", "4_NIGHT": "Night" };

function momentsOfList(list) {
  const groups = new Map();
  for (const a of list) {
    const key = MOMENT_ORDER.includes(a.moment) ? a.moment : "";
    if (!groups.has(key)) groups.set(key, []);
    // note: the company's own text for the activity (Content Library), shown small under its name
    groups.get(key).push({ id: a.id, name: a.activity_type_name, place: placeOf(a), note: a.library?.description || "" });
  }
  return [...groups.entries()]
    .sort((x, y) => (MOMENT_ORDER.indexOf(x[0]) + 10) % 10 - (MOMENT_ORDER.indexOf(y[0]) + 10) % 10)
    .map(([key, items]) => ({ key: key || "day", label: MOMENT_LABEL[key] || "During the day", items }));
}

// One night: groups by time of day. Several nights: per day of the stay, then time of day
// ("Day 3 · Morning", "Day 4 · Full day"), so each day's activities stay on their own day.
function momentsOf(day, parts) {
  if (parts.nights <= 1) return momentsOfList(parts.included);
  const out = [];
  for (let o = 0; o < parts.nights; o += 1) {
    const list = parts.included.filter((a) => activityOffset(a, parts.nights) === o);
    for (const g of momentsOfList(list)) {
      out.push({ ...g, key: `${o}-${g.key}`, label: `Day ${day.day_number + o} · ${g.label}` });
    }
  }
  return out;
}

function coords(lat, lng) {
  if (lat == null || lng == null) return "";
  const f = (v, pos, neg) => {
    const a = Math.abs(v);
    const d = Math.floor(a);
    const m = Math.round((a - d) * 60);
    return `${d}°${String(m).padStart(2, "0")}′ ${v < 0 ? neg : pos}`;
  };
  return `${f(lat, "N", "S")} · ${f(lng, "E", "W")}`;
}

function firstSentence(text) {
  const m = (text || "").match(/^(.{40,180}?[.!?])(\s|$)/);
  return m ? m[1] : "";
}

export function roman(n) {
  const map = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  let v = Math.max(0, Math.floor(n || 0));
  for (const [k, r] of map) while (v >= k) { out += r; v -= k; }
  return out;
}

export function buildPdfModel(safariData) {
  const it = safariData?.itinerary || {};
  const ci = it.client_info || {};
  const days = it.days || [];
  const prices = it.map_image_url || {};

  const lastDay = days.reduce((m, d) => Math.max(m, d.day_number + Math.max(1, d.nights_number || 1) - 1), 0);
  const tourDays = Number(ci.tour_length) || lastDay || days.length;
  const startIso = ci.tour_start_date || "";
  const endIso = startIso && tourDays ? addDays(startIso, tourDays - 1) : "";

  const guestName = [ci.first_name, ci.last_name].filter(Boolean).join(" ");
  const salutation = ci.salutation ? `${ci.salutation}. ` : "";
  const agent = ci.creator_full_name || ci.company_name || "";

  // The letter: written in Preview & Edit, else a short default.
  const ownLetter = paragraphs(ci.cover_intro);
  const letter = ownLetter.length
    ? ownLetter
    : [
        `Thank you for reaching out. It is our pleasure to present ${ci.tour_title ? `“${ci.tour_title}”` : "this safari"}, planned around your wishes.`,
        startIso
          ? `Your journey begins on ${formatLongDate(startIso)}${days[0]?.destination_info?.name ? ` in ${days[0].destination_info.name}` : ""}. The following pages show the price, the route and every day in detail.`
          : "The following pages show the price, the route and every day in detail.",
        "Should you wish to change anything, we are happy to adjust it. We look forward to welcoming you.",
      ];

  const dayItems = days.map((d) => {
    const parts = dayParts(d);
    const lastNo = d.day_number + parts.nights - 1;
    return {
      day: d,
      parts,
      label: dayRangeLabel(d),
      short: lastNo > d.day_number ? `${d.day_number}–${lastNo}` : String(d.day_number),
      nights: nightsLabel(parts.nights),
      moments: momentsOf(d, parts),
      coords: coords(parts.dest.latitude, parts.dest.longitude),
      lodgeText: paragraphs(d.accommodation_description),
      // Content Library videos: a PDF can't play them, so each style prints a "Watch the video" link.
      videos: [
        d.destination_video && { label: parts.dest.name || "this destination", url: d.destination_video },
        d.accommodation_video && { label: parts.acc?.name || "your lodge", url: d.accommodation_video },
      ].filter(Boolean),
      quote: firstSentence(parts.story[0]),
    };
  });
  const places = new Set(dayItems.map((x) => x.parts.dest.name).filter(Boolean));
  const lodges = new Set(dayItems.map((x) => x.parts.acc?.name).filter(Boolean));
  const parks = new Set(dayItems.filter((x) => ["Park", "Mountain"].includes(x.parts.dest.destination_type)).map((x) => x.parts.dest.name));

  // Optional extras: priced optional activities and meals, in day order.
  const extras = [];
  for (const { day, parts, label } of dayItems) {
    const stay = []; // this stay's extras, then sorted by day of the stay (activities before meals on a day)
    for (const a of parts.optional) {
      stay.push({
        o: activityOffset(a, parts.nights),
        key: `a-${a.id}`,
        dayLabel: parts.whenOf(a) || label,
        name: a.activity_type_name,
        place: placeOf(a),
        price: Number(a.optional_activity_price) > 0 ? `${money(a.optional_activity_price)} ${PER_LABEL[a.price_per] || ""}`.trim() : "On request",
      });
    }
    for (const m of parts.optionalMeals) {
      stay.push({
        o: activityOffset(m, parts.nights),
        key: `m-${m.id}`,
        dayLabel: parts.whenOf(m) || label,
        name: m.meal_name,
        place: day.accommodation_info?.name || day.destination_info?.name || "",
        price: Number(m.price) > 0 ? `${money(m.price)} per person` : "On request",
      });
    }
    extras.push(...stay.sort((x, y) => x.o - y.o));
  }

  const socials = (ci.company_socials || []).filter((s) => s?.url);
  const contacts = [
    ci.company_address && { label: "Address", value: [ci.company_address, ci.company_country].filter(Boolean).join(", ") },
    ci.company_phone && { label: "Phone", value: ci.company_phone },
    ci.company_whatsapp && { label: "WhatsApp", value: ci.company_whatsapp },
    ci.company_email && { label: "Email", value: ci.company_email },
    ci.company_website && { label: "Website", value: ci.company_website.replace(/^https?:\/\//, "").replace(/\/$/, "") },
  ].filter(Boolean);

  return {
    ci,
    title: ci.tour_title || "Safari proposal",
    code: ci.tour_code || "",
    company: ci.company_name || "",
    logo: ci.company_logo || "",
    coverPhoto: safariData?.hero_image || dayItems.find((x) => x.parts.photos[0])?.parts.photos[0] || "",
    guest: `${salutation}${guestName}`.trim() || "our guest",
    greeting: `Dear ${salutation}${ci.first_name || guestName || "guest"},`,
    agent,
    agentCompany: ci.creator_full_name && ci.company_name ? ci.company_name : "",
    letter,
    start: formatLongDate(startIso),
    end: formatLongDate(endIso),
    duration: tourDays ? `${tourDays} day${tourDays === 1 ? "" : "s"}` : "",
    travellers: ci.total_travellers || "",
    countries: ci.country_visited || "",
    total: Number(prices.grand_total ?? ci.safari_grand_total) || 0,
    perPerson: Number(prices.price_per_person ?? ci.price_per_personal) || 0,
    // Discount already taken off total; shown under it ("5% discount (Honeymoon) −$55")
    discount: Number(prices.discount_amount) || 0,
    discountLabel: prices.discount_label || "Discount",
    // Company's second currency, approximate ("≈ €4,600"); empty strings when not set
    approxTotal: approx(Number(prices.grand_total ?? ci.safari_grand_total) || 0, ci.company_currency),
    approxPerPerson: approx(Number(prices.price_per_person ?? ci.price_per_personal) || 0, ci.company_currency),
    approxNote: approxNote(ci.company_currency),
    mapImage: prices.map_image || "",
    route: routeStops(days),
    startCoords: dayItems[0]?.coords || "",
    stats: {
      days: tourDays,
      nights: Math.max(0, tourDays - 1),
      places: places.size,
      parks: parks.size,
      lodges: lodges.size,
    },
    year: startIso ? Number(startIso.slice(0, 4)) : null,
    days: dayItems,
    extras,
    // Other lodges per day (Itinerary/alternatives.py), with the change to the trip total
    alternatives: dayItems.filter((x) => x.day.alternatives?.length).map((x) => ({
      key: x.day.id,
      label: x.label,
      nights: x.nights,
      main: x.parts.acc?.name || "",
      options: x.day.alternatives.map((a) => ({
        name: a.name,
        kind: [prettyTag(a.tag_label), a.destination_name].filter(Boolean).join(" · "),
        rooms: (a.rooms || []).join(", "),
        price: alternativePrice(a.price_difference),
      })),
    })),
    // From the quote and the company's Quote terms (Itinerary/quote_terms.py)
    included: it.quote_terms?.included?.length ? it.quote_terms.included : INCLUDED,
    excluded: it.quote_terms?.excluded?.length ? it.quote_terms.excluded : EXCLUDED,
    terms: it.quote_terms?.terms?.length ? it.quote_terms.terms : TERMS,
    // The company's T&C documents (Itinerary/terms_documents.py): text printed, PDF/link as a link
    documents: it.quote_terms?.documents || [],
    contacts,
    socials,
    // Photographers to name for free photos (Destination.featured_img_credit)
    photoCredits: (it.photo_credits || []).map((c) => `${c.place}: ${c.credit}`),
  };
}

export const usd = (v) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(Number(v) || 0);
