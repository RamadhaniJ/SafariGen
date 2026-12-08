// Shared look and helpers for the cinematic guest itinerary page.

export const C = {
  ink: "#262827",        // page background (charcoal)
  panel: "#2E3130",      // cards
  band: "#202221",       // darker bands (map, footer)
  line: "rgba(255,255,255,0.09)",
  // Brand colours come from the company (Companies → Edit company → Brand colours) via CSS
  // variables set on the page (see ../../brand.js). Without them: green, as before.
  gold: "rgb(var(--brand2-rgb))",      // company second colour: small text and icons (name kept so older code still works)
  goldSoft: "rgb(var(--brand2-light-rgb))",
  deep: "rgb(var(--brand-rgb))",       // company main colour: filled buttons, active menu item, highlight boxes
  deepPanel: "rgb(var(--brand-rgb) / 0.22)",
  cream: "#F5F5F2",      // main text
  muted: "#AEB2AF",
};

// Headings: plain, bold sans (the page used a serif before).
// Every button on the guest page uses these, so they all share one shape:
// 6px corners, same height and text size. Pick one colour style per button.
export const BTN = {
  base: "inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
  primary: "bg-brand text-white hover:bg-brand-dark",                          // main action (company main colour)
  outline: "border border-white/30 text-white hover:bg-white/10",               // second action, dark background
  outlineLight: "border border-stone-300 text-stone-800 hover:bg-stone-100",    // second action, white background
  icon: "inline-flex items-center justify-center rounded-md p-2 transition-colors", // icon-only (close ✕)
};

export const serif = { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 700, letterSpacing: "-0.01em" };

// Easing used for every reveal so the page moves as one piece.
export const EASE = [0.22, 1, 0.36, 1];

export const reveal = (delay = 0, y = 28) => ({
  initial: { opacity: 0, y },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.25 },
  transition: { duration: 0.8, ease: EASE, delay },
});

export const dayId = (day) => `day-${day.day_number}`;

export const dayRangeLabel = (day) => {
  const last = day.day_number + Math.max(1, day.nights_number || 1) - 1;
  return last > day.day_number ? `Day ${day.day_number} – ${last}` : `Day ${day.day_number}`;
};

export const nightsLabel = (n) => `${n} night${n === 1 ? "" : "s"}`;

export const formatLongDate = (iso) => {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
};

export const splitMeals = (included) =>
  (included || "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

export const firstPhoto = (day) =>
  day?.destination_info?.featured_image ||
  day?.destination_images?.[0] ||
  day?.accommodation_info?.featured_image ||
  null;

export const money = (value) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(
    Number(value) || 0
  );

/* ------------------------------------------------------------------ */
/* Route map stops                                                     */
/* ------------------------------------------------------------------ */

/**
 * The places on the map, in travel order. Days at the same place one after
 * another become one stop; coming back to an earlier place (e.g. Arusha at the
 * start and end) reuses that pin and adds the day to its label.
 * Returns { stops: [{ key, name, lat, lng, dayLabels, number }], path: [[lat, lng], ...] }
 */
export function routeStops(days) {
  const stops = [];
  const path = [];
  let previous = null;
  for (const d of days || []) {
    const info = d.destination_info;
    if (!info || info.latitude == null || info.longitude == null) continue;
    const label = dayRangeLabel(d).replace("Day ", "");
    if (previous && previous.name === info.name) {
      previous.dayLabels.push(label);
      continue;
    }
    let stop = stops.find((s) => s.lat === info.latitude && s.lng === info.longitude);
    if (stop) {
      stop.dayLabels.push(label);
    } else {
      stop = { key: `${info.name}-${stops.length}`, name: info.name, lat: info.latitude, lng: info.longitude,
               dayLabels: [label], number: stops.length + 1 };
      stops.push(stop);
    }
    path.push([info.latitude, info.longitude]);
    previous = stop;
  }
  return { stops, path };
}

/* ------------------------------------------------------------------ */
/* Country flags (small image next to the country name)                */
/* ------------------------------------------------------------------ */

const COUNTRY_CODES = {
  tanzania: "tz", zanzibar: "tz", kenya: "ke", uganda: "ug", rwanda: "rw", burundi: "bi",
  "south africa": "za", botswana: "bw", namibia: "na", zambia: "zm", zimbabwe: "zw",
  mozambique: "mz", malawi: "mw", ethiopia: "et", madagascar: "mg", "democratic republic of the congo": "cd",
  congo: "cg", "south sudan": "ss", somalia: "so", seychelles: "sc", mauritius: "mu", egypt: "eg", morocco: "ma",
};

/** Countries named in "Tanzania, Kenya" style text, each with its flag image (or none if unknown). */
export function countriesWithFlags(text) {
  return (text || "")
    .split(/[,&/]| and /i)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((name) => {
      const code = COUNTRY_CODES[name.toLowerCase()];
      return { name, flag: code ? `https://flagcdn.com/w40/${code}.png` : null };
    });
}
