"""
Alternative lodges per day (Itinerary/alternatives.py, `_price_alternatives` in Itinerary/pricing.py).
    cd backend && .venv/bin/python manage.py test Itinerary.tests_alternatives
"""
from datetime import date
from decimal import Decimal as D
from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from Configuration.models import ConfigurationData
from Itinerary.models import AlternativeAccommodation, AlternativeRoom
from Itinerary.pricing import PricingAlternative, PricingDay, calculate_and_save_pricing_snapshot, compute_pricing
from Itinerary.tests import make_accommodation, make_client_request, make_day, make_destination, make_room, make_version
from Users.models import Company, CustomUserModel


class AlternativeBase(TestCase):

    def setUp(self):
        ConfigurationData.objects.create(vehicle_rent_pricing=D("300"))
        self.manager = CustomUserModel.objects.create_user(
            email="m@alt.test", password="x-Strong-pass-1", full_name="M", role="MANAGER", is_active=True)
        self.company = Company.objects.create(owner=self.manager, name="Alt Co")
        self.manager.companies.add(self.company)
        self.req = make_client_request(start=date(2027, 7, 12), travellers=[("ADULT", 2, False)])
        self.req.client_requested.company = self.company
        self.req.client_requested.save()
        self.dest = make_destination("Karatu", "City")
        self.main = make_accommodation("Main Lodge", destination=self.dest)
        self.main_room = make_room(self.main, "Double", [(None, D("200"))])
        self.alt = make_accommodation("Fancy Camp", destination=self.dest, inside_park=True, conc=(50, 0, 0, 0))
        self.alt_room = make_room(self.alt, "Tent", [(None, D("350"))])
        self.cheap = make_accommodation("Simple Inn", destination=self.dest)
        self.cheap_room = make_room(self.cheap, "Double", [(None, D("120"))])

    def days(self, alternatives):
        return [PricingDay(day_number=1, nights_number=2, destination=self.dest, accommodation=self.main,
                           rooms=[type("R", (), {"room_type": self.main_room, "quantity": 1})()],
                           alternatives=alternatives)]

    def save(self, alternatives, accommodation=None):
        api = APIClient()
        api.force_authenticate(self.manager)
        with patch("Itinerary.pricing.generate_and_save_safari_map", return_value=True):
            return api.post("/api/itinerary/bulk/create/daybyday/", {
                "client_id": str(self.req.id), "new_tour_length": 3, "commission_percentage": "10",
                "days": [{"day_number": 1, "nights": 2, "destination_id": self.dest.id,
                          "accommodation_id": (accommodation or self.main).id, "included_meals": ["Breakfast"],
                          "selected_rooms": [{"room_type_id": self.main_room.id, "quantity": 1}],
                          "alternatives": alternatives}],
            }, format="json", HTTP_HOST="localhost")


class AlternativeLodgeTests(AlternativeBase):

    def test_difference_includes_rooms_concession_and_commission(self):
        r = compute_pricing(self.req, self.days([
            PricingAlternative(self.alt, [type("R", (), {"room_type": self.alt_room, "quantity": 1})()], 0),
            PricingAlternative(self.cheap, [type("R", (), {"room_type": self.cheap_room, "quantity": 1})()], 1),
        ]), self.req.travellers.all(), self.req.tour_start_date, commission_percentage=10)
        self.assertEqual(r.missing, [])
        # Fancy: (350-200) x 2 nights + concession 50 x 2 adults x 2 nights = 500, +10% commission = 550
        self.assertEqual(r.alternatives[0]["difference"], D("550.00"))
        # Simple: (120-200) x 2 nights = -160, +10% = -176
        self.assertEqual(r.alternatives[1]["difference"], D("-176.00"))
        # The quote's own total doesn't change: main lodge only
        plain = compute_pricing(self.req, self.days([]), self.req.travellers.all(), self.req.tour_start_date, 10)
        self.assertEqual(r.grand_total, plain.grand_total)

    def test_alternative_without_rooms_or_price_is_missing(self):
        priceless = make_accommodation("No Price Camp", destination=self.dest)
        room = make_room(priceless, "Tent", [])
        r = compute_pricing(self.req, self.days([
            PricingAlternative(self.alt, [], 0),
            PricingAlternative(priceless, [type("R", (), {"room_type": room, "quantity": 1})()], 1),
        ]), self.req.travellers.all(), self.req.tour_start_date)
        kinds = [m["kind"] for m in r.missing]
        self.assertIn("ALTERNATIVE_ROOMS", kinds)
        self.assertIn("ALTERNATIVE_ROOM_RATE", kinds)
        self.assertTrue(any("Alternative for day 1: No Price Camp" in m["message"] for m in r.missing))
        self.assertIsNone(r.alternatives[1]["difference"])

    def test_saving_stores_alternatives_with_their_difference(self):
        r = self.save([{"accommodation_id": self.cheap.id,
                        "selected_rooms": [{"room_type_id": self.cheap_room.id, "quantity": 1}]}])
        self.assertIn(r.status_code, (200, 201), r.content[:400])
        alt = AlternativeAccommodation.objects.get()
        self.assertEqual(alt.accommodation, self.cheap)
        self.assertEqual(alt.price_difference, D("-176.00"))
        self.assertEqual(list(alt.rooms.values_list("room_type_id", "quantity")), [(self.cheap_room.id, 1)])

        # Re-pricing keeps the difference up to date (e.g. after a rate change)
        self.cheap_room.rates.update(price_per_night=D("150"))
        calculate_and_save_pricing_snapshot(alt.day.version, 10, regenerate_map=False)
        alt.refresh_from_db()
        self.assertEqual(alt.price_difference, D("-110.00"))

    def test_room_of_another_lodge_or_other_companys_lodge_is_refused(self):
        r = self.save([{"accommodation_id": self.cheap.id,
                        "selected_rooms": [{"room_type_id": self.alt_room.id, "quantity": 1}]}])
        self.assertEqual(r.status_code, 400)
        other = Company.objects.create(name="Other Co")
        theirs = make_accommodation("Their Lodge", destination=self.dest)
        theirs.company = other
        theirs.save()
        r = self.save([{"accommodation_id": theirs.id, "selected_rooms": []}])
        self.assertEqual(r.status_code, 400)
        self.assertFalse(AlternativeAccommodation.objects.exists())

    def test_live_price_lists_alternatives(self):
        api = APIClient()
        api.force_authenticate(self.manager)
        r = api.post("/api/itinerary/price-preview/", {
            "client_id": str(self.req.id), "commission_percentage": "10",
            "days": [{"day_number": 1, "nights": 2, "destination_id": self.dest.id, "accommodation_id": self.main.id,
                      "selected_rooms": [{"room_type_id": self.main_room.id, "quantity": 1}],
                      "alternatives": [{"accommodation_id": self.alt.id,
                                        "selected_rooms": [{"room_type_id": self.alt_room.id, "quantity": 1}]}]}],
        }, format="json")
        self.assertEqual(r.status_code, 200, r.content[:400])
        self.assertEqual(r.json()["alternatives"][0]["difference"], "550.00")
        self.assertEqual(r.json()["alternatives"][0]["name"], "Fancy Camp")


