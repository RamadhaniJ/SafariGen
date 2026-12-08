// Style design (manager menu → Style design).
//
// Pick the style of the guests' itinerary web page and the company's brand colours.
// Each style thumbnail is the real guest page of one of the company's quotes, shown
// small in a frame (?style=…&embed=1, nothing is saved until "Save"). The big preview
// on the right is the same page at a readable size, and can be scrolled.
// Without any quote yet, simple drawings of each style are shown instead.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Check, ExternalLink, LayoutTemplate, Loader2, Palette, Save, Info, RotateCcw } from "lucide-react";
import api from "../../Apis/api";
import GlobalLoader from "../../Component/Loader";
import { DEFAULTS, brandTheme, contrastWithWhite, isHex } from "../../SafariPreview/brand";
import { LOOKS, DEFAULT_LOOK } from "../../SafariPreview/looks";

const normHex = (v) => {
  const t = (v || "").trim();
  return t && !t.startsWith("#") ? `#${t}` : t;
};

/** Address of the guest page of `sample` in `style` with these colours, without saving. */
function previewUrl(sample, style, primary, secondary, embed = true) {
  if (!sample) return null;
  const q = new URLSearchParams({ style });
  if (isHex(normHex(primary))) q.set("primary", normHex(primary).slice(1));
  if (isHex(normHex(secondary))) q.set("secondary", normHex(secondary).slice(1));
  if (embed) q.set("embed", "1");
  return `/preview/safari/itinerary/${sample.client_id}/${sample.version_id}?${q}`;
}

/** Wait until the value stops changing for `ms`, so typing a colour doesn't reload every frame. */
function useSettled(value, ms = 600) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

