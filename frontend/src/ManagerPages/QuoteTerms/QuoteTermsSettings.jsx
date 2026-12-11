// Manager menu → Quote terms.
// The company's own "included / not included" lists and payment terms, shown to guests in
// Price details (guest web page) and in the guest PDF. Empty texts use SafariGen's defaults.
// Lines each quote proves (nights and lodges, park fees, vehicles, meals, activities) and the
// quote's optional extras are added automatically (backend Itinerary/quote_terms.py).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { CheckCircle2, Loader2, Save, Wallet, Wand2 } from "lucide-react";
import api from "../../Apis/api";
import { approxText } from "../../SafariPreview/currency";
import GlobalLoader from "../../Component/Loader";

const FIELDS = ["quote_included", "quote_excluded", "deposit_percent", "balance_due_days", "payment_methods", "cancellation_terms",
  "guest_currency", "guest_currency_rate"];
// Second currency guests see next to US dollars (approximate). Quotes stay in US dollars.
const CURRENCIES = [["", "US dollars only"], ["EUR", "Euro (EUR)"], ["GBP", "British pound (GBP)"], ["CHF", "Swiss franc (CHF)"],
  ["AUD", "Australian dollar (AUD)"], ["CAD", "Canadian dollar (CAD)"], ["ZAR", "South African rand (ZAR)"],
  ["KES", "Kenyan shilling (KES)"], ["TZS", "Tanzanian shilling (TZS)"]];
const TABS = [
  { id: "lists", label: "Included & not included", Icon: CheckCircle2 },
  { id: "payment", label: "Payment terms", Icon: Wallet },
];

const formOf = (c) => Object.fromEntries(FIELDS.map((f) => [f, c?.[f] ?? ""]));

function Area({ label, hint, value, onChange, placeholder, rows = 7 }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold">{label}</span>
      {hint && <span className="mt-0.5 block text-xs text-[#5E6352]">{hint}</span>}
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        className="mt-2 w-full rounded-lg border border-[#DDE2CC] bg-white px-3 py-2.5 text-sm leading-relaxed placeholder:text-[#9A9F8C] focus:border-[#50583A] focus:outline-none"
      />
    </label>
  );
}

function NumberField({ label, hint, value, onChange, max, suffix }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold">{label}</span>
      {hint && <span className="mt-0.5 block text-xs text-[#5E6352]">{hint}</span>}
      <div className="mt-2 flex items-center gap-2">
        <input
          type="number" min={0} max={max} value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-28 rounded-lg border border-[#DDE2CC] bg-white px-3 py-2.5 text-sm focus:border-[#50583A] focus:outline-none"
        />
        <span className="text-sm text-[#5E6352]">{suffix}</span>
      </div>
    </label>
  );
}

