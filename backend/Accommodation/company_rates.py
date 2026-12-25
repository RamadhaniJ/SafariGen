"""
Company lodges and company rates, managed by a company's managers and staff (menu → Accommodations).

- Own lodge: a lodge SafariGen doesn't have. Saved with `company` set: only that company sees it in its searches,
  and its seasons, rooms and rates belong to the company too.
- Company rates for a SafariGen lodge: the company's contract rates, with its own season dates. They replace
  SafariGen's rates in that company's quotes only. Rooms or seasons the company didn't type fall back to SafariGen's
  rates (Itinerary/pricing.py `_room_rate_for`). A company can also add a room SafariGen doesn't list.
- After a change, the company's open quotes using the lodge are re-priced (not ACCEPTED/REJECTED/ARCHIVED),
  like a change of the company's vehicle price. A quote that would need a missing price keeps its old price.

APIs (signed-in managers and staff of the company):
- POST   /api/accommodation/company/<company_id>/lodges/                    add an own lodge (multipart, photo)
- PATCH  /api/accommodation/company/<company_id>/lodges/<lodge_id>/         edit an own lodge's details
- DELETE /api/accommodation/company/<company_id>/lodges/<lodge_id>/         delete it (only if no quote uses it)
- GET    /api/accommodation/company/<company_id>/lodges/<lodge_id>/rates/   the company's rate sheet for a lodge
- PUT    /api/accommodation/company/<company_id>/lodges/<lodge_id>/rates/   save it (seasons, rooms, rates)
"""
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Accommodation.favourites import companies_of
from Accommodation.models import (Accommodation, AccommodationDescription, AccommodationRoomType,
                                  AccommodationSeason, RoomRate)
from Users.authentication import CustomJwtCookiesAuth
from Users.view_auth import IsStaffOrManager

MEAL_PLANS = [code for code, _ in RoomRate._meta.get_field("meal_plan").choices]
TAG_LABELS = [code for code, _ in Accommodation._meta.get_field("tag_label").choices]
MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
FEE_FIELDS = ["concession_fee_adult_non_resident", "concession_fee_child_non_resident",
              "concession_fee_adult_resident", "concession_fee_child_resident",
              "levy_per_person_night", "child_sharing_percent"]


class _Base(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsStaffOrManager, IsAuthenticated]

    def company(self, request, company_id):
        """The company, if the user is its owner, manager or staff member; else None."""
        return companies_of(request.user).filter(id=company_id).first()

    def refuse(self):
        return Response({"detail": "You can only manage lodges and rates for your own company."},
                        status=status.HTTP_403_FORBIDDEN)


def _image(request, field):
    if not field:
        return None
    return request.build_absolute_uri(field.url) if request else field.url


def _money(value, label, errors, allow_empty=True, limit=None):
    if value in (None, ""):
        if not allow_empty:
            errors.append(f"{label}: type an amount.")
        return None
    try:
        d = Decimal(str(value)).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        errors.append(f"{label}: \u201c{value}\u201d isn't a number.")
        return None
    if d < 0 or (limit is not None and d > limit):
        errors.append(f"{label}: must be between 0 and {limit if limit is not None else 'any amount'}.")
        return None
    return d


def quotes_using(lodge, company=None):
    """Itinerary versions that have this lodge on a day (optionally only one company's)."""
    from Itinerary.models import ItineraryVersion
    qs = ItineraryVersion.objects.filter(version_daybyday__accommodation=lodge)
    if company is not None:
        qs = qs.filter(client_request__client_requested__company=company)
    return qs.distinct()


def reprice_company_lodge_quotes(company, lodge, user=None):
    """Re-price the company's open quotes that use this lodge (current versions, not frozen ones)."""
    from Itinerary.pricing import FROZEN_STATUSES, reprice_versions
    versions = (quotes_using(lodge, company).filter(is_current=True).exclude(status__in=FROZEN_STATUSES)
                .select_related("client_request__client_requested__company"))
    results = reprice_versions(list(versions), current_user=user)
    return {"repriced": sum(1 for r in results if r.new_total is not None),
            "kept_missing_prices": sum(1 for r in results if r.new_total is None)}


