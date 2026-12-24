from django.shortcuts import render
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.filters import SearchFilter
from rest_framework.views import APIView

from Users.view_auth import IsStaffOrManager 
from Users.authentication import CustomJwtCookiesAuth
from Accommodation.Serializer import AccommodationSerializer
from Accommodation.models import Accommodation
from Accommodation.favourites import with_favourites, visible_lodges
from django.db.models import Q, Case,Value, When, IntegerField
 


# Create your views here.

class LiveSearchAccommodationView( APIView ):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsStaffOrManager, IsAuthenticated]


    def get(self, request):
        client_id = request.query_params.get("client_id")
        search_query =  request.query_params.get("search","").strip()

        queryset = visible_lodges(Accommodation.objects.select_related("destination").prefetch_related("seasons","room_type__rates"), request.user)
        # The user's favourite lodges come first (Accommodation/favourites.py)
        queryset = with_favourites(queryset, request.user)

        # Nothing typed yet: ?favourites=1 lists only the user's favourites (shown when the lodge box is clicked)
        if not search_query and request.query_params.get("favourites") == "1":
            queryset = queryset.filter(is_favourite=True)
        elif not search_query:
            return Response([])


        if search_query:
            base_query = Q(name__icontains = search_query) |    Q(destination__name__icontains = search_query)
            queryset = queryset.filter(
                base_query
            ).annotate(
                relevance = Case(
                    When(name__iexact = search_query, then=Value(1)),

                    When(name__istartswith = search_query, then=Value(2)),

                    When(destination__name__iexact = search_query, then=Value(3)),

                    When(destination__name__istartswith = search_query, then=Value(4)),

                    default=Value(5),
                    output_field=IntegerField()
                )
            )
 

        if not search_query:
            queryset = queryset.annotate(relevance=Value(5, output_field=IntegerField()))

        queryset = queryset.order_by(
            "-is_favourite",
            "relevance",
            "name"
        )

        serializer = AccommodationSerializer(
            queryset,
            many = True,
            context = {"client_request_id":client_id, "request":request}
        )

        return Response(serializer.data)

