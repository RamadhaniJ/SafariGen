// Terms & conditions: the company's T&C documents (PDF, text or a link to its website).
// "Always add to quotes" = on every quote; others can be ticked per quote in Preview & Edit, and documents
// added there show up here too. Guests see them in Price details and on the PDF. Backend: Itinerary/terms_documents.py.
import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { ExternalLink, FileCheck2, FileText, HelpCircle, Lightbulb, Link2, Loader2, PlusCircle, Search, Trash2, Type, X } from "lucide-react";
import api from "../../Apis/api";
import AddTermsDocument, { CATEGORIES } from "./AddTermsDocument";

const KIND_ICON = { PDF: FileText, TEXT: Type, URL: Link2 };
const field = "rounded-lg border border-[#C9CFB6] bg-white px-3 py-2 text-sm text-[#25291E] placeholder:text-[#9A9F8C] outline-none focus:border-[#50583A]";

function TextViewer({ doc, onClose }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-[8vh]" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#DDE2CC] px-6 py-4">
          <h2 className="text-lg font-bold text-[#25291E]">{doc.title}</h2>
          <button onClick={onClose} className="rounded p-1 text-[#5E6352] hover:bg-[#F4F6EC]"><X className="h-5 w-5" /></button>
        </div>
        <div className="max-h-[65vh] overflow-y-auto whitespace-pre-line px-6 py-5 text-sm leading-relaxed text-[#3A3F31]">{doc.text}</div>
      </div>
    </div>
  );
}

