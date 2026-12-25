// Content Library: the company's own description, photos, cover photo and video for destinations, lodges and
// activities. Every quote of the company uses them automatically instead of SafariGen's (a change made to one
// quote in Preview & Edit still wins). Backend: Itinerary/content_library.py, APIs itinerary/content-library/…
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  Archive, ArchiveRestore, ArrowLeft, BedDouble, Check, ChevronRight, Compass, FileText, Image as ImageIcon,
  Library, Lightbulb, Loader2, MapPin, Plus, PlusCircle, Search, Star, Trash2, Upload, Video, X,
} from "lucide-react";
import api from "../../Apis/api";

const KINDS = [
  { key: "DESTINATION", label: "Destinations", one: "destination", icon: MapPin },
  { key: "LODGE", label: "Accommodations", one: "lodge", icon: BedDouble },
  { key: "ACTIVITY", label: "Activities", one: "activity", icon: Compass },
];
const TABS = [
  ["with", "With content"],
  ["without", "Without content"],
  ["archived", "Archived"],
];

const err = (e, fallback) => e?.response?.data?.detail || fallback;

function Count({ n, on }) {
  return (
    <span className={`ml-1.5 inline-flex min-w-[1.4rem] justify-center rounded px-1.5 text-xs font-semibold ${
      on ? "bg-[#50583A] text-white" : "border border-[#DDE2CC] text-[#5E6352]"}`}>{n}</span>
  );
}

