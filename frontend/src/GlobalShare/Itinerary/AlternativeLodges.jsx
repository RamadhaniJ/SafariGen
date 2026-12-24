// "Alternative lodges" under a day's lodge in the quote builder (create and edit screens).
// Up to two other lodges, each with its own rooms (same lodge box as the main lodge). They don't
// change the quote's price: the live price (`alternatives` in itinerary/price-preview/) says how much
// the guest's total would change with each one, and guests see them under the day and on an
// "Alternative accommodations" list (Itinerary/alternatives.py).
import { useState } from "react";
import { Plus, Repeat, Trash2 } from "lucide-react";
import AccommodationComponentGlobal from "../Components/Accommodation";

export const MAX_ALTERNATIVES = 2;

const money = (v) => `$${Math.abs(Number(v)).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export function differenceLabel(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (n === 0) return "Same price";
  return `${n > 0 ? "+" : "−"}${money(n)}`;
}

/** The save / live-price payload of a day's alternatives. */
export function alternativesPayload(alternatives = []) {
  return (alternatives || [])
    .filter((a) => a?.accommodation_id)
    .map((a) => ({
      accommodation_id: Number(a.accommodation_id),
      selected_rooms: (a.selected_rooms || [])
        .map((r) => ({ room_type_id: Number(r.room_type_id), quantity: Number(r.number ?? r.quantity ?? 1) || 1 }))
        .filter((r) => r.room_type_id),
    }));
}

export default function AlternativeLodges({ clientId, alternatives = [], onChange, mainAccommodationId, priced = [] }) {
  const [adding, setAdding] = useState(false);
  const [pickerKey, setPickerKey] = useState(0);

  const add = (payload) => {
    if (!payload) return;
    if (String(payload.accommodation_id) === String(mainAccommodationId)) return;
    onChange([...alternatives, {
      accommodation_id: payload.accommodation_id,
      accommodation_name: payload.accommodation_name,
      selected_rooms: payload.selected_rooms || [],
    }].slice(0, MAX_ALTERNATIVES));
    setAdding(false);
    setPickerKey((k) => k + 1);
  };
  const drop = (i) => onChange(alternatives.filter((_, j) => j !== i));

  if (!mainAccommodationId && !alternatives.length) return null;
  return (
    <div className="mt-3 border border-dashed border-[#DDE2CC] bg-[#F7F8F1] p-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold uppercase tracking-widest text-[#5E6352]">
        <Repeat className="h-3.5 w-3.5 text-[#3C4330]" /> Alternative lodges
        <span className="font-medium normal-case tracking-normal">Guests see them with the price difference</span>
      </div>

      {alternatives.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {alternatives.map((a, i) => {
            const p = priced.find((x) => x.position === i && String(x.accommodation_id) === String(a.accommodation_id));
            const label = p ? differenceLabel(p.difference) : null;
            const rooms = (a.selected_rooms || []).map((r) => `${r.number ?? r.quantity ?? 1}× ${r.room_type_name || r.room_name || "room"}`);
            return (
              <li key={`${a.accommodation_id}-${i}`} className="flex items-center gap-3 border border-[#DDE2CC] bg-white px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-[#25291E]">{a.accommodation_name}</div>
                  <div className="truncate text-xs text-[#5E6352]">{rooms.length ? rooms.join(", ") : "No rooms chosen"}</div>
                </div>
                <span
                  title="Change of the guest's total with this lodge instead"
                  className={`shrink-0 text-sm font-bold ${
                    !label ? "text-[#8A2E22]" : Number(p.difference) > 0 ? "text-[#25291E]" : "text-[#3C6B2E]"
                  }`}
                >
                  {label || (p ? "Price missing" : "…")}
                </span>
                <button type="button" onClick={() => drop(i)} aria-label={`Remove ${a.accommodation_name}`}
                  className="shrink-0 p-1 text-[#5E6352] hover:text-[#8A2E22]">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {adding ? (
        <div className="mt-2">
          <AccommodationComponentGlobal key={pickerKey} clientId={clientId} onChangeSelectedData={add} />
          <button type="button" onClick={() => setAdding(false)} className="mt-1 text-xs font-semibold text-[#5E6352] hover:underline">
            Cancel
          </button>
        </div>
      ) : alternatives.length < MAX_ALTERNATIVES && mainAccommodationId ? (
        <button type="button" onClick={() => setAdding(true)}
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#50583A] hover:underline">
          <Plus className="h-3.5 w-3.5" /> Add an alternative lodge
        </button>
      ) : null}
    </div>
  );
}
