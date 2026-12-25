"""
Custom activities and places, made by staff and managers in the quote builder.

Typing an activity that isn't on the list shows "Create a new activity named …" (as an activity, or as a transfer
from → to). It's saved as an ActivityType of the user's company: that company sees it in its searches from then on,
other companies don't. SafariGen's shared list (company empty) is seen by everyone. Places work the same way
(ActivityLocation); the place search also offers destinations and lodges, which become places when picked.

APIs (signed-in staff and managers):
- POST /api/activities/custom/activity-type/   {title, involve_transport}
- POST /api/activities/custom/place/           {location_name}
Both return the existing item when the name is already on the list (any case), instead of a duplicate.
No prices: a custom activity has no fee per vehicle; staff type its price on the day as usual.
"""
from django.db.models import Q
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Activities.models import ActivityLocation, ActivityType
from Activities.Serializer import ActivitiesLocationSerializer, ActivitiesTypeSerializer
from Users.authentication import CustomJwtCookiesAuth
from Users.models import Company
from Users.view_auth import IsStaffOrManager


def companies_of(user):
    return Company.objects.filter(Q(owner=user) | Q(manager_companies=user)).distinct()


def visible_to(manager, user):
    """SafariGen's shared items plus the ones the user's companies made."""
    return manager.filter(Q(company__isnull=True) | Q(company__in=companies_of(user)))


def _home_company(user):
    """The company a new custom item belongs to: the first the user owns, else the first they work for."""
    return (Company.objects.filter(owner=user).order_by("name").first()
            or Company.objects.filter(manager_companies=user).order_by("name").first())


def _clean_name(value, limit):
    return " ".join(str(value or "").split())[:limit]


def place_suggestions(query, request, limit=6):
    """Destinations and lodges whose name matches, shaped like places (kind destination / lodge)."""
    from Accommodation.models import Accommodation
    from Destinations.models import Destination

    out = []
    from Destinations.models import visible_destinations
    for d in visible_destinations(Destination.objects, request.user).filter(name__icontains=query).order_by("name")[:limit]:
        out.append({"id": None, "location_name": d.name, "kind": "destination", "detail": d.destination_type or ""})
    from Accommodation.favourites import visible_lodges
    lodges = visible_lodges(Accommodation.objects.filter(name__icontains=query), request.user)
    for a in lodges.select_related("destination").order_by("name")[:limit]:
        out.append({"id": None, "location_name": a.name, "kind": "lodge",
                    "detail": a.destination.name if a.destination else ""})
    return out


class _CreateCustom(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsStaffOrManager, IsAuthenticated]


class CreateActivityTypeView(_CreateCustom):
    def post(self, request):
        title = _clean_name(request.data.get("title"), 240)
        if len(title) < 2:
            return Response({"title": ["Type the activity's name."]}, status=status.HTTP_400_BAD_REQUEST)
        involve_transport = str(request.data.get("involve_transport", "")).lower() in ("1", "true", "yes", "on")

        existing = visible_to(ActivityType.objects, request.user).filter(title__iexact=title).order_by("company_id").first()
        if existing:
            return Response(ActivitiesTypeSerializer(existing).data, status=status.HTTP_200_OK)

        company = _home_company(request.user)
        if company is None:
            return Response({"detail": "Your account isn't linked to a company yet."}, status=status.HTTP_400_BAD_REQUEST)
        item = ActivityType.objects.create(title=title, involve_transport=involve_transport,
                                           company=company, created_by=request.user)
        return Response(ActivitiesTypeSerializer(item).data, status=status.HTTP_201_CREATED)


class CreateActivityPlaceView(_CreateCustom):
    def post(self, request):
        name = _clean_name(request.data.get("location_name"), 200)
        if len(name) < 2:
            return Response({"location_name": ["Type the place's name."]}, status=status.HTTP_400_BAD_REQUEST)

        existing = visible_to(ActivityLocation.objects, request.user).filter(location_name__iexact=name).order_by("company_id").first()
        if existing:
            return Response(ActivitiesLocationSerializer(existing).data, status=status.HTTP_200_OK)

        company = _home_company(request.user)
        if company is None:
            return Response({"detail": "Your account isn't linked to a company yet."}, status=status.HTTP_400_BAD_REQUEST)
        item = ActivityLocation.objects.create(location_name=name, company=company, created_by=request.user)
        return Response(ActivitiesLocationSerializer(item).data, status=status.HTTP_201_CREATED)
