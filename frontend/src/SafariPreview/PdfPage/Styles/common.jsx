// Pieces shared by the three PDF designs (DuskPdf, IvoryPdf, CleanPdf).
//
// Page rules (Chromium print):
// - Every page has no top margin and a bottom margin where the backend draws the footer
//   (pdf_footer_html in Itinerary/pdf_view.py). `.sheet` starts a new page.
// - `.pad` adds the top/side space. Its top padding is repeated on every page the block runs
//   onto (box-decoration-break: clone), so a sheet can open with a full-bleed photo at the
//   very top of the page and still have a margin on its next pages.
// - `.pdf-full` is a whole page with no margins (covers): the CSS named page `full`.

export const BRAND = "rgb(var(--brand-rgb))";
export const BRAND_DARK = "rgb(var(--brand-dark-rgb))";
export const BRAND2 = "rgb(var(--brand2-rgb))";
export const brandA = (a) => `rgb(var(--brand-rgb) / ${a})`;

export const pageCss = (paper) => `
  @page { size: A4; margin: 0 0 58px 0; }
  @page full { margin: 0; }
  html, body { background: ${paper} !important; margin: 0; }
  .pdf-doc { width: 210mm; margin: 0 auto; -webkit-print-color-adjust: exact; print-color-adjust: exact;
             font-kerning: normal; text-rendering: geometricPrecision; }
  .pdf-full { page: full; position: relative; width: 210mm; height: 297mm; overflow: hidden; break-before: page; break-after: page; }
  .pdf-full:first-child, .pdf-doc > style + .pdf-full { break-before: auto; }
  .pdf-full:last-child { break-after: auto; height: 296mm; }
  .sheet { break-before: page; position: relative; }
  .pad { padding: 15mm 18mm 0; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  .keep { break-inside: avoid; }
  .pdf-doc h1, .pdf-doc h2, .pdf-doc h3, .pdf-doc h4 { break-after: avoid; }
  .pdf-doc img { display: block; }
  .cols-2 { column-count: 2; column-gap: 8mm; }
  .cols-2 > * { break-inside: avoid; }
  .hyph { hyphens: auto; -webkit-hyphens: auto; text-align: justify; }
  /* empty app boxes after the document (toasts) would otherwise start a blank last page */
  .Toastify, section[aria-label^="Notifications"] { display: none !important; }
  @media screen { .pdf-doc { box-shadow: 0 0 0 1px #ddd; } }
`;

/** Extra web fonts per design. Loaded only on the print page. */
export const FONT_URLS = {
  dusk: "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;0,700;0,900;1,400;1,600&display=block",
  ivory: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,400;1,500;1,600&family=EB+Garamond:ital,wght@0,400;0,500;0,600;1,400&display=block",
  clean: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800;900&family=Inter:wght@400;500;600;700&display=block",
};

/** Font faces to wait for before the PDF is taken (see DownloadPdf.jsx). */
export const FONT_FACES = {
  dusk: ["900 40px 'Playfair Display'", "italic 400 20px 'Playfair Display'", "700 20px 'Playfair Display'"],
  ivory: ["600 40px 'Cormorant Garamond'", "italic 500 20px 'Cormorant Garamond'", "400 14px 'EB Garamond'", "italic 400 14px 'EB Garamond'"],
  clean: ["900 40px 'Inter Tight'", "700 20px 'Inter Tight'", "400 14px 'Inter'", "600 14px 'Inter'"],
};

export const Photo = ({ src, className = "", style }) =>
  src ? (
    <img src={src} alt="" loading="eager" decoding="sync" className={`h-full w-full object-cover ${className}`} style={style} />
  ) : (
    <div className={`h-full w-full ${className}`} style={{ background: "rgba(0,0,0,0.08)", ...style }} />
  );

export function Logo({ m, className = "h-10", color = BRAND, style }) {
  if (m.logo) return <img src={m.logo} alt={m.company} className={`${className} w-auto object-contain`} style={style} />;
  return <span className="text-[13px] font-bold uppercase tracking-[0.2em]" style={{ color, ...style }}>{m.company}</span>;
}

