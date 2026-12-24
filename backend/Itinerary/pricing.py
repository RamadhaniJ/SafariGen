# import math
# from datetime import timedelta
# from decimal import Decimal
# from django.db import transaction
# from django.utils import timezone
# from Itinerary.mapboxlogic import generate_and_save_safari_map

# # Models
# from Itinerary.models import (
#     MainDayByDayItinerary,
#     SelectedDayRoom,
#     ItineraryPricingSnapshot,
#     ItineraryPricingBreakdownItem,
# )
# from Activities.models import Activity
# from Meal.models import OptionalMeal
# from Accommodation.models import AccommodationSeason, RoomRate
# from Destinations.models import DestinationSeason, DestinationFee
# from Clients.models import ClientRequestInformation
# from Configuration.models import ConfigurationData

# from Clients.utils.residency import is_eac_country, determine_residency


# # ==========================================
# # CONSTANTS
# # ==========================================
# EAC_COUNTRIES = [
#     "Democratic Republic of the Congo", "Tanzania", "Uganda",
#     "South Sudan", "Somalia", "Kenya", "Rwanda", "Burundi"
# ]

# SORT_ORDER_MAP = {
#     "ACCOMMODATION": 1,
#     "CONCESSION": 2,
#     "PARK_FEE": 3,
#     "ACTIVITY": 4,
#     "OPTIONAL_MEAL": 5,
#     "VEHICLE": 1,
#     "COMMISSION": 2,
# }


# # ==========================================
# # HELPER FUNCTIONS
# # ==========================================

# def _get_total_travellers(client_request):
#     """Jumla ya travellers (ADULT + CHILD tu, INFANT haingii)"""
#     return sum(
#         t.number for t in client_request.travellers.all()
#         if t.age_category != "INFANT"
#     )


# def _get_total_adults(client_request):
#     return sum(
#         t.number for t in client_request.travellers.all()
#         if t.age_category == "ADULT"
#     )


# def _get_total_children(client_request):
#     return sum(
#         t.number for t in client_request.travellers.all()
#         if t.age_category == "CHILD"
#     )


# def _get_residency_label(client_request):
#     """
#     Amua residency ya mteja:
#     - RESIDENT: kama is_resident=True kwenye traveller
#     - EAC_MEMBER: kama country iko kwenye EAC list
#     - NON_RESIDENT: vinginevyo
#     """
#     country = getattr(client_request.client_requested, "country", "") or ""
    
#     # Kama traveller yeyote ana is_resident=True
#     has_resident = client_request.travellers.filter(is_resident=True).exists()
#     if has_resident:
#         return "RESIDENT"
    
#     # Kama country iko kwenye EAC
#     if any(c.lower() in country.lower() for c in EAC_COUNTRIES):
#         return "EAC_MEMBER"
    
#     return "NON_RESIDENT"


# def _determine_accommodation_season(accommodation, tour_date):
#     """Tafuta season ya accommodation kulingana na tarehe"""
#     if not tour_date or not accommodation:
#         return None

#     t_month = tour_date.month
#     t_day = tour_date.day
#     tour_md = (t_month, t_day)

#     seasons = AccommodationSeason.objects.filter(accommodation=accommodation)
#     for season in seasons:
#         start_md = (season.start_month, season.start_day)
#         end_md = (season.end_month, season.end_day)

#         if start_md <= end_md:
#             if start_md <= tour_md <= end_md:
#                 return season
#         else:
#             # Season inayovuka mwaka (e.g., Nov-Feb)
#             if tour_md >= start_md or tour_md <= end_md:
#                 return season
#     return None


# def _determine_destination_season(destination, tour_date):
#     """Tafuta season ya destination kulingana na tarehe"""
#     if not tour_date or not destination:
#         return None

#     t_month = tour_date.month
#     t_day = tour_date.day
#     tour_md = (t_month, t_day)

#     seasons = DestinationSeason.objects.filter(destination=destination)
#     for season in seasons:
#         if None in (season.start_month, season.start_day, season.end_month, season.end_day):
#             continue
#         start_md = (season.start_month, season.start_day)
#         end_md = (season.end_month, season.end_day)

#         if start_md <= end_md:
#             if start_md <= tour_md <= end_md:
#                 return season
#         else:
#             if tour_md >= start_md or tour_md <= end_md:
#                 return season
#     return None


# def _get_room_rate(room_type, season):
#     """Pata rate ya chumba kulingana na season (au all-year rate)"""
#     rates = RoomRate.objects.filter(room_type=room_type)
    
#     if season:
#         matched = rates.filter(season=season).first()
#         if matched:
#             return matched
#     # Fallback: all-year rate (season is null)
#     return rates.filter(season__isnull=True).first() or rates.first()


# def _format_date_display(start_date, day_number, nights):
#     """
#     Format date display kwa breakdown item.
#     Mfano: '15 Oct 2026' au '15-17 Oct 2026'
#     """
#     if not start_date:
#         return ""
    
#     day_date = start_date + timedelta(days=day_number - 1)
    
#     if nights <= 1:
#         return day_date.strftime("%d %b %Y")
#     else:
#         end_date = day_date + timedelta(days=nights - 1)
#         if day_date.month == end_date.month:
#             return f"{day_date.day}-{end_date.day} {day_date.strftime('%b %Y')}"
#         else:
#             return f"{day_date.strftime('%d %b')} - {end_date.strftime('%d %b %Y')}"


# def _get_vehicle_daily_rate():
#     """Pata bei ya kodi ya gari kutoka Configuration"""
#     try:
#         config = ConfigurationData.objects.first()
#         if config and config.vehicle_rent_pricing:
#             return Decimal(str(config.vehicle_rent_pricing))
#     except Exception:
#         pass
#     return Decimal("250.00")


# # ==========================================
# # MAIN PRICING ENGINE
# # ==========================================

# def calculate_and_save_pricing_snapshot(itinerary_version, commission_percentage=0, current_user=None):

#     client_request = itinerary_version.client_request

#     commission_pct = Decimal(str(commission_percentage or 0))
#     tour_start_date = client_request.tour_start_date
#     total_travellers = _get_total_travellers(client_request)
#     total_adults = _get_total_adults(client_request)
#     total_children = _get_total_children(client_request)
#     residency = _get_residency_label(client_request)

#     # Running totals
#     sum_accommodation = Decimal("0.00")
#     sum_park_fees = Decimal("0.00")
#     sum_concession = Decimal("0.00")
#     sum_activities = Decimal("0.00")
#     sum_meals = Decimal("0.00")

#     # Collect all breakdown items
#     breakdown_items = []

#     # Calculate TRUE total days from itinerary
#     days = MainDayByDayItinerary.objects.filter(
#         version=itinerary_version 
#     ).select_related(
#         "destination", "accommodation"
#     ).prefetch_related(
#         "selected_rooms__room_type",
#         "day_activities",
#         "day_optionals_meal"
#     ).order_by("day_number")

#     # Calculate total tour days (for vehicle rental)
#     total_tour_days = 0
#     for day in days:
#         end_span = day.day_number + day.nights_number - 1
#         if end_span > total_tour_days:
#             total_tour_days = end_span

#     # ==========================================
#     # LOOP: Process Each Day
#     # ==========================================
#     for day in days:
#         day_num = day.day_number
#         nights = day.nights_number
#         destination = day.destination
#         accommodation = day.accommodation
#         date_display = _format_date_display(tour_start_date, day_num, nights)

#         # Tour date for this day (used for season detection)
#         day_date = tour_start_date + timedelta(days=day_num - 1) if tour_start_date else None

#         # --- A. ACCOMMODATION COST ---
#         if accommodation:
#             acc_season = _determine_accommodation_season(accommodation, day_date)
#             season_name = acc_season.name if acc_season else "All Year"
            
#             selected_rooms = day.selected_rooms.all()
#             for sr in selected_rooms:
#                 rate_obj = _get_room_rate(sr.room_type, acc_season)
#                 if rate_obj:
#                     unit_price = Decimal(str(rate_obj.price_per_night))
#                     qty = Decimal(str(sr.quantity))
#                     line_total = unit_price * qty * Decimal(str(nights))

