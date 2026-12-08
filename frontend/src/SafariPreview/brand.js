// Company brand colours for the guest itinerary (web page and PDF).
//
// A manager sets two colours in Companies → Edit company:
//   main   (brand)  — buttons, highlight boxes, the route on the map
//   second (brand2) — smaller accents: labels, icons, lines
// Empty = today's look: green on the web page, gold on the PDF.
//
// Pages put brandTheme(...).style on their outer element. That sets CSS variables
// which the Tailwind colours `brand`, `brand-dark`, `brand2`, `brand2-light`
// (tailwind.config.js) and inline styles like `rgb(var(--brand-rgb))` read.

export const DEFAULTS = {
  digital: { brand: "#1F6B43", brandDark: "#185436", brand2: "#5DBB82", brand2Light: "#9FD8B5" },
  // light guest-page looks (looks.js): darker small accents so they read on a light page
  digitalLight: { brand: "#1F6B43", brandDark: "#185436", brand2: "#2E7D52", brand2Light: "#256B45" },
  pdf: { brand: "#B98B3E", brandDark: "#8A6528", brand2: "#E4C888", brand2Light: "#F1E3C4" },
};

export const isHex = (v) => typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v.trim());

const toRgb = (hex) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

/** Blend `hex` towards `target` (0 = unchanged, 1 = target). */
export const mix = (hex, target, amount) => {
  const a = toRgb(hex);
  const b = toRgb(target);
  return toHex(a.map((c, i) => c + (b[i] - c) * amount));
};

/** How readable white text is on this colour (WCAG contrast ratio, 1–21). */
export const contrastWithWhite = (hex) => {
  const lum = toRgb(hex)
    .map((c) => c / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
  return 1.05 / (L + 0.05);
};

/**
 * @param {string} primary   company main colour ("" = default)
 * @param {string} secondary company second colour ("" = default)
 * @param {"digital"|"digitalLight"|"pdf"} surface which default look to fall back to
 */
export function brandTheme(primary, secondary, surface = "digital") {
  const d = DEFAULTS[surface] || DEFAULTS.digital;
  const hex = { ...d };
  if (isHex(primary)) {
    hex.brand = primary.toUpperCase();
    hex.brandDark = mix(primary, "#000000", 0.25);
  }
  if (isHex(secondary)) {
    hex.brand2 = secondary.toUpperCase();
    // softer variant: lighter on dark pages, darker on light pages
    hex.brand2Light = surface === "digitalLight" ? mix(secondary, "#000000", 0.2) : mix(secondary, "#FFFFFF", 0.45);
  }
  const channels = (h) => toRgb(h).join(" ");
  return {
    hex,
    style: {
      "--brand-rgb": channels(hex.brand),
      "--brand-dark-rgb": channels(hex.brandDark),
      "--brand2-rgb": channels(hex.brand2),
      "--brand2-light-rgb": channels(hex.brand2Light),
    },
  };
}

/** Theme for a guest itinerary, from the `client_info` the API sends. */
export const themeFor = (clientInfo, surface) =>
  brandTheme(clientInfo?.company_brand_primary, clientInfo?.company_brand_secondary, surface);
