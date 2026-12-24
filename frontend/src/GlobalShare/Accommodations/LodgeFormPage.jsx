// Add or edit a company's own lodge (one SafariGen doesn't have). Only the company sees it.
// Backend: POST accommodation/company/<company>/lodges/, GET/PATCH/DELETE …/lodges/<id>/ (Accommodation/company_rates.py).
// After adding, staff land on the lodge's rate sheet (LodgeRatesPage.jsx).
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import { ArrowLeft, ImagePlus, Loader2, MapPin, Search, Trash2 } from "lucide-react";
import api from "../../Apis/api";

const TYPES = [["Lodge", "Lodge"], ["TentedCamp", "Tented Camp"], ["Hotel", "Hotel"], ["Resort", "Resort"],
  ["BoutiqueHotel", "Boutique Hotel"], ["LuxuryGlamping", "Luxury Glamping"], ["GuestHouse", "Guest House"]];
const FEES = [
  ["concession_fee_adult_non_resident", "Adult, non-resident"], ["concession_fee_child_non_resident", "Child, non-resident"],
  ["concession_fee_adult_resident", "Adult, resident / EAC"], ["concession_fee_child_resident", "Child, resident / EAC"]];
const EMPTY = { name: "", destination: null, destination_name: "", tag_label: "Lodge", park_status: "OutsidePark",
  description: "", child_sharing_percent: "", levy_per_person_night: "", levy_label: "",
  concession_fee_adult_non_resident: "", concession_fee_child_non_resident: "",
  concession_fee_adult_resident: "", concession_fee_child_resident: "" };

const input = "w-full rounded-lg border border-[#DDE2CC] bg-white px-3 py-2.5 text-sm focus:border-[#50583A] focus:outline-none focus:ring-2 focus:ring-[#50583A]/15";
const labelCls = "mb-1.5 block text-sm font-semibold text-[#25291E]";

export function accommodationsBase(pathname) {
  return pathname.split("/accommodations")[0] + "/accommodations/";
}

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[#5E6352]">{hint}</span>}
    </label>
  );
}

