// A company's own rates for a lodge: its contract seasons, its rooms and a price grid (room × meal plan × season).
// For a SafariGen lodge, an empty cell means SafariGen's price is used; for the company's own lodge it means no price.
// Saving re-prices the company's open quotes that use the lodge.
// Backend: GET/PUT accommodation/company/<company>/lodges/<id>/rates/ (Accommodation/company_rates.py).
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import { ArrowLeft, CalendarRange, Info, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import api from "../../Apis/api";
import { accommodationsBase } from "./LodgeFormPage";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PLAN_SHORT = { FB: "Full board", HB: "Half board", BB: "Bed & breakfast", AI: "All inclusive" };
const cell = "w-full min-w-[5.5rem] rounded-md border border-[#DDE2CC] bg-white px-2 py-1.5 text-right font-mono text-sm focus:border-[#50583A] focus:outline-none focus:ring-2 focus:ring-[#50583A]/15";
const small = "rounded-md border border-[#DDE2CC] bg-white px-2 py-1.5 text-sm focus:border-[#50583A] focus:outline-none";
let nextKey = 1;
const newKey = (p) => `${p}${nextKey++}`;

const seasonDates = (s) => `${s.start_day} ${MONTHS[s.start_month - 1]} – ${s.end_day} ${MONTHS[s.end_month - 1]}${s.year ? ` ${s.year}` : ""}`;
const cellKey = (room, season, plan) => `${room}|${season ?? "all"}|${plan}`;

function covers(s, d, m) {
  const md = m * 100 + d, a = s.start_month * 100 + s.start_day, b = s.end_month * 100 + s.end_day;
  return a <= b ? md >= a && md <= b : md >= a || md <= b;
}

export default function LodgeRatesPage() {
  const { lodgeId } = useParams();
  const [params] = useSearchParams();
  const companyId = params.get("company");
  const navigate = useNavigate();
  const base = accommodationsBase(useLocation().pathname);

  const [sheet, setSheet] = useState(null);
  const [seasons, setSeasons] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [prices, setPrices] = useState({});           // cellKey -> "350"
  const [plansByRoom, setPlansByRoom] = useState({});
  const [residents, setResidents] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState([]);

  const load = (data) => {
    setSheet(data);
    setSeasons(data.seasons.map((s) => ({ ...s, key: String(s.id) })));
    setRooms(data.room_types.map((r) => ({ ...r, key: String(r.id) })));
    const p = { normal: {}, residents: {} }, plans = {};
    data.rates.forEach((r) => {
      p[r.for_residents ? "residents" : "normal"][cellKey(String(r.room_type), r.season === null ? null : String(r.season), r.meal_plan)] = String(Number(r.price));
      (plans[String(r.room_type)] ||= new Set()).add(r.meal_plan);
    });
    (data.safarigen?.rates || []).forEach((r) => (plans[String(r.room_type)] ||= new Set()).add(r.meal_plan));
    data.room_types.forEach((r) => { if (!plans[String(r.id)]?.size) plans[String(r.id)] = new Set(["FB"]); });
    setPrices(p);
    setPlansByRoom(Object.fromEntries(Object.entries(plans).map(([k, v]) => [k, [...v].sort((a, b) => "BBHBFBAI".indexOf(a) - "BBHBFBAI".indexOf(b))])));
  };

  useEffect(() => {
    if (!companyId) return;
    api.get(`accommodation/company/${companyId}/lodges/${lodgeId}/rates/`)
      .then((r) => load(r.data))
      .catch((e) => { toast.error(e.response?.data?.detail || "Couldn't open the rates."); setSheet(false); });
  }, [companyId, lodgeId]);

  // SafariGen's price for a cell, shown as a hint where the company has none
  const sgHint = useMemo(() => {
    const sg = sheet?.safarigen;
    if (!sg) return () => null;
    return (roomKey, season, plan) => {
      const rates = sg.rates.filter((r) => String(r.room_type) === roomKey && r.meal_plan === plan && r.for_residents === residents);
      if (!season) return rates.find((r) => r.season === null)?.price ?? null;
      const s = sg.seasons.find((x) => covers(x, season.start_day, season.start_month));
      return (s && rates.find((r) => r.season === s.id)?.price) ?? rates.find((r) => r.season === null)?.price ?? null;
    };
  }, [sheet, residents]);

  if (sheet === null) return <div className="flex min-h-screen justify-center bg-[#F4F6EC] pt-32"><Loader2 className="h-6 w-6 animate-spin text-[#9A9F8C]" /></div>;
  if (sheet === false) return <div className="p-10 text-sm text-[#5E6352]">This lodge couldn&apos;t be opened.</div>;

  const own = sheet.lodge.is_own;
  const view = residents ? "residents" : "normal";
  const setPrice = (k, v) => setPrices((p) => ({ ...p, [view]: { ...p[view], [k]: v } }));
  const columns = [null, ...seasons];

  const addSeason = () => setSeasons((l) => [...l, { key: newKey("s"), name: "", start_day: 1, start_month: 1, end_day: 31, end_month: 12, year: "" }]);
  const editSeason = (key, field, value) => setSeasons((l) => l.map((s) => (s.key === key ? { ...s, [field]: value } : s)));
  const addRoom = () => { const key = newKey("r"); setRooms((l) => [...l, { key, id: null, name: "", capacity: 2, own: true }]); setPlansByRoom((p) => ({ ...p, [key]: ["FB"] })); };
  const editRoom = (key, field, value) => setRooms((l) => l.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  const addPlan = (roomKey, plan) => setPlansByRoom((p) => ({ ...p, [roomKey]: [...(p[roomKey] || []), plan] }));

  const save = async () => {
    setSaving(true); setErrors([]);
    const rates = [];
    ["normal", "residents"].forEach((v) => Object.entries(prices[v] || {}).forEach(([k, price]) => {
      if (price === "" || price === undefined) return;
      const [room, season, plan] = k.split("|");
      if (!rooms.some((r) => r.key === room)) return;
      if (season !== "all" && !seasons.some((s) => s.key === season)) return;
      rates.push({ room_type: room, season: season === "all" ? null : season, meal_plan: plan, for_residents: v === "residents", price });
    }));
    try {
      const r = await api.put(`accommodation/company/${companyId}/lodges/${lodgeId}/rates/`, {
        seasons: seasons.map(({ id, key, name, start_day, start_month, end_day, end_month, year }) =>
          ({ id: typeof id === "number" ? id : null, key, name, start_day, start_month, end_day, end_month, year })),
        room_types: rooms.map(({ id, key, name, capacity }) => ({ id, key, name, capacity })),
        rates,
      });
      load(r.data);
      const q = r.data.quotes || {};
      toast.success(`Rates saved.${q.repriced ? ` ${q.repriced} open quote${q.repriced > 1 ? "s" : ""} re-priced.` : ""}`
        + (q.kept_missing_prices ? ` ${q.kept_missing_prices} kept their old price (a price is missing).` : ""));
    } catch (e) {
      const d = e.response?.data;
      setErrors(d?.errors || [d?.detail || "Couldn't save the rates. Please try again."]);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6EC] px-5 pb-10 pt-20 text-[#25291E] sm:px-6 md:pt-6 lg:p-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <button type="button" onClick={() => navigate(own ? `${base}?tab=own` : base)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#50583A] hover:underline">
          <ArrowLeft className="h-4 w-4" /> Accommodations
        </button>
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {sheet.lodge.featured_image && <img src={sheet.lodge.featured_image} alt="" className="h-16 w-24 rounded-lg object-cover" />}
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{sheet.lodge.name}</h1>
              <p className="text-sm text-[#5E6352]">
                {sheet.company.name}&apos;s rates{sheet.lodge.destination_name ? ` · ${sheet.lodge.destination_name}` : ""}
                {own && " · Your company's lodge"}
              </p>
            </div>
          </div>
          {own && (
            <button onClick={() => navigate(`${base}${lodgeId}/edit?company=${companyId}`)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE2CC] bg-white px-3 py-2 text-sm font-semibold hover:bg-[#F4F6EC]">
              <Pencil className="h-4 w-4" /> Edit lodge details
            </button>
          )}
        </header>

        <div className="flex gap-3 rounded-xl border border-[#DDE2CC] bg-white p-4 text-sm text-[#3A3F31]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#50583A]" />
          <p>
            {own
              ? "Type the lodge's prices per room per night. Only your company sees them."
              : "Type the prices your company gets from this lodge, per room per night. Only your quotes use them. Where you leave a price empty, SafariGen's price (shown in grey) is used."}
            {" "}Saving re-prices your open quotes that use this lodge{sheet.quotes_using ? ` (${sheet.quotes_using} now)` : ""}; booked quotes keep their price.
          </p>
        </div>

        {errors.length > 0 && (
          <div className="rounded-xl border border-[#C0392B]/30 bg-[#FBE5E2] p-4 text-sm text-[#7A2318]">
            <p className="mb-1 font-semibold">Please fix this:</p>
            <ul className="list-disc space-y-0.5 pl-5">{errors.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        )}

        {/* 1. Seasons */}
        <section className="rounded-xl border border-[#DDE2CC] bg-white p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold"><CalendarRange className="h-4 w-4" /> Your seasons</h2>
            <button onClick={addSeason} className="inline-flex items-center gap-1 text-sm font-semibold text-[#50583A] hover:underline"><Plus className="h-4 w-4" /> Add season</button>
          </div>
          <p className="mb-3 text-xs text-[#5E6352]">The dates from your contract. A season can run over New Year (e.g. 20 Dec – 5 Jan). Year empty = every year.</p>
          {seasons.length === 0 && <p className="text-sm text-[#5E6352]">No seasons: your prices below are for the whole year.</p>}
          <div className="space-y-2">
            {seasons.map((s) => (
              <div key={s.key} className="flex flex-wrap items-center gap-2 rounded-lg bg-[#F4F6EC] p-2">
                <input value={s.name} onChange={(e) => editSeason(s.key, "name", e.target.value)} placeholder="Season name, e.g. High" className={`${small} w-40`} />
                <span className="text-xs text-[#5E6352]">from</span>
                <input type="number" min="1" max="31" value={s.start_day} onChange={(e) => editSeason(s.key, "start_day", e.target.value)} className={`${small} w-16`} aria-label="Start day" />
                <select value={s.start_month} onChange={(e) => editSeason(s.key, "start_month", Number(e.target.value))} className={small} aria-label="Start month">
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
                <span className="text-xs text-[#5E6352]">to</span>
                <input type="number" min="1" max="31" value={s.end_day} onChange={(e) => editSeason(s.key, "end_day", e.target.value)} className={`${small} w-16`} aria-label="End day" />
                <select value={s.end_month} onChange={(e) => editSeason(s.key, "end_month", Number(e.target.value))} className={small} aria-label="End month">
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
                <input type="number" min="2000" max="2100" value={s.year ?? ""} onChange={(e) => editSeason(s.key, "year", e.target.value)} placeholder="Every year" className={`${small} w-28`} aria-label="Year" />
                <button onClick={() => setSeasons((l) => l.filter((x) => x.key !== s.key))} aria-label="Remove season" className="ml-auto rounded p-1.5 text-[#A33A2B] hover:bg-white"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
          {!own && sheet.safarigen?.seasons?.length > 0 && (
            <p className="mt-3 text-xs text-[#5E6352]">SafariGen&apos;s seasons for this lodge: {sheet.safarigen.seasons.map((s) => `${s.name} (${seasonDates(s)})`).join(" · ")}</p>
          )}
        </section>

        {/* 2. Prices */}
        <section className="rounded-xl border border-[#DDE2CC] bg-white p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold">Prices per room per night ($)</h2>
            <div className="flex rounded-lg border border-[#DDE2CC] p-0.5 text-sm">
              {[[false, "Normal prices"], [true, "Resident prices"]].map(([v, l]) => (
                <button key={l} onClick={() => setResidents(v)} className={`rounded-md px-3 py-1.5 ${residents === v ? "bg-[#50583A] text-white" : "text-[#5E6352] hover:text-[#25291E]"}`}>{l}</button>
              ))}
            </div>
          </div>
          {residents && <p className="mb-3 text-xs text-[#5E6352]">Used only when every paying guest is a resident or from the EAC. Empty = the normal price.</p>}
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-[#5E6352]">
                  <th className="sticky left-0 bg-white py-2 pr-3 font-semibold">Room · meal plan</th>
                  {columns.map((s) => (
                    <th key={s ? s.key : "all"} className="px-2 py-2 text-right font-semibold">
                      {s ? (s.name || "New season") : "All year"}
                      {s && <span className="block text-[10px] font-normal normal-case tracking-normal">{seasonDates(s)}</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rooms.map((r) => {
                  const plans = plansByRoom[r.key] || ["FB"];
                  const missingPlans = ["BB", "HB", "FB", "AI"].filter((p) => !plans.includes(p));
                  return plans.map((plan, i) => (
                    <tr key={`${r.key}-${plan}`} className={i === 0 ? "border-t" : ""}>
                      <td className={`sticky left-0 bg-white py-1.5 pr-3 align-top ${i === 0 ? "border-t border-[#DDE2CC] pt-3" : ""}`}>
                        {i === 0 && (
                          r.own ? (
                            <div className="mb-1 flex items-center gap-1.5">
                              <input value={r.name} onChange={(e) => editRoom(r.key, "name", e.target.value)} placeholder="Room name, e.g. Double" className={`${small} w-40 font-semibold`} />
                              <input type="number" min="1" max="20" value={r.capacity ?? ""} onChange={(e) => editRoom(r.key, "capacity", e.target.value)} className={`${small} w-14`} title="Guests per room" aria-label="Guests per room" />
                              <button onClick={() => setRooms((l) => l.filter((x) => x.key !== r.key))} aria-label="Remove room" className="rounded p-1 text-[#A33A2B] hover:bg-[#F4F6EC]"><Trash2 className="h-4 w-4" /></button>
                            </div>
                          ) : <div className="mb-1 font-semibold">{r.name}{r.capacity ? <span className="font-normal text-[#5E6352]"> · {r.capacity} guests</span> : null}</div>
                        )}
                        <div className="flex items-center gap-2 text-xs text-[#5E6352]">
                          {PLAN_SHORT[plan]}
                          {i === plans.length - 1 && missingPlans.length > 0 && (
                            <select value="" onChange={(e) => e.target.value && addPlan(r.key, e.target.value)} className="rounded border border-dashed border-[#C9CFB6] bg-white px-1 py-0.5 text-[11px]">
                              <option value="">+ meal plan</option>
                              {missingPlans.map((p) => <option key={p} value={p}>{PLAN_SHORT[p]}</option>)}
                            </select>
                          )}
                        </div>
                      </td>
                      {columns.map((s) => {
                        const k = cellKey(r.key, s ? s.key : null, plan);
                        const hint = typeof r.id === "number" && !r.own ? sgHint(r.key, s, plan) : null;
                        return (
                          <td key={k} className={`px-2 py-1.5 ${i === 0 ? "border-t border-[#DDE2CC] pt-3" : ""}`}>
                            <input type="number" min="0" step="0.01" value={prices[view]?.[k] ?? ""} onChange={(e) => setPrice(k, e.target.value)}
                              placeholder={hint ? `SafariGen ${Number(hint)}` : "—"} className={cell} aria-label={`${r.name} ${PLAN_SHORT[plan]} ${s ? s.name : "All year"}`} />
                          </td>
                        );
                      })}
                    </tr>
                  ));
                })}
              </tbody>
            </table>
          </div>
          <button onClick={addRoom} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#50583A] hover:underline">
            <Plus className="h-4 w-4" /> {own ? "Add room" : "Add a room SafariGen doesn't list"}
          </button>
        </section>

        <div className="sticky bottom-4 flex justify-end">
          <button onClick={save} disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#50583A] px-6 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#434A30] disabled:opacity-60">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save rates
          </button>
        </div>
      </div>
    </div>
  );
}
