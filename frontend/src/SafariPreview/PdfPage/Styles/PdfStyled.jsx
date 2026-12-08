// The guest itinerary PDF, in the company's style (Company.quote_style, see ../../looks.js):
//   dusk  → dark cover and chapter openers, light reading pages, bold sans titles
//   ivory → warm paper, framed cover photo, serif titles, stacked photos, lodge overview
//   clean → full-width cover photo, white pages, numbered chapters, days along a line
// Same content in all three (pdfModel.js). Company colours: `brand` (main) and `brand2`
// (second) from ../../brand.js. Kept light on purpose (no blur, grain or huge shadows) so
// Playwright renders it fast.
//
// Page rules: normal pages get a top/bottom margin where the backend's footer goes
// (Itinerary/pdf_view.py). The cover and `.pdf-full` pages are full-bleed (no margin).
import {
  BedDouble, CalendarDays, Check, Clock, Mail, MapPin, Phone, Globe, Users, X, Utensils, Plus, MessageCircle, Share2,
} from "lucide-react";
import { EXCLUDED, INCLUDED, TERMS, usd } from "./pdfModel";
import { money } from "../../DigitalPage/Cinematic/cinematic";
import { prettyTag, activityRows, placeOf } from "../../DigitalPage/Layouts/shared";

const SERIF = "'Fraunces', Georgia, serif";
const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";

/* Colours of the reading pages per style (the cover may differ). */
export const PDF_LOOKS = {
  dusk: {
    paper: "#FFFFFF", soft: "#F3F3F1", line: "#E2E2DE", ink: "#262827", ink2: "#1E201F",
    text: "#2E302F", strong: "#141615", muted: "#6B6F6D",
    head: { fontFamily: SANS, fontWeight: 800, letterSpacing: "-0.02em" },
  },
  ivory: {
    paper: "#FAF7F1", soft: "#F2EDE3", line: "#E3DACB", ink: "#2B2823", ink2: "#2B2823",
    text: "#3A362F", strong: "#1A1815", muted: "#7A7266",
    head: { fontFamily: SERIF, fontWeight: 600, letterSpacing: "-0.01em" },
  },
  clean: {
    paper: "#FFFFFF", soft: "#F4F5F8", line: "#E4E7EC", ink: "#181B20", ink2: "#0F1115",
    text: "#2A2F37", strong: "#0A0C10", muted: "#646B76",
    head: { fontFamily: SANS, fontWeight: 800, letterSpacing: "-0.03em" },
  },
};

const PAGE_CSS = (paper) => `
  @page { size: A4; margin: 50px 0 58px 0; }
  @page :first { margin: 0; }
  @page full { margin: 0; }
  html, body { background: ${paper} !important; margin: 0; }
  .pdf-doc { width: 210mm; margin: 0 auto; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .pdf-full { page: full; position: relative; width: 210mm; height: 297mm; overflow: hidden; break-after: page; }
  .pdf-full + .pdf-full, .pdf-chapter { break-before: page; }
  .pdf-full:last-child { break-after: auto; height: 296mm; }
  /* empty app boxes after the document (toasts) would otherwise start a blank last page */
  .Toastify, section[aria-label^="Notifications"] { display: none !important; }
  .pdf-keep { break-inside: avoid; }
  .pdf-pad { padding-left: 18mm; padding-right: 18mm; }
  .pdf-doc h1, .pdf-doc h2, .pdf-doc h3 { break-after: avoid; }
  .pdf-doc img { display: block; }
  @media screen { .pdf-doc { box-shadow: 0 0 0 1px #ddd; } }
`;

const brandA = (a) => `rgb(var(--brand-rgb) / ${a})`;
const BRAND = "rgb(var(--brand-rgb))";
const BRAND2 = "rgb(var(--brand2-rgb))";

/* ------------------------------------------------------------------ */
/* Small shared pieces                                                 */
/* ------------------------------------------------------------------ */

const Photo = ({ src, className = "", style }) =>
  src ? <img src={src} alt="" loading="eager" className={`h-full w-full object-cover ${className}`} style={style} /> : null;

function Kicker({ children, color = BRAND, className = "" }) {
  return (
    <p className={`text-[9.5px] font-bold uppercase tracking-[0.22em] ${className}`} style={{ color, fontFamily: SANS }}>
      {children}
    </p>
  );
}

