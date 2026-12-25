"""
What a quote includes, its payment terms and its optional extras, for the guest page
("Price details" panel) and the guest PDF.

Two sources, never guessed:
- the quote itself: nights per lodge, parks and mountains whose fees are in the price,
  lodge concession fees, vehicles and days, meals, included activities, and the paid
  optional activities and meals;
- the company's own texts (Company.quote_included / quote_excluded / deposit_percent /
  balance_due_days / payment_methods / cancellation_terms, set in the manager menu →
  Quote terms). Empty texts use the defaults below, which name no company.

Sent as `quote_terms` in the guest preview data (MainItineraryPreviewSerializer).
"""
from collections import OrderedDict
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP

from Itinerary.pricing import _get_traveller_totals, _get_vehicles_needed, _vehicle_days

DEFAULT_INCLUDED = [
    "Professional, English-speaking safari guide and driver",
    "Bottled drinking water in the safari vehicle",
    "Government taxes on tourism services",
]

DEFAULT_EXCLUDED = [
    "Accommodation before and after the tour",
    "International and domestic flights (unless stated otherwise)",
    "Entry visas",
    "Tips and gratuities for guides and lodge staff",
    "Travel, medical and baggage insurance",
    "Drinks at the lodges unless stated otherwise",
    "Optional activities and meals not chosen",
]

DEFAULT_PAYMENT_METHODS = [
    "Bank transfer",
    "Credit or debit card",
]

DEFAULT_CANCELLATION = (
    "If payments are not received by the dates above, the booking and reserved "
    "accommodation may be cancelled. Cancellations are subject to the lodges' and "
    "parks' own cancellation policies."
)

MEAL_ORDER = ("Breakfast", "Lunch", "Dinner")
PER_LABEL = {"PerPersonal": "per person", "PerGroup": "per group", "PerVehicle": "per vehicle"}


def _lines(text, default):
    items = [line.strip(" -•\t") for line in (text or "").splitlines()]
    items = [i for i in items if i]
    return items or list(default)


def _money(value):
    return f"${Decimal(value or 0).quantize(Decimal('1'), rounding=ROUND_HALF_UP):,}"


def _plural(n, word):
    if n == 1:
        return f"{n} {word}"
    return f"{n} {word}{'es' if word.endswith(('ch', 'sh', 's', 'x')) else 's'}"


def _join(names):
    names = [n for n in names if n]
    if len(names) <= 1:
        return "".join(names)
    return ", ".join(names[:-1]) + " and " + names[-1]


def _start_date(version):
    return version.snapshot_tour_start_date or version.client_request.tour_start_date


def _included_from_quote(days, vehicles, tour_days):
    """Lines that the quote itself proves are in the price."""
    out = []

    lodges = OrderedDict()
    for d in days:
        if d.accommodation_id:
            lodges[d.accommodation.name] = lodges.get(d.accommodation.name, 0) + max(d.nights_number or 1, 1)
    if lodges:
        nights = sum(lodges.values())
        out.append(f"{_plural(nights, 'night')} accommodation: "
                   + _join([f"{name} ({n})" for name, n in lodges.items()]))

    parks = OrderedDict((d.destination.name, d.destination.destination_type) for d in days
                        if d.destination_id and d.destination.destination_type in ("Park", "Mountain"))
    # VAT on park & rescue fees is in the price when a park has a VAT % (Destination.vat_percent)
    vat = " (incl. VAT)" if any(d.destination_id and d.destination.destination_type in ("Park", "Mountain")
                                and (d.destination.vat_percent or 0) > 0 for d in days) else ""
    if parks:
        out.append("Park entrance fees" + vat + ": " + _join(list(parks)))
    if any(kind == "Mountain" for kind in parks.values()):
        out.append("Mountain rescue fees" + vat)
    if any(d.accommodation_id and d.accommodation.park_status == "InsidePark" for d in days):
        out.append("Concession fees for lodges inside the parks")
    # Fees per vehicle on activity types (e.g. Ngorongoro's crater service fee): ActivityType.vehicle_fee
    vfees = OrderedDict()
    for d in days:
        for a in d.day_activities.all():
            t = a.activity_type
            if t and (t.vehicle_fee or 0) > 0:
                vfees[(t.vehicle_fee_label or "").strip() or f"{t.title} fee"] = True
    for label in vfees:
        out.append(f"{label} (per vehicle)")

    vehicle_days = _vehicle_days(days, tour_days)[0] if tour_days else 0   # no vehicle on beach days
    if vehicle_days:
        out.append(f"{_plural(vehicles, 'private safari vehicle')} for {_plural(vehicle_days, 'day')}")

    counts = {m: 0 for m in MEAL_ORDER}
    for d in days:
        for meal in (d.included_meals or "").split(","):
            meal = meal.strip().capitalize()
            if meal in counts:
                counts[meal] += max(d.nights_number or 1, 1)
    meal_parts = [f"{_plural(n, m.lower())}" for m, n in counts.items() if n]
    if meal_parts:
        out.append("Meals: " + _join(meal_parts) + ", as shown on each day")

    activities = OrderedDict()
    for d in days:
        for a in d.day_activities.all():
            if not a.is_optional and a.activity_type_id:
                activities[a.activity_type.title] = True
    if activities:
        out.append("Activities: " + _join(list(activities)))
    return out


