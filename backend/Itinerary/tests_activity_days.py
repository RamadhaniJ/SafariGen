"""
Activities and optional meals per day of a multi-night stay (Activity.day_offset, OptionalMeal.day_offset).

Run with:  .venv/bin/python manage.py test Itinerary.tests_activity_days
"""
from datetime import date
from decimal import Decimal as D
from unittest.mock import patch

from rest_framework.test import APIClient

from Activities.models import Activity, ActivityLocation, ActivityType
from Configuration.models import ConfigurationData
from Destinations.models import Destination
from Itinerary.Serializer import DayByDayPreviewSerializer
from Itinerary.models import ItineraryVersion
from Itinerary.tests import PricingTestCase, make_activity, make_client_request, make_day, make_meal, make_version
from Meal.models import MealPlan, OptionalMeal
from Users.models import Company, CustomUserModel


class ActivityDayTests(PricingTestCase):

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("100"))
        self.req = make_client_request(start=date(2027, 2, 11), travellers=[("ADULT", 2, False)])
        self.version = make_version(self.req)

    def test_day_of_the_stay_does_not_change_the_price(self):
        day = make_day(self.version, 3, nights=2)
        a = make_activity(day, is_optional=True, optional_activity_price=50, price_per="PerPersonal")
        first = self.price(self.version).total_activities
        Activity.objects.filter(pk=a.pk).update(day_offset=1)
        self.assertEqual(self.price(self.version).total_activities, first)
        self.assertEqual(first, D("100.00"))

    def test_day_of_the_stay_does_not_change_a_meals_price(self):
        day = make_day(self.version, 3, nights=2)
        m = make_meal(day, price=40)
        first = self.price(self.version).total_optional_meals
        OptionalMeal.objects.filter(pk=m.pk).update(day_offset=1)
        self.assertEqual(self.price(self.version).total_optional_meals, first)
        self.assertEqual(first, D("80.00"))

    def test_guest_data_has_each_days_date_and_the_activitys_day(self):
        day = make_day(self.version, 3, nights=2)
        make_activity(day, title="Transfer", day_offset=0)
        make_activity(day, title="Balloon", day_offset=1)
        data = DayByDayPreviewSerializer(day).data
        self.assertEqual(data["day_dates"], ["2027-02-13", "2027-02-14"])
        self.assertEqual(sorted(a["day_offset"] for a in data["activities"]), [0, 1])

    def test_guest_data_has_the_optional_meals_day(self):
        day = make_day(self.version, 3, nights=2)
        OptionalMeal.objects.create(day_optional_meal=day, meal=MealPlan.objects.create(name="Bush dinner"),
                                    is_optional=True, price=40, day_offset=1)
        data = DayByDayPreviewSerializer(day).data
        self.assertEqual([m["day_offset"] for m in data["optional_meals"]], [1])

    def test_saving_keeps_the_day_inside_the_stay(self):
        manager = CustomUserModel.objects.create_user(
            email="m@x.test", password="x-Strong-pass-1", full_name="M", role="MANAGER", is_active=True)
        company = Company.objects.create(owner=manager, name="Co")
        manager.companies.add(company)
        self.req.client_requested.company = company
        self.req.client_requested.save()
        ItineraryVersion.objects.filter(client_request=self.req).delete()
        town = Destination.objects.create(name="Arusha", destination_type="City")
        kind = ActivityType.objects.create(title="City tour")
        place = ActivityLocation.objects.create(location_name="Arusha town")
        dinner = MealPlan.objects.create(name="Bush dinner")

        def act(offset):
            return {"activity_type_id": kind.id, "main_location_id": place.id,
                    "moment": "1_MORNING", "day_offset": offset}

        api = APIClient()
        api.force_authenticate(manager)
        with patch("Itinerary.pricing.generate_and_save_safari_map", return_value=True):
            res = api.post("/api/itinerary/bulk/create/daybyday/", {
                "client_id": str(self.req.id), "new_tour_length": 2,
                "days": [{"day_number": 1, "nights": 2, "destination_id": town.id,
                          "activities": [act(0), act(1), act(7)],
                          "optional_meals": [{"meal_id": dinner.id, "price": "40", "day_offset": 1},
                                             {"meal_id": dinner.id, "price": "40", "day_offset": 9}]}],
            }, format="json", HTTP_HOST="localhost")
        self.assertIn(res.status_code, (200, 201), res.content[:500])
        offsets = sorted(Activity.objects.filter(day_itinerary__version__client_request=self.req)
                         .values_list("day_offset", flat=True))
        self.assertEqual(offsets, [0, 1, 1])  # 7 is beyond a 2-night stay: kept on its last day
        meal_offsets = sorted(OptionalMeal.objects.filter(day_optional_meal__version__client_request=self.req)
                              .values_list("day_offset", flat=True))
        self.assertEqual(meal_offsets, [1, 1])
