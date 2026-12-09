// "Request a safari" card that a company shows on its own website (in a frame).
// Route /request/:companyId, no sign-in. Talks to /api/clients/request-card/<id>/
// (backend/Clients/request_card.py). Uses the company's brand colour, not SafariGen's.
// Tells the parent page its height (postMessage "safarigen-card-height") so the frame fits.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, Loader2, Minus, Plus, Send } from "lucide-react";
import api from "../Apis/api";
import { brandTheme } from "../SafariPreview/brand";
import { COUNTRIES } from "../Constants/Countries";

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

function Stepper({ label, hint, value, min, max, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5">
      <div>
        <div className="text-sm font-medium text-stone-800">{label}</div>
        {hint && <div className="text-xs text-stone-500">{hint}</div>}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className="w-8 h-8 rounded-full border border-stone-300 flex items-center justify-center text-stone-700 disabled:opacity-30 hover:border-brand hover:text-brand">
          <Minus className="w-4 h-4" />
        </button>
        <span className="w-6 text-center font-semibold tabular-nums" aria-live="polite">{value}</span>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="w-8 h-8 rounded-full border border-stone-300 flex items-center justify-center text-stone-700 disabled:opacity-30 hover:border-brand hover:text-brand">
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

const field = "w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20";
const labelCls = "block text-xs font-semibold text-stone-600 mb-1.5";

export default function RequestCardPage() {
  const { companyId } = useParams();
  const [params] = useSearchParams();
  const rootRef = useRef(null);
  const [info, setInfo] = useState(undefined); // undefined loading, null unavailable
  const [step, setStep] = useState(1);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState({
    start_date: "", flexible_dates: false, days: 7, adults: 2, children: 0,
    interests: [], budget: "", salutation: "", first_name: "", last_name: "",
    email: "", phone: "", country: "", message: "", website: "",
  });
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  // Blend into the website: no app background behind the card.
  useEffect(() => {
    const prev = document.body.className;
    document.body.className = "bg-transparent antialiased";
    document.documentElement.style.background = "transparent";
    return () => { document.body.className = prev; document.documentElement.style.background = ""; };
  }, []);

  useEffect(() => {
    api.get(`clients/request-card/${companyId}/`, { _skipInterceptor: true })
      .then((r) => { setInfo(r.data); document.title = `Plan your safari | ${r.data.name}`; })
      .catch(() => setInfo(null));
  }, [companyId]);

  // Tell the website how tall the card is, so its frame can fit it.
  useLayoutEffect(() => {
    if (!rootRef.current || window.parent === window) return;
    const send = () => window.parent.postMessage(
      { type: "safarigen-card-height", company: companyId, height: Math.ceil(rootRef.current.scrollHeight) + 4 }, "*");
    send();
    const ro = new ResizeObserver(send);
    ro.observe(rootRef.current);
    return () => ro.disconnect();
  }, [companyId, info, step, sent, errors]);

  const theme = useMemo(() => brandTheme(info?.brand_primary || "", info?.brand_secondary || "", "digitalLight"), [info]);
  const compact = params.get("compact") === "1";

  const validateStep1 = () => {
    const e = {};
    if (!form.start_date) e.start_date = "Pick a start date.";
    else if (form.start_date < tomorrow()) e.start_date = "Please pick a date in the future.";
    if (!(form.days >= 1 && form.days <= 60)) e.days = "Between 1 and 60 days.";
    setErrors(e);
    return !Object.keys(e).length;
  };
  const validateStep2 = () => {
    const e = {};
    if (!form.salutation) e.salutation = "Choose one.";
    if (!form.first_name.trim()) e.first_name = "Your first name.";
    if (!form.last_name.trim()) e.last_name = "Your last name.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = "A valid email, so we can reply.";
    if (!form.country) e.country = "Where you live.";
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (!validateStep2()) return;
    setSending(true);
    try {
      let pageUrl = "";
      try { pageUrl = document.referrer || ""; } catch { /* ignore */ }
      await api.post(`clients/request-card/${companyId}/`, { ...form, page_url: pageUrl }, { _skipInterceptor: true });
      setSent(true);
    } catch (err) {
      const data = err?.response?.data;
      if (err?.response?.status === 429) setErrors({ form: data?.detail || "Too many requests. Please try again later." });
      else if (data && typeof data === "object" && !data.detail) {
        const e = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)]));
        setErrors(e);
        if (e.start_date || e.days) setStep(1);
      } else setErrors({ form: "Couldn't send your request. Please check your connection and try again." });
    } finally {
      setSending(false);
    }
  };

  if (info === undefined) {
    return <div ref={rootRef} className="flex justify-center p-10"><Loader2 className="w-6 h-6 animate-spin text-stone-400" /></div>;
  }
  if (info === null) {
    return (
      <div ref={rootRef} className="p-6 text-center text-sm text-stone-500">
        This request form isn't available right now.
      </div>
    );
  }

  return (
    <div ref={rootRef} style={theme.style} className="p-2 sm:p-3 font-sans">
      <div className="mx-auto max-w-xl overflow-hidden rounded-2xl bg-white shadow-[0_8px_30px_-12px_rgba(0,0,0,0.25)] ring-1 ring-stone-200">
        {/* Header */}
        <div className="bg-brand px-5 sm:px-7 py-5 text-white">
          <div className="flex items-center gap-3">
            {info.logo && (
              <img src={info.logo} alt="" className="h-10 w-10 rounded-lg bg-white object-contain p-1" />
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-widest text-white/75 truncate">{info.name}</div>
              <h1 className="text-xl font-bold leading-tight">Plan your safari</h1>
            </div>
          </div>
          {!compact && !sent && (
            <p className="mt-2 text-sm text-white/85">
              Tell us about your trip and we'll send you a tailor-made itinerary and price. It's free and there's no obligation.
            </p>
          )}
          {!sent && (
            <div className="mt-4 flex items-center gap-2 text-xs" aria-label={`Step ${step} of 2`}>
              {[1, 2].map((n) => (
                <div key={n} className="flex items-center gap-2">
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center font-bold ${step >= n ? "bg-white text-brand" : "bg-white/20 text-white"}`}>{n}</span>
                  <span className={step === n ? "font-semibold" : "text-white/70"}>{n === 1 ? "Your trip" : "Your details"}</span>
                  {n === 1 && <span className="w-6 h-px bg-white/40 mx-1" />}
                </div>
              ))}
            </div>
          )}
        </div>

        {sent ? (
          <div className="px-6 py-10 text-center">
            <CheckCircle2 className="mx-auto w-12 h-12 text-brand" />
            <h2 className="mt-3 text-lg font-bold text-stone-900">Thank you, {form.first_name}!</h2>
            <p className="mt-2 text-sm text-stone-600">
              {info.name} has received your request and will reply to <strong>{form.email}</strong> soon.
              We've sent you a copy by email.
            </p>
          </div>
        ) : (
          <form onSubmit={step === 1 ? (e) => { e.preventDefault(); if (validateStep1()) setStep(2); } : submit}
            className="px-5 sm:px-7 py-6 space-y-5" noValidate>
            {/* Honeypot: hidden from people */}
            <div aria-hidden className="absolute -left-[9999px] w-px h-px overflow-hidden">
              <label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set("website", e.target.value)} /></label>
            </div>

            {step === 1 ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="rc-start" className={labelCls}>When would you like to start?</label>
                    <div className="relative">
                      <CalendarDays className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                      <input id="rc-start" type="date" min={tomorrow()} value={form.start_date}
                        onChange={(e) => set("start_date", e.target.value)} className={`${field} pl-9`} />
                    </div>
                    {errors.start_date && <p className="mt-1 text-xs text-red-700">{errors.start_date}</p>}
                    <label className="mt-2 inline-flex items-center gap-2 text-xs text-stone-600">
                      <input type="checkbox" checked={form.flexible_dates} onChange={(e) => set("flexible_dates", e.target.checked)}
                        className="rounded border-stone-300 text-brand focus:ring-brand" />
                      My dates are flexible
                    </label>
                  </div>
                  <div>
                    <label htmlFor="rc-days" className={labelCls}>How many days?</label>
                    <input id="rc-days" type="number" min={1} max={60} value={form.days}
                      onChange={(e) => set("days", Number(e.target.value))} className={field} />
                    {errors.days && <p className="mt-1 text-xs text-red-700">{errors.days}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Stepper label="Adults" hint="16 years and over" value={form.adults} min={1} max={30} onChange={(v) => set("adults", v)} />
                  <Stepper label="Children" hint="Under 16" value={form.children} min={0} max={20} onChange={(v) => set("children", v)} />
                </div>

                <fieldset>
                  <legend className={labelCls}>What are you dreaming of? <span className="font-normal text-stone-400">(optional)</span></legend>
                  <div className="flex flex-wrap gap-2">
                    {info.interests.map((t) => {
                      const on = form.interests.includes(t);
                      return (
                        <button key={t} type="button" aria-pressed={on}
                          onClick={() => set("interests", on ? form.interests.filter((x) => x !== t) : [...form.interests, t])}
                          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${on ? "border-brand bg-brand text-white" : "border-stone-300 text-stone-700 hover:border-brand"}`}>
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="rc-budget" className={labelCls}>Budget per person <span className="font-normal text-stone-400">(optional)</span></label>
                  <select id="rc-budget" value={form.budget} onChange={(e) => set("budget", e.target.value)} className={field}>
                    <option value="">Not sure yet</option>
                    {info.budgets.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </div>

                <button type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-brand-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                  Next: your details <ArrowRight className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <div className="grid grid-cols-[110px_1fr] sm:grid-cols-[110px_1fr_1fr] gap-3">
                  <div>
                    <label htmlFor="rc-title" className={labelCls}>Title</label>
                    <select id="rc-title" value={form.salutation} onChange={(e) => set("salutation", e.target.value)} className={field}>
                      <option value="">–</option>
                      {info.salutations.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    {errors.salutation && <p className="mt-1 text-xs text-red-700">{errors.salutation}</p>}
                  </div>
                  <div>
                    <label htmlFor="rc-first" className={labelCls}>First name</label>
                    <input id="rc-first" autoComplete="given-name" value={form.first_name} onChange={(e) => set("first_name", e.target.value)} className={field} />
                    {errors.first_name && <p className="mt-1 text-xs text-red-700">{errors.first_name}</p>}
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label htmlFor="rc-last" className={labelCls}>Last name</label>
                    <input id="rc-last" autoComplete="family-name" value={form.last_name} onChange={(e) => set("last_name", e.target.value)} className={field} />
                    {errors.last_name && <p className="mt-1 text-xs text-red-700">{errors.last_name}</p>}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="rc-email" className={labelCls}>Email</label>
                    <input id="rc-email" type="email" autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} className={field} />
                    {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
                  </div>
                  <div>
                    <label htmlFor="rc-phone" className={labelCls}>Phone / WhatsApp <span className="font-normal text-stone-400">(optional)</span></label>
                    <input id="rc-phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} className={field} />
                  </div>
                </div>
                <div>
                  <label htmlFor="rc-country" className={labelCls}>Country you live in</label>
                  <select id="rc-country" value={form.country} onChange={(e) => set("country", e.target.value)} className={field}>
                    <option value="">Choose…</option>
                    {COUNTRIES.map((c) => <option key={c} value={c.trim()}>{c.trim()}</option>)}
                  </select>
                  {errors.country && <p className="mt-1 text-xs text-red-700">{errors.country}</p>}
                </div>
                <div>
                  <label htmlFor="rc-msg" className={labelCls}>Anything else? <span className="font-normal text-stone-400">(optional)</span></label>
                  <textarea id="rc-msg" rows={3} maxLength={3000} value={form.message} onChange={(e) => set("message", e.target.value)}
                    placeholder="Special occasions, places you'd love to see, lodge preferences…" className={field} />
                </div>

                {errors.form && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800">{errors.form}</p>}

                <div className="flex gap-3">
                  <button type="button" onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-3 text-sm font-medium text-stone-700 hover:border-brand">
                    <ArrowLeft className="w-4 h-4" /> Back
                  </button>
                  <button type="submit" disabled={sending}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {sending ? "Sending…" : "Send my request"}
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-stone-500">
                  {info.name} uses your details only to reply to this request.
                </p>
              </>
            )}
          </form>
        )}
        <div className="border-t border-stone-100 px-5 py-2.5 text-center text-[10px] text-stone-400">
          Powered by SafariGen
        </div>
      </div>
    </div>
  );
}