#                     sum_accommodation += line_total

#                     meal_plan_display = rate_obj.get_meal_plan_display() if hasattr(rate_obj, 'get_meal_plan_display') else rate_obj.meal_plan
                    
#                     breakdown_items.append({
#                         "day_number": day_num,
#                         "date_display": date_display,
#                         "category": "ACCOMMODATION",
#                         "item_title": f"{accommodation.name} — {sr.room_type.name}",
#                         "item_description": f"{meal_plan_display} | {season_name} | {nights} night{'s' if nights > 1 else ''}",
#                         "unit_price": unit_price,
#                         "quantity": qty * Decimal(str(nights)),
#                         "unit_label": "room-night" if nights > 1 else "room",
#                         "line_total": line_total,
#                         "sort_order": SORT_ORDER_MAP["ACCOMMODATION"],
#                     })

#             # --- B. CONCESSION FEE (Inside Park) ---
#             if accommodation.park_status == "InsidePark":
#                 # Adult concession
#                 if total_adults > 0:
#                     if residency in ("RESIDENT", "EAC_MEMBER"):
#                         adult_rate = Decimal(str(accommodation.concession_fee_adult_resident or 0))
#                     else:
#                         adult_rate = Decimal(str(accommodation.concession_fee_adult_non_resident or 0))

#                     if adult_rate > 0:
#                         conc_total = adult_rate * Decimal(str(total_adults)) * Decimal(str(nights))
#                         sum_concession += conc_total
#                         breakdown_items.append({
#                             "day_number": day_num,
#                             "date_display": date_display,
#                             "category": "CONCESSION",
#                             "item_title": f"{accommodation.name} — Adult Concession",
#                             "item_description": f"Inside Park | {residency.replace('_', ' ')} | {nights} night{'s' if nights > 1 else ''}",
#                             "unit_price": adult_rate,
#                             "quantity": Decimal(str(total_adults * nights)),
#                             "unit_label": "pax-night",
#                             "line_total": conc_total,
#                             "sort_order": SORT_ORDER_MAP["CONCESSION"],
#                         })

#                 # Child concession
#                 if total_children > 0:
#                     if residency in ("RESIDENT", "EAC_MEMBER"):
#                         child_rate = Decimal(str(accommodation.concession_fee_child_resident or 0))
#                     else:
#                         child_rate = Decimal(str(accommodation.concession_fee_child_non_resident or 0))

#                     if child_rate > 0:
#                         conc_total = child_rate * Decimal(str(total_children)) * Decimal(str(nights))
#                         sum_concession += conc_total
#                         breakdown_items.append({
#                             "day_number": day_num,
#                             "date_display": date_display,
#                             "category": "CONCESSION",
#                             "item_title": f"{accommodation.name} — Child Concession",
#                             "item_description": f"Inside Park | {residency.replace('_', ' ')} | {nights} night{'s' if nights > 1 else ''}",
#                             "unit_price": child_rate,
#                             "quantity": Decimal(str(total_children * nights)),
#                             "unit_label": "pax-night",
#                             "line_total": conc_total,
#                             "sort_order": SORT_ORDER_MAP["CONCESSION"],
#                         })

#         # --- C. PARK / RESCUE FEES ---
#         if destination and destination.destination_type in ("Park", "Mountain"):
#             dest_season = _determine_destination_season(destination, day_date)
#             season_name = dest_season.season_name if dest_season else "All Year"

#             # Map residency to DestinationFee label
#             fee_residency = residency
#             if residency == "EAC_MEMBER":
#                 fee_residency = "EAC_MEMBER"

#             for fee_category, cat_label in [("ParkFee", "Park Entry Fee"), ("RescueFee", "Rescue Fee")]:
#                 # Try to find fee for specific season first, then ALL_YEAR
#                 fee_obj = None
#                 if dest_season:
#                     fee_obj = DestinationFee.objects.filter(
#                         destination=destination,
#                         seasons=dest_season,
#                         fee_category=fee_category,
#                         residency_label=fee_residency
#                     ).first()
                
#                 if not fee_obj:
#                     fee_obj = DestinationFee.objects.filter(
#                         destination=destination,
#                         seasons__season_name__iexact="ALL_YEAR",
#                         fee_category=fee_category,
#                         residency_label=fee_residency
#                     ).first()

#                 if fee_obj:
#                     # Adult fee
#                     if total_adults > 0 and fee_obj.adult_fee:
#                         adult_fee = Decimal(str(fee_obj.adult_fee))
#                         fee_total = adult_fee * Decimal(str(total_adults)) * Decimal(str(nights))
#                         sum_park_fees += fee_total
#                         breakdown_items.append({
#                             "day_number": day_num,
#                             "date_display": date_display,
#                             "category": "PARK_FEE",
#                             "item_title": f"{destination.name} — Adult {cat_label}",
#                             "item_description": f"{season_name} | {residency.replace('_', ' ')} | {nights} night{'s' if nights > 1 else ''}",
#                             "unit_price": adult_fee,
#                             "quantity": Decimal(str(total_adults * nights)),
#                             "unit_label": "pax-night",
#                             "line_total": fee_total,
#                             "sort_order": SORT_ORDER_MAP["PARK_FEE"],
#                         })

#                     # Child fee
#                     if total_children > 0 and fee_obj.child_fee:
#                         child_fee = Decimal(str(fee_obj.child_fee))
#                         fee_total = child_fee * Decimal(str(total_children)) * Decimal(str(nights))
#                         sum_park_fees += fee_total
#                         breakdown_items.append({
#                             "day_number": day_num,
#                             "date_display": date_display,
#                             "category": "PARK_FEE",
#                             "item_title": f"{destination.name} — Child {cat_label}",
#                             "item_description": f"{season_name} | {residency.replace('_', ' ')} | {nights} night{'s' if nights > 1 else ''}",
#                             "unit_price": child_fee,
#                             "quantity": Decimal(str(total_children * nights)),
#                             "unit_label": "pax-night",
#                             "line_total": fee_total,
#                             "sort_order": SORT_ORDER_MAP["PARK_FEE"],
#                         })

#         # --- D. ACTIVITIES (Optional + Transit) ---
#         activities = day.day_activities.all()
#         for act in activities:
#             act_title = act.activity_type.title if act.activity_type else "Activity"

#             # Optional activity price
#             if act.is_optional and act.optional_activity_price:
#                 opt_price = Decimal(str(act.optional_activity_price))
#                 sum_activities += opt_price
#                 breakdown_items.append({
#                     "day_number": day_num,
#                     "date_display": date_display,
#                     "category": "ACTIVITY",
#                     "item_title": f"{act_title} (Optional)",
#                     "item_description": f"{act.get_moment_display() if hasattr(act, 'get_moment_display') else act.moment} | {act.price_per or 'Per Group'}",
#                     "unit_price": opt_price,
#                     "quantity": Decimal("1"),
#                     "unit_label": "total",
#                     "line_total": opt_price,
#                     "sort_order": SORT_ORDER_MAP["ACTIVITY"],
#                 })

#             # Transit fee
#             if act.transit_fee_included and act.transit_fee:
#                 transit = Decimal(str(act.transit_fee))
#                 sum_activities += transit
#                 breakdown_items.append({
#                     "day_number": day_num,
#                     "date_display": date_display,
#                     "category": "ACTIVITY",
#                     "item_title": f"{act_title} — Transit Fee",
#                     "item_description": f"{act.transit_fee_per or 'Per Group'}",
#                     "unit_price": transit,
#                     "quantity": Decimal("1"),
#                     "unit_label": "total",
#                     "line_total": transit,
#                     "sort_order": SORT_ORDER_MAP["ACTIVITY"],
#                 })

