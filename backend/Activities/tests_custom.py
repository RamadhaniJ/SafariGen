"""Custom activities and places made in the quote builder (Activities/custom.py)."""
from django.test import TestCase
from rest_framework.test import APIClient

from Accommodation.models import Accommodation
from Activities.models import ActivityLocation, ActivityType
from Destinations.models import Destination
from Users.models import Company, CustomUserModel


def user(email, role="STAFF"):
    return CustomUserModel.objects.create_user(email=email, password="x-Strong-pass-1", full_name=email,
                                               role=role, is_active=True, status="Active")


class CustomActivityTests(TestCase):
    def setUp(self):
        self.manager = user("m@x.test", "MANAGER")
        self.company = Company.objects.create(owner=self.manager, name="Trails", email="t@x.test")
        self.staff = user("s@x.test")
        self.staff.companies.add(self.company)
        self.rival_mgr = user("r@x.test", "MANAGER")
        self.rival = Company.objects.create(owner=self.rival_mgr, name="Rival", email="r@x.test")
        ActivityType.objects.create(title="Game Drive")                      # SafariGen's shared list
        self.api = self.as_(self.staff)

    def as_(self, u):
        api = APIClient()
        api.force_authenticate(u)
        return api

    def types(self, api, q):
        return [x["title"] for x in api.get("/api/activities/live/search/activity/types/", {"search": q}).json()]

    def test_create_and_only_my_company_sees_it(self):
        r = self.api.post("/api/activities/custom/activity-type/", {"title": "  Climb  Lengai "}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.json()["title"], r.json()["is_custom"], r.json()["involve_transport"]), ("Climb Lengai", True, False))
        self.assertEqual(ActivityType.objects.get(title="Climb Lengai").company, self.company)
        self.assertEqual(self.types(self.api, "lengai"), ["Climb Lengai"])
        self.assertEqual(self.types(self.as_(self.manager), "lengai"), ["Climb Lengai"])     # same company
        self.assertEqual(self.types(self.as_(self.rival_mgr), "lengai"), [])                 # other company
        self.assertEqual(self.types(self.as_(self.rival_mgr), "game"), ["Game Drive"])       # shared list still there

    def test_transfer_and_no_duplicates(self):
        r = self.api.post("/api/activities/custom/activity-type/", {"title": "Transfer to Lake Natron", "involve_transport": True}, format="json")
        self.assertTrue(r.json()["involve_transport"])
        again = self.api.post("/api/activities/custom/activity-type/", {"title": "transfer to lake natron"}, format="json")
        self.assertEqual((again.status_code, again.json()["id"]), (200, r.json()["id"]))
        shared = self.api.post("/api/activities/custom/activity-type/", {"title": "game drive"}, format="json")
        self.assertFalse(shared.json()["is_custom"])                                          # uses the shared one
        self.assertEqual(ActivityType.objects.count(), 2)

    def test_name_needed(self):
        self.assertEqual(self.api.post("/api/activities/custom/activity-type/", {"title": " "}, format="json").status_code, 400)

    def test_places_destinations_and_lodges(self):
        dest = Destination.objects.create(name="Ngorongoro Highlands", destination_type="Park")
        Accommodation.objects.create(name="Ngorongoro Wild Camp", tag_label="TentedCamp", park_status="OutsidePark",
                                     destination=dest, featured_image="x.jpg")
        ActivityLocation.objects.create(location_name="Ngorongoro Crater Floor")
        found = self.api.get("/api/activities/live/search/activity/location/", {"search": "ngorongoro"}).json()
        self.assertEqual([(p["location_name"], p["kind"]) for p in found], [
            ("Ngorongoro Crater Floor", "place"), ("Ngorongoro Highlands", "destination"), ("Ngorongoro Wild Camp", "lodge")])
        made = self.api.post("/api/activities/custom/place/", {"location_name": "Ngorongoro Wild Camp"}, format="json")
        self.assertEqual(made.status_code, 201)
        self.assertEqual(ActivityLocation.objects.get(location_name="Ngorongoro Wild Camp").company, self.company)
        found = self.api.get("/api/activities/live/search/activity/location/", {"search": "wild camp"}).json()
        self.assertEqual([(p["location_name"], p["kind"]) for p in found], [("Ngorongoro Wild Camp", "place")])  # no double
        self.assertEqual(self.as_(self.rival_mgr).get("/api/activities/live/search/activity/location/",
                                                      {"search": "wild camp"}).json()[0]["kind"], "lodge")

    def test_sign_in_needed(self):
        self.assertIn(APIClient().post("/api/activities/custom/activity-type/", {"title": "X y"}).status_code, (401, 403))