def _extras(days):
    """Paid optional activities and meals, in day order."""
    out = []
    for d in days:
        nights = max(d.nights_number or 1, 1)
        place = d.destination.name if d.destination_id else ""
        stay = []
        for a in d.day_activities.all():
            if not a.is_optional:
                continue
            offset = min(a.day_offset or 0, nights - 1)
            price = a.optional_activity_price
            stay.append((offset, 0, {
                "kind": "activity",
                "name": a.activity_type.title if a.activity_type_id else "Activity",
                "day": d.day_number + offset,
                "place": a.main_location.location_name if getattr(a, "main_location_id", None) else place,
                "price": float(price) if price else None,
                "price_label": f"{_money(price)} {PER_LABEL.get(a.price_per, 'per group')}" if price else "On request",
            }))
        for m in d.day_optionals_meal.all():
            if not m.is_optional:
                continue
            offset = min(m.day_offset or 0, nights - 1)
            stay.append((offset, 1, {
                "kind": "meal",
                "name": m.meal.name,
                "day": d.day_number + offset,
                "place": d.accommodation.name if d.accommodation_id else place,
                "price": float(m.price) if m.price else None,
                "price_label": f"{_money(m.price)} per person" if m.price else "On request",
            }))
        out.extend(item for _, _, item in sorted(stay, key=lambda x: (x[0], x[1])))
    return out


def build_quote_terms(version, today=None, apply_quote_edits=True, request_ctx=None):
    """`apply_quote_edits=False` gives the lists before this quote's own changes (for Preview & Edit)."""
    from Itinerary.terms_documents import documents_for
    today = today or date.today()
    request = version.client_request
    client = request.client_requested
    company = client.company if client else None

    days = list(version.version_daybyday.select_related("destination", "accommodation")
                .prefetch_related("day_activities__activity_type", "day_activities__main_location",
                                  "day_optionals_meal__meal")
                .order_by("day_number"))
    tour_days = max([d.day_number + max(d.nights_number or 1, 1) - 1 for d in days] or [0])
    tour_days = version.snapshot_tour_length or request.tour_length or tour_days
    paying, _, _ = _get_traveller_totals(request.travellers.all())
    vehicles = _get_vehicles_needed(paying)

    # Payment: amounts from the saved price (the same one the guest sees)
    try:
        grand_total = Decimal(version.version_pricing_snapshot.grand_total or 0)
    except Exception:
        grand_total = Decimal(0)
    deposit_percent = company.deposit_percent if company else 30
    balance_days = company.balance_due_days if company else 30
    deposit = (grand_total * deposit_percent / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    balance = grand_total - deposit
    start = _start_date(version)
    balance_due = start - timedelta(days=balance_days) if start else None
    full_now = deposit_percent <= 0 or deposit_percent >= 100 or (balance_due is not None and balance_due <= today)

    methods = _lines(company.payment_methods if company else "", DEFAULT_PAYMENT_METHODS)
    cancellation = ((company.cancellation_terms if company else "") or "").strip() or DEFAULT_CANCELLATION

    if full_now:
        deposit_text = "Full payment of the total is due when you confirm the booking."
        if full_now and 0 < deposit_percent < 100 and balance_due is not None:
            deposit_text = (f"Your safari starts within {balance_days} days, so full payment of the total "
                            f"is due when you confirm the booking.")
        final_text = ""
    else:
        deposit_text = (f"A deposit of {deposit_percent}% ({_money(deposit)}) is due when you confirm the booking. "
                        "It secures park permits, lodges and your guide.")
        when = f"by {balance_due.strftime('%d %B %Y')}" if balance_due else f"{balance_days} days before arrival"
        final_text = f"The balance of {_money(balance)} is due {when} ({balance_days} days before the tour starts)."

    terms = [{"title": "Deposit", "text": deposit_text}]
    if final_text:
        terms.append({"title": "Final payment", "text": final_text})
    terms += [
        {"title": "Payment methods", "text": " · ".join(methods)},
        {"title": "Currency & changes", "text": "All prices are in US dollars (USD). Changes to a confirmed "
                                                "itinerary depend on availability and may change the price."},
        {"title": "Cancellations", "text": cancellation},
    ]

    included = (_included_from_quote(days, vehicles, tour_days)
                + _lines(company.quote_included if company else "", DEFAULT_INCLUDED))
    excluded = _lines(company.quote_excluded if company else "", DEFAULT_EXCLUDED)
    if apply_quote_edits:
        # Lines hidden or added for this quote only (Preview & Edit, Itinerary/content_edits.py)
        from Itinerary.content_edits import terms_edit
        edit = terms_edit(version)
        included = [x for x in included if x not in edit["included_hidden"]] + edit["included_extra"]
        excluded = [x for x in excluded if x not in edit["excluded_hidden"]] + edit["excluded_extra"]

    return {
        "included": list(dict.fromkeys(included)),
        "excluded": list(dict.fromkeys(excluded)),
        "payment": {
            "currency": "USD",
            "grand_total": float(grand_total),
            "deposit_percent": deposit_percent,
            "deposit_amount": float(deposit if not full_now else grand_total),
            "balance_amount": float(balance if not full_now else 0),
            "balance_due_days": balance_days,
            "balance_due_date": balance_due.isoformat() if balance_due and not full_now else None,
            "full_payment_now": bool(full_now),
            "methods": methods,
            "cancellation": cancellation,
        },
        "terms": terms,
        # The company's T&C documents on this quote (Itinerary/terms_documents.py): text, PDF or link
        "documents": documents_for(version, request_ctx),
        "extras": _extras(days),
        "paying_travellers": paying,  # adults + children; infants travel free
    }