#         # --- E. OPTIONAL MEALS ---
#         optional_meals = day.day_optionals_meal.all()
#         for meal in optional_meals:
#             if meal.is_optional and meal.price:
#                 meal_price = Decimal(str(meal.price))
#                 meal_total = meal_price * Decimal(str(total_travellers))
#                 sum_meals += meal_total
#                 meal_name = meal.meal.name if meal.meal else "Optional Meal"
#                 breakdown_items.append({
#                     "day_number": day_num,
#                     "date_display": date_display,
#                     "category": "OPTIONAL_MEAL",
#                     "item_title": meal_name,
#                     "item_description": f"Optional meal for {total_travellers} pax",
#                     "unit_price": meal_price,
#                     "quantity": Decimal(str(total_travellers)),
#                     "unit_label": "pax",
#                     "line_total": meal_total,
#                     "sort_order": SORT_ORDER_MAP["OPTIONAL_MEAL"],
#                 })

#     # ==========================================
#     # VEHICLE RENTAL (All Days)
#     # ==========================================
#     vehicles_needed = max(1, math.ceil(total_travellers / 6)) if total_travellers > 0 else 1
#     daily_rate = _get_vehicle_daily_rate()
#     vehicle_total = Decimal(str(vehicles_needed)) * Decimal(str(total_tour_days)) * daily_rate

#     breakdown_items.append({
#         "day_number": 0,
#         "date_display": f"All {total_tour_days} Days",
#         "category": "VEHICLE",
#         "item_title": f"4WD Safari Vehicle (Land Cruiser)",
#         "item_description": f"{vehicles_needed} vehicle{'s' if vehicles_needed > 1 else ''} × {total_tour_days} days",
#         "unit_price": daily_rate,
#         "quantity": Decimal(str(vehicles_needed * total_tour_days)),
#         "unit_label": "vehicle-day",
#         "line_total": vehicle_total,
#         "sort_order": SORT_ORDER_MAP["VEHICLE"],
#     })

#     # ==========================================
#     # CALCULATE TOTALS
#     # ==========================================
#     subtotal_net = (
#         sum_accommodation + sum_park_fees + sum_concession +
#         vehicle_total + sum_activities + sum_meals
#     )

#     commission_amount = (subtotal_net * commission_pct) / Decimal("100")
#     grand_total = subtotal_net + commission_amount
#     price_per_person = (grand_total / Decimal(str(total_travellers))) if total_travellers > 0 else Decimal("0.00")

#     # ==========================================
#     # SAVE TO DATABASE (Atomic)
#     # ==========================================
#     with transaction.atomic():
#         # 1. Delete old snapshot (Overwrite - no versioning)
#         ItineraryPricingSnapshot.objects.filter(version=itinerary_version).delete()

#         # 2. Create new snapshot
#         snapshot = ItineraryPricingSnapshot.objects.create(
#             version=itinerary_version,
#             total_accommodation=sum_accommodation,
#             total_park_fees=sum_park_fees,
#             total_concession_fees=sum_concession,
#             total_transport_vehicle=vehicle_total,
#             total_activities=sum_activities,
#             total_optional_meals=sum_meals,
#             subtotal_net=subtotal_net,
#             commission_percentage=commission_pct,
#             commission_amount=commission_amount,
#             grand_total=grand_total,
#             price_per_person=price_per_person,
#             generated_by=current_user,
#         )

#         # 3. Create breakdown items in bulk
#         items_to_create = []
#         for item_data in breakdown_items:
#             items_to_create.append(
#                 ItineraryPricingBreakdownItem(snapshot=snapshot, **item_data)
#             )
        
#         if items_to_create:
#             ItineraryPricingBreakdownItem.objects.bulk_create(items_to_create)


#         day_queryset = MainDayByDayItinerary.objects.filter(
#             version=itinerary_version
#         ).select_related("destination").order_by("day_number")

#         map_success = generate_and_save_safari_map(snapshot=snapshot, days_queryset=day_queryset)

#         if map_success:
#             print("✅ Safari map generated and saved!")
#         else:
#             print("⚠️ Map generation failed, but itinerary saved successfully")

#         # 4. Update ClientRequestInformation summary fields
#         client_request.safari_grand_total = grand_total
#         client_request.price_per_personal = price_per_person
#         client_request.save(update_fields=["safari_grand_total", "price_per_personal"])

#     return snapshot








import math
from Itinerary.season_match import pick_season
from dataclasses import dataclass, field, replace
from typing import NamedTuple
from datetime import timedelta
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from Itinerary.mapboxlogic import generate_and_save_safari_map

from Itinerary.models import (
    MainDayByDayItinerary,
    SelectedDayRoom,
    ItineraryPricingSnapshot,
    ItineraryPricingBreakdownItem,
    AlternativeAccommodation,
)
from Activities.models import Activity
from Meal.models import OptionalMeal
from Accommodation.models import AccommodationSeason, RoomRate
from Destinations.models import DestinationSeason, DestinationFee
from Clients.models import ClientRequestInformation
from Configuration.models import ConfigurationData

from Clients.utils.residency import is_eac_country, determine_residency


SORT_ORDER_MAP = {
    "ACCOMMODATION": 1, "CONCESSION": 2, "PARK_FEE": 3,
    "ACTIVITY": 4, "OPTIONAL_MEAL": 5,
    "VEHICLE": 1, "COMMISSION": 2,
}


# ==========================================
# HELPERS (badilisha zote kutumia per-traveller)
# ==========================================

def _get_traveller_totals(travellers):
    """Return (total, adults, children) — INFANT excluded."""
    total = 0
    adults = 0
    children = 0
    for t in travellers:
        if t.age_category == "INFANT":
            continue
        n = getattr(t, "number", 1) or 1
        total += n
        if t.age_category == "ADULT":
            adults += n
        elif t.age_category == "CHILD":
            children += n
    return total, adults, children


def _vehicle_days(days, total_tour_days):
    """Days the safari vehicle is charged: every tour day except days spent only at a Beach destination
    (e.g. Zanzibar; the transfer there is its own activity/flight). Returns (vehicle days, beach days)."""
    beach, other = set(), set()
    for d in days:
        span = range(d.day_number, d.day_number + max(d.nights_number or 1, 1))
        dest = getattr(d, "destination", None)
        (beach if dest is not None and getattr(dest, "destination_type", "") == "Beach" else other).update(span)
    beach_only = {n for n in beach - other if 1 <= n <= total_tour_days}
    return total_tour_days - len(beach_only), len(beach_only)


def _get_vehicles_needed(total_travellers):
    if total_travellers <= 0:
        return 1
    return max(1, math.ceil(total_travellers / 6))


def _determine_accommodation_season(accommodation, tour_date, company=None):
    # Year-aware: a season dated for the tour's year wins over an every-year one (Itinerary/season_match.py).
    # company=None: SafariGen's seasons; a company: only that company's own (contract) seasons for the lodge.
    if not tour_date or not accommodation:
        return None
    return pick_season(AccommodationSeason.objects.filter(accommodation=accommodation, company=company), tour_date)


def _quote_company(client_request):
    return getattr(getattr(client_request, "client_requested", None), "company", None)


def _room_rate_for(room_type, accommodation, day_date, meals, residents, company):
    """The room's price for the night, and whether it's the company's own.
    1. The quote's company's own rates for this lodge (its contract seasons, then its all-year rate).
    2. Else SafariGen's rates (SafariGen's seasons) — also for rooms or seasons the company didn't type.
    Returns (rate or None, season used for SafariGen's lookup, is_company_rate)."""
    acc_season = _determine_accommodation_season(accommodation, day_date)
    if company is not None:
        co_season = _determine_accommodation_season(accommodation, day_date, company)
        rate = _get_room_rate(room_type, co_season, meals, residents, company=company)
        if rate:
            return rate, acc_season, True
    return _get_room_rate(room_type, acc_season, meals, residents), acc_season, False


def _determine_destination_season(destination, tour_date):
    if not tour_date or not destination:
        return None
    return pick_season(DestinationSeason.objects.filter(destination=destination), tour_date)


# Meals each lodge meal plan includes. B = breakfast, L = lunch, D = dinner.
PLAN_COVERS = {"BB": {"B"}, "HB": {"B", "D"}, "FB": {"B", "L", "D"}, "AI": {"B", "L", "D"}}
PLAN_ORDER = ["BB", "HB", "FB", "AI"]


