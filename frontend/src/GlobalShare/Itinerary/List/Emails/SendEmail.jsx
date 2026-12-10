// "Send quote to client" / "Follow up": email the quote to the guest.
// Staff pick a design (new quote, updated quote, follow-up) and edit the subject and a plain-text
// message; the server wraps it in the company's email design (logo, brand colour, cover photo, trip
// card with a "View your safari" button to the guest link, signature). The preview on the right is
// that real email (backend Communication/quote_email.py).
import { useEffect, useRef, useState } from "react";
import { X, Loader2, Send, Check, Mail, Sparkles, RefreshCw, BellRing } from "lucide-react";
import { toast } from "react-toastify";
import api from "../../../../Apis/api";

const ICONS = { new_quote: Sparkles, updated_quote: RefreshCw, follow_up: BellRing };

export default function SendEmailToClientGlobalPopUp({
  client_id, version_id, client_name, tour_title, version_number, initialDesign,
  onClose, onSuccess,
}) {
  const [draft, setDraft] = useState(null);         // from the server: to, from_name, designs
  const [design, setDesign] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [edited, setEdited] = useState(false);       // staff changed the texts of this design
  const [preview, setPreview] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const [sending, setSending] = useState(false);
  const base = `communications/quote-email/${client_id}/${version_id}/`;

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !sending) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, sending]);

  useEffect(() => {
    api.get(base)
      .then(({ data }) => {
        setDraft(data);
        const first = data.designs.find((d) => d.key === (initialDesign || data.default)) || data.designs[0];
        setDesign(first.key);
        setSubject(first.subject);
        setMessage(first.message);
      })
      .catch((e) => { toast.error(e.response?.data?.detail || "Couldn't load the email."); onClose(); });
  }, [base]);

  // Live preview of the real email, a moment after typing stops
  const timer = useRef(null);
  useEffect(() => {
    if (!design) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setPreviewing(true);
      try {
        const { data } = await api.post(`${base}preview/`, { design, message });
        setPreview(data.html);
      } catch {
        /* keep the last preview */
      } finally {
        setPreviewing(false);
      }
    }, 350);
    return () => clearTimeout(timer.current);
  }, [design, message, base]);

  const pickDesign = (key) => {
    if (key === design) return;
    if (edited && !window.confirm("Switch design? Your changes to the subject and message will be replaced.")) return;
    const d = draft.designs.find((x) => x.key === key);
    setDesign(key);
    setSubject(d.subject);
    setMessage(d.message);
    setEdited(false);
  };

  const send = async (e) => {
    e.preventDefault();
    if (!draft?.to) return toast.error("This client has no email address. Add one in Clients first.");
    setSending(true);
    try {
      await api.post(`communications/send-email/quote/${client_id}/${version_id}/`, { design, subject, message });
      onSuccess();
    } catch (err) {
      const d = err.response?.data || {};
      toast.error(d.detail || d.subject || d.message || d.design || "The email couldn't be sent.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#25291E]/75 backdrop-blur-sm" onClick={() => !sending && onClose()} />
      <form
        onSubmit={send}
        className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#DDE2CC] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start gap-4 border-b border-[#DDE2CC] bg-[#F4F6EC]/60 px-6 py-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold text-[#25291E]">Email the quote</h3>
            <p className="mt-0.5 truncate text-sm text-[#5E6352]">
              {tour_title && <>{tour_title} <span className="mx-1 text-[#C9CDBA]">·</span></>}
              <span className="font-semibold text-[#25291E]">Version {version_number}</span>
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={sending} aria-label="Close"
            className="rounded-lg p-2 text-[#5E6352] hover:bg-[#F4F6EC] hover:text-[#25291E]">
            <X className="h-4 w-4" />
          </button>
        </div>

        {!draft ? (
          <div className="flex h-80 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[#50583A]" /></div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:overflow-hidden">
            {/* Left: what to send */}
            <div className="space-y-5 overflow-y-auto p-6">
              <div className="rounded-lg border border-[#DDE2CC] bg-[#F4F6EC]/50 px-3 py-2.5 text-xs leading-5 text-[#5E6352]">
                <p><span className="font-semibold text-[#25291E]">To:</span> {client_name} {draft.to ? `<${draft.to}>` : <span className="font-semibold text-red-700">no email address</span>}</p>
                <p><span className="font-semibold text-[#25291E]">From:</span> {draft.from_name} · replies go to {draft.reply_to}</p>
              </div>

              <div>
                <Label>Design</Label>
                <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                  {draft.designs.map((d) => {
                    const Icon = ICONS[d.key] || Mail;
                    const on = d.key === design;
                    return (
                      <button key={d.key} type="button" onClick={() => pickDesign(d.key)}
                        className={`relative rounded-lg border px-3 py-2.5 text-left transition-colors ${on
                          ? "border-[#50583A] bg-[#E5EBCF]" : "border-[#DDE2CC] bg-white hover:bg-[#F4F6EC]"}`}>
                        <span className="flex items-center gap-2 text-sm font-bold text-[#25291E]">
                          <Icon className="h-4 w-4 text-[#50583A]" /> {d.name}
                          {on && <Check className="ml-auto h-4 w-4 text-[#50583A]" />}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-4 text-[#5E6352]">{d.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <Label>Subject</Label>
                <input type="text" value={subject} maxLength={200} required
                  onChange={(e) => { setSubject(e.target.value); setEdited(true); }}
                  className="w-full rounded-lg border border-[#DDE2CC] px-3 py-2.5 text-sm text-[#25291E] focus:border-[#50583A] focus:outline-none focus:ring-2 focus:ring-[#50583A]/20" />
              </div>

              <div>
                <Label>Message</Label>
                <textarea value={message} rows={11} maxLength={5000} required
                  onChange={(e) => { setMessage(e.target.value); setEdited(true); }}
                  className="w-full rounded-lg border border-[#DDE2CC] px-3 py-2.5 text-sm leading-6 text-[#25291E] focus:border-[#50583A] focus:outline-none focus:ring-2 focus:ring-[#50583A]/20" />
                <p className="mt-1 text-[11px] text-[#5E6352]">
                  Leave an empty line between paragraphs. The trip details, the "View your safari" button and your
                  signature are added by the design.
                </p>
              </div>
            </div>

            {/* Right: the real email */}
            <div className="flex min-h-[28rem] flex-col border-t border-[#DDE2CC] bg-[#EEF0E7] lg:border-l lg:border-t-0">
              <div className="flex items-center justify-between px-4 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#5E6352]">
                <span>What the guest receives</span>
                {previewing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              </div>
              <div className="mx-4 mb-4 flex-1 overflow-hidden rounded-lg border border-[#DDE2CC] bg-white">
                <div className="border-b border-[#E4E6DC] px-4 py-2 text-xs text-[#5E6352]">
                  <span className="font-semibold text-[#25291E]">{subject || "(no subject)"}</span>
                </div>
                <iframe title="Email preview" srcDoc={preview} sandbox="" className="h-full min-h-[24rem] w-full" />
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#DDE2CC] bg-[#F4F6EC]/60 px-6 py-3">
          <button type="button" onClick={onClose} disabled={sending}
            className="rounded-lg border border-[#DDE2CC] bg-white px-4 py-2 text-sm font-semibold text-[#25291E] hover:bg-[#F4F6EC] disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={sending || !draft || !draft.to}
            className="inline-flex items-center gap-2 rounded-lg bg-[#50583A] px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#434A30] disabled:cursor-not-allowed disabled:bg-[#E7EBDA] disabled:text-[#9A9F8C]">
            {sending ? <><Loader2 className="h-4 w-4 animate-spin" /> Sending…</> : <><Send className="h-4 w-4" /> Send email</>}
          </button>
        </div>
      </form>
    </div>
  );
}

function Label({ children }) {
  return <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#25291E]">{children}</p>;
}
