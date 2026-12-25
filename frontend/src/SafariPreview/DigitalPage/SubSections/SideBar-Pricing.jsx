// "Price details" panel on the guest web page (opened from the price button).
// Everything comes from the quote: totals from its saved price, and the included / not included
// lists, payment terms and optional extras from `quote_terms` (backend Itinerary/quote_terms.py),
// which mixes facts from the itinerary with the company's own terms (manager menu → Quote terms).
import { useState } from "react";
import { approx, approxNote } from "../../currency";
import { X, Users, Calendar, MapPin, Wallet, CheckCircle2, ListChecks, Sparkles, Receipt } from "lucide-react";
import { toast } from "react-toastify";
import { BTN } from "../Cinematic/cinematic";

const usd = (v, digits = 0) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits }).format(Number(v) || 0);

const longDate = (iso) => {
  if (!iso) return "";
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
};

const addDays = (iso, n) => {
  if (!iso) return "";
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + n);
  // local date parts (toISOString would shift to UTC and lose a day east of Greenwich)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const TABS = [
  { id: "overview", label: "Overview", Icon: Receipt },
  { id: "included", label: "What's included", Icon: ListChecks },
  { id: "payment", label: "Payment terms", Icon: Wallet },
  { id: "extras", label: "Optional extras", Icon: Sparkles },
];

function Empty({ children }) {
  return <p className="rounded-xl border border-dashed border-stone-200 p-6 text-center text-sm text-stone-500">{children}</p>;
}

