// "Add new document" window for terms & conditions: choose PDF, text or a link, then fill it in.
// Used on the Terms & conditions page (saves to the company) and in Preview & Edit (saves to the company
// and ticks it for that quote). Backend: Itinerary/terms_documents.py.
import { useRef, useState } from "react";
import { toast } from "react-toastify";
import { ArrowLeft, FileText, Link2, Loader2, Type, UploadCloud, X } from "lucide-react";
import api from "../../Apis/api";

export const CATEGORIES = [
  ["BOOKING", "Booking conditions"],
  ["CANCELLATION", "Cancellation & refunds"],
  ["PAYMENT", "Payment"],
  ["TRAVEL", "Travel, health & visas"],
  ["INSURANCE", "Insurance"],
  ["PARK", "Park & activity rules"],
  ["OTHER", "Other"],
];

const KINDS = [
  { key: "PDF", Icon: UploadCloud, title: "PDF", text: "If you have a PDF document of your terms & conditions, choose this option." },
  { key: "TEXT", Icon: Type, title: "Text", text: "If you have them as text (a Word document, for example), choose this option. You can paste or write the text in the next step." },
  { key: "URL", Icon: Link2, title: "Link to your website", text: "If your terms & conditions are on your website, choose this option and paste the web address." },
];

const field = "w-full rounded-lg border border-[#C9CFB6] bg-white px-3 py-2.5 text-sm text-[#25291E] placeholder:text-[#9A9F8C] outline-none focus:border-[#50583A]";

export default function AddTermsDocument({ url, onClose, onSaved, showAlways = true }) {
  const [kind, setKind] = useState(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("BOOKING");
  const [text, setText] = useState("");
  const [link, setLink] = useState("");
  const [file, setFile] = useState(null);
  const [always, setAlways] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const save = async () => {
    const fd = new FormData();
    fd.append("kind", kind);
    fd.append("title", title);
    fd.append("category", category);
    fd.append("always_add", always ? "true" : "false");
    if (kind === "TEXT") fd.append("text", text);
    if (kind === "URL") fd.append("url", link);
    if (kind === "PDF" && file) fd.append("file", file);
    setSaving(true);
    try {
      const r = await api.post(url, fd);
      toast.success("Document added.");
      onSaved(r.data);
    } catch (e) {
      const d = e?.response?.data;
      toast.error(d?.errors?.join(" ") || d?.detail || "Couldn't add the document.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-[8vh]" onClick={onClose}>
      <div className="w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <h2 className="text-xl font-bold text-[#25291E]">Add new document<span className="text-[#50583A]">.</span></h2>
          <button onClick={onClose} className="rounded p-1 text-[#5E6352] hover:bg-[#F4F6EC]"><X className="h-6 w-6" /></button>
        </div>

        {!kind ? (
          <div className="space-y-3 px-6 pb-6 pt-3">
            {KINDS.map(({ key, Icon, title: t, text: d }) => (
              <button key={key} onClick={() => setKind(key)}
                className="flex w-full gap-4 rounded-lg border border-[#DDE2CC] p-4 text-left hover:border-[#50583A] hover:bg-[#F7F8F2]">
                <Icon className="mt-0.5 h-6 w-6 shrink-0 text-[#50583A]" />
                <span>
                  <span className="block font-bold text-[#25291E]">{t}</span>
                  <span className="mt-1 block text-sm text-[#5E6352]">{d}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-4 px-6 pb-6 pt-2">
            <button onClick={() => setKind(null)} className="inline-flex items-center gap-1 text-sm font-semibold text-[#50583A] hover:underline">
              <ArrowLeft className="h-4 w-4" /> {KINDS.find((k) => k.key === kind).title}
            </button>
            <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
              <label className="block text-sm font-semibold text-[#25291E]">Name
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Booking conditions 2027" className={`${field} mt-1 font-normal`} />
              </label>
              <label className="block text-sm font-semibold text-[#25291E]">Category
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${field} mt-1 font-normal`}>
                  {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
            </div>

            {kind === "PDF" && (
              <div>
                <button onClick={() => fileRef.current?.click()}
                  className="flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed border-[#C9CFB6] px-4 py-6 text-sm text-[#5E6352] hover:border-[#50583A]">
                  {file ? <><FileText className="h-7 w-7 text-[#50583A]" /><span className="font-semibold text-[#25291E]">{file.name}</span><span className="text-xs">Click to choose another</span></>
                    : <><UploadCloud className="h-7 w-7 text-[#50583A]" /><span className="font-semibold text-[#25291E]">Choose the PDF</span><span className="text-xs">Up to 10 MB</span></>}
                </button>
                <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
              </div>
            )}
            {kind === "TEXT" && (
              <label className="block text-sm font-semibold text-[#25291E]">Text
                <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} maxLength={30000}
                  placeholder="Paste or write your terms & conditions…" className={`${field} mt-1 font-normal leading-relaxed`} />
              </label>
            )}
            {kind === "URL" && (
              <label className="block text-sm font-semibold text-[#25291E]">Web address
                <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://yourcompany.com/terms" className={`${field} mt-1 font-normal`} />
              </label>
            )}

            {showAlways && (
              <label className="flex items-start gap-2.5 rounded-lg bg-[#F4F6EC] p-3 text-sm text-[#3A3F31]">
                <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#50583A]" />
                <span><b className="text-[#25291E]">Always add to quotes</b><br />Every quote shows it. Leave it off to add it to some quotes only (in Preview &amp; Edit).</span>
              </label>
            )}
            <div className="flex gap-2">
              <button onClick={save} disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#50583A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#434A30] disabled:opacity-60">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save document
              </button>
              <button onClick={onClose} className="rounded-full px-4 py-2 text-sm font-semibold text-[#5E6352] hover:bg-[#F4F6EC]">Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