# --------------------------------------------------------------------------- own lodges
def _lodge_details(request, company, lodge=None):
    """Validated fields for an own lodge from the request. Returns (fields, description, errors)."""
    from Destinations.models import Destination
    data, errors, fields = request.data, [], {}
    creating = lodge is None

    if creating or "name" in data:
        name = " ".join(str(data.get("name", "")).split())[:240]
        if len(name) < 2:
            errors.append("Name: type the lodge's name.")
        elif Accommodation.objects.filter(Q(company__isnull=True) | Q(company=company), name__iexact=name) \
                .exclude(pk=getattr(lodge, "pk", None)).exists():
            errors.append(f"Name: \u201c{name}\u201d is already on your list. Open it and use \u201cYour rates\u201d instead.")
        fields["name"] = name
    if creating or "destination" in data:
        dest = Destination.objects.filter(Q(company__isnull=True) | Q(company=company),
                                          pk=data.get("destination") or None).first()
        if dest is None:
            errors.append("Destination: pick where the lodge is.")
        fields["destination"] = dest
    if creating or "tag_label" in data:
        tag = data.get("tag_label") or "Lodge"
        if tag not in TAG_LABELS:
            errors.append("Type: pick one from the list.")
        fields["tag_label"] = tag
    if creating or "park_status" in data:
        ps = data.get("park_status") or "OutsidePark"
        if ps not in ("InsidePark", "OutsidePark"):
            errors.append("Inside the park: pick yes or no.")
        fields["park_status"] = ps
    if "levy_label" in data:
        fields["levy_label"] = str(data.get("levy_label") or "")[:80]
    labels = {"concession_fee_adult_non_resident": "Concession fee, adult (non-resident)",
              "concession_fee_child_non_resident": "Concession fee, child (non-resident)",
              "concession_fee_adult_resident": "Concession fee, adult (resident/EAC)",
              "concession_fee_child_resident": "Concession fee, child (resident/EAC)",
              "levy_per_person_night": "Levy per person per night",
              "child_sharing_percent": "Child sharing a room (%)"}
    for f in FEE_FIELDS:
        if f in data:
            fields[f] = _money(data.get(f), labels[f], errors, limit=Decimal(100) if f == "child_sharing_percent" else None)
    photo = request.FILES.get("featured_image")
    if photo:
        if photo.size > 8 * 1024 * 1024:
            errors.append("Photo: use a picture under 8 MB.")
        elif not (photo.content_type or "").startswith("image/"):
            errors.append("Photo: use a JPG, PNG or WebP picture.")
        fields["featured_image"] = photo
    elif creating:
        errors.append("Photo: add a photo of the lodge (one you're allowed to use).")
    description = data.get("description") if "description" in data else None
    return fields, description, errors


def _lodge_json(request, lodge):
    desc = lodge.accommodation_desc.first()
    return {"id": lodge.id, "name": lodge.name, "destination": lodge.destination_id,
            "destination_name": lodge.destination.name if lodge.destination else "",
            "tag_label": lodge.tag_label, "park_status": lodge.park_status,
            "featured_image": _image(request, lodge.featured_image),
            "description": desc.description if desc else "", "levy_label": lodge.levy_label,
            **{f: (str(getattr(lodge, f)) if getattr(lodge, f) is not None else "") for f in FEE_FIELDS},
            "company": str(lodge.company_id) if lodge.company_id else None}


