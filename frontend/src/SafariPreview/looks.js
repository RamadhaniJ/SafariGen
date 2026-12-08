// Styles ("looks") for the guest web page.
//
// A manager picks one per company in Companies → Edit company → Style
// (saved as Company.quote_style). A look sets the page layout (cinematic / journal /
// timeline, see DigitalPage/MainPage/MainDigitalPreview.jsx), the background, card
// and text colours and the heading font. The company's brand colours (brand.js) are applied
// on top of any look.
//
// Pages put lookFor(...).style on their outer element. That sets CSS variables which
// `C` in Cinematic/cinematic.js, the Tailwind colours `page`, `panel`, `band`, `fg`,
// `fg-strong`, `fg-muted` (tailwind.config.js) and inline styles read.
// Text on top of photos (cover, day intros) stays white in every look.

const FONT_SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const FONT_SERIF = "'Fraunces', Georgia, serif";

export const LOOKS = {
  dusk: {
    layout: "cinematic",
    label: "Dusk",
    description: "Cinematic layout: dark page, full-screen photos. Today's look.",
    light: false,
    swatch: { page: "#262827", panel: "#2E3130", text: "#F5F5F2" },
    vars: {
      "--page-rgb": "38 40 39",
      "--panel-rgb": "46 49 48",
      "--band-rgb": "32 34 33",
      "--fg-rgb": "245 245 242",
      "--fg-strong-rgb": "255 255 255",
      "--fg-muted-rgb": "174 178 175",
      "--heading-font": FONT_SANS,
      "--heading-weight": "700",
      "--hero-weight": "800",
      "--heading-tracking": "-0.01em",
      "--sidenav-bg": "rgba(32,34,33,0.55)",
      "--sidenav-line": "rgba(255,255,255,0.22)",
      "--sidenav-fg-rgb": "255 255 255",
      "--sidenav-shadow": "0 1px 6px rgba(0,0,0,0.6)",
    },
  },
  ivory: {
    layout: "journal",
    label: "Ivory",
    description: "Journal layout: warm light page, framed cover, serif titles, big photos.",
    light: true,
    swatch: { page: "#FAF7F1", panel: "#FFFFFF", text: "#2B2823" },
    vars: {
      "--page-rgb": "250 247 241",
      "--panel-rgb": "255 255 255",
      "--band-rgb": "242 237 227",
      "--fg-rgb": "43 40 35",
      "--fg-strong-rgb": "26 24 21",
      "--fg-muted-rgb": "112 105 94",
      "--heading-font": FONT_SERIF,
      "--heading-weight": "600",
      "--hero-weight": "600",
      "--heading-tracking": "-0.01em",
      "--sidenav-bg": "rgba(255,253,248,0.82)",
      "--sidenav-line": "rgba(43,40,35,0.14)",
      "--sidenav-fg-rgb": "43 40 35",
      "--sidenav-shadow": "none",
      "--photo-accent": "#F5F5F2", // small labels on photos stay light
    },
  },
  clean: {
    layout: "timeline",
    label: "Clean",
    description: "Timeline layout: bright page, full-width cover, days along a line.",
    light: true,
    swatch: { page: "#F6F7F9", panel: "#FFFFFF", text: "#181B20" },
    vars: {
      "--page-rgb": "246 247 249",
      "--panel-rgb": "255 255 255",
      "--band-rgb": "236 238 242",
      "--fg-rgb": "24 27 32",
      "--fg-strong-rgb": "10 12 16",
      "--fg-muted-rgb": "98 104 114",
      "--heading-font": FONT_SANS,
      "--heading-weight": "800",
      "--hero-weight": "800",
      "--heading-tracking": "-0.025em",
      "--sidenav-bg": "rgba(255,255,255,0.85)",
      "--sidenav-line": "rgba(24,27,32,0.12)",
      "--sidenav-fg-rgb": "24 27 32",
      "--sidenav-shadow": "none",
      "--photo-accent": "#F5F5F2", // small labels on photos stay light
    },
  },
};

export const DEFAULT_LOOK = "dusk";

/** The look for a guest itinerary, from the `client_info` the API sends. */
export function lookFor(clientInfo) {
  const key = LOOKS[clientInfo?.company_quote_style] ? clientInfo.company_quote_style : DEFAULT_LOOK;
  const look = LOOKS[key];
  return { key, ...look, style: { ...look.vars, colorScheme: look.light ? "light" : "dark" } };
}