function Overview({ ci, total, perPerson, tourLength, payment, paying, discount }) {
  const nights = Math.max(tourLength - 1, 0);
  const start = ci?.tour_start_date;
  const end = start && tourLength ? addDays(start, tourLength - 1) : "";
  const facts = [
    { Icon: Calendar, label: "Start date", value: longDate(start) },
    { Icon: Calendar, label: "End date", value: longDate(end) },
    { Icon: MapPin, label: "Starts in", value: ci?.start_destination },
    { Icon: MapPin, label: "Ends in", value: ci?.end_destination },
  ].filter((f) => f.value);
  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">Tour overview</h3>
          {tourLength > 0 && (
            <span className="text-xs text-stone-400">
              {tourLength} {tourLength === 1 ? "day" : "days"} / {nights} {nights === 1 ? "night" : "nights"}
            </span>
          )}
        </div>
        <h4 className="mb-4 text-xl font-bold text-stone-900">{ci?.tour_title || "Your safari"}</h4>
        {facts.length > 0 && (
          <div className="grid grid-cols-2 gap-4">
            {facts.map(({ Icon, label, value }) => (
              <div key={label} className="flex items-start gap-3">
                <Icon className="mt-0.5 h-4 w-4 text-stone-400" />
                <div>
                  <p className="text-xs text-stone-500">{label}</p>
                  <p className="text-sm font-medium text-stone-800">{value}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-stone-100 bg-stone-50 p-5">
        <h3 className="mb-4 text-xs font-semibold uppercase tracking-wider text-stone-500">Price</h3>
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <Users className="mx-auto mb-1 h-5 w-5 text-stone-400" />
            <p className="text-xs text-stone-500">Travellers</p>
            <p className="text-lg font-bold text-stone-900">{paying ?? "—"}</p>
            {ci?.total_travellers && !/^0\b/.test(ci.total_travellers) && <p className="text-[11px] text-stone-500">{ci.total_travellers}</p>}
          </div>
          <div>
            <Wallet className="mx-auto mb-1 h-5 w-5 text-stone-400" />
            <p className="text-xs text-stone-500">Per person</p>
            <p className="text-lg font-bold text-stone-900">{usd(perPerson)}</p>
            {approx(perPerson, ci?.company_currency) && <p className="text-[11px] text-stone-500">{approx(perPerson, ci?.company_currency)}</p>}
          </div>
          <div>
            <CheckCircle2 className="mx-auto mb-1 h-5 w-5 text-stone-400" />
            <p className="text-xs text-stone-500">Total</p>
            <p className="text-lg font-bold text-stone-900">{usd(total)}</p>
            {approx(total, ci?.company_currency) && <p className="text-[11px] text-stone-500">{approx(total, ci?.company_currency)}</p>}
          </div>
        </div>
        {discount?.amount > 0 && (
          <p className="mt-4 border-t border-stone-200 pt-3 text-center text-sm text-stone-600">
            {discount.label || "Discount"}: <strong className="text-stone-900">−{usd(discount.amount)}</strong>
            <span className="text-stone-400"> · already taken off the total</span>
          </p>
        )}
        {payment && !payment.full_payment_now && payment.deposit_amount > 0 && (
          <p className="mt-4 border-t border-stone-200 pt-3 text-center text-sm text-stone-600">
            Deposit to confirm: <strong className="text-stone-900">{usd(payment.deposit_amount)}</strong> ({payment.deposit_percent}%)
            {payment.balance_due_date && <> · balance {usd(payment.balance_amount)} by {longDate(payment.balance_due_date)}</>}
          </p>
        )}
        {payment?.full_payment_now && (
          <p className="mt-4 border-t border-stone-200 pt-3 text-center text-sm text-stone-600">
            Full payment of <strong className="text-stone-900">{usd(total)}</strong> when you confirm.
          </p>
        )}
        <p className="mt-3 text-center text-xs text-stone-400">
          All prices in US dollars. Optional extras are not in the total. {approxNote(ci?.company_currency)}
        </p>
      </section>
    </div>
  );
}

function Included({ terms }) {
  if (!terms) return <Empty>Details will follow from your travel planner.</Empty>;
  return (
    <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
      <div>
        <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-emerald-700">Included</h4>
        <ul className="space-y-2.5">
          {terms.included.map((item, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-stone-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {item}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-rose-700">Not included</h4>
        <ul className="space-y-2.5">
          {terms.excluded.map((item, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-stone-700">
              <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" /> {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Payment({ terms }) {
  if (!terms) return <Empty>Payment terms will follow from your travel planner.</Empty>;
  const p = terms.payment;
  return (
    <div className="space-y-6 text-sm text-stone-700">
      {p && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-stone-50 p-4">
            <p className="text-xs text-stone-500">{p.full_payment_now ? "Due when you confirm" : `Deposit (${p.deposit_percent}%)`}</p>
            <p className="mt-1 text-lg font-bold text-stone-900">{usd(p.deposit_amount)}</p>
          </div>
          <div className="rounded-xl bg-stone-50 p-4">
            <p className="text-xs text-stone-500">{p.balance_due_date ? `Balance, by ${longDate(p.balance_due_date)}` : "Balance"}</p>
            <p className="mt-1 text-lg font-bold text-stone-900">{usd(p.balance_amount)}</p>
          </div>
        </div>
      )}
      {terms.terms.map((t) => (
        <section key={t.title} className="space-y-1.5">
          <h5 className="font-semibold text-stone-900">{t.title}</h5>
          {t.title === "Payment methods" && p?.methods?.length ? (
            <ul className="list-disc space-y-1 pl-5">
              {p.methods.map((m) => <li key={m}>{m}</li>)}
            </ul>
          ) : (
            <p className="whitespace-pre-line leading-relaxed">{t.text}</p>
          )}
        </section>
      ))}
      <TermsDocuments docs={terms.documents} />
    </div>
  );
}

// The company's terms & conditions documents (Itinerary/terms_documents.py): text opens here, PDF/link in a new tab.
function TermsDocuments({ docs }) {
  const [open, setOpen] = useState(null);
  if (!docs?.length) return null;
  return (
    <section className="space-y-2 border-t border-stone-200 pt-5">
      <h5 className="font-semibold text-stone-900">Terms &amp; conditions</h5>
      <ul className="space-y-2">
        {docs.map((d, i) => (
          <li key={`${d.title}-${i}`} className="rounded-xl bg-stone-50">
            {d.kind === "TEXT" ? (
              <>
                <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
                  <span><span className="block font-semibold text-stone-900">{d.title}</span><span className="text-xs text-stone-500">{d.category}</span></span>
                  <span className="text-xs font-semibold text-brand">{open === i ? "Hide" : "Read"}</span>
                </button>
                {open === i && <p className="max-h-80 overflow-y-auto whitespace-pre-line px-4 pb-4 text-[13px] leading-relaxed">{d.text}</p>}
              </>
            ) : (
              <a href={d.link} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 px-4 py-3">
                <span><span className="block font-semibold text-stone-900">{d.title}</span><span className="text-xs text-stone-500">{d.category}</span></span>
                <span className="shrink-0 text-xs font-semibold text-brand">{d.kind === "PDF" ? "Open PDF ↗" : "Open ↗"}</span>
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Extras({ terms }) {
  const extras = terms?.extras || [];
  if (!extras.length) return <Empty>This quote has no optional extras.</Empty>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-stone-600">Not in the total. Tell us which you'd like and we'll add them to your booking.</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] border-collapse text-left">
          <thead>
            <tr className="border-b border-stone-200 text-xs font-semibold uppercase tracking-wider text-stone-500">
              <th className="py-3 pr-4">Extra</th>
              <th className="px-4 py-3">Day</th>
              <th className="px-4 py-3">Where</th>
              <th className="py-3 pl-4 text-right">Price</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200">
            {extras.map((x, i) => (
              <tr key={i} className="text-sm text-stone-700">
                <td className="py-3 pr-4 font-medium text-stone-900">
                  {x.name}
                  <span className="block text-xs font-normal text-stone-500">{x.kind === "meal" ? "Meal" : "Activity"}</span>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">Day {x.day}</td>
                <td className="px-4 py-3">{x.place || "—"}</td>
                <td className="py-3 pl-4 text-right font-semibold whitespace-nowrap">{x.price_label}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function PriceBreakdownSideBarSubSection({ safariData, onClose, onConfirm, booked = false }) {
  const { itinerary } = safariData || {};
  const { client_info: ci, map_image_url: prices, quote_terms: terms } = itinerary || {};
  const [tab, setTab] = useState("overview");

  const total = prices?.grand_total || ci?.grand_total || 0;
  const perPerson = prices?.price_per_person || 0;
  // Discount on this quote (already taken off the total), shown as its own line
  const discount = { amount: Number(prices?.discount_amount) || 0, label: prices?.discount_label || "" };
  const tourLength = Number(ci?.tour_length) || 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-stone-900/20 backdrop-blur-sm" onClick={onClose} />

      <div className="relative flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl transition-transform duration-300 ease-out">
        <div className="flex items-center justify-between border-b border-stone-200 bg-white/95 px-6 py-4 backdrop-blur">
          <h2 className="text-lg font-semibold tracking-tight text-stone-900">Price details</h2>
          <button onClick={onClose} className={`${BTN.icon} text-stone-500 hover:bg-stone-100 hover:text-stone-800`} aria-label="Close panel">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div role="tablist" aria-label="Price details" className="flex gap-1 overflow-x-auto border-b border-stone-200 px-4">
          {TABS.map(({ id, label, Icon }) => {
            const count = id === "extras" ? (terms?.extras || []).length : 0;
            return (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition-colors ${
                  tab === id ? "border-brand text-stone-900" : "border-transparent text-stone-500 hover:text-stone-800"}`}>
                <Icon className="h-4 w-4" /> {label}
                {count > 0 && <span className="rounded-full bg-stone-100 px-1.5 text-[11px] text-stone-600">{count}</span>}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {tab === "overview" && <Overview ci={ci} total={total} perPerson={perPerson} tourLength={tourLength} payment={terms?.payment} paying={terms?.paying_travellers} discount={discount} />}
          {tab === "included" && <Included terms={terms} />}
          {tab === "payment" && <Payment terms={terms} />}
          {tab === "extras" && <Extras terms={terms} />}
        </div>

        <div className="border-t border-stone-200 bg-white px-6 py-4">
          <button
            onClick={() => (onConfirm ? onConfirm() : toast.info("Booking is turned off here."))}
            disabled={booked}
            className={`${BTN.base} ${BTN.primary} w-full disabled:opacity-60`}
          >
            <CheckCircle2 className="h-4 w-4" />
            {booked ? "Booking confirmed" : "Confirm Booking"}
          </button>
        </div>
      </div>
    </div>
  );
}
