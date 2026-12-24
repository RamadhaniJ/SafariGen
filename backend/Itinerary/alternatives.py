"""
Alternative lodges for a day (quote builder, Day by Day → "Alternative lodge").

Each day can offer up to MAX_ALTERNATIVES other lodges, each with its own rooms. They don't change
the quote's price; the engine prices each one (`_price_alternatives` in Itinerary/pricing.py) and
`AlternativeAccommodation.price_difference` says how much the guest's total would change. Guests see
them under the day and on an "Alternative accommodations" list (web page and PDF).
"""
from rest_framework import serializers

from Accommodation.models import Accommodation, AccommodationRoomType
from Itinerary.models import AlternativeAccommodation, AlternativeRoom

MAX_ALTERNATIVES = 2


class AlternativeRoomSerializer(serializers.Serializer):
    room_type_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)


class AlternativeItemSerializer(serializers.Serializer):
    accommodation_id = serializers.IntegerField()
    selected_rooms = serializers.ListField(child=AlternativeRoomSerializer(), default=list, required=False)


def alternatives_field():
    return serializers.ListField(child=AlternativeItemSerializer(), required=False, default=list,
                                 max_length=MAX_ALTERNATIVES)


def check_alternatives(day_data, company):
    """Lodges and rooms the quote's company may use; not the day's own lodge. Returns
    [(lodge, [(room_type, quantity)])]. Raises ValidationError."""
    out = []
    company_id = company.id if company else None
    day = day_data.get("day_number")
    for alt in day_data.get("alternatives") or []:
        lodge = Accommodation.objects.filter(id=alt["accommodation_id"]).first()
        if lodge is None or lodge.company_id not in (None, company_id):
            raise serializers.ValidationError({"alternatives": f"Day {day}: that alternative lodge isn't available."})
        if lodge.id == day_data.get("accommodation_id"):
            raise serializers.ValidationError({"alternatives": f"Day {day}: the alternative is the same lodge as the day's."})
        rooms = []
        for r in alt.get("selected_rooms") or []:
            room = AccommodationRoomType.objects.filter(id=r["room_type_id"], accommodation=lodge).first()
            if room is None or room.company_id not in (None, company_id):
                raise serializers.ValidationError({"alternatives": f"Day {day}: a room doesn't belong to {lodge.name}."})
            rooms.append((room, r["quantity"]))
        out.append((lodge, rooms))
    return out


def save_alternatives(itinerary_day, day_data, company):
    for position, (lodge, rooms) in enumerate(check_alternatives(day_data, company)):
        alt = AlternativeAccommodation.objects.create(day=itinerary_day, accommodation=lodge, position=position)
        AlternativeRoom.objects.bulk_create([AlternativeRoom(alternative=alt, room_type=room, quantity=q)
                                             for room, q in rooms])