def _meal_set(value):
    """The day's included meals ("Breakfast, Lunch, Dinner" or a list) as a set like {"B", "L", "D"}."""
    if not value:
        return set()
    parts = value if isinstance(value, (list, tuple)) else str(value).split(",")
    out = set()
    for p in parts:
        p = str(p).strip().lower()
        if p.startswith("break"):
            out.add("B")
        elif p.startswith("lunch"):
            out.add("L")
        elif p.startswith("dinner"):
            out.add("D")
    return out


def _pick_plan(rates, meals):
    """From one group of rates (same room, season, resident flag), the meal plan for the day's meals:
    the cheapest plan that includes every meal listed (BB < HB < FB < AI). With one plan only, that one.
    Returns (rate, covers_meals)."""
    plans = {}
    for r in rates:
        plans.setdefault(r.meal_plan, r)
    if not plans:
        return None, False
    if len(plans) == 1:
        r = next(iter(plans.values()))
        return r, meals <= PLAN_COVERS.get(r.meal_plan, set())
    for code in PLAN_ORDER:
        if code in plans and meals <= PLAN_COVERS[code]:
            return plans[code], True
    for code in reversed(PLAN_ORDER):              # none includes all the meals: the most inclusive
        if code in plans:
            return plans[code], False
    return next(iter(plans.values())), False


def _get_room_rate(room_type, season, meals=frozenset(), residents=False, company=None):
    """The room's price for this night: this season's price, else the all-year price, else None (missing).
    With several meal plans, the one matching the day's meals (_pick_plan). Resident prices are tried
    first when every paying traveller is a resident (`residents`), falling back to the normal price.
    (It used to take *any* rate, e.g. a January BB price for a July full-board night.)"""
    # company=None: SafariGen's rates only; a company: only that company's own rates
    rates = list(RoomRate.objects.filter(room_type=room_type, company=company))
    groups = []
    if season:
        if residents:
            groups.append([r for r in rates if r.season_id == season.id and r.for_residents])
        groups.append([r for r in rates if r.season_id == season.id and not r.for_residents])
    if residents:
        groups.append([r for r in rates if r.season_id is None and r.for_residents])
    groups.append([r for r in rates if r.season_id is None and not r.for_residents])
    fallback = None
    for g in groups:
        rate, covers = _pick_plan(g, set(meals))
        if rate is None:
            continue
        if covers:
            return rate
        fallback = fallback or rate
        if season and (rate.season_id == season.id):
            # this season has prices, just not one covering every meal: don't fall to all-year
            return rate
    return fallback


def _format_date_display(start_date, day_number, nights):
    if not start_date:
        return ""
    day_date = start_date + timedelta(days=day_number - 1)
    if nights <= 1:
        return day_date.strftime("%d %b %Y")
    end_date = day_date + timedelta(days=nights - 1)
    if day_date.month == end_date.month:
        return f"{day_date.day}-{end_date.day} {day_date.strftime('%b %Y')}"
    return f"{day_date.strftime('%d %b')} - {end_date.strftime('%d %b %Y')}"




def vehicle_daily_rate_for(client_request=None):
    """
    Price of one safari vehicle per day for this tour request, and where it came from.

    1. The tour company's own price (Company.vehicle_rate_per_day), if set.
    2. Otherwise the SafariGen-wide default (first ConfigurationData row).
    3. Otherwise there is no price: returns (0, "missing") and the quote can't be saved
       (it used to silently use $250 — review issue 4).

    Used by the pricing engine AND the live price preview, so they always agree.
    Returns (Decimal rate, source) with source "company", "default" or "missing".
    """
    company = None
    if client_request is not None:
        client = getattr(client_request, "client_requested", None)
        company = getattr(client, "company", None) if client else None
    if company is not None and company.vehicle_rate_per_day is not None:
        return Decimal(str(company.vehicle_rate_per_day)), "company"

    config = ConfigurationData.objects.first()
    if config and config.vehicle_rent_pricing:
        return Decimal(str(config.vehicle_rent_pricing)), "default"
    return Decimal("0.00"), "missing"


def _get_vehicle_daily_rate(client_request=None):
    return vehicle_daily_rate_for(client_request)[0]


# ==========================================
# ACTIVITY PRICE ENGINE (matches frontend)
# ==========================================

def _compute_activity_line_total(act, total_travellers, vehicles_needed):
    """
    Activity total = base_price × multiplier_by_price_per
    Matches frontend logic exactly.
    """
    base = Decimal("0")
    if act.is_optional and act.optional_activity_price:
        base = Decimal(str(act.optional_activity_price))
    elif act.optional_activity_price:
        base = Decimal(str(act.optional_activity_price))

    if base <= 0:
        return Decimal("0"), ""

    per = (act.price_per or "PerGroup")
    if per == "PerPersonal":
        multiplier = Decimal(str(total_travellers))
    elif per == "PerVehicle":
        multiplier = Decimal(str(vehicles_needed))
    else:  # PerGroup
        multiplier = Decimal("1")

    return base * multiplier, f"{per} × {int(multiplier)}"


def _compute_transit_line_total(act, total_travellers, vehicles_needed):
    if not (act.transit_fee_included and act.transit_fee):
        return Decimal("0"), ""

    base = Decimal(str(act.transit_fee))
    per = (act.transit_fee_per or "Pax")

    if per == "Pax":
        multiplier = Decimal(str(total_travellers))
    elif per == "Vehicle":
        multiplier = Decimal(str(vehicles_needed))
    else:  # Group
        multiplier = Decimal("1")

    return base * multiplier, f"{per} × {int(multiplier)}"


# ==========================================
# MAIN ENGINE
# ==========================================

@dataclass
class PricingDay:
    """One itinerary row as the engine sees it (from the database or a draft)."""
    day_number: int
    nights_number: int
    destination: object = None
    accommodation: object = None
    rooms: list = field(default_factory=list)        # objects with .room_type, .quantity
    activities: list = field(default_factory=list)   # Activity-like objects
    meals: list = field(default_factory=list)        # OptionalMeal-like objects
    included_meals: object = ""                      # "Breakfast, Lunch, Dinner" or a list: picks the meal plan
    alternatives: list = field(default_factory=list) # PricingAlternative: other lodges offered for this day

    @classmethod
    def from_model(cls, day):
        return cls(
            day_number=day.day_number,
            nights_number=day.nights_number,
            destination=day.destination,
            accommodation=day.accommodation,
            rooms=list(day.selected_rooms.all()),
            activities=list(day.day_activities.all()),
            meals=list(day.day_optionals_meal.all()),
            included_meals=day.included_meals or "",
            alternatives=[PricingAlternative(a.accommodation, list(a.rooms.all()), a.position)
                          for a in day.alternatives.all()],
        )


@dataclass
class PricingAlternative:
    """Another lodge offered for a day (Itinerary.AlternativeAccommodation): lodge + its rooms."""
    accommodation: object
    rooms: list = field(default_factory=list)        # objects with .room_type, .quantity
    position: int = 0


@dataclass
class PricingResult:
    total_travellers: int
    vehicles_needed: int
    total_tour_days: int
    vehicle_daily_rate: Decimal
    vehicle_rate_source: str
    sum_accommodation: Decimal
    sum_park_fees: Decimal
    sum_park_vat: Decimal
    sum_concession: Decimal
    vehicle_total: Decimal
    sum_activities: Decimal
    sum_meals: Decimal
    subtotal_net: Decimal
    commission_pct: Decimal
    commission_amount: Decimal
    grand_total: Decimal
    price_per_person: Decimal
    breakdown_items: list
    missing: list = field(default_factory=list)   # prices that don't exist -> quote can't be saved
    notes: list = field(default_factory=list)     # warnings that don't stop saving (e.g. child price not set)
    vehicle_days: int = 0                         # tour days minus beach-only days
    discount_amount: Decimal = Decimal("0.00")    # off the final price (after commission)
    discount_label: str = ""
    # Alternative lodges: [{day_number, position, accommodation_id, name, difference}], difference =
    # change of the guest's grand total if this lodge (and its rooms) replaced the day's lodge.
    alternatives: list = field(default_factory=list)