class CompanyLodgesView(_Base):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, company_id):
        company = self.company(request, company_id)
        if company is None:
            return self.refuse()
        fields, description, errors = _lodge_details(request, company)
        if errors:
            return Response({"errors": errors}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            lodge = Accommodation.objects.create(company=company, created_by=request.user, **fields)
            if description and str(description).strip():
                AccommodationDescription.objects.create(accommodation=lodge, description=str(description).strip())
        return Response(_lodge_json(request, lodge), status=status.HTTP_201_CREATED)


class CompanyLodgeView(_Base):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _own(self, request, company_id, lodge_id):
        company = self.company(request, company_id)
        if company is None:
            return None, None, self.refuse()
        lodge = get_object_or_404(Accommodation, pk=lodge_id)
        if lodge.company_id != company.id:
            return None, None, Response({"detail": "Only lodges your company added can be changed here. "
                                                   "For a SafariGen lodge, type your own rates instead."},
                                        status=status.HTTP_403_FORBIDDEN)
        return company, lodge, None

    def get(self, request, company_id, lodge_id):
        company, lodge, refused = self._own(request, company_id, lodge_id)
        return refused or Response(_lodge_json(request, lodge))

    def patch(self, request, company_id, lodge_id):
        company, lodge, refused = self._own(request, company_id, lodge_id)
        if refused:
            return refused
        fields, description, errors = _lodge_details(request, company, lodge)
        if errors:
            return Response({"errors": errors}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            for k, v in fields.items():
                setattr(lodge, k, v)
            lodge.save()
            if description is not None:
                lodge.accommodation_desc.all().delete()
                if str(description).strip():
                    AccommodationDescription.objects.create(accommodation=lodge, description=str(description).strip())
        priced = fields.keys() & set(FEE_FIELDS) | ({"park_status"} & fields.keys())
        out = _lodge_json(request, lodge)
        if priced:
            out["quotes"] = reprice_company_lodge_quotes(company, lodge, request.user)
        return Response(out)

    def delete(self, request, company_id, lodge_id):
        company, lodge, refused = self._own(request, company_id, lodge_id)
        if refused:
            return refused
        n = quotes_using(lodge).count()
        if n:
            return Response({"detail": f"{lodge.name} is used in {n} quote{'s' if n != 1 else ''}, so it can't be deleted. "
                                       "Its rates can still be changed."}, status=status.HTTP_400_BAD_REQUEST)
        lodge.delete()
        return Response({"deleted": True})


# --------------------------------------------------------------------------- rate sheet
def _season_json(s):
    return {"id": s.id, "name": s.name, "start_day": s.start_day, "start_month": s.start_month,
            "end_day": s.end_day, "end_month": s.end_month, "year": s.year}


def _rate_json(r):
    return {"room_type": r.room_type_id, "season": r.season_id, "meal_plan": r.meal_plan,
            "for_residents": r.for_residents, "price": str(r.price_per_night)}


class CompanyLodgeRatesView(_Base):
    def get(self, request, company_id, lodge_id):
        company = self.company(request, company_id)
        if company is None:
            return self.refuse()
        lodge = get_object_or_404(Accommodation.objects.filter(Q(company__isnull=True) | Q(company=company)), pk=lodge_id)
        own = lodge.company_id == company.id
        rooms = lodge.room_type.filter(Q(company__isnull=True) | Q(company=company)).order_by("company_id", "id")
        out = {
            "lodge": {**_lodge_json(request, lodge), "is_own": own},
            "company": {"id": str(company.id), "name": company.name},
            "meal_plans": [{"code": c, "label": l} for c, l in RoomRate._meta.get_field("meal_plan").choices],
            "room_types": [{"id": r.id, "name": r.name, "capacity": r.capacity, "own": r.company_id is not None}
                           for r in rooms],
            "seasons": [_season_json(s) for s in lodge.seasons.filter(company=company).order_by("start_month", "start_day")],
            "rates": [_rate_json(r) for r in RoomRate.objects.filter(room_type__accommodation=lodge, company=company)],
            "quotes_using": quotes_using(lodge, company).filter(is_current=True).count(),
        }
        if not own:
            # SafariGen's own seasons and prices for reference (used where the company has no rate)
            out["safarigen"] = {
                "seasons": [_season_json(s) for s in lodge.seasons.filter(company__isnull=True).order_by("start_month", "start_day")],
                "rates": [_rate_json(r) for r in RoomRate.objects.filter(room_type__accommodation=lodge, company__isnull=True)],
            }
        return Response(out)

    def put(self, request, company_id, lodge_id):
        company = self.company(request, company_id)
        if company is None:
            return self.refuse()
        lodge = get_object_or_404(Accommodation.objects.filter(Q(company__isnull=True) | Q(company=company)), pk=lodge_id)
        data, errors = request.data, []

        # --- seasons (the company's own; any not sent are removed with their rates)
        seasons_in = data.get("seasons") or []
        clean_seasons = []
        for i, s in enumerate(seasons_in, 1):
            name = " ".join(str(s.get("name", "")).split())[:100]
            label = f"Season {i}" + (f" ({name})" if name else "")
            try:
                sd, sm, ed, em = (int(s.get(k)) for k in ("start_day", "start_month", "end_day", "end_month"))
                if not (1 <= sm <= 12 and 1 <= em <= 12 and 1 <= sd <= MONTH_DAYS[sm - 1] and 1 <= ed <= MONTH_DAYS[em - 1]):
                    raise ValueError
            except (TypeError, ValueError):
                errors.append(f"{label}: check the start and end dates.")
                continue
            year = s.get("year")
            try:
                year = int(year) if year not in (None, "") else None
                if year is not None and not (2000 <= year <= 2100):
                    raise ValueError
            except (TypeError, ValueError):
                errors.append(f"{label}: the year should look like 2027, or be empty for every year.")
                continue
            if not name:
                errors.append(f"{label}: give the season a name, e.g. High season.")
                continue
            clean_seasons.append({"id": s.get("id"), "key": str(s.get("key") or s.get("id")), "name": name,
                                  "start_day": sd, "start_month": sm, "end_day": ed, "end_month": em, "year": year})

        # --- rooms: SafariGen's stay as they are; the company's own can be added, renamed or removed
        rooms_in = data.get("room_types") or []
        shared_rooms = {r.id: r for r in lodge.room_type.filter(company__isnull=True)} if not lodge.company_id else {}
        own_rooms = {r.id: r for r in lodge.room_type.filter(company=company)}
        clean_rooms = []
        for i, r in enumerate(rooms_in, 1):
            rid = r.get("id")
            if rid in shared_rooms:
                clean_rooms.append({"id": rid, "key": str(rid), "shared": True})
                continue
            name = " ".join(str(r.get("name", "")).split())[:100]
            if not name:
                errors.append(f"Room {i}: type the room's name, e.g. Double.")
                continue
            try:
                cap = int(r.get("capacity")) if r.get("capacity") not in (None, "") else None
                if cap is not None and not (1 <= cap <= 20):
                    raise ValueError
            except (TypeError, ValueError):
                errors.append(f"Room {name}: guests per room should be a number from 1 to 20.")
                continue
            if rid is not None and rid not in own_rooms:
                errors.append(f"Room {name}: not found. Reload the page.")
                continue
            clean_rooms.append({"id": rid, "key": str(r.get("key") or rid), "name": name, "capacity": cap, "shared": False})
        kept_own = {r["id"] for r in clean_rooms if not r["shared"] and r["id"]}
        removed_rooms = [r for rid, r in own_rooms.items() if rid not in kept_own]
        for r in removed_rooms:
            if _room_used(r):
                errors.append(f"Room {r.name} is used in a quote, so it can't be removed. Leave it in and change its price.")

        # --- rates
        season_keys = {s["key"] for s in clean_seasons}
        room_keys = {r["key"] for r in clean_rooms}
        clean_rates, seen = [], set()
        for r in data.get("rates") or []:
            room_key, season_key = str(r.get("room_type")), r.get("season")
            season_key = None if season_key in (None, "") else str(season_key)
            plan, residents = r.get("meal_plan"), bool(r.get("for_residents"))
            if room_key not in room_keys or (season_key is not None and season_key not in season_keys) or plan not in MEAL_PLANS:
                errors.append("A price refers to a room, season or meal plan that isn't on the sheet. Reload the page.")
                continue
            price = _money(r.get("price"), f"Price ({plan})", errors)
            if price is None:
                continue                                  # empty cell = no company price (SafariGen's is used)
            k = (room_key, season_key, plan, residents)
            if k in seen:
                errors.append("The same room, season and meal plan has two prices.")
                continue
            seen.add(k)
            clean_rates.append({"room": room_key, "season": season_key, "plan": plan, "residents": residents, "price": price})

        if errors:
            return Response({"errors": sorted(set(errors), key=errors.index)}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            # seasons
            existing = {s.id: s for s in lodge.seasons.filter(company=company)}
            season_obj = {}
            for s in clean_seasons:
                obj = existing.pop(s["id"], None) if s["id"] else None
                vals = {k: s[k] for k in ("name", "start_day", "start_month", "end_day", "end_month", "year")}
                if obj:
                    for k, v in vals.items():
                        setattr(obj, k, v)
                    obj.save()
                else:
                    obj = AccommodationSeason.objects.create(accommodation=lodge, company=company, **vals)
                season_obj[s["key"]] = obj
            for obj in existing.values():
                obj.delete()                              # its company rates go with it
            # rooms
            room_obj = {}
            for r in clean_rooms:
                if r["shared"]:
                    room_obj[r["key"]] = shared_rooms[r["id"]]
                    continue
                obj = own_rooms.get(r["id"])
                if obj:
                    obj.name, obj.capacity = r["name"], r["capacity"]
                    obj.save()
                else:
                    obj = AccommodationRoomType.objects.create(accommodation=lodge, company=company,
                                                               name=r["name"], capacity=r["capacity"])
                room_obj[r["key"]] = obj
            for obj in removed_rooms:
                obj.delete()
            # rates: the sheet replaces the company's rates for this lodge
            RoomRate.objects.filter(room_type__accommodation=lodge, company=company).delete()
            RoomRate.objects.bulk_create([
                RoomRate(room_type=room_obj[r["room"]], season=season_obj[r["season"]] if r["season"] else None,
                         meal_plan=r["plan"], for_residents=r["residents"], price_per_night=r["price"], company=company)
                for r in clean_rates])

        quotes = reprice_company_lodge_quotes(company, lodge, request.user)
        response = self.get(request, company_id, lodge_id)
        response.data["quotes"] = quotes
        return response


def _room_used(room):
    from Itinerary.models import SelectedDayRoom
    return SelectedDayRoom.objects.filter(room_type=room).exists()
