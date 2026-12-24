"""
Favourite accommodations.

- My favourites: each manager or staff member hearts the lodges they use most (FavouriteAccommodation).
- Team favourites: a manager picks lodges for the whole company (CompanyFavouriteAccommodation); everyone in the
  company sees them. Only managers of that company can change them.

Both come first in the quote builder's lodge search (views.LiveSearchAccommodationView), and the builder lists them
as soon as the lodge box is clicked, before typing.

APIs (signed-in staff and managers):
- GET    /api/accommodation/library/                                {lodges: [...], companies: [...]} (Accommodations page)
- POST   /api/accommodation/favourites/<id>/                        add to my favourites
- DELETE /api/accommodation/favourites/<id>/                        remove from my favourites
- POST   /api/accommodation/team-favourites/<company_id>/<id>/      add to the company's team favourites (managers)
- DELETE /api/accommodation/team-favourites/<company_id>/<id>/      remove from them (managers)
"""
from django.db.models import Exists, OuterRef, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Accommodation.models import Accommodation, CompanyFavouriteAccommodation, FavouriteAccommodation, RoomRate
from Users.authentication import CustomJwtCookiesAuth
from Users.models import Company, CustomUserModel
from Users.view_auth import IsStaffOrManager


def companies_of(user):
    return Company.objects.filter(Q(owner=user) | Q(manager_companies=user)).distinct()


def managed_companies(user):
    """Companies whose team favourites this user may change: managers of the company (owner or member)."""
    if user.role != CustomUserModel.UserRoles.MANAGER:
        return Company.objects.none()
    return companies_of(user)


def visible_lodges(queryset, user):
    """SafariGen's shared lodges plus the ones the user's companies added (Accommodation/company_rates.py)."""
    return queryset.filter(Q(company__isnull=True) | Q(company__in=companies_of(user)))


def with_favourites(queryset, user):
    """Annotate is_mine, is_team (any of the user's companies) and is_favourite (either) on lodges."""
    return queryset.annotate(
        is_mine=Exists(FavouriteAccommodation.objects.filter(user=user, accommodation=OuterRef("pk"))),
        is_team=Exists(CompanyFavouriteAccommodation.objects.filter(
            company__in=companies_of(user), accommodation=OuterRef("pk"))),
    ).annotate(is_favourite=Q(is_mine=True) | Q(is_team=True))


def _image(request, field):
    if not field:
        return None
    return request.build_absolute_uri(field.url) if request else field.url


def _short(text, limit=180):
    text = " ".join((text or "").split())
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0] + "…"


class _Base(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsStaffOrManager, IsAuthenticated]


class AccommodationLibraryView(_Base):
    """Every lodge for the Accommodations page, with my favourites and each company's team favourites."""

    def get(self, request):
        companies = list(companies_of(request.user).order_by("name"))
        managed = {c.id for c in managed_companies(request.user)}
        team = {}
        for company_id, lodge_id in CompanyFavouriteAccommodation.objects.filter(
                company__in=companies).values_list("company_id", "accommodation_id"):
            team.setdefault(lodge_id, []).append(str(company_id))
        # Lodges with the company's own rates (Accommodation/company_rates.py)
        rated = {}
        for company_id, lodge_id in RoomRate.objects.filter(company__in=companies).values_list(
                "company_id", "room_type__accommodation_id").distinct():
            rated.setdefault(lodge_id, []).append(str(company_id))

        lodges = (
            with_favourites(visible_lodges(Accommodation.objects.all(), request.user), request.user)
            .select_related("destination")
            .prefetch_related("room_type", "accommodation_desc")
            .order_by("name")
        )
        rows = []
        for a in lodges:
            desc = next(iter(a.accommodation_desc.all()), None)
            rows.append({
                "id": a.id,
                "name": a.name,
                "tag_label": a.tag_label,
                "type": a.get_tag_label_display() if a.tag_label else "",
                "park_status": a.park_status,
                "destination_id": a.destination_id,
                "destination_name": a.destination.name if a.destination else "",
                "destination_type": a.destination.destination_type if a.destination else "",
                "featured_image": _image(request, a.featured_image),
                "room_types": [r.name for r in a.room_type.all()],
                "description": _short(desc.description) if desc else "",
                "is_favourite": a.is_mine,
                "team_companies": team.get(a.id, []),      # companies that have it as a team favourite
                "owner_company": str(a.company_id) if a.company_id else None,   # a company's own lodge
                "rate_companies": sorted(set(rated.get(a.id, []))),             # companies with their own rates
            })
        return Response({
            "lodges": rows,
            "companies": [{"id": str(c.id), "name": c.name, "can_edit": c.id in managed} for c in companies],
        })


class FavouriteAccommodationView(_Base):
    def post(self, request, pk):
        lodge = get_object_or_404(Accommodation, pk=pk)
        FavouriteAccommodation.objects.get_or_create(user=request.user, accommodation=lodge)
        return Response({"id": lodge.id, "is_favourite": True}, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        lodge = get_object_or_404(Accommodation, pk=pk)
        FavouriteAccommodation.objects.filter(user=request.user, accommodation=lodge).delete()
        return Response({"id": lodge.id, "is_favourite": False}, status=status.HTTP_200_OK)


class TeamFavouriteAccommodationView(_Base):
    def _company(self, request, company_id):
        company = managed_companies(request.user).filter(id=company_id).first()
        if company is None:
            return None, Response({"detail": "Only a manager of this company can change its team favourites."},
                                  status=status.HTTP_403_FORBIDDEN)
        return company, None

    def post(self, request, company_id, pk):
        company, refused = self._company(request, company_id)
        if refused:
            return refused
        lodge = get_object_or_404(Accommodation, pk=pk)
        CompanyFavouriteAccommodation.objects.get_or_create(company=company, accommodation=lodge,
                                                            defaults={"added_by": request.user})
        return Response({"id": lodge.id, "company": str(company.id), "team_favourite": True})

    def delete(self, request, company_id, pk):
        company, refused = self._company(request, company_id)
        if refused:
            return refused
        lodge = get_object_or_404(Accommodation, pk=pk)
        CompanyFavouriteAccommodation.objects.filter(company=company, accommodation=lodge).delete()
        return Response({"id": lodge.id, "company": str(company.id), "team_favourite": False})