class MissingPricesError(ValueError):
    """Raised when saving a quote that needs prices nobody has entered."""

    def __init__(self, missing):
        self.missing = missing
        super().__init__("; ".join(m["message"] for m in missing))


def discount_for(discount_type, value, reason, total):
    """(amount, label) of a quote discount: PERCENT of `total` or a fixed AMOUNT, never more than the total."""
    value = Decimal(str(value or 0))
    total = Decimal(str(total or 0))
    if value <= 0 or total <= 0 or discount_type not in ("PERCENT", "AMOUNT"):
        return Decimal("0.00"), ""
    if discount_type == "PERCENT":
        pct = min(value, Decimal("100"))
        amount = total * pct / Decimal("100")
        what = f"{pct.normalize():f}% discount"
    else:
        amount = min(value, total)
        what = "Discount"
    reason = (reason or "").strip()
    return amount.quantize(Decimal("0.01")), f"{what} ({reason})" if reason else what


def compute_pricing(client_request, days, travellers, tour_start_date, commission_percentage=0, discount=None,
                    with_alternatives=True):
    """discount: (type, value, reason) — see discount_for(). Taken off after commission."""
    """
    THE price calculation. Reads rates from the database, writes nothing.

    Used both when a quote is saved (calculate_and_save_pricing_snapshot) and for the
    live price while a quote is being built (price preview endpoint), so the two always
    give the same number.

    client_request: for the guest's country (residency) and company (vehicle price)
    days: list of PricingDay
    travellers: objects with .age_category, .number, .is_resident
    """
    commission_pct = Decimal(str(commission_percentage or 0))
    travellers = list(travellers)
    days = sorted(days, key=lambda d: d.day_number)

    total_travellers, total_adults, total_children = _get_traveller_totals(travellers)
    vehicles_needed = _get_vehicles_needed(total_travellers)

    # Totals (per-traveller-aware)
    sum_accommodation = Decimal("0.00")
    sum_park_fees = Decimal("0.00")  # includes the VAT on them
    sum_park_vat = Decimal("0.00")
    rescue_charged = set()  # destinations whose rescue fee is already on the quote (TANAPA: per person per trip)
    sum_concession = Decimal("0.00")
    sum_activities = Decimal("0.00")
    sum_meals = Decimal("0.00")
    breakdown_items = []
    missing = []          # prices the quote needs that nobody has entered

    notes = []

    def _missing(kind, day_num, date_display, message, fix):
        missing.append({"kind": kind, "day_number": day_num, "date_display": date_display,
                        "message": message, "fix": fix})

    # Total tour days (for vehicle)
    total_tour_days = 0
    for day in days:
        end_span = day.day_number + day.nights_number - 1
        if end_span > total_tour_days:
            total_tour_days = end_span

    # Split travellers by residency for park/concession
    traveller_buckets = {"RESIDENT": {"adults": 0, "children": 0, "travellers": []},
                         "EAC_MEMBER": {"adults": 0, "children": 0, "travellers": []},
                         "NON_RESIDENT": {"adults": 0, "children": 0, "travellers": []}}

    for t in travellers:
        if t.age_category == "INFANT":
            continue
        n = getattr(t, "number", 1) or 1
        residency = determine_residency(t, client_request)
        if residency not in traveller_buckets:
            residency = "NON_RESIDENT"
        if t.age_category == "ADULT":
            traveller_buckets[residency]["adults"] += n
        elif t.age_category == "CHILD":
            traveller_buckets[residency]["children"] += n

    # -------------------------------------
    # LOOP
    # -------------------------------------
    for day in days:
        day_num = day.day_number
        nights = day.nights_number
        destination = day.destination
        accommodation = day.accommodation
        date_display = _format_date_display(tour_start_date, day_num, nights)
        day_date = (tour_start_date + timedelta(days=day_num - 1)) if tour_start_date else None

        # --- A. ACCOMMODATION ---
        if accommodation:
            acc_season = _determine_accommodation_season(accommodation, day_date)
            quote_company = _quote_company(client_request)
            season_name = acc_season.name if acc_season else "All Year"

            share_room = None    # (capacity, price, room name, meal plan) of the biggest room booked
            day_meals = _meal_set(day.included_meals)
            paying_all = sum(bk["adults"] + bk["children"] for bk in traveller_buckets.values())
            non_res = traveller_buckets.get("NON_RESIDENT", {"adults": 0, "children": 0})
            residents_only = paying_all > 0 and (non_res["adults"] + non_res["children"]) == 0
            for sr in day.rooms:
                rate_obj, acc_season, company_rate = _room_rate_for(
                    sr.room_type, accommodation, day_date, day_meals, residents_only, quote_company)
                if not rate_obj:
                    _missing(
                        "ROOM_RATE", day_num, date_display,
                        f"{accommodation.name} — {sr.room_type.name}: no price for {date_display}"
                        + (f" ({acc_season.name})" if acc_season else " (no season covers this date)")
                        + " and no all-year price.",
                        (f"Accommodations → {accommodation.name} → Your rates" if accommodation.company_id
                         else f"Admin → Lodges & hotels → {accommodation.name} → Room types → prices, "
                              f"or your own rate in Accommodations → {accommodation.name} → Your rates"),
                    )
                    continue
                # Name the season whose price was actually used.
                season_name = rate_obj.season.name if rate_obj.season_id else "All Year"
                unit_price = Decimal(str(rate_obj.price_per_night))
                qty = Decimal(str(sr.quantity))
                line_total = unit_price * qty * Decimal(str(nights))
                sum_accommodation += line_total

                meal_plan = (
                    rate_obj.get_meal_plan_display()
                    if hasattr(rate_obj, "get_meal_plan_display")
                    else rate_obj.meal_plan
                )
                cap = sr.room_type.capacity or 2
                if share_room is None or cap > share_room[0]:
                    share_room = (cap, unit_price, sr.room_type.name, rate_obj.meal_plan)
                breakdown_items.append({
                    "day_number": day_num,
                    "date_display": date_display,
                    "category": "ACCOMMODATION",
                    "item_title": f"{accommodation.name} — {sr.room_type.name}",
                    "item_description": f"{meal_plan} | {season_name}"
                                        + (" | Resident price" if rate_obj.for_residents else "")
                                        + (" | Your company rate" if company_rate else "")
                                        + f" | {nights} night{'s' if nights > 1 else ''}",
                    "unit_price": unit_price,
                    "quantity": qty * Decimal(str(nights)),
                    "unit_label": "room-night" if nights > 1 else "room",
                    "line_total": line_total,
                    "sort_order": SORT_ORDER_MAP["ACCOMMODATION"],
                })

            # --- A1. LODGE LEVY (per adult and child per night, infants free) ---
            levy = accommodation.levy_per_person_night
            if levy and Decimal(str(levy)) > 0 and paying_all > 0:
                levy = Decimal(str(levy))
                levy_total = levy * Decimal(paying_all) * Decimal(str(nights))
                sum_accommodation += levy_total
                breakdown_items.append({
                    "day_number": day_num,
                    "date_display": date_display,
                    "category": "ACCOMMODATION",
                    "item_title": f"{accommodation.name} — {(accommodation.levy_label or '').strip() or 'Levy'}",
                    "item_description": f"per person per night | {paying_all} guest{'s' if paying_all > 1 else ''}"
                                        f" | {nights} night{'s' if nights > 1 else ''}",
                    "unit_price": levy,
                    "quantity": Decimal(paying_all * nights),
                    "unit_label": "pax-night",
                    "line_total": levy_total,
                    "sort_order": SORT_ORDER_MAP["ACCOMMODATION"],
                })

            # --- A2. CHILD SHARING A ROOM ---
            # Room prices are per room. Children fill free beds of the booked rooms first; a child with
            # no bed left sleeps with adults and pays accommodation.child_sharing_percent of one
            # person's share (room price ÷ 2) of the biggest room booked, per night. Infants are free.
            all_adults = sum(bk["adults"] for bk in traveller_buckets.values())
            all_children = sum(bk["children"] for bk in traveller_buckets.values())
            if all_children and day.rooms:
                beds = sum((sr.room_type.capacity or 2) * sr.quantity for sr in day.rooms)
                sharing = min(all_children, max(0, all_adults + all_children - beds))
                pct = accommodation.child_sharing_percent
                if sharing and pct is None:
                    notes.append({
                        "kind": "CHILD_PRICE", "day_number": day_num, "date_display": date_display,
                        "message": f"{accommodation.name}: {sharing} child{'ren' if sharing > 1 else ''} share"
                                   f"{'' if sharing > 1 else 's'} a room with adults, but this lodge has no child "
                                   f"price yet, so {'they are' if sharing > 1 else 'the child is'} free in this quote.",
                        "fix": f"Admin → Lodges & hotels → {accommodation.name} → Children",
                    })
                elif sharing and pct > 0 and share_room is not None:
                    _cap, room_price, room_name, plan = share_room
                    child_unit = (room_price / Decimal("2") * Decimal(str(pct)) / Decimal("100")).quantize(Decimal("0.01"))
                    child_total = child_unit * Decimal(sharing) * Decimal(str(nights))
                    sum_accommodation += child_total
                    breakdown_items.append({
                        "day_number": day_num,
                        "date_display": date_display,
                        "category": "ACCOMMODATION",
                        "item_title": f"{accommodation.name} — child sharing ({sharing} child{'ren' if sharing > 1 else ''})",
                        "item_description": f"{pct.normalize()}% of an adult's share of the {room_name} ({plan}) | "
                                            f"{nights} night{'s' if nights > 1 else ''}",
                        "unit_price": child_unit,
                        "quantity": Decimal(sharing * nights),
                        "unit_label": "child-night",
                        "line_total": child_total,
                        "sort_order": SORT_ORDER_MAP["ACCOMMODATION"],
                    })

            # --- B. CONCESSION (per residency bucket) ---
            if accommodation.park_status == "InsidePark":
                for residency_label, bucket in traveller_buckets.items():
                    is_resident_rate = residency_label in ("RESIDENT", "EAC_MEMBER")
                    adult_rate = Decimal(str(
                        (accommodation.concession_fee_adult_resident if is_resident_rate
                         else accommodation.concession_fee_adult_non_resident) or 0
                    ))
                    child_rate = Decimal(str(
                        (accommodation.concession_fee_child_resident if is_resident_rate
                         else accommodation.concession_fee_child_non_resident) or 0
                    ))

                    if bucket["adults"] > 0 and adult_rate > 0:
                        conc = adult_rate * Decimal(str(bucket["adults"])) * Decimal(str(nights))
                        sum_concession += conc
                        breakdown_items.append({
                            "day_number": day_num, "date_display": date_display,
                            "category": "CONCESSION",
                            "item_title": f"{accommodation.name} — Adult Concession",
                            "item_description": f"Inside Park | {residency_label} | {nights} night{'s' if nights > 1 else ''}",
                            "unit_price": adult_rate,
                            "quantity": Decimal(str(bucket["adults"] * nights)),
                            "unit_label": "pax-night",
                            "line_total": conc,
                            "sort_order": SORT_ORDER_MAP["CONCESSION"],
                        })

                    if bucket["children"] > 0 and child_rate > 0:
                        conc = child_rate * Decimal(str(bucket["children"])) * Decimal(str(nights))
                        sum_concession += conc
                        breakdown_items.append({
                            "day_number": day_num, "date_display": date_display,
                            "category": "CONCESSION",
                            "item_title": f"{accommodation.name} — Child Concession",
                            "item_description": f"Inside Park | {residency_label} | {nights} night{'s' if nights > 1 else ''}",
                            "unit_price": child_rate,
                            "quantity": Decimal(str(bucket["children"] * nights)),
                            "unit_label": "pax-night",
                            "line_total": conc,
                            "sort_order": SORT_ORDER_MAP["CONCESSION"],
                        })

        # --- C. PARK / RESCUE FEES ---
        if destination and destination.destination_type in ("Park", "Mountain"):
            dest_season = _determine_destination_season(destination, day_date)
            season_name = dest_season.season_name if dest_season else "All Year"
            day_fees = Decimal("0.00")  # park + rescue fees of this day, before VAT

            for fee_category, cat_label in [("ParkFee", "Park Entry Fee"), ("RescueFee", "Rescue Fee")]:
                for residency_label, bucket in traveller_buckets.items():
                    if bucket["adults"] == 0 and bucket["children"] == 0:
                        continue

                    # Find fee obj — specific season, fallback to ALL_YEAR
                    fee_obj = None
                    if dest_season:
                        fee_obj = DestinationFee.objects.filter(
                            destination=destination,
                            seasons=dest_season,
                            fee_category=fee_category,
                            residency_label=residency_label,
                        ).first()
                    if not fee_obj:
                        # ALL_YEAR season: one for the date's year wins over an every-year one.
                        all_year = DestinationFee.objects.filter(
                            destination=destination,
                            seasons__season_name__iexact="ALL_YEAR",
                            fee_category=fee_category,
                            residency_label=residency_label,
                        )
                        fee_obj = (all_year.filter(seasons__year=day_date.year).first() if day_date else None) \
                            or all_year.filter(seasons__year__isnull=True).first()
                    if not fee_obj:
                        # Rescue fees only apply to mountains; a park without one is normal.
                        if fee_category == "ParkFee" or destination.destination_type == "Mountain":
                            _missing(
                                "PARK_FEE", day_num, date_display,
                                f"{destination.name}: no {cat_label.lower()} for {residency_label.replace('_', ' ').lower()} "
                                f"guests on {date_display}" + (f" ({season_name})" if dest_season else "") + ".",
                                f"Admin → Destinations → {destination.name} → Park & rescue fees",
                            )
                        continue

                    # Rescue fee is per person per TRIP, not per night: once per mountain and residency group
                    per_trip = fee_category == "RescueFee"
                    if per_trip and (destination.id, residency_label) in rescue_charged:
                        continue
                    times = 1 if per_trip else nights
                    if per_trip:
                        rescue_charged.add((destination.id, residency_label))
                    when = "per trip" if per_trip else f"{nights} night{'s' if nights > 1 else ''}"
                    unit = "pax-trip" if per_trip else "pax-night"

                    for who, count, fee in (("adults", bucket["adults"], fee_obj.adult_fee),
                                            ("children", bucket["children"], fee_obj.child_fee)):
                        if count > 0 and fee is None:
                            _missing(
                                "PARK_FEE", day_num, date_display,
                                f"{destination.name}: {cat_label.lower()} for {who} "
                                f"({residency_label.replace('_', ' ').lower()}) is empty.",
                                f"Admin → Destinations → {destination.name} → Park & rescue fees",
                            )

                    if bucket["adults"] > 0 and fee_obj.adult_fee:
                        adult_fee = Decimal(str(fee_obj.adult_fee))
                        fee_total = adult_fee * Decimal(str(bucket["adults"])) * Decimal(str(times))
                        sum_park_fees += fee_total
                        day_fees += fee_total
                        breakdown_items.append({
                            "day_number": day_num, "date_display": date_display,
                            "category": "PARK_FEE",
                            "item_title": f"{destination.name} — Adult {cat_label}",
                            "item_description": f"{season_name} | {residency_label} | {when}",
                            "unit_price": adult_fee,
                            "quantity": Decimal(str(bucket["adults"] * times)),
                            "unit_label": unit,
                            "line_total": fee_total,
                            "sort_order": SORT_ORDER_MAP["PARK_FEE"],
                        })

                    if bucket["children"] > 0 and fee_obj.child_fee:
                        child_fee = Decimal(str(fee_obj.child_fee))
                        fee_total = child_fee * Decimal(str(bucket["children"])) * Decimal(str(times))
                        sum_park_fees += fee_total
                        day_fees += fee_total
                        breakdown_items.append({
                            "day_number": day_num, "date_display": date_display,
                            "category": "PARK_FEE",
                            "item_title": f"{destination.name} — Child {cat_label}",
                            "item_description": f"{season_name} | {residency_label} | {when}",
                            "unit_price": child_fee,
                            "quantity": Decimal(str(bucket["children"] * times)),
                            "unit_label": unit,
                            "line_total": fee_total,
                            "sort_order": SORT_ORDER_MAP["PARK_FEE"],
                        })

            # VAT on this stay's park & rescue fees, as its own line (Destination.vat_percent, 18% default)
            vat_pct = Decimal(str(destination.vat_percent or 0))
            if day_fees > 0 and vat_pct > 0:
                vat_total = (day_fees * vat_pct / Decimal("100")).quantize(Decimal("0.01"))
                sum_park_fees += vat_total
                sum_park_vat += vat_total
                breakdown_items.append({
                    "day_number": day_num, "date_display": date_display,
                    "category": "PARK_FEE",
                    "item_title": f"{destination.name} — VAT on park & rescue fees ({vat_pct.normalize():f}%)",
                    "item_description": f"{vat_pct.normalize():f}% of {day_fees:,.2f}",
                    "unit_price": vat_total,
                    "quantity": Decimal("1"),
                    "unit_label": "VAT",
                    "line_total": vat_total,
                    "sort_order": SORT_ORDER_MAP["PARK_FEE"],
                })

        # --- D. ACTIVITIES ---
        for act in day.activities:
            act_title = act.activity_type.title if act.activity_type else "Activity"

            # Priced activity — optional ones, and included ones with a price (flights, transfers, guide…).
            # Included activities without a price stay free. WITH price_per multiplier.
            if act.optional_activity_price:
                line_total, per_desc = _compute_activity_line_total(
                    act, total_travellers, vehicles_needed
                )
                if line_total > 0:
                    sum_activities += line_total
                    breakdown_items.append({
                        "day_number": day_num, "date_display": date_display,
                        "category": "ACTIVITY",
                        "item_title": f"{act_title} (Optional)" if act.is_optional else act_title,
                        "item_description": f"{act.get_moment_display() if hasattr(act, 'get_moment_display') else act.moment} | {per_desc}",
                        "unit_price": Decimal(str(act.optional_activity_price)),
                        "quantity": Decimal(str(int(line_total / Decimal(str(act.optional_activity_price))))) if act.optional_activity_price else Decimal("1"),
                        "unit_label": "total",
                        "line_total": line_total,
                        "sort_order": SORT_ORDER_MAP["ACTIVITY"],
                    })

            # Fee per vehicle on the activity type (e.g. Ngorongoro crater service fee), charged
            # whether the activity is included or optional. Counted in park fees, no park VAT.
            vfee = getattr(act.activity_type, "vehicle_fee", None) if act.activity_type else None
            if vfee and Decimal(str(vfee)) > 0:
                vfee = Decimal(str(vfee))
                fee_total = vfee * Decimal(vehicles_needed)
                sum_park_fees += fee_total
                label = (act.activity_type.vehicle_fee_label or "").strip() or "Fee per vehicle"
                breakdown_items.append({
                    "day_number": day_num, "date_display": date_display,
                    "category": "PARK_FEE",
                    "item_title": f"{act_title} — {label}",
                    "item_description": f"per vehicle | {vehicles_needed} vehicle{'s' if vehicles_needed > 1 else ''}",
                    "unit_price": vfee,
                    "quantity": Decimal(vehicles_needed),
                    "unit_label": "vehicle",
                    "line_total": fee_total,
                    "sort_order": SORT_ORDER_MAP["PARK_FEE"],
                })

            # Transit — WITH transit_fee_per multiplier
            if act.transit_fee_included and act.transit_fee:
                line_total, per_desc = _compute_transit_line_total(
                    act, total_travellers, vehicles_needed
                )
                if line_total > 0:
                    sum_activities += line_total
                    breakdown_items.append({
                        "day_number": day_num, "date_display": date_display,
                        "category": "ACTIVITY",
                        "item_title": f"{act_title} — Transit Fee",
                        "item_description": per_desc,
                        "unit_price": Decimal(str(act.transit_fee)),
                        "quantity": Decimal(str(int(line_total / Decimal(str(act.transit_fee))))) if act.transit_fee else Decimal("1"),
                        "unit_label": "total",
                        "line_total": line_total,
                        "sort_order": SORT_ORDER_MAP["ACTIVITY"],
                    })

        # --- E. OPTIONAL MEALS ---
        for meal in day.meals:
            if not (meal.is_optional and meal.price):
                continue
            meal_price = Decimal(str(meal.price))
            meal_total = meal_price * Decimal(str(total_travellers))
            sum_meals += meal_total
            meal_name = meal.meal.name if meal.meal else "Optional Meal"
            breakdown_items.append({
                "day_number": day_num, "date_display": date_display,
                "category": "OPTIONAL_MEAL",
                "item_title": meal_name,
                "item_description": f"Optional meal for {total_travellers} pax",
                "unit_price": meal_price,
                "quantity": Decimal(str(total_travellers)),
                "unit_label": "pax",
                "line_total": meal_total,
                "sort_order": SORT_ORDER_MAP["OPTIONAL_MEAL"],
            })

    # ==========================================
    # VEHICLE (all days)
    # ==========================================
    daily_rate, rate_source = vehicle_daily_rate_for(client_request)
    if rate_source == "missing":
        if total_tour_days > 0:
            company = getattr(getattr(client_request, "client_requested", None), "company", None)
            _missing(
                "VEHICLE", 0, f"All {total_tour_days} Days",
                f"No vehicle price per day is set for {getattr(company, 'name', 'this company')} "
                "and there is no SafariGen default.",
                "Company → Edit → Pricing, or Admin → Settings → Default vehicle price",
            )
    # No safari vehicle on beach days (Destination type Beach), see _vehicle_days.
    vehicle_days, beach_days = _vehicle_days(days, total_tour_days)
    vehicle_total = (
        Decimal(str(vehicles_needed))
        * Decimal(str(vehicle_days))
        * daily_rate
    )
    breakdown_items.append({
        "day_number": 0,
        "date_display": f"{vehicle_days} of {total_tour_days} Days" if beach_days else f"All {total_tour_days} Days",
        "category": "VEHICLE",
        "item_title": "4WD Safari Vehicle (Land Cruiser)",
        "item_description": f"{vehicles_needed} vehicle{'s' if vehicles_needed > 1 else ''} × {vehicle_days} days"
                            + (f" (no vehicle on {beach_days} beach day{'s' if beach_days > 1 else ''})" if beach_days else ""),
        "unit_price": daily_rate,
        "quantity": Decimal(str(vehicles_needed * vehicle_days)),
        "unit_label": "vehicle-day",
        "line_total": vehicle_total,
        "sort_order": SORT_ORDER_MAP["VEHICLE"],
    })

    # ==========================================
    # TOTALS
    # ==========================================
    subtotal_net = (
        sum_accommodation + sum_park_fees + sum_concession
        + vehicle_total + sum_activities + sum_meals
    )
    commission_amount = (subtotal_net * commission_pct) / Decimal("100")
    grand_total = subtotal_net + commission_amount
    discount_amount, discount_label = discount_for(*(discount or ("", 0, "")), grand_total)
    grand_total = grand_total - discount_amount
    price_per_person = (
        (grand_total / Decimal(str(total_travellers)))
        if total_travellers > 0 else Decimal("0.00")
    )


    alternatives = []
    if with_alternatives:
        alternatives = _price_alternatives(client_request, days, travellers, tour_start_date,
                                           commission_percentage, discount, grand_total, missing)

    return PricingResult(
        alternatives=alternatives,
        total_travellers=total_travellers,
        vehicles_needed=vehicles_needed,
        total_tour_days=total_tour_days,
        vehicle_days=vehicle_days,
        discount_amount=discount_amount,
        discount_label=discount_label,
        vehicle_daily_rate=daily_rate,
        vehicle_rate_source=rate_source,
        sum_accommodation=sum_accommodation,
        sum_park_fees=sum_park_fees,
        sum_park_vat=sum_park_vat,
        sum_concession=sum_concession,
        vehicle_total=vehicle_total,
        sum_activities=sum_activities,
        sum_meals=sum_meals,
        subtotal_net=subtotal_net,
        commission_pct=commission_pct,
        commission_amount=commission_amount,
        grand_total=grand_total,
        price_per_person=price_per_person,
        breakdown_items=breakdown_items,
        missing=missing,
        notes=notes,
    )