function DestinationBox({ value, name, onPick }) {
  const [q, setQ] = useState(name || "");
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  useEffect(() => setQ(name || ""), [name]);
  useEffect(() => {
    if (!open || q.trim().length < 2) { setList([]); return; }
    const t = setTimeout(() => {
      api.get("destination/live/search/destination/", { params: { search: q.trim() } })
        .then((r) => setList(r.data || [])).catch(() => setList([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, open]);
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A9F8C]" />
      <input value={q} placeholder="Type a park or town, e.g. Karatu" className={`${input} pl-9`}
        onChange={(e) => { setQ(e.target.value); setOpen(true); if (value) onPick(null, ""); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {open && list.length > 0 && (
        <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-[#DDE2CC] bg-white shadow-lg">
          {list.map((d) => (
            <button type="button" key={d.id} onMouseDown={() => { onPick(d.id, d.name); setQ(d.name); setOpen(false); }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[#E5EBCF]">
              <MapPin className="h-4 w-4 text-[#5E6352]" /> {d.name}
              {d.destination_type && <span className="text-xs text-[#5E6352]">· {d.destination_type}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function LodgeFormPage() {
  const { lodgeId } = useParams();
  const [params] = useSearchParams();
  const companyId = params.get("company");
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = accommodationsBase(pathname);
  const editing = !!lodgeId;
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState(null);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState([]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));

  useEffect(() => {
    if (!editing || !companyId) return;
    api.get(`accommodation/company/${companyId}/lodges/${lodgeId}/`)
      .then((r) => { setForm({ ...EMPTY, ...r.data }); setPhotoUrl(r.data.featured_image); })
      .catch(() => toast.error("Couldn't open this lodge."))
      .finally(() => setLoading(false));
  }, [editing, companyId, lodgeId]);

  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : photoUrl), [photo, photoUrl]);

  const save = async (e) => {
    e.preventDefault();
    if (!companyId) return;
    setSaving(true); setErrors([]);
    const body = new FormData();
    Object.entries(form).forEach(([k, v]) => {
      if (k in EMPTY && k !== "destination_name" && v !== null && v !== undefined) body.append(k, v);
    });
    if (photo) body.append("featured_image", photo);
    try {
      const r = editing
        ? await api.patch(`accommodation/company/${companyId}/lodges/${lodgeId}/`, body)
        : await api.post(`accommodation/company/${companyId}/lodges/`, body);
      if (editing) {
        const q = r.data.quotes;
        toast.success(q?.repriced ? `Saved. ${q.repriced} open quote${q.repriced > 1 ? "s" : ""} re-priced.` : "Saved.");
        navigate(`${base}?tab=own`);
      } else {
        toast.success(`${r.data.name} added. Now type its rates.`);
        navigate(`${base}${r.data.id}/rates?company=${companyId}`);
      }
    } catch (err) {
      const d = err.response?.data;
      setErrors(d?.errors || [d?.detail || "Couldn't save the lodge. Please try again."]);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete ${form.name}? This can't be undone.`)) return;
    try {
      await api.delete(`accommodation/company/${companyId}/lodges/${lodgeId}/`);
      toast.success(`${form.name} deleted.`);
      navigate(`${base}?tab=own`);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Couldn't delete the lodge.");
    }
  };

  if (loading) return <div className="flex min-h-screen justify-center bg-[#F4F6EC] pt-32"><Loader2 className="h-6 w-6 animate-spin text-[#9A9F8C]" /></div>;

  return (
    <div className="min-h-screen bg-[#F4F6EC] px-5 pb-10 pt-20 text-[#25291E] sm:px-6 md:pt-6 lg:p-10">
      <form onSubmit={save} className="mx-auto max-w-3xl space-y-6">
        <button type="button" onClick={() => navigate(`${base}?tab=own`)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#50583A] hover:underline">
          <ArrowLeft className="h-4 w-4" /> Accommodations
        </button>
        <header>
          <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{editing ? `Edit ${form.name || "lodge"}` : "Add your own lodge"}</h1>
          <p className="mt-1 text-sm text-[#5E6352]">
            For a lodge SafariGen doesn&apos;t have. Only your company sees it and can use it in quotes.
            {!editing && " Next you'll type its seasons and room prices."}
          </p>
        </header>

        {errors.length > 0 && (
          <div className="rounded-xl border border-[#C0392B]/30 bg-[#FBE5E2] p-4 text-sm text-[#7A2318]">
            <p className="mb-1 font-semibold">Please fix this:</p>
            <ul className="list-disc space-y-0.5 pl-5">{errors.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        )}

        <section className="space-y-4 rounded-xl border border-[#DDE2CC] bg-white p-5">
          <h2 className="text-base font-bold">The lodge</h2>
          <Field label="Name"><input value={form.name} onChange={set("name")} className={input} placeholder="e.g. Bush Hideout Camp" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Where is it?">
              <DestinationBox value={form.destination} name={form.destination_name}
                onPick={(id, name) => setForm((f) => ({ ...f, destination: id, destination_name: name }))} />
            </Field>
            <Field label="Type">
              <select value={form.tag_label} onChange={set("tag_label")} className={input}>
                {TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Short description" hint="Shown to guests on the quote.">
            <textarea value={form.description} onChange={set("description")} rows={3} className={input}
              placeholder="e.g. Twelve tents on the edge of the crater, with views at sunrise." />
          </Field>
          <div>
            <span className={labelCls}>Photo</span>
            <div className="flex items-center gap-4">
              <div className="flex h-24 w-36 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#DDE2CC] bg-[#F4F6EC]">
                {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-6 w-6 text-[#9A9F8C]" />}
              </div>
              <div className="text-xs text-[#5E6352]">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DDE2CC] bg-white px-3 py-2 text-sm font-semibold text-[#25291E] hover:bg-[#F4F6EC]">
                  <ImagePlus className="h-4 w-4" /> {preview ? "Change photo" : "Choose a photo"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
                </label>
                <p className="mt-1.5">Use a photo you&apos;re allowed to use, e.g. from the lodge itself. Under 8 MB.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-[#DDE2CC] bg-white p-5">
          <h2 className="text-base font-bold">Fees and children</h2>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold">Inside a national park?</span>
            {[["OutsidePark", "No"], ["InsidePark", "Yes, guests pay a concession fee"]].map(([k, l]) => (
              <button type="button" key={k} onClick={() => setForm((f) => ({ ...f, park_status: k }))}
                className={`rounded-full border px-3 py-1.5 text-sm ${form.park_status === k ? "border-[#50583A] bg-[#50583A] text-white" : "border-[#DDE2CC] bg-white hover:bg-[#F4F6EC]"}`}>{l}</button>
            ))}
          </div>
          {form.park_status === "InsidePark" && (
            <div className="grid gap-3 rounded-lg bg-[#F4F6EC] p-4 sm:grid-cols-2">
              <p className="text-xs text-[#5E6352] sm:col-span-2">Concession fee per person per night ($).</p>
              {FEES.map(([k, l]) => (
                <Field key={k} label={l}><input type="number" min="0" step="0.01" value={form[k]} onChange={set(k)} className={input} /></Field>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Child sharing a room (%)" hint="% of one adult's share (room price ÷ 2) a child with no bed left pays. 0 = free.">
              <input type="number" min="0" max="100" step="1" value={form.child_sharing_percent} onChange={set("child_sharing_percent")} className={input} />
            </Field>
            <Field label="Levy per person per night ($)" hint="e.g. a tourism levy. Empty = none.">
              <input type="number" min="0" step="0.01" value={form.levy_per_person_night} onChange={set("levy_per_person_night")} className={input} />
            </Field>
            <Field label="Levy name"><input value={form.levy_label} onChange={set("levy_label")} className={input} placeholder="Tourism levy" /></Field>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {editing ? (
            <button type="button" onClick={remove} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#A33A2B] hover:underline">
              <Trash2 className="h-4 w-4" /> Delete lodge
            </button>
          ) : <span />}
          <button type="submit" disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#50583A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#434A30] disabled:opacity-60">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {editing ? "Save" : "Add lodge and type its rates"}
          </button>
        </div>
      </form>
    </div>
  );
}
