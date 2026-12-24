"""
Favourite accommodations: each manager or staff member hearts the lodges they use most.
Favourites come first in the quote builder's lodge search (views.LiveSearchAccommodationView),
and the builder shows them as soon as the lodge box is clicked, before typing.

APIs (signed-in staff and managers):
- GET    /api/accommodation/library/                  every lodge, light, with is_favourite (the Accommodations page)
- POST   /api/accommodation/favourites/<id>/          add to my favourites
- DELETE /api/accommodation/favourites/<id>/          remove from my favourites
"""
from django.db.models import Exists, OuterRef
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Accommodation.models import Accommodation, FavouriteAccommodation
from Users.authentication import CustomJwtCookiesAuth
from Users.view_auth import IsStaffOrManager


def with_favourites(queryset, user):
    """Annotate is_favourite (for this user) on an Accommodation queryset."""
    return queryset.annotate(
        is_favourite=Exists(FavouriteAccommodation.objects.filter(user=user, accommodation=OuterRef("pk")))
    )


def _image(request, field):
    if not field:
        return None
    return request.build_absolute_uri(field.url) if request else field.url


def _short(text, limit=180):
    text = " ".join((text or "").split())
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0] + "…"


class AccommodationLibraryView(APIView):
    """Every lodge for the Accommodations page: name, type, place, photo, room types, favourite or not."""
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsStaffOrManager, IsAuthenticated]

    def get(self, request):
        lodges = (
            with_favourites(Accommodation.objects.all(), request.user)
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
                "is_favourite": a.is_favourite,
            })
        return Response(rows)


class FavouriteAccommodationView(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsStaffOrManager, IsAuthenticated]

    def post(self, request, pk):
        lodge = get_object_or_404(Accommodation, pk=pk)
        FavouriteAccommodation.objects.get_or_create(user=request.user, accommodation=lodge)
        return Response({"id": lodge.id, "is_favourite": True}, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        lodge = get_object_or_404(Accommodation, pk=pk)
        FavouriteAccommodation.objects.filter(user=request.user, accommodation=lodge).delete()
        return Response({"id": lodge.id, "is_favourite": False}, status=status.HTTP_200_OK)
