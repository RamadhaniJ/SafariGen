from rest_framework import serializers
from Accommodation.models import (
     Accommodation, AccommodationImages,
 AccommodationRoomType, RoomRate, AccommodationSeason  
 )

from Clients.models import ClientRequestInformation
from Clients.utils.residency import is_eac_country, determine_residency






class AccommodationSerializer(serializers.ModelSerializer):
    calculated_concesion_fee = serializers.SerializerMethodField()
    available_room_rates = serializers.SerializerMethodField()
    default_client_rooms = serializers.SerializerMethodField()

    destination_name = serializers.ReadOnlyField(source="destination.name", required=False)

    featured_image = serializers.SerializerMethodField(required=False)
    # Annotated by the lodge search for the signed-in user (Accommodation/favourites.py)
    is_favourite = serializers.SerializerMethodField()
    # "mine", "team" or "both" (team = picked by a manager for the user's company), "" when not a favourite
    favourite_kind = serializers.SerializerMethodField()

    def get_is_favourite(self, obj):
        return bool(getattr(obj, "is_favourite", False))

    def get_favourite_kind(self, obj):
        mine, team = bool(getattr(obj, "is_mine", False)), bool(getattr(obj, "is_team", False))
        return "both" if mine and team else "mine" if mine else "team" if team else ""

    class Meta:
        model = Accommodation
        fields = (
            "id",
            "name",
            "is_sponsored",
            "tag_label",
            "park_status",
            "featured_image",

            "destination",
            "destination_name",


            "calculated_concesion_fee",
            "available_room_rates",
            "default_client_rooms",
            "is_favourite",
            "favourite_kind",
        )

    def get_featured_image(self, obj):
        request = self.context.get("request")
        if  request and obj.featured_image:
            return request.build_absolute_uri(obj.featured_image.url)
        else:
            return obj.featured_image.url
        

    def _get_client_request(self):
        client_request_id = self.context.get("client_request_id")

        if not client_request_id:
            return None
        try:
            return ClientRequestInformation.objects.prefetch_related(
                "travellers","room_selected","client_requested"
            ).get(id=client_request_id)
        except ClientRequestInformation.DoesNotExist:
            return None


    def _determine_season(self, accommodation, tour_date, company=None):
        # Same year-aware matching as the pricing engine (Itinerary/season_match.py).
        # company=None: SafariGen's seasons; a company: its own contract seasons.
        from Itinerary.season_match import pick_season
        if not tour_date:
            return None
        return pick_season(AccommodationSeason.objects.filter(accommodation=accommodation, company=company), tour_date)

    def _quote_company(self):
        client_req = self._get_client_request()
        return getattr(getattr(client_req, "client_requested", None), "company", None) if client_req else None


    def get_calculated_concesion_fee(self, obj):
        if obj.park_status != "InsidePark":
            return {
                "is_inside_park": False,
                "per_adult": 0.0,
                "per_child": 0.0,
                "total_adult_concession": 0.0,
                "total_child_concession": 0.0
            }

        client_req = self._get_client_request()
        if not client_req:
            return None


        total_adult_concession = 0.0
        total_child_concession = 0.0
        total_adults = 0
        total_children = 0



        for traveller in client_req.travellers.all():
            if traveller.age_category == "INFANT":
                continue

            residency = determine_residency(traveller, client_req)

            is_resident_rate = residency in ("RESIDENT", "EAC_MEMBER")

            rate_adult = (
                obj.concession_fee_adult_resident if is_resident_rate
                else obj.concession_fee_adult_non_resident
            ) or 0
            
            rate_child = (
                obj.concession_fee_child_resident if is_resident_rate
                else obj.concession_fee_child_non_resident
            ) or 0

            number = getattr(traveller, "number", 1)

            if traveller.age_category == "ADULT":
                total_adults += number
                total_adult_concession += float(rate_adult) * number
            elif traveller.age_category == "CHILD":
                total_children += number
                total_child_concession += float(rate_child) * number


        first_traveller = next((t for t in client_req.travellers.all() if t.age_category != "INFANT"), None)
        sample_residency = determine_residency(first_traveller, client_req) if first_traveller else "NON_RESIDENT"
        sample_is_resident = sample_residency in ("RESIDENT", "EAC_MEMBER")

        return {
                "is_inside_park": True,
                "rate_per_adult": float(
                    obj.concession_fee_adult_resident if sample_is_resident
                    else obj.concession_fee_adult_non_resident
                ) or 0,
                "rate_per_child": float(
                    obj.concession_fee_child_resident if sample_is_resident
                    else obj.concession_fee_child_non_resident
                ) or 0,
                "total_adults": total_adults,
                "total_children": total_children,
                "total_adult_concession": float(total_adult_concession),
                "total_child_concession": float(total_child_concession),
            }





    def get_default_client_rooms(self, obj):
        client_req = self._get_client_request()

        if not client_req:
            return []


        return [
            {
                "room_label": room.label,
                "display_label": room.get_label_display() if hasattr(room, "get_label_display") else room.label,
                "number":room.number
            }
            for room in client_req.room_selected.all()
        ]
    



    def get_available_room_rates(self, obj):
        client_req = self._get_client_request()
        tour_date = client_req.tour_start_date if client_req else None

        active_season = self._determine_season(obj, tour_date=tour_date)
        # The quote's company: its own rooms and rates count too, and come first (Itinerary/pricing.py _room_rate_for)
        company = self._quote_company()
        company_season = self._determine_season(obj, tour_date, company) if company else None

        from django.db.models import Q
        room_types = AccommodationRoomType.objects.filter(
            Q(company__isnull=True) | Q(company=company) if company else Q(company__isnull=True),
            accommodation = obj,
            ).prefetch_related("rates")

        def pick(rates_qs, season):
            if season:
                return rates_qs.filter(season=season).first() or rates_qs.filter(season__isnull=True).first()
            return rates_qs.filter(season__isnull=True).first() or rates_qs.first()

        result = []
        for room in room_types:
            rates_qs = room.rates.filter(for_residents=False)   # hint only; the quote picks the real price
            matched_rate = None
            if company:
                matched_rate = pick(rates_qs.filter(company=company), company_season)
            if not matched_rate:
                matched_rate = pick(rates_qs.filter(company__isnull=True), active_season)


            if matched_rate:
                result.append(
                    {
                        "room_type_id": str(room.id),
                        "room_name": room.name,
                        "capacity": room.capacity,
                        "meal_plan": matched_rate.meal_plan,
                        "price_per_night": float(matched_rate.price_per_night),
                        "active_season": (matched_rate.season.name if matched_rate.season_id else "All Year Round"),
                        "company_rate": matched_rate.company_id is not None,
                    }
                )

        return result
        
    




        