def _price_alternatives(client_request, days, travellers, tour_start_date, commission_percentage, discount,
                        grand_total, missing):
    """Price each alternative lodge: the whole quote again with that day's lodge and rooms swapped.

    The difference of the two grand totals is what the guest's price would change by, with
    commission, discount, concession fees, levies and child sharing exactly as for the main lodge.
    An alternative that needs prices nobody entered adds them to `missing` (the quote can't be
    saved until they're added or the alternative is removed).
    """
    out = []
    seen = {m["message"] for m in missing}
    plain = [replace(d, alternatives=[]) for d in days]
    for i, day in enumerate(days):
        for alt in day.alternatives:
            if alt.accommodation is None:
                continue
            date_display = _format_date_display(tour_start_date, day.day_number, day.nights_number)
            entry = {"day_number": day.day_number, "position": alt.position,
                     "accommodation_id": alt.accommodation.id, "name": alt.accommodation.name, "difference": None}
            out.append(entry)
            if not alt.rooms:
                missing.append({"kind": "ALTERNATIVE_ROOMS", "day_number": day.day_number, "date_display": date_display,
                                "message": f"Alternative {alt.accommodation.name}: choose its rooms.",
                                "fix": f"Day {day.day_number} → Alternative lodge → rooms"})
                continue
            variant = list(plain)
            variant[i] = replace(plain[i], accommodation=alt.accommodation, rooms=alt.rooms)
            r = compute_pricing(client_request, variant, travellers, tour_start_date, commission_percentage,
                                discount=discount, with_alternatives=False)
            extra = [m for m in r.missing if m["message"] not in seen]
            if extra:
                for m in extra:
                    missing.append({**m, "kind": "ALTERNATIVE_" + m["kind"],
                                    "message": f"Alternative for day {day.day_number}: {m['message']}"})
                continue
            entry["difference"] = (r.grand_total - grand_total).quantize(Decimal("0.01"))
    return out