export default function StyleDesignPage() {
  const [companies, setCompanies] = useState([]);
  const [companyId, setCompanyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sample, setSample] = useState(undefined); // undefined = loading, null = no quote yet
  const [style, setStyle] = useState(DEFAULT_LOOK);
  const [primary, setPrimary] = useState("");
  const [secondary, setSecondary] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const company = companies.find((c) => c.id === companyId);

  useEffect(() => {
    (async () => {
      try {
        const resp = await api.get("account/users/list/company");
        const list = resp.data || [];
        setCompanies(list);
        if (list.length) setCompanyId(list[0].id);
      } catch {
        toast.error("Couldn't load your companies. Please refresh the page.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Fill in the saved values and find a quote to preview whenever the company changes.
  useEffect(() => {
    if (!company) return;
    setStyle(LOOKS[company.quote_style] ? company.quote_style : DEFAULT_LOOK);
    setPrimary(company.brand_primary_color || "");
    setSecondary(company.brand_secondary_color || "");
    setErrors({});
    setSample(undefined);
    api
      .get(`itinerary/style-sample/${company.id}/`)
      .then((r) => setSample(r.data?.sample || null))
      .catch(() => setSample(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const savedStyle = LOOKS[company?.quote_style] ? company.quote_style : DEFAULT_LOOK;
  const dirty =
    !!company &&
    (style !== savedStyle ||
      normHex(primary).toUpperCase() !== (company.brand_primary_color || "").toUpperCase() ||
      normHex(secondary).toUpperCase() !== (company.brand_secondary_color || "").toUpperCase());

  // Colours only reach the frames once they're valid and you've stopped typing.
  const framePrimary = useSettled(isHex(normHex(primary)) ? primary : "");
  const frameSecondary = useSettled(isHex(normHex(secondary)) ? secondary : "");

  const validate = () => {
    const e = {};
    [["brand_primary_color", primary], ["brand_secondary_color", secondary]].forEach(([k, v]) => {
      if (v.trim() && !isHex(normHex(v))) e[k] = "Use a colour code like #1F6B43";
    });
    setErrors(e);
    return !Object.keys(e).length;
  };

  const save = async () => {
    if (!company || !validate()) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("quote_style", style);
      fd.append("brand_primary_color", normHex(primary));
      fd.append("brand_secondary_color", normHex(secondary));
      const res = await api.patch(`account/users/update/company/${company.id}/`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setCompanies((list) => list.map((c) => (c.id === company.id ? { ...c, ...res.data } : c)));
      toast.success("Style saved. Your guests now see this look.");
    } catch (error) {
      const data = error?.response?.data;
      if (data && typeof data === "object") {
        setErrors(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)])));
      }
      toast.error("Couldn't save the style. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setStyle(savedStyle);
    setPrimary(company?.brand_primary_color || "");
    setSecondary(company?.brand_secondary_color || "");
    setErrors({});
  };

  if (loading) return <GlobalLoader />;

  if (!companies.length) {
    return (
      <div className="mx-auto max-w-xl p-8 text-center">
        <p className="text-lg font-semibold text-[#0F2A2E]">Add a company first</p>
        <p className="mt-2 text-sm text-[#6B6459]">The style belongs to a company. Create one, then come back here.</p>
        <Link to="/dashboard/manager/companies" className="mt-5 inline-block rounded-lg bg-[#0F2A2E] px-4 py-2 text-sm font-semibold text-white">
          Go to Company
        </Link>
      </div>
    );
  }

  const fullUrl = previewUrl(sample, style, framePrimary, frameSecondary, false);

  return (
    <div className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
      {/* heading */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#0F2A2E]">
            <LayoutTemplate className="h-6 w-6" /> Style design
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6B6459]">
            Choose how your guests' itinerary web page looks. Each picture below is your own quote in that style.
            Nothing changes for guests until you click <strong>Save</strong>.
          </p>
        </div>
        {companies.length > 1 && (
          <label className="text-sm text-[#0F2A2E]">
            <span className="mr-2 font-semibold">Company</span>
            <select
              value={companyId || ""}
              onChange={(e) => {
                if (dirty && !window.confirm("You have unsaved changes. Switch company anyway?")) return;
                setCompanyId(e.target.value);
              }}
              className="rounded-lg border border-[#0F2A2E]/15 bg-white px-3 py-2"
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* left: styles and colours */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-[#0F2A2E]/10 bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-[#0F2A2E]">
              1 · Style <span className="ml-1 text-sm font-normal text-[#6B6459]">Each style has its own layout.</span>
            </h2>
            {sample === null && (
              <p className="mt-2 flex items-start gap-2 rounded-lg bg-[#F6F1E7] p-3 text-xs text-[#6B6459]">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                Create a quote for this company to see each style with your own photos. Until then these are simple drawings.
              </p>
            )}
            <div role="radiogroup" aria-label="Guest page style" className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {Object.entries(LOOKS).map(([key, look]) => (
                <StyleThumb
                  key={key}
                  look={look}
                  selected={style === key}
                  saved={savedStyle === key}
                  onSelect={() => setStyle(key)}
                  src={previewUrl(sample, key, framePrimary, frameSecondary)}
                  loadingSample={sample === undefined}
                  primary={primary}
                  secondary={secondary}
                />
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#0F2A2E]/10 bg-white p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#0F2A2E]">
              <Palette className="h-5 w-5" /> 2 · Brand colours
            </h2>
            <p className="mt-1 text-sm text-[#6B6459]">
              Used in every style, and in the guest PDF. Leave empty to keep the SafariGen colours.
            </p>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ColorField
                label="Main colour"
                hint="Buttons, highlight boxes, route on the map"
                value={primary}
                fallback={DEFAULTS.digital.brand}
                error={errors.brand_primary_color}
                onChange={(v) => { setPrimary(v); setErrors((p) => ({ ...p, brand_primary_color: null })); }}
              />
              <ColorField
                label="Second colour"
                hint="Small accents: labels, icons, lines"
                value={secondary}
                fallback={DEFAULTS.digital.brand2}
                error={errors.brand_secondary_color}
                onChange={(v) => { setSecondary(v); setErrors((p) => ({ ...p, brand_secondary_color: null })); }}
              />
            </div>
            <ContrastWarnings primary={primary} secondary={secondary} look={LOOKS[style]} />
          </section>
        </div>

        {/* right: big live preview of the chosen style */}
        <aside className="xl:sticky xl:top-4 xl:self-start">
          <div className="overflow-hidden rounded-2xl border border-[#0F2A2E]/10 bg-[#E9EFE6]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0F2A2E]/10 bg-white px-5 py-3">
              <p className="text-sm text-[#0F2A2E]">
                Selected style: <strong>{LOOKS[style].label}</strong>
                {sample?.tour_title && <span className="text-[#6B6459]"> · {sample.tour_title}</span>}
              </p>
              {fullUrl && (
                <a
                  href={fullUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F2A2E]/20 px-3 py-1.5 text-sm font-semibold text-[#0F2A2E] hover:bg-[#0F2A2E]/5"
                >
                  <ExternalLink className="h-4 w-4" /> View digital sample
                </a>
              )}
            </div>
            <div className="p-4">
              {sample ? (
                <ScaledFrame
                  src={previewUrl(sample, style, framePrimary, frameSecondary)}
                  pageWidth={1280}
                  height="min(72vh, 760px)"
                  interactive
                  title={`Preview of the ${LOOKS[style].label} style`}
                />
              ) : sample === undefined ? (
                <div className="flex h-[60vh] items-center justify-center text-sm text-[#6B6459]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading preview…
                </div>
              ) : (
                <div className="mx-auto max-w-sm"><StyleDrawing look={LOOKS[style]} primary={primary} secondary={secondary} /></div>
              )}
              {sample && <p className="mt-2 text-center text-[11px] text-[#6B6459]">Scroll inside the preview to see the whole page.</p>}
            </div>
          </div>
        </aside>
      </div>

      {/* save bar */}
      <div className="sticky bottom-0 z-30 -mx-4 mt-6 border-t border-[#0F2A2E]/10 bg-white/95 backdrop-blur sm:-mx-6 lg:-mx-8">
        <div className="flex items-center justify-end gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <p className="mr-auto text-sm text-[#6B6459]">
            {dirty ? "You have unsaved changes." : `Guests see the ${savedStyle ? LOOKS[savedStyle].label : ""} style.`}
          </p>
          {dirty && (
            <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-[#0F2A2E] hover:bg-[#0F2A2E]/5">
              <RotateCcw className="h-4 w-4" /> Undo changes
            </button>
          )}
          <button
            type="button"
            onClick={save}
            disabled={!dirty || saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F2A2E] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#1C3B40] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

/**
 * The guest page drawn at desktop width (`pageWidth`) and shrunk to fit its box,
 * so it looks exactly like the real page. Thumbnails can't be clicked inside.
 */
function ScaledFrame({ src, pageWidth = 1200, aspect, height, interactive = false, title }) {
  const box = useRef(null);
  const [w, setW] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => setReady(false), [src]);
  const scale = w ? w / pageWidth : 0;
  return (
    <div ref={box} className={`relative w-full overflow-hidden rounded-lg bg-[#262827] ${aspect || ""}`} style={height ? { height } : undefined}>
      {scale > 0 && (
        <iframe
          key={src}
          src={src}
          title={title}
          loading="lazy"
          tabIndex={interactive ? 0 : -1}
          onLoad={() => setTimeout(() => setReady(true), 600)}
          className="absolute left-0 top-0 origin-top-left border-0 transition-opacity duration-300"
          style={{
            width: pageWidth,
            height: `${100 / scale}%`,
            transform: `scale(${scale})`,
            pointerEvents: interactive ? "auto" : "none",
            opacity: ready ? 1 : 0,
          }}
        />
      )}
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-white/60" />
        </div>
      )}
    </div>
  );
}

/** One style choice: its name on a black tag, then the real page in that style. */
function StyleThumb({ look, selected, saved, onSelect, src, loadingSample, primary, secondary }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`group relative overflow-hidden rounded-xl border-2 bg-white text-left transition ${
        selected ? "border-[#0F2A2E] shadow-lg" : "border-transparent hover:border-[#0F2A2E]/30"
      }`}
    >
      <div className="flex items-center justify-between bg-[#0F2A2E] px-3 py-2 text-white">
        <span className="text-[15px] font-bold" style={{ fontFamily: look.vars["--heading-font"] }}>{look.label}</span>
        {selected ? (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#0F2A2E]"><Check className="h-3 w-3" /></span>
        ) : saved ? (
          <span className="text-[10px] uppercase tracking-wider text-white/70">In use</span>
        ) : null}
      </div>
      {src ? (
        <ScaledFrame src={src} pageWidth={1200} aspect="aspect-[3/4]" title={`${look.label} style`} />
      ) : loadingSample ? (
        <div className="flex aspect-[3/4] items-center justify-center bg-[#F6F1E7]"><Loader2 className="h-5 w-5 animate-spin text-[#6B6459]" /></div>
      ) : (
        <div className="aspect-[3/4] overflow-hidden"><StyleDrawing look={look} primary={primary} secondary={secondary} /></div>
      )}
      <p className="px-3 py-2 text-[11px] leading-snug text-[#6B6459]">{look.description}</p>
    </button>
  );
}

/** Simple drawing of a style's layout, used when the company has no quote to show yet. */
function StyleDrawing({ look, primary, secondary }) {
  const { hex } = brandTheme(normHex(primary), normHex(secondary), look.light ? "digitalLight" : "digital");
  const v = look.vars;
  const fg = `rgb(${v["--fg-rgb"]})`;
  const line = (w, o = 0.25) => <span className="block h-1.5 rounded" style={{ width: w, background: `rgb(${v["--fg-rgb"]} / ${o})` }} />;
  const head = { fontFamily: v["--heading-font"], fontWeight: v["--heading-weight"], color: `rgb(${v["--fg-strong-rgb"]})` };
  const photo = "linear-gradient(135deg,#8A7A5A,#3E4A3A)";
  return (
    <div className="h-full w-full p-0 text-[9px]" style={{ background: look.swatch.page }} aria-hidden>
      {look.layout === "journal" && (
        <div className="space-y-2 p-2">
          <div className="relative h-28 rounded-sm" style={{ background: photo }}>
            <div className="absolute left-2 top-5 w-3/5 space-y-1 p-2" style={{ background: "rgba(255,255,255,0.88)" }}>
              <span className="inline-block rounded-sm px-1 text-[7px] text-white" style={{ background: hex.brand }}>6 Days</span>
              <p className="text-[11px] leading-tight" style={head}>Northern Safari</p>
            </div>
          </div>
          <div className="flex items-center gap-1"><span className="rounded-sm px-1 text-[7px] text-white" style={{ background: hex.brand }}>Day 1</span><span className="h-px flex-1" style={{ background: fg, opacity: 0.15 }} /></div>
          <p className="text-[12px]" style={head}>Serengeti</p>
          {line("100%")}{line("80%")}
          <div className="h-14 rounded-sm" style={{ background: photo }} />
          <div className="h-14 rounded-sm" style={{ background: photo }} />
        </div>
      )}
      {look.layout === "timeline" && (
        <div>
          <div className="relative h-32" style={{ background: photo }}>
            <p className="absolute bottom-3 left-3 inline px-1 text-[12px] leading-snug text-white" style={{ ...head, color: "#fff", background: hex.brand }}>Northern Safari</p>
          </div>
          <div className="relative space-y-1.5 py-2 pl-6 pr-2">
            <span className="absolute bottom-0 left-2.5 top-0 w-px" style={{ background: fg, opacity: 0.2 }} />
            <span className="absolute left-[7px] top-3 h-2 w-2 rounded-full border" style={{ borderColor: hex.brand, background: look.swatch.page }} />
            <span className="inline-block rounded-sm px-1 text-[7px] text-white" style={{ background: hex.brand }}>Day 1</span>
            <div className="h-12 rounded-sm" style={{ background: `linear-gradient(to top, ${look.swatch.page}, transparent), ${photo}` }} />
            <p className="-mt-3 text-[12px]" style={head}>Serengeti</p>
            {line("100%")}{line("70%")}
          </div>
        </div>
      )}
      {look.layout === "cinematic" && (
        <div>
          <div className="relative h-40" style={{ background: photo }}>
            <span className="absolute bottom-10 left-3 h-8 w-0.5" style={{ background: hex.brand2 }} />
            <p className="absolute bottom-10 left-5 text-[13px] leading-tight text-white" style={{ ...head, color: "#fff" }}>Northern<br />Safari</p>
          </div>
          <div className="space-y-1.5 p-2">
            <div className="space-y-1 rounded-sm p-2" style={{ background: look.swatch.panel }}>{line("100%")}{line("60%")}</div>
            <div className="space-y-1 rounded-sm p-2" style={{ background: hex.brand }}>
              <span className="block h-1.5 w-4/5 rounded bg-white/70" /><span className="block h-1.5 w-3/5 rounded bg-white/50" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* Colour picker + code box + "Use default" for one brand colour. */
function ColorField({ label, hint, value, fallback, error, onChange }) {
  const code = normHex(value);
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold uppercase tracking-wider text-[#0F2A2E]/80">{label}</label>
      <p className="text-[11px] text-[#6B6459]">{hint}</p>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={isHex(code) ? code : fallback}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-11 w-12 shrink-0 cursor-pointer rounded-lg border border-[#0F2A2E]/15 bg-white p-1"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Default (${fallback})`}
          maxLength={7}
          className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-[#0F2A2E] outline-none focus:ring-2 focus:ring-[#0F2A2E]/20 ${error ? "border-[#8E2A1F]" : "border-[#0F2A2E]/15"}`}
        />
        {value && (
          <button type="button" onClick={() => onChange("")} className="shrink-0 text-xs font-medium text-[#6B6459] underline hover:text-[#0F2A2E]">
            Use default
          </button>
        )}
      </div>
      {error && <p className="text-xs text-[#8E2A1F]">{error}</p>}
    </div>
  );
}

/** Warn when a colour will be hard to read. */
function ContrastWarnings({ primary, secondary, look }) {
  const { hex } = useMemo(
    () => brandTheme(normHex(primary), normHex(secondary), look.light ? "digitalLight" : "digital"),
    [primary, secondary, look]
  );
  const pageHex = look.swatch.page;
  // contrast of the second colour against the page: reuse the white-contrast helper on both
  const lum = (h) => 1.05 / contrastWithWhite(h) - 0.05;
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const warnings = [];
  if (contrastWithWhite(hex.brand) < 3) warnings.push("The main colour is very light, so white text on buttons will be hard to read. A darker shade works better.");
  if (isHex(normHex(secondary)) && ratio(hex.brand2, pageHex) < 2.2)
    warnings.push(`The second colour is hard to read on the ${look.label} page. Pick a ${look.light ? "darker" : "lighter"} shade for this style.`);
  if (!warnings.length) return null;
  return (
    <div className="mt-4 space-y-1">
      {warnings.map((w) => <p key={w} className="text-xs text-[#8E2A1F]">{w}</p>)}
    </div>
  );
}