export default function TermsDocumentsPage() {
  const [companies, setCompanies] = useState([]);
  const [company, setCompany] = useState(null);
  const [docs, setDocs] = useState(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState(null);

  useEffect(() => {
    api.get("itinerary/content-library/").then((r) => {
      setCompanies(r.data || []);
      setCompany(r.data?.[0]?.id || null);
    }).catch(() => setCompanies([]));
  }, []);

  const load = useCallback(() => {
    if (!company) return;
    api.get(`itinerary/terms-documents/${company}/`, { params: { q, category: cat } })
      .then((r) => setDocs(r.data.documents)).catch(() => { setDocs([]); toast.error("Couldn't load the documents."); });
  }, [company, q, cat]);
  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const toggleAlways = async (doc) => {
    setDocs((list) => list.map((d) => (d.id === doc.id ? { ...d, always_add: !d.always_add } : d)));
    try {
      await api.patch(`itinerary/terms-documents/${company}/${doc.id}/`, { always_add: !doc.always_add });
    } catch {
      toast.error("Couldn't change it.");
      load();
    }
  };
  const remove = async (doc) => {
    if (!window.confirm(`Delete "${doc.title}"? Quotes stop showing it. This can't be undone.`)) return;
    try {
      await api.delete(`itinerary/terms-documents/${company}/${doc.id}/`);
      setDocs((list) => list.filter((d) => d.id !== doc.id));
      toast.success("Deleted.");
    } catch {
      toast.error("Couldn't delete it.");
    }
  };
  const open = (doc) => (doc.kind === "TEXT" ? setViewing(doc) : window.open(doc.link, "_blank", "noopener"));

  return (
    <div className="min-h-screen bg-[#F7F8F2] px-6 py-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-3 text-2xl font-bold text-[#25291E]"><FileCheck2 className="h-7 w-7 text-[#50583A]" /> Terms &amp; conditions</h1>
          {companies.length > 1 && (
            <select value={company || ""} onChange={(e) => setCompany(e.target.value)} className={field}>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </div>
        <div className="rounded-xl border border-[#DDE2CC] bg-white p-6">
          <h2 className="text-sm font-bold italic text-[#3A3F31]">Manage your terms &amp; conditions</h2>
          <p className="mt-3 flex gap-3 border-y border-[#DDE2CC] py-4 text-sm italic text-[#5E6352]">
            <Lightbulb className="h-5 w-5 shrink-0 text-[#50583A]" />
            Upload and manage your terms &amp; conditions here, as a PDF, plain text or a link to your website. You can add more than one.
            Documents added to a single quote (in Preview &amp; Edit) show up here too. Your payment and cancellation terms in Quote terms stay as they are.
          </p>

          <div className="mt-5 grid gap-3 rounded-lg border border-[#DDE2CC] p-4 sm:grid-cols-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A9F8C]" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className={`${field} w-full pl-9`} />
            </div>
            <select value={cat} onChange={(e) => setCat(e.target.value)} className={field}>
              <option value="">All categories</option>
              {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>

          <div className="mt-5 overflow-x-auto rounded-lg border border-[#DDE2CC]">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="bg-[#F7F8F2] text-left text-[#25291E]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Document</th>
                  <th className="px-3 py-3 font-semibold">Category</th>
                  <th className="px-3 py-3 font-semibold">Added</th>
                  <th className="px-3 py-3 font-semibold">
                    <span className="inline-flex items-center gap-1">Always add to quotes
                      <span title="On: every quote shows this document. Off: add it to some quotes only, in Preview & Edit."><HelpCircle className="h-4 w-4 text-[#9A9F8C]" /></span>
                    </span>
                  </th>
                  <th className="w-24" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE2CC]">
                {!docs && <tr><td colSpan={5} className="py-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-[#50583A]" /></td></tr>}
                {docs && docs.length === 0 && (
                  <tr><td colSpan={5} className="bg-[#F7F8F2] py-4 text-center italic text-[#3A3F31]">
                    {q || cat ? "No document matches." : "No document yet, add one first."}
                  </td></tr>
                )}
                {docs && docs.map((d) => {
                  const Icon = KIND_ICON[d.kind];
                  return (
                    <tr key={d.id} className="hover:bg-[#F7F8F2]">
                      <td className="px-4 py-3">
                        <button onClick={() => open(d)} className="flex items-start gap-2 text-left">
                          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#50583A]" />
                          <span>
                            <span className="font-semibold text-[#25291E] hover:underline">{d.title}</span>
                            <span className="block max-w-xs truncate text-xs text-[#5E6352]">
                              {d.kind === "PDF" ? "PDF" : d.kind === "URL" ? d.url : `${d.text.slice(0, 80)}${d.text.length > 80 ? "…" : ""}`}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="px-3 py-3 text-[#3A3F31]">{d.category_label}</td>
                      <td className="px-3 py-3 text-[#5E6352]">
                        {new Date(d.created_at).toLocaleDateString()}
                        {d.created_by && <span className="block text-xs">{d.created_by}</span>}
                      </td>
                      <td className="px-3 py-3">
                        <button role="switch" aria-checked={d.always_add} onClick={() => toggleAlways(d)}
                          className={`relative h-6 w-11 rounded-full transition ${d.always_add ? "bg-[#50583A]" : "bg-[#C9CFB6]"}`}>
                          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${d.always_add ? "left-[22px]" : "left-0.5"}`} />
                        </button>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button onClick={() => open(d)} title="Open" className="rounded p-1.5 text-[#5E6352] hover:bg-[#F4F6EC]"><ExternalLink className="h-4 w-4" /></button>
                        <button onClick={() => remove(d)} title="Delete" className="rounded p-1.5 text-[#9B2C2C] hover:bg-[#FDF2F2]"><Trash2 className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button onClick={() => setAdding(true)} disabled={!company}
            className="mt-3 flex w-full items-center gap-2 rounded-lg border border-dashed border-[#50583A] px-4 py-3 text-sm font-bold text-[#50583A] hover:bg-[#F4F6EC]">
            <PlusCircle className="h-5 w-5" /> Add new document
          </button>
        </div>
      </div>
      {adding && (
        <AddTermsDocument url={`itinerary/terms-documents/${company}/`} onClose={() => setAdding(false)}
          onSaved={() => { setAdding(false); load(); }} />
      )}
      {viewing && <TextViewer doc={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