def calculate_and_save_pricing_snapshot(itinerary_version, commission_percentage=0, current_user=None,
                                        regenerate_map=True):
    """
    Price an itinerary version and save the snapshot (replacing any previous one).

    regenerate_map=False is for re-pricing an unchanged itinerary (e.g. after a rate
    change): the previous route map image is kept instead of calling Mapbox again.
    """
    client_request = itinerary_version.client_request
    db_days = MainDayByDayItinerary.objects.filter(
        version=itinerary_version
    ).select_related(
        "destination", "accommodation"
    ).prefetch_related(
        "selected_rooms__room_type",
        "day_activities__activity_type",
        "day_optionals_meal__meal",
        "alternatives__accommodation",
        "alternatives__rooms__room_type",
    ).order_by("day_number")

    r = compute_pricing(
        client_request,
        [PricingDay.from_model(d) for d in db_days],
        client_request.travellers.all(),
        client_request.tour_start_date,
        commission_percentage,
        discount=(itinerary_version.discount_type, itinerary_version.discount_value, itinerary_version.discount_reason),
    )
    sum_accommodation, sum_park_fees, sum_concession = r.sum_accommodation, r.sum_park_fees, r.sum_concession
    vehicle_total, sum_activities, sum_meals = r.vehicle_total, r.sum_activities, r.sum_meals
    subtotal_net, commission_pct, commission_amount = r.subtotal_net, r.commission_pct, r.commission_amount
    grand_total, price_per_person, breakdown_items = r.grand_total, r.price_per_person, r.breakdown_items
    if r.missing:
        # Never save a quote with guessed or $0 prices (review issue 4).
        raise MissingPricesError(r.missing)

    # ==========================================
    # SAVE (atomic)
    # ==========================================
    with transaction.atomic():
        previous = ItineraryPricingSnapshot.objects.filter(version=itinerary_version).first()
        kept_map = (previous.map_image.name, previous.map_generated_at) if (previous and not regenerate_map) else None
        ItineraryPricingSnapshot.objects.filter(version=itinerary_version).delete()

        snapshot = ItineraryPricingSnapshot.objects.create(
            version=itinerary_version,
            total_accommodation=sum_accommodation,
            total_park_fees=sum_park_fees,
            total_concession_fees=sum_concession,
            total_transport_vehicle=vehicle_total,
            total_activities=sum_activities,
            total_optional_meals=sum_meals,
            subtotal_net=subtotal_net,
            commission_percentage=commission_pct,
            commission_amount=commission_amount,
            discount_amount=r.discount_amount,
            discount_label=r.discount_label,
            grand_total=grand_total,
            price_per_person=price_per_person,
            generated_by=current_user,
        )

        if breakdown_items:
            ItineraryPricingBreakdownItem.objects.bulk_create([
                ItineraryPricingBreakdownItem(snapshot=snapshot, **item)
                for item in breakdown_items
            ])

        if kept_map is not None:
            if kept_map[0]:
                snapshot.map_image.name, snapshot.map_generated_at = kept_map
                snapshot.save(update_fields=["map_image", "map_generated_at"])
        else:
            day_queryset = MainDayByDayItinerary.objects.filter(
                version=itinerary_version
            ).select_related("destination").order_by("day_number")

            try:
                generate_and_save_safari_map(snapshot=snapshot, days_queryset=day_queryset)
            except Exception as e:
                print(f"⚠️ Map generation failed: {e}")

        # What each alternative lodge would change the guest's price by (shown on the guest page and PDF)
        by_key = {(a["day_number"], a["position"], a["accommodation_id"]): a["difference"] for a in r.alternatives}
        for alt in AlternativeAccommodation.objects.filter(day__version=itinerary_version).select_related("day"):
            difference = by_key.get((alt.day.day_number, alt.position, alt.accommodation_id))
            if alt.price_difference != difference:
                alt.price_difference = difference
                alt.save(update_fields=["price_difference"])

        client_request.safari_grand_total = grand_total
        client_request.price_per_personal = price_per_person
        client_request.save(update_fields=["safari_grand_total", "price_per_personal"])

    return snapshot