function Facts({ m, L, dark = false, className = "" }) {
  const items = [
    ["Departure", m.start, CalendarDays],
    ["Return", m.end, CalendarDays],
    ["Duration", m.duration, Clock],
    ["Travellers", m.travellers, Users],
  ].filter((x) => x[1]);
  return (
    <div className={`grid gap-px ${className}`} style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)`, background: dark ? "rgba(255,255,255,0.14)" : L.line }}>
      {items.map(([label, value, Icon]) => (
        <div key={label} className="px-3.5 py-3" style={{ background: dark ? "rgba(20,22,21,0.72)" : L.paper }}>
          <p className="flex items-center gap-1.5 text-[8.5px] font-bold uppercase tracking-[0.18em]" style={{ color: dark ? BRAND2 : BRAND }}>
            <Icon className="h-3 w-3" /> {label}
          </p>
          <p className="mt-1 text-[12.5px] font-semibold" style={{ color: dark ? "#fff" : L.strong }}>{value}</p>
        </div>
      ))}
    </div>
  );
}

/** Chapter heading on a reading page, in the style's own way. */
function ChapterTitle({ style, L, number, kicker, title, intro }) {
  if (style === "dusk") {
    return (
      <div className="pdf-keep mb-7" style={{ background: L.ink }}>
        <div className="pdf-pad flex items-end justify-between gap-6 py-7">
          <div>
            <Kicker color={BRAND2}>{kicker}</Kicker>
            <h2 className="mt-2 text-[30px] leading-[1.05] text-white" style={L.head}>{title}</h2>
          </div>
          <span className="text-[44px] leading-none" style={{ ...L.head, color: "rgba(255,255,255,0.14)" }}>{String(number).padStart(2, "0")}</span>
        </div>
        <div className="h-[3px]" style={{ background: BRAND }} />
        {intro && <p className="pdf-pad bg-white pt-5 text-[12.5px] leading-relaxed" style={{ color: L.muted }}>{intro}</p>}
      </div>
    );
  }
  if (style === "ivory") {
    return (
      <div className="pdf-keep pdf-pad mb-8 pt-2 text-center">
        <Kicker>{kicker}</Kicker>
        <h2 className="mt-2 text-[32px] leading-tight" style={{ ...L.head, color: L.strong }}>{title}</h2>
        <div className="mx-auto mt-4 flex items-center justify-center gap-2">
          <span className="h-px w-14" style={{ background: brandA(0.5) }} />
          <span className="h-1.5 w-1.5 rotate-45" style={{ background: BRAND }} />
          <span className="h-px w-14" style={{ background: brandA(0.5) }} />
        </div>
        {intro && <p className="mx-auto mt-4 max-w-[140mm] text-[13px] italic leading-relaxed" style={{ color: L.muted, fontFamily: SERIF }}>{intro}</p>}
      </div>
    );
  }
  return (
    <div className="pdf-keep pdf-pad mb-7 pt-1">
      <div className="flex items-baseline gap-4">
        <span className="text-[13px] font-extrabold tabular-nums" style={{ color: BRAND }}>{String(number).padStart(2, "0")}</span>
        <span className="h-px flex-1" style={{ background: L.line }} />
        <Kicker color={L.muted}>{kicker}</Kicker>
      </div>
      <h2 className="mt-3 text-[34px] leading-[1.02]" style={{ ...L.head, color: L.strong }}>{title}</h2>
      {intro && <p className="mt-3 max-w-[150mm] text-[12.5px] leading-relaxed" style={{ color: L.muted }}>{intro}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Covers                                                              */
/* ------------------------------------------------------------------ */

function Logo({ m, light = false, className = "h-10" }) {
  if (m.logo) return <img src={m.logo} alt={m.company} className={`${className} w-auto object-contain`} />;
  return <p className="text-[13px] font-bold uppercase tracking-[0.2em]" style={{ color: light ? "#fff" : BRAND }}>{m.company}</p>;
}

function Cover({ style, m, L }) {
  if (style === "dusk") {
    return (
      <section className="pdf-full" style={{ background: L.ink }}>
        <Photo src={m.coverPhoto} className="absolute inset-0" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(20,22,21,0.55) 0%, rgba(20,22,21,0.05) 30%, rgba(20,22,21,0.35) 55%, rgba(20,22,21,0.94) 82%)" }} />
        <div className="absolute left-[18mm] right-[18mm] top-[16mm] flex items-start justify-between">
          <div className="rounded-sm bg-white/95 px-3 py-2"><Logo m={m} className="h-9" /></div>
          {m.code && <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/80">№ {m.code}</p>}
        </div>
        <div className="absolute bottom-[20mm] left-[18mm] right-[18mm]">
          <Kicker color={BRAND2}>Prepared for {m.guest}</Kicker>
          <h1 className="mt-3 text-[46px] leading-[1.02] text-white" style={L.head}>{m.title}</h1>
          {m.countries && <p className="mt-3 text-[13px] text-white/75">{m.countries}</p>}
          <div className="mt-4 h-[3px] w-24" style={{ background: BRAND }} />
          <Facts m={m} L={L} dark className="mt-7" />
        </div>
      </section>
    );
  }
  if (style === "ivory") {
    return (
      <section className="pdf-full" style={{ background: L.paper }}>
        <div className="absolute inset-[9mm] border" style={{ borderColor: brandA(0.45) }} />
        <div className="absolute inset-[11mm] border" style={{ borderColor: brandA(0.2) }} />
        <div className="absolute left-0 right-0 top-[22mm] flex flex-col items-center text-center">
          <Logo m={m} className="h-11" />
          <Kicker className="mt-6">A journey prepared for {m.guest}</Kicker>
          <h1 className="mt-3 max-w-[160mm] text-[40px] leading-[1.08]" style={{ ...L.head, color: L.strong }}>{m.title}</h1>
          {m.countries && <p className="mt-2 text-[13px] italic" style={{ color: L.muted, fontFamily: SERIF }}>{m.countries}</p>}
        </div>
        <div className="absolute left-[24mm] right-[24mm] top-[100mm] h-[128mm] bg-white p-[3mm]" style={{ boxShadow: "0 1px 0 rgba(0,0,0,0.04), 0 6px 18px -10px rgba(60,45,20,0.35)" }}>
          <Photo src={m.coverPhoto} />
        </div>
        <div className="absolute bottom-[22mm] left-[24mm] right-[24mm]">
          <Facts m={m} L={{ ...L, paper: L.paper }} />
          {m.code && <p className="mt-4 text-center text-[10px] uppercase tracking-[0.24em]" style={{ color: L.muted }}>Reference {m.code}</p>}
        </div>
      </section>
    );
  }
  return (
    <section className="pdf-full" style={{ background: L.paper }}>
      <div className="absolute left-0 right-0 top-0 h-[172mm]">
        <Photo src={m.coverPhoto} />
        <div className="absolute left-[18mm] top-[14mm] rounded-md bg-white px-3 py-2"><Logo m={m} className="h-9" /></div>
      </div>
      <div className="absolute left-0 right-0 top-[172mm] h-[5px]" style={{ background: `linear-gradient(90deg, ${BRAND} 0 70%, ${BRAND2} 70% 100%)` }} />
      <div className="absolute left-[18mm] right-[18mm] top-[186mm]">
        <div className="flex items-center gap-3">
          <span className="rounded-sm px-2 py-1 text-[9.5px] font-bold uppercase tracking-[0.16em] text-white" style={{ background: BRAND }}>Tour proposal</span>
          {m.code && <span className="text-[10px] font-semibold tracking-[0.12em]" style={{ color: L.muted }}>{m.code}</span>}
        </div>
        <h1 className="mt-4 text-[42px] leading-[1.0]" style={{ ...L.head, color: L.strong }}>{m.title}</h1>
        <p className="mt-3 text-[13px]" style={{ color: L.muted }}>Prepared for <strong style={{ color: L.strong }}>{m.guest}</strong>{m.countries ? ` · ${m.countries}` : ""}</p>
      </div>
      <div className="absolute bottom-[20mm] left-[18mm] right-[18mm]">
        <Facts m={m} L={L} className="rounded-md border" />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Letter, pricing, terms, extras, summary, map, about                 */
/* ------------------------------------------------------------------ */

function Letter({ style, m, L }) {
  const ivory = style === "ivory";
  return (
    <section className="pdf-chapter pdf-pad pt-[10mm]">
      <div className="mx-auto max-w-[150mm]">
        <Kicker>{style === "clean" ? "A note before you read" : "Welcome"}</Kicker>
        <p className="mt-4 text-[22px]" style={{ ...L.head, fontWeight: ivory ? 500 : 700, color: L.strong }}>{m.greeting}</p>
        <div className="mt-5 space-y-4 text-[13.5px] leading-[1.75]" style={{ color: L.text, fontFamily: ivory ? SERIF : SANS }}>
          {m.letter.map((p, i) => <p key={i}>{p}</p>)}
        </div>
        {m.agent && (
          <div className="mt-8 border-t pt-4" style={{ borderColor: L.line }}>
            <p className="text-[9px] font-bold uppercase tracking-[0.2em]" style={{ color: L.muted }}>Warm regards</p>
            <p className="mt-1 text-[16px]" style={{ ...L.head, fontWeight: 700, color: L.strong }}>{m.agent}</p>
            {m.agentCompany && <p className="text-[11.5px]" style={{ color: L.muted }}>{m.agentCompany}</p>}
          </div>
        )}
      </div>
    </section>
  );
}

function ListPanel({ ok, title, items, L, style }) {
  const color = ok ? BRAND : "#9C5B3C";
  const Icon = ok ? Check : X;
  return (
    <div className="pdf-keep p-5" style={{ background: style === "dusk" ? L.soft : L.paper, border: style === "dusk" ? "none" : `1px solid ${L.line}`, borderRadius: style === "clean" ? 8 : 0 }}>
      <p className="mb-3 text-[15px]" style={{ ...L.head, fontWeight: 700, color: L.strong }}>{title}</p>
      <ul className="space-y-2">
        {items.map((t) => (
          <li key={t} className="flex gap-2.5 text-[11.5px] leading-snug" style={{ color: L.text }}>
            <Icon className="mt-[1px] h-3.5 w-3.5 shrink-0" style={{ color }} strokeWidth={2.5} /> {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Pricing({ style, m, L }) {
  return (
    <section className="pdf-chapter">
      <ChapterTitle style={style} L={L} number={1} kicker="Your investment" title="Pricing & details"
        intro={`What your journey includes, what it does not, and its price for ${m.travellers || "your group"}.`} />
      <div className="pdf-pad">
        <div className="pdf-keep grid grid-cols-3 overflow-hidden" style={{ borderRadius: style === "clean" ? 10 : 0, border: style === "dusk" ? "none" : `1px solid ${L.line}` }}>
          <div className="p-5" style={{ background: style === "dusk" ? L.soft : L.paper }}>
            <Kicker color={L.muted}>Travellers</Kicker>
            <p className="mt-2 text-[17px]" style={{ ...L.head, fontWeight: 700, color: L.strong }}>{m.travellers || "—"}</p>
          </div>
          <div className="p-5" style={{ background: style === "dusk" ? L.soft : L.paper, borderLeft: `1px solid ${L.line}` }}>
            <Kicker color={L.muted}>Per person</Kicker>
            <p className="mt-2 text-[17px]" style={{ ...L.head, fontWeight: 700, color: L.strong }}>{m.perPerson ? usd(m.perPerson) : "—"}</p>
          </div>
          <div className="p-5 text-white" style={{ background: style === "dusk" ? L.ink : BRAND }}>
            <Kicker color={style === "dusk" ? BRAND2 : "rgba(255,255,255,0.8)"}>Total price</Kicker>
            <p className="mt-2 text-[22px] leading-none" style={{ ...L.head, color: "#fff" }}>{m.total ? usd(m.total) : "—"}</p>
            <p className="mt-1.5 text-[9.5px] opacity-75">USD, all travellers</p>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-5">
          <ListPanel ok title="Included" items={INCLUDED} L={L} style={style} />
          <ListPanel ok={false} title="Not included" items={EXCLUDED} L={L} style={style} />
        </div>
      </div>
    </section>
  );
}

function Terms({ style, m, L }) {
  return (
    <section className="pdf-chapter">
      <ChapterTitle style={style} L={L} number={2} kicker="Booking" title="Terms & payment"
        intro="To confirm and secure your safari, the following terms apply." />
      <div className="pdf-pad space-y-0">
        {TERMS.map((t, i) => (
          <div key={t.title} className="pdf-keep grid grid-cols-[46mm_1fr] gap-6 border-t py-4" style={{ borderColor: L.line }}>
            <p className="text-[13.5px]" style={{ ...L.head, fontWeight: 700, color: L.strong }}>
              <span className="mr-2 text-[11px]" style={{ color: BRAND }}>{String(i + 1).padStart(2, "0")}</span>{t.title}
            </p>
            <p className="text-[12px] leading-relaxed" style={{ color: L.text }}>{t.text}</p>
          </div>
        ))}
        <div className="border-t" style={{ borderColor: L.line }} />
      </div>
    </section>
  );
}

function Extras({ style, m, L }) {
  if (!m.extras.length) return null;
  return (
    <section className="pdf-chapter">
      <ChapterTitle style={style} L={L} number={3} kicker="Add to your trip" title="Optional extras"
        intro="Not in the total price. Tell us which ones you would like and we add them to your booking." />
      <div className="pdf-pad">
        <table className="w-full border-collapse text-left text-[11.5px]" style={{ color: L.text }}>
          <thead>
            <tr style={{ color: L.muted }}>
              {["Day", "Extra", "Where", "Price"].map((h) => (
                <th key={h} className="border-b pb-2 text-[9px] font-bold uppercase tracking-[0.16em]" style={{ borderColor: L.line }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.extras.map((x) => (
              <tr key={x.key} className="pdf-keep">
                <td className="whitespace-nowrap border-b py-2.5 pr-3 font-semibold" style={{ borderColor: L.line, color: BRAND }}>{x.dayLabel}</td>
                <td className="border-b py-2.5 pr-3 font-semibold" style={{ borderColor: L.line, color: L.strong }}>{x.name}</td>
                <td className="border-b py-2.5 pr-3" style={{ borderColor: L.line }}>{x.place}</td>
                <td className="whitespace-nowrap border-b py-2.5 text-right font-semibold" style={{ borderColor: L.line, color: L.strong }}>{x.price}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Route drawn from the destinations' coordinates (used when there's no saved Mapbox map). */
function RouteSketch({ route, L }) {
  const { stops, path } = route;
  if (!stops.length) return null;
  const W = 600, H = 360, P = 46;
  const lats = stops.map((s) => s.lat), lngs = stops.map((s) => s.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const span = Math.max(maxLat - minLat, maxLng - minLng, 0.5);
  const scale = Math.min((W - 2 * P) / span, (H - 2 * P) / span);
  const cx = (minLng + maxLng) / 2, cy = (minLat + maxLat) / 2;
  const xy = (lat, lng) => [W / 2 + (lng - cx) * scale, H / 2 - (lat - cy) * scale];
  const line = path.map(([la, ln]) => xy(la, ln).join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" style={{ background: L.soft }}>
      {Array.from({ length: 11 }).map((_, i) => (
        <line key={`v${i}`} x1={(i * W) / 10} y1="0" x2={(i * W) / 10} y2={H} stroke={L.line} strokeWidth="1" />
      ))}
      {Array.from({ length: 7 }).map((_, i) => (
        <line key={`h${i}`} x1="0" y1={(i * H) / 6} x2={W} y2={(i * H) / 6} stroke={L.line} strokeWidth="1" />
      ))}
      <polyline points={line} fill="none" stroke={BRAND} strokeWidth="3" strokeDasharray="8 6" strokeLinecap="round" strokeLinejoin="round" />
      {stops.map((s) => {
        const [x, y] = xy(s.lat, s.lng);
        const right = x < W - 170;
        return (
          <g key={s.key}>
            <circle cx={x} cy={y} r="13" fill={BRAND} stroke="#fff" strokeWidth="3" />
            <text x={x} y={y + 4.5} textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff" fontFamily={SANS}>{s.number}</text>
            <text x={right ? x + 20 : x - 20} y={y + 4.5} textAnchor={right ? "start" : "end"} fontSize="13" fontWeight="700" fill={L.strong} fontFamily={SANS}
              stroke={L.soft} strokeWidth="4" paintOrder="stroke">{s.name}</text>
          </g>
        );
      })}
    </svg>
  );
}

function RouteAndSummary({ style, m, L }) {
  return (
    <section className="pdf-chapter">
      <ChapterTitle style={style} L={L} number={m.extras.length ? 4 : 3} kicker="At a glance" title="Your route"
        intro={`${m.duration}${m.start ? ` · ${m.start} to ${m.end}` : ""}`} />
      <div className="pdf-pad">
        <div className="pdf-keep overflow-hidden" style={{ border: `1px solid ${L.line}`, borderRadius: style === "clean" ? 10 : 0, padding: style === "ivory" ? "3mm" : 0, background: style === "ivory" ? "#fff" : "transparent" }}>
          {m.mapImage ? <img src={m.mapImage} alt="Route map" className="w-full" /> : <RouteSketch route={m.route} L={L} />}
        </div>
        <table className="mt-7 w-full border-collapse text-left text-[11px]" style={{ color: L.text }}>
          <thead>
            <tr style={{ color: L.muted }}>
              {["Days", "Destination", "Accommodation", "Rooms", "Meals"].map((h) => (
                <th key={h} className="border-b pb-2 pr-3 text-[9px] font-bold uppercase tracking-[0.16em]" style={{ borderColor: L.line }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.days.map(({ day, parts, label, nights }) => (
              <tr key={day.id} className="pdf-keep align-top">
                <td className="whitespace-nowrap border-b py-2.5 pr-3 font-bold" style={{ borderColor: L.line, color: BRAND }}>{label.replace("Day ", "")}</td>
                <td className="border-b py-2.5 pr-3 font-semibold" style={{ borderColor: L.line, color: L.strong }}>{parts.dest.name || "—"}</td>
                <td className="border-b py-2.5 pr-3" style={{ borderColor: L.line }}>
                  {parts.acc ? <>{parts.acc.name}<span className="block text-[9.5px]" style={{ color: L.muted }}>{nights}</span></> : "—"}
                </td>
                <td className="border-b py-2.5 pr-3" style={{ borderColor: L.line }}>{parts.rooms || "—"}</td>
                <td className="border-b py-2.5" style={{ borderColor: L.line }}>{parts.meals.join(", ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Day by day                                                          */
/* ------------------------------------------------------------------ */

function DayList({ rows, optional, parts, L, compact = false }) {
  return (
    <div className="space-y-3">
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map(({ key, a, text, place }) => (
            <li key={key} className="flex gap-2 text-[11.5px] leading-snug" style={{ color: L.text }}>
              <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: BRAND }} />
              <span>
                {a?.moment_display && <span className="mr-1.5 text-[9px] font-bold uppercase tracking-[0.14em]" style={{ color: L.muted }}>{a.moment_display}</span>}
                {a ? a.activity_type_name : text}
                {(a ? placeOf(a) : place) && <>, <strong style={{ color: L.strong }}>{a ? placeOf(a) : place}</strong></>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {parts.meals.length > 0 && (
        <p className="flex items-center gap-2 text-[11.5px]" style={{ color: L.text }}>
          <Utensils className="h-3.5 w-3.5 shrink-0" style={{ color: BRAND }} /> {parts.meals.join(", ")}
        </p>
      )}
      {(optional.length > 0 || parts.optionalMeals.length > 0) && !compact && (
        <div className="border-t pt-2.5" style={{ borderColor: L.line }}>
          <p className="text-[9px] font-bold uppercase tracking-[0.16em]" style={{ color: L.muted }}>Optional (extra cost)</p>
          {optional.map((a) => (
            <p key={a.id} className="mt-1.5 flex gap-1.5 text-[11px]" style={{ color: L.text }}>
              <Plus className="mt-[1px] h-3 w-3 shrink-0" style={{ color: BRAND }} />
              <span>{a.activity_type_name}{Number(a.optional_activity_price) > 0 && <strong style={{ color: L.strong }}> · {money(a.optional_activity_price)}</strong>}</span>
            </p>
          ))}
          {parts.optionalMeals.map((x) => (
            <p key={x.id} className="mt-1.5 flex gap-1.5 text-[11px]" style={{ color: L.text }}>
              <Plus className="mt-[1px] h-3 w-3 shrink-0" style={{ color: BRAND }} />
              <span>{x.meal_name}{Number(x.price) > 0 && <strong style={{ color: L.strong }}> · {money(x.price)} pp</strong>}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function LodgeCard({ parts, nights, L, style }) {
  if (!parts.acc) return null;
  const photo = parts.lodgePhotos[0];
  return (
    <div className="pdf-keep mt-5 grid grid-cols-[52mm_1fr] overflow-hidden" style={{ background: style === "dusk" ? L.soft : style === "ivory" ? "#fff" : L.soft, border: style === "ivory" ? `1px solid ${L.line}` : "none", borderRadius: style === "clean" ? 8 : 0 }}>
      <div className="h-[34mm]">{photo ? <Photo src={photo} /> : <div className="h-full" style={{ background: L.line }} />}</div>
      <div className="p-4">
        <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em]" style={{ color: BRAND }}>
          <BedDouble className="h-3 w-3" /> Your stay · {nights}
        </p>
        <p className="mt-1 text-[15px] leading-tight" style={{ ...L.head, fontWeight: 700, color: L.strong }}>{parts.acc.name}</p>
        <p className="mt-1 text-[10.5px]" style={{ color: L.muted }}>{[prettyTag(parts.acc.tag_label), parts.acc.location, parts.rooms].filter(Boolean).join(" · ")}</p>
      </div>
    </div>
  );
}

const lodgeText = (day) => (day.accommodation_description || "").split(/\n+/).map((p) => p.trim()).filter(Boolean);

function DayBlock({ style, item, L, first }) {
  const { day, parts, label, nights } = item;
  const rows = activityRows(day, parts);
  const story = parts.story;
  const lodgeStory = lodgeText(day).slice(0, 1);

  if (style === "dusk") {
    return (
      <article className={`${first ? "" : "pdf-chapter"} pdf-pad`}>
        <div className="pdf-keep relative h-[78mm] overflow-hidden" style={{ background: L.ink }}>
          <Photo src={parts.photos[0]} />
          <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(20,22,21,0) 35%, rgba(20,22,21,0.88) 100%)" }} />
          <div className="absolute bottom-5 left-6 right-6">
            <span className="inline-block px-2 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white" style={{ background: BRAND }}>{label}</span>
            <h3 className="mt-2 text-[28px] leading-tight text-white" style={L.head}>{parts.dest.name || "Day at leisure"}</h3>
            <p className="mt-1 text-[11px] text-white/75">{[day.date_display, parts.dest.location].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-[1fr_62mm] gap-7">
          <div className="space-y-3 text-[12px] leading-[1.7]" style={{ color: L.text }}>
            {story.map((p, i) => <p key={i}>{p}</p>)}
            {lodgeStory.map((p, i) => <p key={`l${i}`} style={{ color: L.muted }}>{p}</p>)}
          </div>
          <div className="pdf-keep self-start p-4" style={{ background: L.soft, borderTop: `3px solid ${BRAND}` }}>
            <p className="mb-3 text-[9px] font-bold uppercase tracking-[0.18em]" style={{ color: L.muted }}>Today</p>
            <DayList rows={rows} optional={parts.optional} parts={parts} L={L} />
          </div>
        </div>
        {parts.photos.length > 1 && (
          <div className="pdf-keep mt-5 grid grid-cols-2 gap-3">
            {parts.photos.slice(1, 3).map((src) => <div key={src} className="h-[44mm]"><Photo src={src} /></div>)}
          </div>
        )}
        <LodgeCard parts={parts} nights={nights} L={L} style={style} />
      </article>
    );
  }

  if (style === "ivory") {
    return (
      <article className={`${first ? "" : "pdf-chapter"} pdf-pad`}>
        <div className="pdf-keep text-center">
          <Kicker>{label}{day.date_display ? ` · ${day.date_display}` : ""}</Kicker>
          <h3 className="mt-2 text-[30px] leading-tight" style={{ ...L.head, color: L.strong }}>{parts.dest.name || "Day at leisure"}</h3>
          {parts.dest.location && <p className="mt-1 text-[12px] italic" style={{ color: L.muted, fontFamily: SERIF }}>{parts.dest.location}</p>}
          <div className="mx-auto mt-4 h-px w-16" style={{ background: brandA(0.6) }} />
        </div>
        <div className="pdf-keep mt-6 grid grid-cols-[1.35fr_1fr] gap-3">
          <div className="h-[70mm] bg-white p-[2mm]" style={{ border: `1px solid ${L.line}` }}><Photo src={parts.photos[0]} /></div>
          <div className="grid content-start gap-3">
            {(parts.photos.slice(1, 3).length ? parts.photos.slice(1, 3) : parts.lodgePhotos.slice(0, 2)).map((src) => (
              <div key={src} className="h-[33.5mm] bg-white p-[2mm]" style={{ border: `1px solid ${L.line}` }}><Photo src={src} /></div>
            ))}
          </div>
        </div>
        <div className="mt-6 grid grid-cols-[1fr_60mm] gap-8">
          <div className="space-y-3 text-[12.5px] leading-[1.75]" style={{ color: L.text, fontFamily: SERIF }}>
            {story.map((p, i) => <p key={i} className={i === 0 ? "first-letter:float-left first-letter:mr-1.5 first-letter:text-[38px] first-letter:leading-[0.9]" : ""}>{p}</p>)}
          </div>
          <div className="pdf-keep self-start border-l pl-5" style={{ borderColor: brandA(0.4) }}>
            <p className="mb-3 text-[9px] font-bold uppercase tracking-[0.18em]" style={{ color: BRAND }}>The day</p>
            <DayList rows={rows} optional={parts.optional} parts={parts} L={L} />
          </div>
        </div>
        {parts.acc && (
          <div className="pdf-keep mt-6 bg-white p-5" style={{ border: `1px solid ${L.line}` }}>
            <div className="grid grid-cols-[48mm_1fr] gap-5">
              <div className="h-[34mm]"><Photo src={parts.lodgePhotos[0]} /></div>
              <div>
                <Kicker>Where you stay · {nights}</Kicker>
                <p className="mt-1.5 text-[18px] leading-tight" style={{ ...L.head, color: L.strong }}>{parts.acc.name}</p>
                <p className="mt-1 text-[10.5px]" style={{ color: L.muted }}>{[prettyTag(parts.acc.tag_label), parts.acc.location, parts.rooms].filter(Boolean).join(" · ")}</p>
                {lodgeStory.map((p, i) => <p key={i} className="mt-2 line-clamp-4 text-[11px] leading-relaxed" style={{ color: L.text, fontFamily: SERIF }}>{p}</p>)}
              </div>
            </div>
          </div>
        )}
      </article>
    );
  }

  // clean: days along a line
  return (
    <article className="pdf-pad grid grid-cols-[20mm_1fr] gap-5">
      <div className="relative">
        <div className="pdf-keep text-center">
          <p className="text-[8.5px] font-bold uppercase tracking-[0.16em]" style={{ color: L.muted }}>Day</p>
          <p className="text-[30px] leading-none" style={{ ...L.head, color: BRAND }}>{day.day_number}</p>
          {parts.nights > 1 && <p className="mt-0.5 text-[9px] font-semibold" style={{ color: L.muted }}>to {day.day_number + parts.nights - 1}</p>}
        </div>
        <div className="absolute bottom-0 left-1/2 top-[19mm] w-[2px] -translate-x-1/2" style={{ background: L.line }} />
      </div>
      <div className="pb-10">
        <div className="pdf-keep">
          <p className="text-[10px] font-semibold" style={{ color: L.muted }}>{[day.date_display, parts.dest.location].filter(Boolean).join(" · ")}</p>
          <h3 className="mt-1 text-[26px] leading-tight" style={{ ...L.head, color: L.strong }}>{parts.dest.name || "Day at leisure"}</h3>
          <div className="mt-4 h-[66mm] overflow-hidden rounded-lg"><Photo src={parts.photos[0]} /></div>
        </div>
        <div className="mt-5 space-y-3 text-[12px] leading-[1.7]" style={{ color: L.text }}>
          {story.map((p, i) => <p key={i}>{p}</p>)}
        </div>
        <div className="pdf-keep mt-5 rounded-lg border p-4" style={{ borderColor: L.line }}>
          <DayList rows={rows} optional={parts.optional} parts={parts} L={L} />
        </div>
        <LodgeCard parts={parts} nights={nights} L={L} style={style} />
      </div>
    </article>
  );
}

/** Dusk: a dark full page before the days, with the list of days. */
function DaysOpener({ m, L, number }) {
  const photo = m.days.map((d) => d.parts.photos[0]).filter(Boolean)[1] || m.coverPhoto;
  return (
    <section className="pdf-full" style={{ background: L.ink }}>
      <div className="absolute left-0 right-0 top-0 h-[150mm]"><Photo src={photo} style={{ opacity: 0.85 }} /></div>
      <div className="absolute left-0 right-0 top-[60mm] h-[90mm]" style={{ background: `linear-gradient(180deg, rgba(38,40,39,0) 0%, ${L.ink} 100%)` }} />
      <div className="absolute left-[18mm] right-[18mm] top-[120mm]">
        <Kicker color={BRAND2}>Chapter {String(number).padStart(2, "0")}</Kicker>
        <h2 className="mt-2 text-[48px] leading-none text-white" style={L.head}>Day by day</h2>
        <div className="mt-4 h-[3px] w-24" style={{ background: BRAND }} />
        <div className="mt-8 grid grid-cols-2 gap-x-8">
          {m.days.map(({ day, parts, label }) => (
            <div key={day.id} className="flex items-baseline gap-3 border-b py-2.5" style={{ borderColor: "rgba(255,255,255,0.12)" }}>
              <span className="w-[16mm] shrink-0 text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: BRAND2 }}>{label}</span>
              <span className="text-[12.5px] font-semibold text-white">{parts.dest.name || "—"}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function DayByDay({ style, m, L, number }) {
  if (style === "dusk") {
    return (
      <>
        <DaysOpener m={m} L={L} number={number} />
        <div className="pt-[2mm]">
          {m.days.map((item, i) => <DayBlock key={item.day.id} style={style} item={item} L={L} first={i === 0} />)}
        </div>
      </>
    );
  }
  return (
    <section className="pdf-chapter">
      <ChapterTitle style={style} L={L} number={number} kicker="Your journey" title="Day by day" />
      {m.days.map((item, i) => <DayBlock key={item.day.id} style={style} item={item} L={L} first={i === 0} />)}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* About + back cover                                                  */
/* ------------------------------------------------------------------ */

const CONTACT_ICON = { Address: MapPin, Phone, WhatsApp: MessageCircle, Email: Mail, Website: Globe };

function About({ style, m, L, number }) {
  return (
    <section className="pdf-chapter">
      <ChapterTitle style={style} L={L} number={number} kicker="Get in touch" title={`About ${m.company || "us"}`}
        intro={m.ci.company_about || `Questions, changes or ready to book? ${m.agent || "Our team"} is happy to help.`} />
      <div className="pdf-pad grid grid-cols-2 gap-5">
        {m.contacts.map((c) => {
          const Icon = CONTACT_ICON[c.label] || Globe;
          return (
            <div key={c.label} className="pdf-keep flex gap-3 p-4" style={{ background: style === "ivory" ? "#fff" : L.soft, border: style === "ivory" ? `1px solid ${L.line}` : "none", borderRadius: style === "clean" ? 8 : 0 }}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white" style={{ background: BRAND }}><Icon className="h-4 w-4" /></span>
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-[0.16em]" style={{ color: L.muted }}>{c.label}</p>
                <p className="mt-0.5 break-words text-[12px] font-semibold" style={{ color: L.strong }}>{c.value}</p>
              </div>
            </div>
          );
        })}
        {m.socials.length > 0 && (
          <div className="pdf-keep col-span-2 flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-4" style={{ borderColor: L.line }}>
            <Share2 className="h-4 w-4" style={{ color: BRAND }} />
            {m.socials.map((s) => (
              <span key={s.url} className="text-[11.5px]" style={{ color: L.text }}>
                <strong style={{ color: L.strong }}>{s.name}</strong> {s.handle || s.url.replace(/^https?:\/\/(www\.)?/, "")}
              </span>
            ))}
          </div>
        )}
        {m.agent && (
          <div className="pdf-keep col-span-2 mt-2 p-5" style={{ background: style === "dusk" ? L.ink : brandA(0.08), borderRadius: style === "clean" ? 8 : 0 }}>
            <p className="text-[9px] font-bold uppercase tracking-[0.18em]" style={{ color: style === "dusk" ? BRAND2 : BRAND }}>Your safari planner</p>
            <p className="mt-1 text-[18px]" style={{ ...L.head, color: style === "dusk" ? "#fff" : L.strong }}>{m.agent}</p>
            {m.agentCompany && <p className="text-[11px]" style={{ color: style === "dusk" ? "rgba(255,255,255,0.7)" : L.muted }}>{m.agentCompany}</p>}
          </div>
        )}
      </div>
    </section>
  );
}

function BackCover({ style, m, L }) {
  const dark = style === "dusk";
  return (
    <section className="pdf-full flex flex-col items-center justify-center text-center" style={{ background: dark ? L.ink : style === "clean" ? L.paper : L.paper }}>
      {style === "ivory" && <div className="absolute inset-[9mm] border" style={{ borderColor: brandA(0.45) }} />}
      {style === "clean" && <div className="absolute left-0 right-0 top-0 h-[5px]" style={{ background: `linear-gradient(90deg, ${BRAND} 0 70%, ${BRAND2} 70% 100%)` }} />}
      <div className={dark ? "rounded-sm bg-white/95 px-4 py-3" : ""}><Logo m={m} className="h-14" /></div>
      <h2 className="mt-10 max-w-[150mm] text-[34px] leading-tight" style={{ ...L.head, color: dark ? "#fff" : L.strong }}>We look forward to welcoming you</h2>
      <div className="mt-5 h-[3px] w-20" style={{ background: BRAND }} />
      <p className="mt-6 max-w-[130mm] text-[12.5px] leading-relaxed" style={{ color: dark ? "rgba(255,255,255,0.72)" : L.muted }}>
        {m.title}{m.code ? ` · ${m.code}` : ""}
      </p>
      <p className="mt-2 text-[11.5px]" style={{ color: dark ? "rgba(255,255,255,0.6)" : L.muted }}>
        {[m.ci.company_email, m.ci.company_phone, m.ci.company_website?.replace(/^https?:\/\//, "").replace(/\/$/, "")].filter(Boolean).join("  ·  ")}
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */

export default function PdfStyled({ style, m, brandStyle }) {
  const L = PDF_LOOKS[style] || PDF_LOOKS.dusk;
  // chapters: 1 pricing, 2 terms, 3 extras (when there are any), then route, days, about
  const daysNo = m.extras.length ? 5 : 4;
  const aboutNo = daysNo + 1;
  return (
    <div className="pdf-doc" style={{ ...brandStyle, background: L.paper, color: L.text, fontFamily: SANS }}>
      <style>{PAGE_CSS(L.paper)}</style>
      <Cover style={style} m={m} L={L} />
      <Letter style={style} m={m} L={L} />
      <Pricing style={style} m={m} L={L} />
      <Terms style={style} m={m} L={L} />
      <Extras style={style} m={m} L={L} />
      <RouteAndSummary style={style} m={m} L={L} />
      <DayByDay style={style} m={m} L={L} number={daysNo} />
      <About style={style} m={m} L={L} number={aboutNo} />
      <BackCover style={style} m={m} L={L} />
    </div>
  );
}
