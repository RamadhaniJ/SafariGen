// Quote builder step 3: "Preview & Edit".
// Staff see the real guest page (in a frame) next to a list of its sections. Picking a
// section scrolls the page there and opens its editor on the right: the cover (title,
// letter to the guest, cover photo), a day (story text, photos, lodge text and photos) or
// "Included & not included" (hide or add lines for this quote only, e.g. flights) or "Terms & conditions"
// (tick the company's T&C documents for this quote, or add a new one; Itinerary/terms_documents.py).
// Texts can be typed or taken from the library. Photos come from the library, or staff upload
// their own (`itinerary/content/<version_id>/photos/`, Itinerary/company_photos.py): saved to the
// company's own library, so its other quotes can use them too; other companies never see them.
// Saved per quote on the backend (`itinerary/content/<version_id>/`); empty = automatic.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import {
  ArrowLeft, ExternalLink, Check, Loader2, Image as ImageIcon, BookOpen, BedDouble,
  RotateCcw, Send, Sparkles, X, ListChecks, CircleCheck, CircleX, Upload, Trash2, FileCheck2, PlusCircle,
} from "lucide-react";
import api from "../../../Apis/api";
import AddTermsDocument from "../../../ManagerPages/TermsDocuments/AddTermsDocument";

const PAGE_WIDTH = 1280; // the guest page is shown as on a laptop, scaled to fit

/** Where the manager/staff area starts, e.g. "/dashboard/manager" or "/staff/dashboard". */
export const roleBase = (pathname) => pathname.replace(/\/(quotes|itinerary)\/.*$/, "");