# ==========================================
# RE-PRICING SAVED QUOTES AFTER A RATE CHANGE
# ==========================================

# Quotes in these states keep their price: the guest accepted it, or it's history.
FROZEN_STATUSES = ("ACCEPTED", "REJECTED", "ARCHIVED")


class RepriceResult(NamedTuple):
    version: object
    old_total: object          # Decimal or None
    new_total: object          # Decimal, or None when skipped
    missing: list              # missing prices that stopped the re-price ([] if done)


def reprice_versions(versions, current_user=None):
    """
    Re-price saved quotes with today's rates. Keeps each quote's commission % and
    route map. A quote whose new price would need missing prices is left as it was
    and reported (new_total=None, missing=[...]).
    """
    results = []
    for version in versions:
        old = ItineraryPricingSnapshot.objects.filter(version=version).first()
        old_total = old.grand_total if old else None
        commission = old.commission_percentage if old else 0
        user = current_user or (old.generated_by if old else None)
        try:
            with transaction.atomic():
                new = calculate_and_save_pricing_snapshot(
                    version, commission_percentage=commission, current_user=user, regenerate_map=False,
                )
        except MissingPricesError as e:
            results.append(RepriceResult(version, old_total, None, e.missing))
            continue
        new.refresh_from_db()
        results.append(RepriceResult(version, old_total, new.grand_total, []))
    return results


def reprice_company_quotes(company, current_user=None):
    """
    Re-price a company's open quotes after its vehicle price changes.
    Only the current version of each request, and not accepted/rejected/archived ones.
    """
    from Itinerary.models import ItineraryVersion

    versions = (
        ItineraryVersion.objects
        .filter(client_request__client_requested__company=company, is_current=True)
        .exclude(status__in=FROZEN_STATUSES)
        .select_related("client_request__client_requested__company")
    )
    return reprice_versions(versions, current_user=current_user)