function Cell({ icon: Icon, on, children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm ${on ? "font-semibold text-[#50583A]" : "text-[#B4B8A6]"}`}>
      <Icon className="h-4 w-4" />{children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Add new content: search an item
// ---------------------------------------------------------------------------
function AddDialog({ company, kind, onPick, onClose }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(null); // name being created (extra details step)
  const [dtype, setDtype] = useState("City");
  const [transfer, setTransfer] = useState(false);
  const [destQ, setDestQ] = useState("");
  const [dests, setDests] = useState([]);
  const [dest, setDest] = useState(null);
  const [saving, setSaving] = useState(false);
  const k = KINDS.find((x) => x.key === kind);
  const name = q.trim().replace(/\s+/g, " ");
  const exact = rows.some((r) => r.name.toLowerCase() === name.toLowerCase());

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => {
      api.get(`itinerary/content-library/${company}/search/`, { params: { kind, q } })
        .then((r) => setRows(r.data || [])).catch(() => setRows([])).finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [company, kind, q]);
  useEffect(() => {
    if (kind !== "LODGE" || !creating) return;
    const t = setTimeout(() => {
      api.get(`itinerary/content-library/${company}/search/`, { params: { kind: "DESTINATION", q: destQ } })
        .then((r) => setDests(r.data || [])).catch(() => setDests([]));
    }, 250);
    return () => clearTimeout(t);
  }, [company, kind, creating, destQ]);

  const create = async () => {
    setSaving(true);
    try {
      const r = await api.post(`itinerary/content-library/${company}/new/`, {
        kind, name: creating, destination_type: dtype, destination_id: dest?.item_id, involve_transport: transfer,
      });
      toast.success(r.data.created ? `${r.data.name} added. Now add your content.` : `${r.data.name} is already on the list.`);
      onPick(r.data.item_id);
    } catch (e) {
      toast.error(err(e, "Couldn't add it."));
    } finally {
      setSaving(false);
    }
  };
  const field = "w-full rounded-lg border border-[#C9CFB6] bg-white px-3 py-2.5 text-sm text-[#25291E] placeholder:text-[#9A9F8C] outline-none focus:border-[#50583A]";
  const choice = (on) => `flex-1 rounded-lg border px-3 py-2.5 text-left text-sm ${on ? "border-[#50583A] bg-[#E5EBCF] font-semibold text-[#25291E]" : "border-[#C9CFB6] text-[#3A3F31] hover:bg-[#F4F6EC]"}`;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[10vh]" onClick={onClose}>
      <div className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#DDE2CC] px-5 py-4">
          <h2 className="text-base font-bold text-[#25291E]">Choose a {k.one} before adding your content</h2>
          <button onClick={onClose} className="rounded p-1 text-[#5E6352] hover:bg-[#F4F6EC]"><X className="h-5 w-5" /></button>
        </div>
        {!creating ? (
          <div className="p-5">
            <p className="mb-3 flex gap-2 text-xs italic text-[#5E6352]">
              <Lightbulb className="h-4 w-4 shrink-0 text-[#50583A]" />
              Pick a {k.one} or add a new one. Then you can upload photos and a video and write your own text.
            </p>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A9F8C]" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search or add a ${k.one}…`}
                className={`${field} pl-9`} />
            </div>
            <ul className="mt-3 max-h-80 overflow-y-auto">
              {name.length >= 2 && !exact && !loading && (
                <li className="mb-2">
                  <button onClick={() => setCreating(name)}
                    className="flex w-full items-center gap-3 rounded-lg border border-[#50583A]/40 bg-[#F4F6EC] px-3 py-3 text-left hover:bg-[#E5EBCF]">
                    <PlusCircle className="h-6 w-6 shrink-0 text-[#50583A]" />
                    <span>
                      <span className="block text-sm text-[#3A3F31]">Create a new {k.one} named:</span>
                      <span className="block font-bold text-[#50583A]">{name}</span>
                    </span>
                  </button>
                </li>
              )}
              {loading && <li className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-[#50583A]" /></li>}
              {!loading && rows.length === 0 && name.length < 2 && <li className="py-6 text-center text-sm text-[#5E6352]">Type a name to search.</li>}
              {!loading && rows.map((r) => (
                <li key={r.item_id}>
                  <button onClick={() => onPick(r.item_id)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-[#F4F6EC]">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[#25291E]">{r.name}</span>
                      {r.subtitle && <span className="block truncate text-xs text-[#5E6352]">{r.subtitle}</span>}
                    </span>
                    {r.has_content
                      ? <span className="shrink-0 rounded bg-[#E5EBCF] px-2 py-0.5 text-xs font-semibold text-[#50583A]">Has content</span>
                      : <ChevronRight className="h-4 w-4 shrink-0 text-[#9A9F8C]" />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-4 p-5">
            <p className="text-sm text-[#3A3F31]">New {k.one}: <b className="text-[#25291E]">{creating}</b></p>
            {kind === "DESTINATION" && (
              <div>
                <p className="mb-2 text-sm font-semibold text-[#25291E]">What kind of place is it?</p>
                <div className="flex gap-2">
                  <button onClick={() => setDtype("City")} className={choice(dtype === "City")}>Town, village or area</button>
                  <button onClick={() => setDtype("Beach")} className={choice(dtype === "Beach")}>Beach or island</button>
                </div>
                <p className="mt-2 text-xs text-[#5E6352]">
                  National parks and mountains have entry fees that SafariGen keeps up to date. If one is missing, ask SafariGen to add it.
                </p>
              </div>
            )}
            {kind === "LODGE" && (
              <div>
                <p className="mb-2 text-sm font-semibold text-[#25291E]">Where is it?</p>
                {dest ? (
                  <div className="flex items-center justify-between rounded-lg border border-[#50583A] bg-[#F4F6EC] px-3 py-2.5 text-sm">
                    <span className="font-semibold text-[#25291E]">{dest.name}</span>
                    <button onClick={() => setDest(null)} className="text-xs font-semibold text-[#50583A] hover:underline">Change</button>
                  </div>
                ) : (
                  <>
                    <input value={destQ} onChange={(e) => setDestQ(e.target.value)} placeholder="Search a destination…" className={field} />
                    <ul className="mt-2 max-h-48 overflow-y-auto">
                      {dests.map((d) => (
                        <li key={d.item_id}>
                          <button onClick={() => setDest(d)} className="w-full rounded px-3 py-2 text-left text-sm hover:bg-[#F4F6EC]">
                            {d.name} <span className="text-xs text-[#5E6352]">{d.subtitle}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="mt-2 text-xs text-[#5E6352]">It's saved as one of your company's lodges. Add its rates in Accommodations → Company lodges before using it in a quote.</p>
              </div>
            )}
            {kind === "ACTIVITY" && (
              <label className="flex items-center gap-2 text-sm text-[#3A3F31]">
                <input type="checkbox" checked={transfer} onChange={(e) => setTransfer(e.target.checked)} className="h-4 w-4 accent-[#50583A]" />
                It's a transfer (from one place to another)
              </label>
            )}
            <div className="flex gap-2 pt-1">
              <button onClick={create} disabled={saving || (kind === "LODGE" && !dest)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#50583A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#434A30] disabled:opacity-50">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Next: add content
              </button>
              <button onClick={() => setCreating(null)} className="rounded-full px-4 py-2 text-sm font-semibold text-[#5E6352] hover:bg-[#F4F6EC]">Back</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Editor for one item
// ---------------------------------------------------------------------------
function Editor({ company, kind, itemId, onBack, onSaved }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const url = `itinerary/content-library/${company}/${kind}/${itemId}/`;
  const k = KINDS.find((x) => x.key === kind);

  const fill = (d) => {
    setData(d);
    const c = d.content;
    setForm({
      description: c?.description || "", photos: c?.photos || [], cover_photo_id: c?.cover_photo_id || null,
      video_url: c?.video_url || "", archived: !!c?.archived,
    });
  };
  useEffect(() => {
    api.get(url).then((r) => fill(r.data)).catch((e) => { toast.error(err(e, "Couldn't open it.")); onBack(); });
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data || !form) {
    return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-[#50583A]" /></div>;
  }
  const byId = Object.fromEntries(data.photo_options.map((p) => [p.id, p]));
  const chosen = form.photos.filter((id) => byId[id]);
  const others = data.photo_options.filter((p) => !form.photos.includes(p.id));
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const togglePhoto = (id) => set({
    photos: form.photos.includes(id) ? form.photos.filter((x) => x !== id) : [...form.photos, id],
    cover_photo_id: form.photos.includes(id) && form.cover_photo_id === id ? null : form.cover_photo_id,
  });
  const makeMain = (id) => set({ photos: [id, ...form.photos.filter((x) => x !== id)] });

  const upload = async (files) => {
    setUploading(true);
    for (const file of files) {
      const fd = new FormData();
      fd.append("image", file);
      try {
        const r = await api.post(`${url}photos/`, fd);
        const p = r.data.photo;
        setData((d) => ({ ...d, photo_options: [p, ...d.photo_options] }));
        setForm((f) => (f.photos.length < 8 ? { ...f, photos: [...f.photos, p.id] } : f));
      } catch (e) {
        toast.error(`${file.name}: ${err(e, "upload failed")}`);
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const save = async (patch = {}) => {
    setSaving(true);
    try {
      const r = await api.put(url, { ...form, photos: chosen, ...patch });
      fill(r.data);
      toast.success(patch.archived === true ? "Archived: quotes no longer use it." : "Saved. Your quotes use it now.");
      onSaved();
    } catch (e) {
      toast.error(err(e, "Couldn't save."));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!window.confirm(`Remove your content for ${data.name}? Your quotes go back to SafariGen's text and photos. Uploaded photos are kept.`)) return;
    try {
      await api.delete(url);
      toast.success("Removed.");
      onSaved();
      onBack();
    } catch (e) {
      toast.error(err(e, "Couldn't remove it."));
    }
  };

  return (
    <div>
      <button onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#50583A] hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to {k.label.toLowerCase()}
      </button>
      <div className="rounded-xl border border-[#DDE2CC] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DDE2CC] px-6 py-5">
          <div>
            <h2 className="text-xl font-bold text-[#25291E]">{data.name}</h2>
            <p className="mt-0.5 text-sm text-[#5E6352]">{data.subtitle}</p>
            {form.archived && <p className="mt-2 inline-block rounded bg-[#FFF4D6] px-2 py-0.5 text-xs font-semibold text-[#7A5A00]">Archived: not used in quotes</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {data.content && (form.archived ? (
              <button onClick={() => save({ archived: false })} disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9CFB6] px-3 py-2 text-sm font-semibold text-[#3A3F31] hover:bg-[#F4F6EC]">
                <ArchiveRestore className="h-4 w-4" /> Use again
              </button>
            ) : (
              <button onClick={() => save({ archived: true })} disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9CFB6] px-3 py-2 text-sm font-semibold text-[#3A3F31] hover:bg-[#F4F6EC]">
                <Archive className="h-4 w-4" /> Archive
              </button>
            ))}
            {data.content && (
              <button onClick={remove} className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8C4C4] px-3 py-2 text-sm font-semibold text-[#9B2C2C] hover:bg-[#FDF2F2]">
                <Trash2 className="h-4 w-4" /> Remove
              </button>
            )}
            <button onClick={() => save()} disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#50583A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#434A30] disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save
            </button>
          </div>
        </div>

        <div className="grid gap-8 px-6 py-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-8">
            {/* Description */}
            <section>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#25291E]"><FileText className="h-4 w-4" /> Description</h3>
              <p className="mb-2 mt-1 text-xs text-[#5E6352]">
                {kind === "ACTIVITY"
                  ? "Shown to guests under this activity on the web page and PDF."
                  : `Shown to guests instead of SafariGen's text for this ${k.one}.`}
              </p>
              <textarea value={form.description} onChange={(e) => set({ description: e.target.value })} rows={9} maxLength={6000}
                placeholder={data.safarigen.description ? "Write your own, or start from SafariGen's text →" : "Write your description…"}
                className="w-full rounded-lg border border-[#C9CFB6] p-3 text-sm leading-relaxed bg-white text-[#25291E] placeholder:text-[#9A9F8C] outline-none focus:border-[#50583A]" />
              <div className="mt-1 flex items-center justify-between text-xs text-[#9A9F8C]">
                {data.safarigen.description && kind !== "ACTIVITY" ? (
                  <button onClick={() => set({ description: data.safarigen.description })} className="font-semibold text-[#50583A] hover:underline">
                    Start from SafariGen's text
                  </button>
                ) : <span />}
                <span>{form.description.length} / 6000</span>
              </div>
            </section>

            {/* Photos */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#25291E]"><ImageIcon className="h-4 w-4" /> Photos <span className="font-normal text-[#9A9F8C]">({chosen.length}/8)</span></h3>
                <button onClick={() => fileRef.current?.click()} disabled={uploading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#50583A] px-3 py-1.5 text-sm font-semibold text-[#50583A] hover:bg-[#F4F6EC] disabled:opacity-60">
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload photos
                </button>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload([...e.target.files])} />
              </div>
              <p className="mb-3 mt-1 text-xs text-[#5E6352]">
                The first photo is the main one. {kind === "DESTINATION" && "Mark one with the star to use it as the quote's cover photo when this destination is the first with a cover. "}
                Use sharp photos, at least 1000 px wide.
              </p>
              {chosen.length === 0 ? (
                <div className="rounded-lg border-2 border-dashed border-[#DDE2CC] px-4 py-8 text-center text-sm text-[#5E6352]">
                  No photos yet. Guests see SafariGen's photos until you add some.
                </div>
              ) : (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {chosen.map((id, i) => (
                    <li key={id} className="group relative overflow-hidden rounded-lg border border-[#DDE2CC]">
                      <img src={byId[id].url} alt="" className="aspect-[4/3] w-full object-cover" />
                      {i === 0 && <span className="absolute left-2 top-2 rounded bg-[#50583A] px-2 py-0.5 text-[11px] font-semibold text-white">Main</span>}
                      {form.cover_photo_id === id && <span className="absolute left-2 bottom-2 rounded bg-[#C9A227] px-2 py-0.5 text-[11px] font-semibold text-white">Cover</span>}
                      <div className="absolute right-2 top-2 flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                        {kind === "DESTINATION" && (
                          <button title="Use as cover photo" onClick={() => set({ cover_photo_id: form.cover_photo_id === id ? null : id })}
                            className="rounded bg-white/90 p-1.5 text-[#7A5A00] shadow hover:bg-white"><Star className={`h-3.5 w-3.5 ${form.cover_photo_id === id ? "fill-current" : ""}`} /></button>
                        )}
                        {i > 0 && <button title="Make main photo" onClick={() => makeMain(id)} className="rounded bg-white/90 px-2 py-1 text-[11px] font-semibold text-[#25291E] shadow hover:bg-white">Main</button>}
                        <button title="Don't use" onClick={() => togglePhoto(id)} className="rounded bg-white/90 p-1.5 text-[#9B2C2C] shadow hover:bg-white"><X className="h-3.5 w-3.5" /></button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {others.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-semibold text-[#5E6352]">Your other photos of this {k.one} (click to use)</p>
                  <ul className="flex flex-wrap gap-2">
                    {others.map((p) => (
                      <li key={p.id}>
                        <button onClick={() => togglePhoto(p.id)} disabled={chosen.length >= 8} title="Use this photo"
                          className="relative block overflow-hidden rounded-md border border-[#DDE2CC] opacity-80 hover:opacity-100 disabled:cursor-not-allowed">
                          <img src={p.url} alt="" className="h-16 w-24 object-cover" />
                          <Plus className="absolute right-1 top-1 h-4 w-4 rounded bg-white/90 p-0.5 text-[#50583A]" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Video */}
            <section>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#25291E]"><Video className="h-4 w-4" /> Video</h3>
              <p className="mb-2 mt-1 text-xs text-[#5E6352]">A YouTube or Vimeo link. The guest web page plays it; the PDF shows a "Watch the video" link.</p>
              <input value={form.video_url} onChange={(e) => set({ video_url: e.target.value })} placeholder="https://www.youtube.com/watch?v=…"
                className="w-full rounded-lg border border-[#C9CFB6] px-3 py-2.5 text-sm bg-white text-[#25291E] placeholder:text-[#9A9F8C] outline-none focus:border-[#50583A]" />
            </section>
          </div>

          {/* What SafariGen shows otherwise */}
          <aside className="h-fit rounded-lg bg-[#F4F6EC] p-4 text-sm">
            <h3 className="font-bold text-[#25291E]">How it's used</h3>
            <ul className="mt-2 space-y-1.5 text-[#3A3F31]">
              <li>• Every quote of your company with this {k.one} uses your content, including open quotes.</li>
              <li>• Empty parts keep SafariGen's text or photos.</li>
              <li>• A change made to one quote in Preview &amp; Edit still wins for that quote.</li>
              <li>• Only your company sees it.</li>
            </ul>
            {data.safarigen.photo && (
              <>
                <p className="mt-4 text-xs font-semibold text-[#5E6352]">SafariGen's main photo</p>
                <img src={data.safarigen.photo} alt="" className="mt-1 aspect-[4/3] w-full rounded-md object-cover" />
              </>
            )}
            {data.content?.updated_by && (
              <p className="mt-4 text-xs text-[#9A9F8C]">Last changed by {data.content.updated_by}, {new Date(data.content.updated_at).toLocaleDateString()}</p>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function ContentLibraryPage() {
  const [companies, setCompanies] = useState([]);
  const [company, setCompany] = useState(null);
  const [kind, setKind] = useState("DESTINATION");
  const [tab, setTab] = useState("with");
  const [q, setQ] = useState("");
  const [list, setList] = useState(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    api.get("itinerary/content-library/").then((r) => {
      setCompanies(r.data || []);
      setCompany(r.data?.[0]?.id || null);
    }).catch(() => setCompanies([]));
  }, []);

  const load = useCallback(() => {
    if (!company) return;
    setList(null);
    api.get(`itinerary/content-library/${company}/`, { params: { kind, tab, q } })
      .then((r) => setList(r.data)).catch((e) => { toast.error(err(e, "Couldn't load the library.")); setList({ rows: [], counts: {} }); });
  }, [company, kind, tab, q]);
  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const k = KINDS.find((x) => x.key === kind);
  const counts = list?.counts || {};

  return (
    <div className="min-h-screen bg-[#F7F8F2]">
      <div className="border-b border-[#DDE2CC] bg-white px-6 py-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-3 text-2xl font-bold text-[#25291E]">
            <Library className="h-7 w-7 text-[#50583A]" /> Your <span className="text-[#50583A]">Content</span> Library
          </h1>
          {companies.length > 1 && (
            <select value={company || ""} onChange={(e) => { setCompany(e.target.value); setEditing(null); }}
              className="rounded-lg border border-[#C9CFB6] bg-white px-3 py-2 text-sm">
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </div>
      </div>

      {companies.length === 0 ? (
        <p className="p-10 text-center text-sm text-[#5E6352]">You're not part of a company yet.</p>
      ) : (
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[230px_1fr]">
          <nav>
            <h2 className="mb-2 text-sm font-bold text-[#25291E]">Main content</h2>
            <ul className="divide-y divide-[#DDE2CC] border-y border-[#DDE2CC]">
              {KINDS.map(({ key, label, icon: Icon }) => (
                <li key={key}>
                  <button onClick={() => { setKind(key); setTab("with"); setQ(""); setEditing(null); }}
                    className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm ${
                      kind === key ? "bg-[#E5EBCF] font-bold text-[#25291E]" : "text-[#3A3F31] hover:bg-[#F4F6EC]"}`}>
                    <Icon className="h-4 w-4" /> {label}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-[#5E6352]">
              Your own texts, photos and videos. Every quote of your company uses them instead of SafariGen's.
            </p>
          </nav>

          <main className="min-w-0">
            {editing ? (
              <Editor company={company} kind={kind} itemId={editing} onBack={() => setEditing(null)} onSaved={load} />
            ) : (
              <>
                <h2 className="mb-4 flex items-center gap-2 text-xl font-bold text-[#25291E]"><k.icon className="h-5 w-5" /> {k.label}</h2>
                <div className="rounded-xl border border-[#DDE2CC] bg-white p-5">
                  <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#DDE2CC]">
                    <div className="flex gap-5">
                      {TABS.map(([key, label]) => (
                        <button key={key} onClick={() => setTab(key)}
                          className={`-mb-px border-b-[3px] pb-3 text-sm ${tab === key ? "border-[#50583A] font-bold text-[#25291E]" : "border-transparent text-[#3A3F31]"}`}>
                          {label}<Count n={counts[key] ?? "–"} on={tab === key} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="my-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="relative w-full max-w-xs">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A9F8C]" />
                      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${k.label.toLowerCase()}…`}
                        className="w-full rounded-lg border border-[#C9CFB6] py-2 pl-9 pr-3 text-sm bg-white text-[#25291E] placeholder:text-[#9A9F8C] outline-none focus:border-[#50583A]" />
                    </div>
                    <button onClick={() => setAdding(true)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#50583A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#434A30]">
                      <Plus className="h-4 w-4" /> Add new content
                    </button>
                  </div>
                  {tab === "without" && (
                    <p className="mb-3 text-xs text-[#5E6352]">{k.label} your company added, and those in your current quotes, that don't have your content yet.</p>
                  )}

                  <div className="overflow-x-auto rounded-lg border border-[#DDE2CC]">
                    <table className="w-full min-w-[640px] text-sm">
                      <thead className="bg-[#F7F8F2] text-left text-[#25291E]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">{k.label.replace(/s$/, "")}</th>
                          <th className="px-3 py-3 font-semibold">Description</th>
                          <th className="px-3 py-3 font-semibold">Photos</th>
                          {kind === "DESTINATION" && <th className="px-3 py-3 font-semibold">Cover</th>}
                          <th className="px-3 py-3 font-semibold">Video</th>
                          <th className="w-10" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DDE2CC]">
                        {!list && (
                          <tr><td colSpan={6} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-[#50583A]" /></td></tr>
                        )}
                        {list && list.rows.length === 0 && (
                          <tr><td colSpan={6} className="px-4 py-10 text-center text-[#5E6352]">
                            {tab === "with" ? <>No content yet. Click <b>Add new content</b> to write your own.</>
                              : tab === "without" ? "Every item in your quotes has your content. Nice!" : "Nothing archived."}
                          </td></tr>
                        )}
                        {list && list.rows.map((r) => (
                          <tr key={r.item_id} onClick={() => setEditing(r.item_id)} className="cursor-pointer hover:bg-[#F7F8F2]">
                            <td className="px-4 py-3">
                              <span className="font-semibold text-[#25291E]">{r.name}</span>
                              {r.subtitle && <span className="block text-xs text-[#5E6352]">{r.subtitle}</span>}
                            </td>
                            <td className="px-3 py-3"><Cell icon={FileText} on={r.has_description}>{r.has_description ? "Yes" : "–"}</Cell></td>
                            <td className="px-3 py-3"><Cell icon={ImageIcon} on={r.photos > 0}>{r.photos}</Cell></td>
                            {kind === "DESTINATION" && <td className="px-3 py-3"><Cell icon={Star} on={r.cover}>{r.cover ? "Yes" : "–"}</Cell></td>}
                            <td className="px-3 py-3"><Cell icon={Video} on={r.video}>{r.video ? "Yes" : "–"}</Cell></td>
                            <td className="px-3 py-3 text-[#9A9F8C]"><ChevronRight className="h-4 w-4" /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </main>
        </div>
      )}
      {adding && (
        <AddDialog company={company} kind={kind} onClose={() => setAdding(false)}
          onPick={(id) => { setAdding(false); setEditing(id); }} />
      )}
    </div>
  );
}