class LivePriceMealPlanTests(TestCase):
    """The live price picks the lodge's meal plan from the day's meals, as saving does."""

    def test_full_board_day_uses_the_full_board_price(self):
        from Accommodation.models import RoomRate
        ConfigurationData.objects.create(vehicle_rent_pricing=D("300"))
        m = CustomUserModel.objects.create_user(email="mp@x.test", password="x-Strong-pass-1", full_name="P",
                                                role="MANAGER", is_active=True)
        company = Company.objects.create(owner=m, name="Plan Co")
        req = make_client_request(start=date(2027, 7, 12), travellers=[("ADULT", 2, False)])
        req.client_requested.company = company
        req.client_requested.save()
        dest = make_destination("Arusha", "City")
        lodge = make_accommodation("Two Plans", destination=dest)
        room = make_room(lodge, "Double", [(None, D("300"))])            # FB
        RoomRate.objects.create(room_type=room, season=None, meal_plan="BB", price_per_night=D("150"))
        api = APIClient()
        api.force_authenticate(m)
        r = api.post("/api/itinerary/price-preview/", {
            "client_id": str(req.id),
            "days": [{"day_number": 1, "nights": 1, "destination_id": dest.id, "accommodation_id": lodge.id,
                      "included_meals": ["Breakfast", "Lunch", "Dinner"],
                      "selected_rooms": [{"room_type_id": room.id, "quantity": 1}]}],
        }, format="json")
        self.assertEqual(r.json()["totals"]["accommodation"], "300.00")


class EditScreenSaveTests(AlternativeBase):
    """The edit screen's Save (itinerary/edit/save/...): a new version with its rooms and alternatives."""

    def test_edit_save_keeps_room_count_and_alternatives(self):
        r = self.save([])
        self.assertIn(r.status_code, (200, 201), r.content[:400])
        old = self.req.itinerary_versions.get(is_current=True)
        api = APIClient()
        api.force_authenticate(self.manager)
        with patch("Itinerary.pricing.generate_and_save_safari_map", return_value=True):
            r = api.post(f"/api/itinerary/edit/save/itinerary/{old.id}/{self.req.id}/", {
                "client_info": {"tour_title": "Test Safari", "tour_type": "Private", "tour_length": 3,
                                "tour_start_date": "2027-07-12", "travellers": [{"age_category": "ADULT", "number": 2}],
                                "rooms": [{"label": "DOUBLE", "number": 2}]},
                "commission_percentage": "10",
                "days": [{"day_number": 1, "nights": 2, "destination_id": self.dest.id, "accommodation_id": self.main.id,
                          "included_meals": ["Breakfast"],
                          "selected_rooms": [{"room_type_id": self.main_room.id, "quantity": 2}],
                          "alternatives": [{"accommodation_id": self.cheap.id,
                                            "selected_rooms": [{"room_type_id": self.cheap_room.id, "quantity": 2}]}]}],
            }, format="json", HTTP_HOST="localhost")
        self.assertIn(r.status_code, (200, 201), r.content[:600])
        new = self.req.itinerary_versions.get(is_current=True)
        self.assertNotEqual(new.id, old.id)
        day = new.version_daybyday.get()
        self.assertEqual(day.selected_rooms.get().quantity, 2)
        alt = day.alternatives.get()
        self.assertEqual(alt.accommodation, self.cheap)
        # 2 rooms: (120-200) x 2 rooms x 2 nights = -320, +10% = -352
        self.assertEqual(alt.price_difference, D("-352.00"))