export default function QuoteTermsSettings() {
  const [companies, setCompanies] = useState([]);
  const [companyId, setCompanyId] = useState(null);
  const [form, setForm] = useState(formOf(null));
  const [tab, setTab] = useState("lists");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = "Quote terms | SafariGen";
    api.get("account/users/list/company")
      .then((r) => {
        setCompanies(r.data || []);
        if (r.data?.length) setCompanyId(r.data[0].id);
      })
      .catch(() => toast.error("Couldn't load your companies. Please refresh the page."))
      .finally(() => setLoading(false));
  }, []);

  const company = companies.find((c) => c.id === companyId);
  useEffect(() => setForm(formOf(company)), [company]);

  const defaults = company?.quote_terms_defaults || {};
  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }));
  const changed = company && FIELDS.some((f) => String(form[f] ?? "") !== String(company[f] ?? ""));

  const save = async () => {
    if (!company) return;
    const deposit = Number(form.deposit_percent);
    if (!(deposit >= 0 && deposit <= 100)) return toast.error("The deposit must be between 0 and 100%.");
    if (!(Number(form.balance_due_days) >= 0)) return toast.error("Days before arrival must be 0 or more.");
    if (form.guest_currency && !(Number(form.guest_currency_rate) > 0))
      return toast.error(`Type how much ${form.guest_currency} one US dollar buys.`);
    setSaving(true);
    try {
      const fd = new FormData();
      FIELDS.forEach((f) => fd.append(f, f === "guest_currency_rate" && !form.guest_currency ? "" : form[f] ?? ""));
      const res = await api.patch(`account/users/update/company/${company.id}/`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setCompanies((list) => list.map((c) => (c.id === company.id ? { ...c, ...res.data } : c)));
      toast.success("Saved. Guests see the new terms on your quotes and PDFs.");
    } catch (err) {
      const data = err.response?.data;
      const first = data && typeof data === "object" ? Object.values(data).flat()[0] : null;
      toast.error(first ? String(first) : "Couldn't save. Please try again.");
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

  return (
    <div className="min-h-screen bg-[#F4F6EC] px-5 pb-10 pt-20 sm:px-6 md:pt-6 lg:p-10 text-[#25291E]">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight">Quote terms</h1>
            <p className="mt-1 text-sm text-[#5E6352] max-w-2xl">
              What your quotes include and how guests pay. Guests see this in "Price details" on the quote page and in the PDF.
              Leave a box empty to use the standard text shown in grey.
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

        <div role="tablist" className="flex gap-1 border-b border-[#DDE2CC]">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                tab === id ? "border-[#50583A] text-[#25291E]" : "border-transparent text-[#5E6352] hover:text-[#25291E]"}`}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        <section className="rounded-2xl bg-white border border-[#DDE2CC]/80 p-5 sm:p-6 space-y-6">
          {tab === "lists" ? (
            <>
              <div className="flex gap-3 rounded-xl bg-[#F1F4E4] p-4 text-sm text-[#3A3F31]">
                <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-[#50583A]" />
                <p>
                  Each quote adds its own lines first, worked out from the itinerary: nights and lodges, park entrance fees for
                  the parks visited, concession and rescue fees, vehicles and days, meals and included activities.
                  Optional activities and meals appear under "Optional extras" with their day and price.
                </p>
              </div>
              <Area label="Always included" hint="One item per line. Added after the quote's own lines."
                value={form.quote_included} onChange={set("quote_included")} placeholder={defaults.included} />
              <Area label="Not included" hint="One item per line."
                value={form.quote_excluded} onChange={set("quote_excluded")} placeholder={defaults.excluded} />
            </>
          ) : (
            <>
              <div className="grid gap-6 sm:grid-cols-2">
                <NumberField label="Deposit" hint="Part of the total paid to confirm. 0 = pay in full when confirming."
                  value={form.deposit_percent} onChange={set("deposit_percent")} max={100} suffix="% of the total" />
                <NumberField label="Balance due" hint="When the rest must be paid."
                  value={form.balance_due_days} onChange={set("balance_due_days")} suffix="days before arrival" />
              </div>
              <p className="text-xs text-[#5E6352]">
                Each quote shows the amounts and the date, e.g. "A deposit of {form.deposit_percent || 0}% ($1,500) is due when you confirm.
                The balance is due by …". If the tour starts sooner than that, guests are asked to pay in full.
              </p>
              <div className="grid gap-6 sm:grid-cols-2">
                <label className="block">
                  <span className="block text-sm font-semibold">Guests' currency</span>
                  <span className="mt-0.5 block text-xs text-[#5E6352]">Also show prices in this currency, as an approximate amount.</span>
                  <select value={form.guest_currency || ""} onChange={(e) => set("guest_currency")(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-[#DDE2CC] bg-white px-3 py-2.5 text-sm focus:border-[#50583A] focus:outline-none">
                    {CURRENCIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                  </select>
                </label>
                {form.guest_currency && (
                  <label className="block">
                    <span className="block text-sm font-semibold">Exchange rate</span>
                    <span className="mt-0.5 block text-xs text-[#5E6352]">Update it when the rate moves.</span>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-sm text-[#5E6352]">1 USD =</span>
                      <input type="number" min={0} step="0.0001" value={form.guest_currency_rate ?? ""}
                        onChange={(e) => set("guest_currency_rate")(e.target.value)}
                        className="w-32 rounded-lg border border-[#DDE2CC] bg-white px-3 py-2.5 text-sm focus:border-[#50583A] focus:outline-none" />
                      <span className="text-sm text-[#5E6352]">{form.guest_currency}</span>
                    </div>
                  </label>
                )}
              </div>
              {form.guest_currency && Number(form.guest_currency_rate) > 0 && (
                <p className="text-xs text-[#5E6352]">
                  Guests see e.g. "$5,000 (≈ {approxText(5000, { code: form.guest_currency, rate: Number(form.guest_currency_rate) })})".
                  Quotes, deposits and payments stay in US dollars.
                </p>
              )}
              <Area label="Payment methods" hint="One per line." rows={4}
                value={form.payment_methods} onChange={set("payment_methods")} placeholder={defaults.payment_methods} />
              <Area label="Cancellations" hint="Your cancellation and late-payment policy." rows={5}
                value={form.cancellation_terms} onChange={set("cancellation_terms")} placeholder={defaults.cancellation_terms} />
            </>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#DDE2CC] pt-5">
            {changed && <span className="text-xs text-[#5E6352]">Unsaved changes</span>}
            <button onClick={save} disabled={saving || !changed}
              className="inline-flex items-center gap-2 rounded-lg bg-[#50583A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#434A30] disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save terms
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
