from Activities.models import ActivityLocation, ActivityType
from rest_framework import generics,status, filters
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.views import APIView
from Users.authentication import CustomJwtCookiesAuth
from Users.view_auth import IsStaffOrManager
from django.db.models import Q, Case, When, Value, IntegerField


from Activities.Serializer import ActivitiesLocationSerializer, ActivitiesTypeSerializer
from Activities.custom import visible_to, place_suggestions
from rest_framework.response import Response


class ListActivitiesLocationView( APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsStaffOrManager, IsAuthenticated]
 

    def get(self, request):
        search_query = request.query_params.get("search", "").strip()

        if search_query:
            activityLocation = visible_to(ActivityLocation.objects, request.user).filter(
                location_name__icontains = search_query
            ).annotate(
                relevance = Case(
                    When(location_name__iexact = search_query, then=Value(1)),
                    When(location_name__istartswith = search_query, then=Value(2)),

                    default=Value(3),
                    output_field=IntegerField()
                )
            ).order_by("relevance","location_name")

            serializer = ActivitiesLocationSerializer(
                activityLocation,
                many=True
            )
            places = [dict(p, kind="place") for p in serializer.data]
            # Destinations and lodges with that name too (picked ones become places, Activities/custom.py)
            known = {p["location_name"].lower() for p in places}
            places += [p for p in place_suggestions(search_query, request) if p["location_name"].lower() not in known]
            return Response(places)
        else:
            return Response([])
   
 



class ListActivitiesTypesView( APIView ): 
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsStaffOrManager, IsAuthenticated]


    def get(self, request):
        search_query = request.query_params.get("search", "").strip()

        if search_query:
            base_query = Q(title__icontains = search_query)

            activity = visible_to(ActivityType.objects, request.user).filter(base_query).annotate(
                relevance = Case(
                    When(title__iexact = search_query, then=Value(1)),

                    When(title__istartswith = search_query, then=Value(2)),

                    default=Value(3),
                    output_field=IntegerField()
                )
            ).order_by('relevance', "title")

            serializer = ActivitiesTypeSerializer(
                activity,
                many=True
                )
            return Response(serializer.data) 
        else:
            return Response([])
    