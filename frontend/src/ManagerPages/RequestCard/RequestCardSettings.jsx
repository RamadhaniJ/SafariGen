// Manager menu → Website card.
// Turn the company's "Request a safari" card on or off, see it, and copy the code to paste
// on the company's website. The card itself is RequestCard/RequestCardPage.jsx.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Check, Copy, ExternalLink, Inbox, Loader2, Power } from "lucide-react";
import api from "../../Apis/api";
import GlobalLoader from "../../Component/Loader";

const origin = () => window.location.origin;

function embedCode(companyId) {
  const src = `${origin()}/request/${companyId}`;
  const id = `safarigen-card-${companyId.slice(0, 8)}`;
  return `<iframe id="${id}" src="${src}" title="Plan your safari" loading="lazy" style="width:100%;max-width:640px;height:760px;border:0;display:block;margin:0 auto;"></iframe>
<script>
window.addEventListener("message", function (e) {
  if (e.origin !== "${origin()}" || !e.data || e.data.type !== "safarigen-card-height") return;
  var f = document.getElementById("${id}");
  if (f) f.style.height = e.data.height + "px";
});
</script>`;
}

function CopyBox({ label, value, rows = 1 }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it by hand.");
    }
  };
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-semibold text-[#5E6352]">{label}</span>
        <button onClick={copy} type="button"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#50583A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#434A30]">
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {rows > 1 ? (
        <textarea readOnly rows={rows} value={value} onFocus={(e) => e.target.select()}
          className="w-full rounded-xl border border-[#DDE2CC] bg-[#F4F6EC] p-3 font-mono text-[11px] leading-relaxed text-[#25291E]" />
      ) : (
        <input readOnly value={value} onFocus={(e) => e.target.select()}
          className="w-full rounded-xl border border-[#DDE2CC] bg-[#F4F6EC] px-3 py-2.5 font-mono text-xs text-[#25291E]" />
      )}
    </div>
  );
}

export default function RequestCardSettings() {
  const [companies, setCompanies] = useState([]);
  const [companyId, setCompanyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [frameKey, setFrameKey] = useState(0);

  useEffect(() => {
    document.title = "Website card | SafariGen";
    api.get("account/users/list/company")
      .then((r) => {
        setCompanies(r.data || []);
        if (r.data?.length) setCompanyId(r.data[0].id);
      })
      .catch(() => toast.error("Couldn't load your companies. Please refresh the page."))
      .finally(() => setLoading(false));
  }, []);

  const company = companies.find((c) => c.id === companyId);

  const toggle = async () => {
    if (!company) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("request_card_enabled", company.request_card_enabled ? "false" : "true");
      const res = await api.patch(`account/users/update/company/${company.id}/`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setCompanies((list) => list.map((c) => (c.id === company.id ? { ...c, ...res.data } : c)));
      setFrameKey((k) => k + 1);
      toast.success(res.data.request_card_enabled ? "The card is on. Guests can send requests." : "The card is off.");
    } catch {
      toast.error("Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <GlobalLoader />;
  if (!companies.length) {
    return (
      <div className="mx-auto max-w-xl p-8 text-center">
        <p className="text-lg font-semibold text-[#25291E]">Add a company first</p>
        <Link to="/dashboard/manager/companies" className="mt-5 inline-block rounded-lg bg-[#25291E] px-4 py-2 text-sm font-semibold text-white">
          Go to companies
        </Link>
      </div>
    );
  }

  const on = !!company?.request_card_enabled;
  const link = company ? `${origin()}/request/${company.id}` : "";

  return (
    <div className="min-h-screen bg-[#F4F6EC] px-5 pb-10 pt-20 sm:px-6 md:pt-6 lg:p-10 text-[#25291E]">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight">Website request card</h1>
            <p className="mt-1 text-sm text-[#5E6352] max-w-2xl">
              Put a "Plan your safari" card on your own website. Guests fill it in, and their request arrives here
              as a new client with a tour request, plus an email to you. It uses your company's logo and brand colour.
            </p>
          </div>
          {companies.length > 1 && (
            <label className="text-sm">
              <span className="block text-xs text-[#5E6352] mb-1">Company</span>
              <select value={companyId || ""} onChange={(e) => setCompanyId(e.target.value)}
                className="rounded-lg border border-[#DDE2CC] bg-white px-3 py-2">
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.05fr] gap-6 items-start">
          <div className="space-y-5">
            {/* On / off */}
            <section className="rounded-2xl bg-white border border-[#DDE2CC]/80 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${on ? "bg-[#1E5A3B]" : "bg-[#9A9F8C]"}`} aria-hidden />
                    <h2 className="font-semibold">{on ? "The card is on" : "The card is off"}</h2>
                  </div>
                  <p className="mt-1 text-sm text-[#5E6352]">
                    {on ? "Guests can send requests from your website." : "Turn it on before you put it on your website. While it's off, the card shows \"not available\"."}
                  </p>
                </div>
                <button onClick={toggle} disabled={saving} role="switch" aria-checked={on}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold ${on ? "border border-[#DDE2CC] bg-white text-[#25291E] hover:bg-[#F1F4E4]" : "bg-[#50583A] text-white hover:bg-[#434A30]"}`}>
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />}
                  {on ? "Turn off" : "Turn on"}
                </button>
              </div>
            </section>

            {/* Code */}
            <section className="rounded-2xl bg-white border border-[#DDE2CC]/80 p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-semibold">Put it on your website</h2>
                <ol className="mt-2 space-y-1.5 text-sm text-[#3A3F31] list-decimal pl-5">
                  <li>Copy the code below.</li>
                  <li>
                    <strong>WordPress with Elementor:</strong> edit the page, drag an <em>HTML</em> widget where the card
                    should go, and paste. <strong>Other WordPress:</strong> add a <em>Custom HTML</em> block.
                    Other website builders have a similar "Embed" or "HTML" block.
                  </li>
                  <li>Publish the page, then send yourself a test request.</li>
                </ol>
              </div>
              {company && <CopyBox label="Code for your website" value={embedCode(company.id)} rows={9} />}
              {company && <CopyBox label="Or share this link (Instagram bio, WhatsApp, email)" value={link} />}
            </section>

            <Link to="/dashboard/manager/website-requests"
              className="flex items-center justify-between rounded-2xl bg-white border border-[#DDE2CC]/80 p-5 hover:border-[#50583A]/40">
              <span className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#E5EBCF] text-[#3C4330] flex items-center justify-center"><Inbox className="w-5 h-5" /></span>
                <span>
                  <span className="block font-semibold">Website requests</span>
                  <span className="block text-sm text-[#5E6352]">See and follow up the requests guests sent.</span>
                </span>
              </span>
              <ExternalLink className="w-4 h-4 text-[#5E6352]" />
            </Link>
          </div>

          {/* Preview */}
          <section className="rounded-2xl border border-dashed border-[#C7CEB0] bg-[repeating-linear-gradient(45deg,#F4F6EC,#F4F6EC_12px,#EEF1E2_12px,#EEF1E2_24px)] p-3 sm:p-5">
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#5E6352]">Preview, as on your website</span>
              <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-[#3C4330] hover:underline">
                Open <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            {company && (
              <iframe key={`${company.id}-${frameKey}`} title="Website card preview" src={`/request/${company.id}`}
                className="w-full rounded-xl" style={{ height: 760, border: 0 }} />
            )}
            {!on && (
              <p className="mt-3 text-center text-xs text-[#5E6352]">Turn the card on to see it here.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