export default function PreviewEditPage() {
  const { clientId, versionId } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = roleBase(pathname);

  const [data, setData] = useState(null);       // what the server last saved
  const [draft, setDraft] = useState(null);     // what's being edited
  const [section, setSection] = useState("cover");
  const [saving, setSaving] = useState(false);
  const [frameKey, setFrameKey] = useState(0);  // bump to reload the preview

  const load = useCallback(async () => {
    try {
      const r = await api.get(`itinerary/content/${versionId}/`);
      setData(r.data);
      setDraft(toDraft(r.data));
    } catch (e) {
      toast.error(e.response?.data?.detail || "Couldn't load this quote.");
    }
  }, [versionId]);
  useEffect(() => { load(); }, [load]);

  // A photo staff just uploaded joins the choices straight away (the server lists it from now on)
  const addPhoto = (photo, dayNumber, key) => setData((d) => (dayNumber == null
    ? { ...d, cover_photo_options: [photo, ...d.cover_photo_options] }
    : { ...d, days: d.days.map((x) => (x.day_number === dayNumber ? { ...x, [key]: [photo, ...x[key]] } : x)) }));

  // Delete one of the company's own photos (asks first when quotes use it). The server also takes it
  // out of every quote that chose it, this one included, so it is dropped here from the choices, the
  // saved edits and the draft.
  const removePhoto = async (photo) => {
    if (!window.confirm(`Delete "${photo.label || "this photo"}" from your company's photos?`)) return;
    const url = `itinerary/company-photos/${photo.id}/`;
    let r;
    try {
      r = await api.delete(url);
    } catch (e) {
      if (e.response?.status !== 409) return toast.error(e.response?.data?.detail || "Couldn't delete this photo.");
      if (!window.confirm(`${e.response.data.detail} Delete it anyway? Those quotes will use their other photos instead.`)) return;
      try {
        r = await api.delete(`${url}?confirm=1`);
      } catch (e2) {
        return toast.error(e2.response?.data?.detail || "Couldn't delete this photo.");
      }
    }
    const gone = photo.path;
    const stripEdit = (e) => e && ({ ...e, photos: (e.photos || []).filter((q) => q !== gone), lodge_photos: (e.lodge_photos || []).filter((q) => q !== gone) });
    setData((d) => ({
      ...d,
      cover: { ...d.cover, photo: d.cover.photo === gone ? "" : d.cover.photo },
      cover_photo_options: d.cover_photo_options.filter((q) => q.path !== gone),
      days: d.days.map((x) => ({
        ...x,
        edit: stripEdit(x.edit),
        photo_options: x.photo_options.filter((q) => q.path !== gone),
        lodge_photo_options: x.lodge_photo_options.filter((q) => q.path !== gone),
      })),
    }));
    setDraft((d) => ({
      ...d,
      cover: { ...d.cover, photo: d.cover.photo === gone ? "" : d.cover.photo },
      days: Object.fromEntries(Object.entries(d.days).map(([k, e]) => [k, stripEdit(e)])),
    }));
    if (r.data.quotes_changed) setFrameKey((k) => k + 1);
    toast.success(r.data.quotes_changed ? `Photo deleted and taken out of ${r.data.quotes_changed} quote(s).` : "Photo deleted.");
  };

  const dirty = useMemo(() => data && draft && JSON.stringify(toDraft(data)) !== JSON.stringify(draft), [data, draft]);

  const save = async (nextSection) => {
    setSaving(true);
    try {
      const r = await api.put(`itinerary/content/${versionId}/`, toPayload(draft));
      setData(r.data);
      setDraft(toDraft(r.data));
      setFrameKey((k) => k + 1);
      toast.success("Saved. The preview shows the change.");
      if (nextSection) setSection(nextSection);
    } catch (e) {
      const err = e.response?.data;
      const msg = err && typeof err === "object"
        ? Object.entries(err).map(([k, v]) => `${k}: ${[].concat(v).join(" ")}`).join(" · ")
        : "Couldn't save.";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (!data || !draft) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6EC]">
        <Loader2 className="h-6 w-6 animate-spin text-[#3C4330]" />
      </div>
    );
  }

  const sections = [
    { key: "cover", label: "Cover", sub: draft.tour_title, anchor: "overview", edited: !!(draft.cover.intro || draft.cover.photo) },
    ...data.days.map((d) => ({
      key: `day-${d.day_number}`,
      label: dayLabel(d),
      sub: [d.destination, d.accommodation].filter(Boolean).join(" · ") || "Free day",
      anchor: `day-${d.day_number}`,
      edited: hasEdit(draft.days[d.day_number]),
    })),
    { key: "terms", label: "Included & not included", sub: "For this quote only", anchor: null, edited: hasTermsEdit(draft.terms) },
    { key: "docs", label: "Terms & conditions", sub: "Documents on this quote", anchor: null, edited: draft.terms_docs.length > 0 },
  ];
  const idx = sections.findIndex((s) => s.key === section);
  const next = sections[idx + 1];
  const day = section.startsWith("day-") ? data.days.find((d) => `day-${d.day_number}` === section) : null;
  const guestUrl = `/preview/safari/itinerary/${clientId}/${versionId}`; // + ?embed=1 / ?team=1: not counted as a guest open

  const pick = (key) => {
    if (key === section) return;
    setSection(key);
  };

  return (
    <div className="flex h-screen flex-col bg-[#F4F6EC] text-[#25291E]">
      {/* top bar */}
      <header className="flex flex-wrap items-center gap-3 border-b border-[#DDE2CC] bg-white px-4 py-3">
        <button
          type="button"
          onClick={() => navigate(`${base}/quotes/editing/${clientId}/${versionId}`)}
          className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#5E6352] hover:bg-[#F5F1E8] hover:text-[#25291E]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.5} /> Edit days
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#3C4330]">Step 3 · Preview & Edit</p>
          <h1 className="truncate text-lg font-extrabold leading-tight">{draft.tour_title || "Your quote"}</h1>
        </div>
        <a
          href={`${guestUrl}?team=1`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDE2CC] px-3 py-2 text-sm font-semibold hover:bg-[#F4F6EC]"
        >
          <ExternalLink className="h-4 w-4" /> Open guest page
        </a>
        <button
          type="button"
          onClick={() => {
            if (dirty && !window.confirm("You have changes that aren't saved. Leave without saving them?")) return;
            navigate(`${guestUrl}?team=1`);
          }}
          className="inline-flex items-center gap-1.5 rounded-sm bg-[#50583A] px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#F08A45]"
        >
          <Send className="h-4 w-4" /> Done, go to share
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* sections */}
        <nav className="hidden w-56 shrink-0 overflow-y-auto border-r border-[#DDE2CC] bg-white p-2 md:block" aria-label="Sections">
          <p className="px-2 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#5E6352]">Sections</p>
          {sections.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => pick(s.key)}
              className={`mb-1 flex w-full items-start gap-2 rounded-sm px-2.5 py-2 text-left transition ${
                s.key === section ? "bg-[#E5EBCF] text-[#25291E]" : "hover:bg-[#F4F6EC]"
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{s.label}</span>
                <span className="block truncate text-xs text-[#5E6352]">{s.sub}</span>
              </span>
              {s.edited && <span title="Changed for this quote" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#50583A]" />}
            </button>
          ))}
        </nav>

        {/* live guest page */}
        <main className="min-w-0 flex-1 p-3">
          <PreviewFrame
            key={frameKey}
            src={`${guestUrl}?embed=1`}
            anchor={sections[idx]?.anchor}
          />
        </main>

        {/* editor */}
        <aside className="flex w-[420px] max-w-[45vw] shrink-0 flex-col border-l border-[#DDE2CC] bg-white">
          <div className="flex items-center gap-2 border-b border-[#DDE2CC] px-5 py-3">
            <Sparkles className="h-4 w-4 text-[#3C4330]" />
            <p className="flex-1 text-sm font-bold">Edit {sections[idx]?.label}</p>
            {/* small screens: section select */}
            <select
              value={section}
              onChange={(e) => pick(e.target.value)}
              className="rounded-sm border border-[#DDE2CC] px-2 py-1 text-xs md:hidden"
            >
              {sections.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
            {section === "cover" ? (
              <CoverEditor data={data} draft={draft} setDraft={setDraft} versionId={versionId} addPhoto={addPhoto} removePhoto={removePhoto} />
            ) : section === "docs" ? (
              <TermsDocsEditor
                versionId={versionId}
                docs={data.terms_documents || []}
                picked={draft.terms_docs}
                onChange={(ids) => setDraft((d) => ({ ...d, terms_docs: ids }))}
                onAdded={(doc) => {
                  setData((d) => ({ ...d, terms_documents: [...(d.terms_documents || []), doc] }));
                  if (!doc.always_add) setDraft((d) => ({ ...d, terms_docs: [...d.terms_docs, doc.id] }));
                }}
              />
            ) : section === "terms" ? (
              <TermsEditor
                data={data.terms}
                edit={draft.terms}
                onChange={(t) => setDraft((d) => ({ ...d, terms: t }))}
              />
            ) : day ? (
              <DayEditor
                day={day}
                edit={draft.days[day.day_number]}
                versionId={versionId}
                addPhoto={addPhoto}
                removePhoto={removePhoto}
                onChange={(e) => setDraft((d) => ({ ...d, days: { ...d.days, [day.day_number]: e } }))}
              />
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#DDE2CC] px-5 py-3">
            <button
              type="button"
              disabled={!dirty || saving}
              onClick={() => setDraft(toDraft(data))}
              className="inline-flex items-center gap-1 rounded-sm px-2 py-2 text-xs font-semibold text-[#5E6352] hover:text-[#25291E] disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Undo
            </button>
            <span className="flex-1" />
            <button
              type="button"
              disabled={saving || !dirty}
              onClick={() => save()}
              className="rounded-sm border border-[#DDE2CC] px-3 py-2 text-sm font-semibold hover:bg-[#F4F6EC] disabled:opacity-40"
            >
              Save
            </button>
            {next && (
              <button
                type="button"
                disabled={saving}
                onClick={() => (dirty ? save(next.key) : pick(next.key))}
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#25291E] px-3 py-2 text-sm font-bold text-white hover:bg-[#1B3F44] disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {dirty ? "Save & next" : "Next"}: {next.label}
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Editors
// ---------------------------------------------------------------------------

function CoverEditor({ data, draft, setDraft, versionId, addPhoto, removePhoto }) {
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const setCover = (patch) => setDraft((d) => ({ ...d, cover: { ...d.cover, ...patch } }));
  return (
    <>
      <Field label="Tour title">
        <input
          value={draft.tour_title}
          maxLength={255}
          onChange={(e) => set({ tour_title: e.target.value })}
          className="w-full rounded-sm border border-[#DDE2CC] px-3 py-2 text-sm focus:border-[#50583A] focus:outline-none"
        />
      </Field>
      <Field label="Letter to the guest" hint="Shown under the cover. Leave empty to show nothing.">
        <textarea
          rows={7}
          maxLength={3000}
          value={draft.cover.intro}
          placeholder={"Dear …,\n\nThank you for planning your safari with us. Here is the trip we put together for you."}
          onChange={(e) => setCover({ intro: e.target.value })}
          className="w-full rounded-sm border border-[#DDE2CC] px-3 py-2 text-sm leading-relaxed focus:border-[#50583A] focus:outline-none"
        />
      </Field>
      <Field label="Cover photo" hint="Automatic picks a cover photo matching the title.">
        <PhotoPicker
          options={data.cover_photo_options}
          value={draft.cover.photo ? [draft.cover.photo] : []}
          single
          onChange={(v) => setCover({ photo: v[0] || "" })}
          upload={{ versionId, kind: "cover", portrait: true, onUploaded: (p) => addPhoto(p, null) }}
          onDelete={removePhoto}
        />
      </Field>
    </>
  );
}

function DayEditor({ day, edit, onChange, versionId, addPhoto, removePhoto }) {
  const e = edit || emptyEdit();
  const set = (patch) => onChange({ ...e, ...patch });
  return (
    <>
      <SectionTitle icon={BookOpen}>{day.destination || "Free day"}</SectionTitle>
      <Field label="Story" hint="Empty = a text from the destination library.">
        <TextChoices options={day.story_options} onPick={(t) => set({ story: t })} />
        <textarea
          rows={7}
          maxLength={6000}
          value={e.story}
          onChange={(ev) => set({ story: ev.target.value })}
          className="mt-2 w-full rounded-sm border border-[#DDE2CC] px-3 py-2 text-sm leading-relaxed focus:border-[#50583A] focus:outline-none"
        />
      </Field>
      <Field label="Photos" hint="Tick photos in the order you want them. The first is the big one. None ticked = automatic.">
        <PhotoPicker
          options={day.photo_options}
          value={e.photos}
          onChange={(v) => set({ photos: v })}
          onDelete={removePhoto}
          upload={day.destination ? { versionId, kind: "day", dayNumber: day.day_number, onUploaded: (p) => addPhoto(p, day.day_number, "photo_options") } : null}
        />
      </Field>

      {day.accommodation && (
        <>
          <SectionTitle icon={BedDouble}>{day.accommodation}</SectionTitle>
          <Field label="Lodge text" hint="Empty = a text from the lodge library.">
            <TextChoices options={day.lodge_text_options} onPick={(t) => set({ lodge_text: t })} />
            <textarea
              rows={5}
              maxLength={6000}
              value={e.lodge_text}
              onChange={(ev) => set({ lodge_text: ev.target.value })}
              className="mt-2 w-full rounded-sm border border-[#DDE2CC] px-3 py-2 text-sm leading-relaxed focus:border-[#50583A] focus:outline-none"
            />
          </Field>
          <Field label="Lodge photos" hint="The first is the main lodge photo.">
            <PhotoPicker
              options={day.lodge_photo_options}
              value={e.lodge_photos}
              onChange={(v) => set({ lodge_photos: v })}
              onDelete={removePhoto}
              upload={{ versionId, kind: "lodge", dayNumber: day.day_number, onUploaded: (p) => addPhoto(p, day.day_number, "lodge_photo_options") }}
            />
          </Field>
        </>
      )}

      {hasEdit(e) && (
        <button
          type="button"
          onClick={() => onChange(emptyEdit())}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3C4330] hover:underline"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Back to automatic for this day
        </button>
      )}
    </>
  );
}

/** Included / not included for this quote: untick a line to hide it, type lines to add. */
function TermsEditor({ data, edit, onChange }) {
  const lists = [
    ["included", "Included", CircleCheck, "text-emerald-700", "e.g. Return flights Amsterdam – Kilimanjaro (economy)"],
    ["excluded", "Not included", CircleX, "text-rose-700", "e.g. Visa on arrival ($50 per person)"],
  ];
  const toggle = (kind, line) => {
    const key = `${kind}_hidden`;
    const hidden = edit[key].includes(line) ? edit[key].filter((x) => x !== line) : [...edit[key], line];
    onChange({ ...edit, [key]: hidden });
  };
  return (
    <>
      <SectionTitle icon={ListChecks}>Included &amp; not included</SectionTitle>
      <p className="text-xs leading-relaxed text-[#5E6352]">
        Changes here apply to this quote only, in "Price details" on the guest page and in the PDF. The
        company's standard lists are in the manager menu → Quote terms.
      </p>
      {lists.map(([kind, label, Icon, tone, example]) => (
        <div key={kind} className="space-y-4">
          <Field label={label} hint="Untick a line to hide it from this quote.">
            <ul className="space-y-1.5">
              {(data?.[kind] || []).map((line) => {
                const shown = !edit[`${kind}_hidden`].includes(line);
                return (
                  <li key={line}>
                    <label className="flex cursor-pointer items-start gap-2 text-sm">
                      <input type="checkbox" checked={shown} onChange={() => toggle(kind, line)} className="mt-0.5 accent-[#50583A]" />
                      <span className={shown ? "" : "text-[#9AA08A] line-through"}>
                        <Icon className={`mr-1 inline h-3.5 w-3.5 ${tone}`} />{line}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </Field>
          <Field label={`Add to ${label.toLowerCase()}`} hint="One line each.">
            <textarea
              rows={3}
              value={edit[`${kind}_extra`].join("\n")}
              onChange={(e) => onChange({ ...edit, [`${kind}_extra`]: e.target.value.split("\n") })}
              placeholder={example}
              className="w-full rounded-sm border border-[#DDE2CC] bg-white px-3 py-2 text-sm outline-none focus:border-[#50583A]"
            />
          </Field>
        </div>
      ))}
      {hasTermsEdit(edit) && (
        <button
          type="button"
          onClick={() => onChange(emptyTerms())}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3C4330] hover:underline"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Back to the standard lists
        </button>
      )}
    </>
  );
}

function SectionTitle({ icon: Icon, children }) {
  return (
    <p className="flex items-center gap-2 border-b border-[#DDE2CC] pb-2 text-base font-extrabold">
      <Icon className="h-4 w-4 text-[#3C4330]" /> {children}
    </p>
  );
}

function Field({ label, hint, children }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#25291E]">{label}</p>
      {hint && <p className="mb-2 mt-0.5 text-xs text-[#5E6352]">{hint}</p>}
      {children}
    </div>
  );
}

/** Library texts as small cards: click one to put it in the box. */
function TextChoices({ options, onPick }) {
  if (!options?.length) return <p className="text-xs italic text-[#5E6352]">No texts in the library yet.</p>;
  return (
    <div className="space-y-1.5">
      {options.map((t, i) => (
        <button
          key={i}
          type="button"
          onClick={() => onPick(t)}
          title="Use this text"
          className="block w-full rounded-sm border border-dashed border-[#DDE2CC] px-2.5 py-1.5 text-left text-xs text-[#5E6352] hover:border-[#50583A] hover:text-[#25291E]"
        >
          <span className="font-semibold text-[#3C4330]">Use library text {i + 1}:</span>{" "}
          <span className="line-clamp-2">{t}</span>
        </button>
      ))}
    </div>
  );
}

/** Photo grid. Ticked photos show their order number. `single` allows one.
 *  `upload` (optional) adds an "Upload a photo" tile; the new photo is ticked straight away.
 *  `onDelete` (optional) puts a bin on the company's own photos ("Yours"). */
function PhotoPicker({ options, value, onChange, single = false, upload = null, onDelete = null }) {
  const [onlyOwn, setOnlyOwn] = useState(false);
  const toggle = (path) => {
    if (single) return onChange(value[0] === path ? [] : [path]);
    onChange(value.includes(path) ? value.filter((p) => p !== path) : [...value, path].slice(0, 8));
  };
  const own = (options || []).filter((p) => p.own);
  const shown = onlyOwn ? own : options || [];
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        {value.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="inline-flex items-center gap-1 text-xs font-semibold text-[#5E6352] hover:text-[#25291E]">
            <X className="h-3.5 w-3.5" /> Clear (automatic)
          </button>
        )}
        {own.length > 0 && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#5E6352]">
            <input type="checkbox" checked={onlyOwn} onChange={(e) => setOnlyOwn(e.target.checked)} className="accent-[#50583A]" />
            Show only your photos ({own.length})
          </label>
        )}
      </div>
      {upload && <PhotoUpload {...upload} onDone={(p) => { upload.onUploaded(p); toggle(p.path); }} />}
      {!shown.length ? (
        !upload && (
          <p className="flex items-center gap-2 text-xs italic text-[#5E6352]">
            <ImageIcon className="h-4 w-4" /> No photos in the library yet.
          </p>
        )
      ) : (
        <div className="mt-2 grid grid-cols-3 gap-2">
          {shown.map((p) => {
            const n = value.indexOf(p.path);
            return (
              <div key={p.path} className="group relative">
              <button
                type="button"
                onClick={() => toggle(p.path)}
                title={p.label || ""}
                className={`relative block aspect-[4/3] w-full overflow-hidden rounded-sm border-2 transition ${
                  n >= 0 ? "border-[#50583A]" : "border-transparent hover:border-[#DDE2CC]"
                }`}
              >
                <img src={p.url} alt={p.label || ""} loading="lazy" className="h-full w-full object-cover" />
                {p.own && (
                  <span className="absolute left-1 top-1 rounded-sm bg-[#E5EBCF] px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#3C4330]">Yours</span>
                )}
                {n >= 0 && (
                  <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#50583A] px-1 text-[11px] font-bold text-white">
                    {single ? <Check className="h-3 w-3" strokeWidth={3} /> : n + 1}
                  </span>
                )}
                {p.label && (
                  <span className="absolute bottom-0 left-0 right-0 truncate bg-black/55 px-1 py-0.5 text-[10px] text-white">{p.label}</span>
                )}
              </button>
              {p.own && onDelete && p.id && (
                <button
                  type="button"
                  onClick={() => onDelete(p)}
                  title="Delete this photo"
                  aria-label={`Delete ${p.label || "photo"}`}
                  className="absolute bottom-5 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-[#8A2E22] shadow hover:bg-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

const MAX_UPLOAD = 10 * 1024 * 1024;

/** "Upload a photo": pick a picture, add a short description, save it to the company's library. */
function PhotoUpload({ versionId, kind, dayNumber, portrait = false, onDone }) {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const choose = (f) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return toast.error("Use a JPG, PNG or WebP picture.");
    if (f.size > MAX_UPLOAD) return toast.error("Use a picture under 10 MB.");
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setDescription("");
  };
  const reset = () => { setFile(null); setPreview(""); setDescription(""); if (input.current) input.current.value = ""; };
  const save = async () => {
    setBusy(true);
    try {
      const form = new FormData();
      form.append("image", file);
      form.append("kind", kind);
      if (dayNumber != null) form.append("day_number", dayNumber);
      form.append("description", description.trim());
      const r = await api.post(`itinerary/content/${versionId}/photos/`, form);
      onDone(r.data.photo);
      toast.success("Photo added and ticked. Save to show it to the guest.");
      reset();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Couldn't upload this photo.");
    } finally {
      setBusy(false);
    }
  };

  if (file) {
    return (
      <div className="rounded-sm border border-[#DDE2CC] bg-[#F7F8F1] p-3">
        <img src={preview} alt="" className={`w-full rounded-sm object-cover ${portrait ? "max-h-72 object-contain bg-white" : "aspect-[4/3]"}`} />
        <label className="mt-3 block text-xs font-semibold text-[#3C4330]">Description</label>
        <input
          value={description}
          maxLength={200}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Elephants by the river"
          className="mt-1 w-full rounded-sm border border-[#DDE2CC] bg-white px-3 py-2 text-sm focus:border-[#50583A] focus:outline-none"
        />
        <div className="mt-3 flex items-center gap-3">
          <button type="button" disabled={busy} onClick={save}
            className="inline-flex items-center gap-1.5 rounded-sm bg-[#50583A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#3C4330] disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Save photo
          </button>
          <button type="button" disabled={busy} onClick={reset} className="text-sm font-semibold text-[#5E6352] hover:underline">Cancel</button>
        </div>
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files?.[0]); }}
        className={`flex w-full flex-col items-center gap-1 rounded-sm border border-dashed px-3 py-4 text-center transition ${
          dragging ? "border-[#50583A] bg-[#E5EBCF]" : "border-[#B9C29A] hover:bg-[#F7F8F1]"
        }`}
      >
        <Upload className="h-5 w-5 text-[#50583A]" />
        <span className="text-sm font-semibold text-[#25291E]">Upload a photo</span>
        <span className="text-[11px] text-[#5E6352]">
          Drop it here or click. JPG, PNG or WebP, at least 1200 px on the long side, up to 10 MB.
          Saved in your company's photos for its other quotes. Only use photos you own or may use.
        </span>
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => choose(e.target.files?.[0])} />
    </>
  );
}

// ---------------------------------------------------------------------------
// The guest page in a frame, scaled to fit, scrolled to the chosen section
// ---------------------------------------------------------------------------

function PreviewFrame({ src, anchor }) {
  const box = useRef(null);
  const frame = useRef(null);
  const [w, setW] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  // The page loads its data after the frame loads, so keep trying for a few seconds.
  useEffect(() => {
    if (!ready || !anchor) return;
    let tries = 0;
    const t = setInterval(() => {
      const el = frame.current?.contentDocument?.getElementById(anchor);
      if (el || ++tries > 40) {
        clearInterval(t);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 150);
    return () => clearInterval(t);
  }, [ready, anchor]);

  const scale = w ? w / PAGE_WIDTH : 0;
  return (
    <div ref={box} className="relative h-full w-full overflow-hidden rounded-sm border border-[#DDE2CC] bg-[#262827]">
      {scale > 0 && (
        <iframe
          ref={frame}
          src={src}
          title="Guest page preview"
          onLoad={() => setReady(true)}
          className="absolute left-0 top-0 origin-top-left border-0"
          style={{ width: PAGE_WIDTH, height: `${100 / scale}%`, transform: `scale(${scale})` }}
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

// ---------------------------------------------------------------------------
// Data helpers
// ---------------------------------------------------------------------------

const emptyEdit = () => ({ story: "", photos: [], lodge_text: "", lodge_photos: [] });
const emptyTerms = () => ({ included_hidden: [], included_extra: [], excluded_hidden: [], excluded_extra: [] });
const cleanLines = (a) => [...new Set((a || []).map((x) => x.trim()).filter(Boolean))];
const hasTermsEdit = (t) => !!t && Object.values(t).some((a) => cleanLines(a).length > 0);
const hasEdit = (e) => !!e && !!(e.story || e.photos?.length || e.lodge_text || e.lodge_photos?.length);

function TermsDocsEditor({ versionId, docs, picked, onChange, onAdded }) {
  const [adding, setAdding] = useState(false);
  const toggle = (id) => onChange(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  const kindLabel = { PDF: "PDF", TEXT: "Text", URL: "Link" };
  return (
    <>
      <SectionTitle icon={FileCheck2}>Terms &amp; conditions</SectionTitle>
      <p className="text-xs leading-relaxed text-[#5E6352]">
        Tick the documents this guest should get. Guests see them in "Price details" and on the PDF's terms page
        (text printed, PDFs and links as links). The full list is in the manager menu → Terms &amp; conditions.
      </p>
      {docs.length === 0 && <p className="rounded-sm bg-[#F4F6EC] px-3 py-3 text-sm text-[#5E6352]">Your company has no documents yet.</p>}
      <ul className="space-y-2">
        {docs.map((d) => (
          <li key={d.id}>
            <label className={`flex items-start gap-2.5 rounded-sm border border-[#DDE2CC] bg-white px-3 py-2.5 text-sm ${d.always_add ? "opacity-80" : "cursor-pointer"}`}>
              <input type="checkbox" disabled={d.always_add} checked={d.always_add || picked.includes(d.id)}
                onChange={() => toggle(d.id)} className="mt-0.5 accent-[#50583A]" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-[#25291E]">{d.title}</span>
                <span className="block text-xs text-[#5E6352]">
                  {kindLabel[d.kind]} · {d.category_label}{d.always_add ? " · On every quote" : ""}
                </span>
              </span>
              {d.link && <a href={d.link} target="_blank" rel="noopener noreferrer" className="text-[#50583A]" title="Open"><ExternalLink className="h-4 w-4" /></a>}
            </label>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setAdding(true)}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3C4330] hover:underline">
        <PlusCircle className="h-4 w-4" /> Add a new document
      </button>
      <p className="text-xs text-[#9AA08A]">A new document is saved to your company's list too, and ticked for this quote.</p>
      {adding && (
        <AddTermsDocument url={`itinerary/content/${versionId}/terms-documents/`} onClose={() => setAdding(false)}
          onSaved={(doc) => { setAdding(false); onAdded(doc); }} />
      )}
    </>
  );
}

function dayLabel(d) {
  const last = d.day_number + Math.max(1, d.nights || 1) - 1;
  return last > d.day_number && d.accommodation ? `Day ${d.day_number} – ${last}` : `Day ${d.day_number}`;
}

function toDraft(data) {
  return {
    tour_title: data.tour_title || "",
    cover: { intro: data.cover?.intro || "", photo: data.cover?.photo || "" },
    days: Object.fromEntries(data.days.map((d) => [d.day_number, { ...emptyEdit(), ...d.edit }])),
    terms: { ...emptyTerms(), ...(data.terms?.edit || {}) },
    terms_docs: (data.terms_documents || []).filter((d) => d.picked && !d.always_add).map((d) => d.id),
  };
}

function toPayload(draft) {
  return {
    tour_title: draft.tour_title,
    cover: draft.cover,
    days: Object.fromEntries(Object.entries(draft.days).filter(([, e]) => hasEdit(e))),
    terms: Object.fromEntries(Object.entries(draft.terms).map(([k, v]) => [k, cleanLines(v)])),
    terms_docs: draft.terms_docs,
  };
}