export const webHost = (url) => (url || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/**
 * The route, drawn from the destinations' coordinates (used when the quote has no saved
 * Mapbox map). `look` sets the colours and font.
 */
export function RouteSketch({ route, look }) {
  const { stops, path } = route;
  if (!stops.length) return null;
  const { bg, grid, line = BRAND, dot = BRAND, label, font, halo = bg, dashed = true, gridStep = 10 } = look;
  const W = 600, H = 340, P = 52;
  const lats = stops.map((s) => s.lat), lngs = stops.map((s) => s.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const span = Math.max(maxLat - minLat, maxLng - minLng, 0.5);
  const scale = Math.min((W - 2 * P) / span, (H - 2 * P) / span);
  const cx = (minLng + maxLng) / 2, cy = (minLat + maxLat) / 2;
  const xy = (lat, lng) => [W / 2 + (lng - cx) * scale, H / 2 - (lat - cy) * scale];
  const pts = path.map(([la, ln]) => xy(la, ln).join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" style={{ background: bg }}>
      {grid &&
        Array.from({ length: gridStep + 1 }).map((_, i) => (
          <g key={i}>
            <line x1={(i * W) / gridStep} y1="0" x2={(i * W) / gridStep} y2={H} stroke={grid} strokeWidth="0.75" />
            <line x1="0" y1={(i * H) / gridStep} x2={W} y2={(i * H) / gridStep} stroke={grid} strokeWidth="0.75" />
          </g>
        ))}
      <polyline points={pts} fill="none" stroke={line} strokeWidth="2.5" strokeDasharray={dashed ? "7 6" : undefined} strokeLinecap="round" strokeLinejoin="round" />
      {stops.map((s) => {
        const [x, y] = xy(s.lat, s.lng);
        const right = x < W - 180;
        return (
          <g key={s.key}>
            <circle cx={x} cy={y} r="12" fill={dot} stroke={halo} strokeWidth="3" />
            <text x={x} y={y + 4.2} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#fff" fontFamily={font}>{s.number}</text>
            <text x={right ? x + 19 : x - 19} y={y + 4.5} textAnchor={right ? "start" : "end"} fontSize="13" fontWeight="700"
              fill={label} fontFamily={font} stroke={halo} strokeWidth="4" paintOrder="stroke">{s.name}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** The saved Mapbox map, else the drawn route. */
export function RouteMap({ m, look, className = "" }) {
  return (
    <div className={className}>
      {m.mapImage ? <img src={m.mapImage} alt="Route map" className="block w-full" /> : <RouteSketch route={m.route} look={look} />}
    </div>
  );
}

/** Letter font size that keeps a long Preview & Edit letter on one page. */
export const letterSize = (m, base) => {
  const chars = m.letter.join(" ").length;
  if (chars > 2200) return base - 2.5;
  if (chars > 1400) return base - 1.5;
  return base;
};

/*
 * Fit to one page. Sections marked `data-fit` are meant to fill one page (a day, the price
 * page …). Real quotes have longer texts than the design was drawn with, so before the PDF
 * is taken we measure each one; if it is too tall we first hide its `data-fit-drop` extras
 * (an optional extra photo), then shrink its `data-fit-body` just enough to fit (CSS zoom,
 * never below MIN_ZOOM). Much longer sections are left to run onto the next page as before.
 * Called by DownloadPdf.jsx after images and fonts are loaded.
 */
const PAGE_PX = 1123 - 58 - 6; // A4 height at 96 dpi, minus the footer margin and a little air
const MIN_ZOOM = 0.8;

export function fitSheets(root = document) {
  const result = [];
  root.querySelectorAll("[data-fit]").forEach((sheet) => {
    const height = () => sheet.getBoundingClientRect().height;
    let h = height();
    if (h <= PAGE_PX) return;
    const drops = sheet.querySelectorAll("[data-fit-drop]");
    drops.forEach((el) => { el.style.display = "none"; });
    const afterDrop = height();
    if (afterDrop <= PAGE_PX) { result.push({ sheet: sheet.dataset.fit, dropped: drops.length }); return; }
    const body = sheet.querySelector("[data-fit-body]");
    if (!body) return;
    const bodyH = body.getBoundingClientRect().height;
    const fixed = afterDrop - bodyH;
    const zoom = Math.floor(((PAGE_PX - fixed) / bodyH) * 100) / 100;
    if (zoom >= MIN_ZOOM) {
      body.style.zoom = String(zoom);
      result.push({ sheet: sheet.dataset.fit, dropped: drops.length, zoom });
    } else {
      drops.forEach((el) => { el.style.display = ""; }); // too long to fit anyway: keep everything
      result.push({ sheet: sheet.dataset.fit, overflow: true });
    }
  });
  return result;
}

/* Small "Photo credits" line for the back cover (free photos that must name the photographer). */
/**
 * The company's terms & conditions documents, on their own page(s) before the back cover. Text is printed in
 * full (it flows onto more pages if long); PDFs and website links are listed as clickable links. Each style
 * passes its own heading and colours. Hidden when the quote has none.
 */
export function TermsDocsPage({ m, heading, titleStyle, textStyle, linkColor, className = "" }) {
  const docs = m.documents || [];
  if (!docs.length) return null;
  const links = docs.filter((d) => d.kind !== "TEXT" && d.link);
  const texts = docs.filter((d) => d.kind === "TEXT" && d.text);
  return (
    <section className={`sheet ${className}`}>
      <div className="pad">
        {heading}
        {links.length > 0 && (
          <div className="keep mb-8 space-y-2">
            {links.map((d, i) => (
              <p key={`l-${i}`} className="text-[11px]" style={textStyle}>
                <span className="font-semibold" style={titleStyle}>{d.title}</span>
                <span style={{ opacity: 0.7 }}> · {d.category} · </span>
                <a href={d.link} style={{ color: linkColor, textDecoration: "underline", wordBreak: "break-all" }}>
                  {d.kind === "PDF" ? "Open the PDF" : d.link}
                </a>
              </p>
            ))}
          </div>
        )}
        {texts.map((d, i) => (
          <div key={`t-${i}`} className="mb-7">
            <p className="keep mb-2 text-[14px] font-semibold" style={titleStyle}>{d.title}</p>
            <div className="cols-2 whitespace-pre-line text-[9.5px] leading-[1.6]" style={textStyle}>{d.text}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Content Library videos of a day as links (a PDF can't play video). Hidden when there are none. */
export function VideoLinks({ videos, className = "", style, linkStyle }) {
  if (!videos?.length) return null;
  return (
    <p className={`keep text-[10px] leading-snug ${className}`} style={style}>
      {videos.map((v, i) => (
        <span key={v.url}>
          {i > 0 && "  ·  "}▶ <a href={v.url} style={{ textDecoration: "underline", ...linkStyle }}>Watch the video of {v.label}</a>
        </span>
      ))}
    </p>
  );
}

/** The company's own short text under an activity (Content Library), clamped to two lines. */
export function ActivityNote({ note, style }) {
  if (!note) return null;
  return <span className="mt-0.5 block line-clamp-2 text-[9px] leading-snug" style={style}>{note}</span>;
}

export function PhotoCredits({ m, className = "", style }) {
  if (!m.photoCredits?.length) return null;
  return (
    <p className={`text-[8px] leading-snug ${className}`} style={style}>
      Photo credits: {m.photoCredits.join(" · ")}
    </p>
  );
}
