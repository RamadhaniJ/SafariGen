import { AlertTriangle } from "lucide-react";

/** Scroll the red list into view (the one on top, if the price breakdown is open). */
export function scrollToMissingPrices() {
  const boxes = document.querySelectorAll("[data-missing-prices]");
  boxes[boxes.length - 1]?.scrollIntoView({ behavior: "smooth", block: "center" });
}

/**
 * Red box listing prices the quote needs that nobody has entered yet.
 * SafariGen no longer guesses these (review issue 4), so the quote can't be
 * saved until they're added.
 */
export default function MissingPricesNotice({ missing = [], notes = [], className = "" }) {
  if (!missing.length) return notes.length ? <PriceNotes notes={notes} className={className} /> : null;
  return (
    <>
    {notes.length > 0 && <PriceNotes notes={notes} className="mb-3" />}
    <div
      role="alert"
      data-missing-prices
      className={`relative z-10 border border-[#DC2626]/40 bg-[#FEF2F2] p-4 text-[#7F1D1D] ${className}`}
    >
      <p className="flex items-center gap-2 text-sm font-bold">
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#DC2626]" />
        {missing.length === 1 ? "1 price is missing" : `${missing.length} prices are missing`} — this quote can't be
        saved until {missing.length === 1 ? "it's" : "they're"} added
      </p>
      <ul className="mt-2 space-y-2 text-[13px] leading-snug">
        {missing.map((m, i) => (
          <li key={i} className="border-l-2 border-[#DC2626]/50 pl-3">
            <span className="font-semibold">{m.message}</span>
            {m.fix && <span className="block text-[12px] text-[#991B1B]/80">Add it in: {m.fix}</span>}
          </li>
        ))}
      </ul>
    </div>
    </>
  );
}

/** Yellow box: things to check that don't stop saving (e.g. a lodge without a child price). */
function PriceNotes({ notes, className = "" }) {
  return (
    <div className={`relative z-10 border border-[#D97706]/40 bg-[#FFFBEB] p-4 text-[#78350F] ${className}`}>
      <p className="flex items-center gap-2 text-sm font-bold">
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
        Please check {notes.length === 1 ? "this price" : `these ${notes.length} prices`}
      </p>
      <ul className="mt-2 space-y-2 text-[13px] leading-snug">
        {notes.map((n, i) => (
          <li key={i} className="border-l-2 border-[#D97706]/50 pl-3">
            <span className="font-semibold">{n.message}</span>
            {n.fix && <span className="block text-[12px] text-[#92400E]/80">Set it in: {n.fix}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
