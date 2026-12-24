// Live price while building or editing a quote.
//
// The price is NOT calculated in the browser any more. Shortly after each change,
// the screen sends the itinerary to the backend's price preview (the same pricing
// engine that runs when the quote is saved), so the number shown here is exactly
// the number that will be saved. Nothing is saved by the preview.

import { useEffect, useMemo, useRef, useState } from "react";
import api from "../../../Apis/api";
import buildDaysPayload from "../Helpers/buildDaysPayload";

const DEBOUNCE_MS = 350;

const EMPTY = {
  alternatives: [],
  breakdown: [],
  subtotals: {
    parkFees: 0, concessionFees: 0, accommodationFees: 0,
    optionalActivities: 0, optionalMeals: 0, vehicleRental: 0,
  },
  subtotal: 0,
  commissionAmount: 0,
  discountAmount: 0,
  discountLabel: "",
  grandTotal: 0,
  perPerson: 0,
  totalTravellers: 0,
  vehicleDetails: { vehiclesNeeded: 0, totalDays: 0, dailyRate: 0, totalCost: 0, source: null },
  missing: [],
  notes: [],
  canSave: true,
};

const TYPE_BY_CATEGORY = {
  ACCOMMODATION: "accommodation",
  CONCESSION: "concession",
  PARK_FEE: "destination_fee",
  ACTIVITY: "activity",
  OPTIONAL_MEAL: "meal",
};

const num = (v) => Number(v) || 0;

function toScreenShape(data, nightsByDay) {
  const t = data.totals;
  const byDay = new Map();
  for (const line of data.lines) {
    if (line.category === "VEHICLE" || line.day_number === 0) continue;
    if (!byDay.has(line.day_number)) {
      const nights = nightsByDay.get(line.day_number) || 1;
      byDay.set(line.day_number, {
        dayIndex: line.day_number,
        endDaySpan: line.day_number + nights - 1,
        nights,
        dateDisplay: line.date_display,
        items: [],
      });
    }
    byDay.get(line.day_number).items.push({
      type: TYPE_BY_CATEGORY[line.category] || "other",
      label: line.item_title,
      description: line.item_description,
      amount: num(line.line_total),
    });
  }
  return {
    breakdown: [...byDay.values()].sort((a, b) => a.dayIndex - b.dayIndex),
    subtotals: {
      parkFees: num(t.park_fees),
      concessionFees: num(t.concession_fees),
      accommodationFees: num(t.accommodation),
      optionalActivities: num(t.activities),
      optionalMeals: num(t.optional_meals),
      vehicleRental: num(t.vehicle),
    },
    subtotal: num(t.subtotal),
    commissionAmount: num(t.commission_amount),
    // Discount off the final price (already taken off grandTotal)
    discountAmount: num(t.discount_amount),
    discountLabel: t.discount_label || "",
    grandTotal: num(t.grand_total),
    perPerson: num(t.price_per_person),
    totalTravellers: data.total_travellers,
    vehicleDetails: {
      vehiclesNeeded: data.vehicles_needed,
      totalDays: data.vehicle_days ?? data.total_tour_days,   // no vehicle on beach days
      dailyRate: num(data.vehicle_daily_rate),
      totalCost: num(t.vehicle),
      source: data.vehicle_rate_source,
    },
    // Prices that don't exist yet: shown in red, and the quote can't be saved.
    missing: data.missing || [],
    // Warnings that don't stop saving (e.g. a lodge without a child price): shown in yellow.
    notes: data.notes || [],
    // Other lodges per day and how much each changes the guest's total: [{day_number, position, accommodation_id, difference}]
    alternatives: data.alternatives || [],
    canSave: data.can_save !== false,
  };
}

/**
 * @param dayConfigs  the builder's day rows
 * @param clientInfo  the tour request (travellers and start date are sent, so edits count)
 * @param commissionPercentage  e.g. 10 for 10%
 * @param clientId    tour request id (defaults to clientInfo.id)
 * @returns pricing in the same shape the screens already use, plus
 *          commissionAmount, grandTotal, perPerson, missing, canSave, isCalculating, error,
 *          and reportSaveRefused(list)
 */
/** The discount as the API expects it: {type: "PERCENT"|"AMOUNT"|"", value, reason} → discount_* fields. */
export function discountPayload(discount) {
  const value = Number(discount?.value) || 0;
  const type = value > 0 ? discount?.type || "" : "";
  return { discount_type: type, discount_value: type ? value : 0, discount_reason: type ? (discount?.reason || "").trim() : "" };
}

export default function useItineraryPricingGlobal(dayConfigs, clientInfo, commissionPercentage = 0, clientId = null, discount = null) {
  const [result, setResult] = useState(EMPTY);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState(null);
  // Missing prices the server reported when it refused a Save. Shown until the next live result.
  const [refused, setRefused] = useState([]);
  const requestNo = useRef(0);

  const requestId = clientId || clientInfo?.id || null;
  const body = useMemo(() => {
    if (!requestId || !dayConfigs?.length) return null;
    const payload = {
      client_id: requestId,
      commission_percentage: Number(commissionPercentage) || 0,
      days: buildDaysPayload(dayConfigs),
      ...discountPayload(discount),
    };
    if (clientInfo?.tour_start_date) payload.tour_start_date = clientInfo.tour_start_date;
    if (Array.isArray(clientInfo?.travellers)) {
      payload.travellers = clientInfo.travellers.map((t) => ({
        age_category: t.age_category,
        number: Number(t.number) || 0,
        is_resident: !!t.is_resident,
      }));
    }
    return payload;
  }, [requestId, dayConfigs, clientInfo?.tour_start_date, clientInfo?.travellers, commissionPercentage,
      discount?.type, discount?.value, discount?.reason]);

  const bodyKey = useMemo(() => (body ? JSON.stringify(body) : ""), [body]);

  useEffect(() => {
    if (!body) {
      setResult(EMPTY);
      return undefined;
    }
    const mine = ++requestNo.current;
    const controller = new AbortController();
    setIsCalculating(true);
    const timer = setTimeout(async () => {
      try {
        const resp = await api.post("itinerary/price-preview/", body, { signal: controller.signal });
        if (mine !== requestNo.current) return;          // a newer change is on its way
        const nightsByDay = new Map(body.days.map((d) => [d.day_number, d.nights]));
        setResult(toScreenShape(resp.data, nightsByDay));
        setRefused([]);
        setError(null);
      } catch (e) {
        if (controller.signal.aborted || mine !== requestNo.current) return;
        const data = e?.response?.data;
        setError(data?.detail || "Couldn't calculate the price right now. It will update when you change something.");
      } finally {
        if (mine === requestNo.current) setIsCalculating(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // bodyKey captures every change to the request
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bodyKey]);

  const missing = result.missing.length ? result.missing : refused;
  return {
    ...result,
    missing,
    canSave: result.canSave && !refused.length,
    isCalculating,
    error,
    // Call with the server's `missing_prices` when it refuses a Save, so the red list shows them.
    reportSaveRefused: (list) => setRefused(Array.isArray(list) ? list : []),
  };
}
