"""
Tests for the lodge price grid (Admin → Lodges & hotels → Room prices).

Run with:  .venv/bin/python manage.py test Accommodation
"""

from decimal import Decimal as D

from django.test import TestCase
from django.urls import reverse

from Accommodation.models import Accommodation, AccommodationRoomType, AccommodationSeason, RoomRate
from Accommodation.price_grid import build_grid, uncovered_ranges
from Users.models import CustomUserModel


class PriceGridTests(TestCase):

    def setUp(self):
        self.admin = CustomUserModel.objects.create_superuser(email="a@x.test", password="x-Strong-pass-1", full_name="A")
        self.client.force_login(self.admin)
        self.acc = Accommodation.objects.create(name="Planet Lodge", tag_label="Lodge", park_status="OutsidePark",
                                                featured_image="x.jpg")
        self.high = AccommodationSeason.objects.create(accommodation=self.acc, name="High", start_day=1, start_month=1, end_day=29, end_month=2)
        self.low = AccommodationSeason.objects.create(accommodation=self.acc, name="Low", start_day=1, start_month=4, end_day=31, end_month=5)
        self.triple = AccommodationRoomType.objects.create(accommodation=self.acc, name="Triple")
        RoomRate.objects.create(room_type=self.triple, season=self.high, meal_plan="BB", price_per_night=D("197"))
        self.url = reverse("admin:accommodation-price-grid", args=[self.acc.pk])

    def cell(self, season, plan="BB"):
        return f"price__{self.triple.id}__{plan}__{season.id if season else 'all'}"

    def test_uncovered_dates(self):
        self.assertEqual(uncovered_ranges([self.high, self.low]), ["1 Mar – 31 Mar", "1 Jun – 31 Dec"])
        wrap = AccommodationSeason(name="Festive", start_day=16, start_month=12, end_day=15, end_month=1)
        self.assertEqual(uncovered_ranges([wrap]), ["16 Jan – 15 Dec"])

    def test_grid_shows_prices_and_gaps(self):
        g = build_grid(self.acc)
        self.assertEqual([c["name"] for c in g["columns"]], ["High", "Low", "All year"])
        (row,) = g["rows"]                                   # only BB is in use
        self.assertEqual([str(c["value"]) for c in row["cells"]], ["197.00", "", ""])
        self.assertEqual([c["gap"] for c in row["cells"]], [False, True, False])
        self.assertIn("Triple: no price for Low (1 Apr – 31 May)", g["missing"])
        self.assertIn("Triple: no season covers 1 Mar – 31 Mar, 1 Jun – 31 Dec and there's no all-year price", g["missing"])

    def test_page_opens(self):
        r = self.client.get(self.url)
        self.assertEqual(r.status_code, 200)
        self.assertContains(r, "Room prices — Planet Lodge")
        self.assertContains(r, 'name="%s"' % self.cell(self.low))

    def test_save_adds_changes_and_removes(self):
        r = self.client.post(self.url, {
            self.cell(self.high): "",                # remove
            self.cell(self.low): "127.50",           # add
            self.cell(None): "150",                  # all-year: add
        })
        self.assertEqual(r.status_code, 302)
        rates = {(x.season_id, x.meal_plan): x.price_per_night for x in RoomRate.objects.filter(room_type=self.triple)}
        self.assertEqual(rates, {(self.low.id, "BB"): D("127.50"), (None, "BB"): D("150.00")})
        self.client.post(self.url, {self.cell(None): "160"})          # change
        self.assertEqual(RoomRate.objects.get(room_type=self.triple, season=None).price_per_night, D("160.00"))

    def test_all_year_price_closes_every_gap(self):
        self.client.post(self.url, {self.cell(None): "150"})
        self.assertEqual(build_grid(self.acc)["missing"], [])

    def test_invalid_price_saves_nothing_and_keeps_input(self):
        r = self.client.post(self.url, {self.cell(self.low): "abc", self.cell(None): "150"})
        self.assertEqual(r.status_code, 200)
        self.assertContains(r, "Nothing was saved")
        self.assertContains(r, 'value="150"')
        self.assertFalse(RoomRate.objects.filter(season=None).exists())
        r = self.client.post(self.url, {self.cell(self.low): "-5"})
        self.assertContains(r, "can&#x27;t be negative")

    def test_other_lodges_cells_are_ignored(self):
        other = Accommodation.objects.create(name="Other", tag_label="Lodge", park_status="OutsidePark", featured_image="x.jpg")
        other_room = AccommodationRoomType.objects.create(accommodation=other, name="Double")
        self.client.post(self.url, {f"price__{other_room.id}__BB__all": "999"})
        self.assertFalse(RoomRate.objects.filter(room_type=other_room).exists())

    def test_staff_without_admin_access_is_refused(self):
        staff = CustomUserModel.objects.create_user(email="s@x.test", password="x-Strong-pass-1", full_name="S",
                                                    role="STAFF", is_active=True)
        self.client.force_login(staff)
        self.assertEqual(self.client.get(self.url).status_code, 302)   # sent to admin login


class SeasonYearGapTests(TestCase):
    """With dated seasons the grid checks each year from this year on (issue 5)."""

    def test_gaps_per_year(self):
        from datetime import date
        from Accommodation.price_grid import uncovered_by_year
        from Accommodation.models import AccommodationSeason as S
        a = S(name="High", start_day=1, start_month=1, end_day=31, end_month=12, year=2027)
        b = S(name="High", start_day=1, start_month=1, end_day=30, end_month=6, year=2028)
        self.assertEqual(uncovered_by_year([a, b], today=date(2026, 12, 11)), ["2028: 1 Jul – 31 Dec"])
        # an every-year season fills the gaps of any year
        c = S(name="Low", start_day=1, start_month=7, end_day=31, end_month=12)
        self.assertEqual(uncovered_by_year([a, b, c], today=date(2026, 12, 11)), [])



class FavouriteAccommodationTests(TestCase):
    """Each user's favourite lodges: hearted on the Accommodations page, first in the builder's lodge search."""

    def setUp(self):
        from rest_framework.test import APIClient
        self.me = CustomUserModel.objects.create_user(email="me@x.test", password="x-Strong-pass-1", full_name="Me",
                                                      role="STAFF", is_active=True, status="Active")
        self.other = CustomUserModel.objects.create_user(email="o@x.test", password="x-Strong-pass-1", full_name="O",
                                                         role="STAFF", is_active=True, status="Active")
        mk = lambda name: Accommodation.objects.create(name=name, tag_label="Lodge", park_status="OutsidePark",
                                                       featured_image="x.jpg")
        self.alpha, self.bravo, self.camp = mk("Serengeti Alpha Lodge"), mk("Serengeti Bravo Lodge"), mk("Tarangire Camp")
        self.api = APIClient()
        self.api.force_authenticate(self.me)

    def search(self, **params):
        r = self.api.get("/api/accommodation/searching/accommodations/", params)
        self.assertEqual(r.status_code, 200, r.content)
        return [(x["name"], x["is_favourite"]) for x in r.json()]

    def test_heart_and_unheart(self):
        self.assertEqual(self.api.post(f"/api/accommodation/favourites/{self.bravo.id}/").json()["is_favourite"], True)
        self.api.post(f"/api/accommodation/favourites/{self.bravo.id}/")          # twice is fine
        lib = {x["name"]: x["is_favourite"] for x in self.api.get("/api/accommodation/library/").json()["lodges"]}
        self.assertEqual(lib, {"Serengeti Alpha Lodge": False, "Serengeti Bravo Lodge": True, "Tarangire Camp": False})
        self.api.delete(f"/api/accommodation/favourites/{self.bravo.id}/")
        self.assertFalse(any(x["is_favourite"] for x in self.api.get("/api/accommodation/library/").json()["lodges"]))

    def test_favourites_first_in_search(self):
        self.assertEqual(self.search(search="Serengeti"), [("Serengeti Alpha Lodge", False), ("Serengeti Bravo Lodge", False)])
        self.api.post(f"/api/accommodation/favourites/{self.bravo.id}/")
        self.assertEqual(self.search(search="Serengeti"), [("Serengeti Bravo Lodge", True), ("Serengeti Alpha Lodge", False)])

    def test_favourites_before_typing(self):
        self.assertEqual(self.search(favourites="1"), [])
        self.api.post(f"/api/accommodation/favourites/{self.camp.id}/")
        self.assertEqual(self.search(favourites="1"), [("Tarangire Camp", True)])
        self.assertEqual(self.search(), [])                                    # nothing typed, no favourites asked

    def test_favourites_are_per_user(self):
        self.api.post(f"/api/accommodation/favourites/{self.camp.id}/")
        other = __import__("rest_framework.test", fromlist=["APIClient"]).APIClient()
        other.force_authenticate(self.other)
        self.assertEqual(other.get("/api/accommodation/searching/accommodations/", {"favourites": "1"}).json(), [])

    def test_sign_in_needed(self):
        from rest_framework.test import APIClient
        self.assertIn(APIClient().get("/api/accommodation/library/").status_code, (401, 403))


class TeamFavouriteAccommodationTests(TestCase):
    """Team favourites: a manager picks lodges for the whole company; staff see them first too."""

    def setUp(self):
        from rest_framework.test import APIClient
        from Users.models import Company
        mk_user = lambda email, role: CustomUserModel.objects.create_user(
            email=email, password="x-Strong-pass-1", full_name=email, role=role, is_active=True, status="Active")
        self.manager, self.staff, self.outsider = mk_user("m@x.test", "MANAGER"), mk_user("s@x.test", "STAFF"), mk_user("o@x.test", "MANAGER")
        self.company = Company.objects.create(owner=self.manager, name="Trails", email="t@x.test")
        self.staff.companies.add(self.company)
        Company.objects.create(owner=self.outsider, name="Rival", email="r@x.test")
        mk = lambda name: Accommodation.objects.create(name=name, tag_label="Lodge", park_status="OutsidePark", featured_image="x.jpg")
        self.alpha, self.bravo = mk("Serengeti Alpha Lodge"), mk("Serengeti Bravo Lodge")
        self.clients = {}
        for u in (self.manager, self.staff, self.outsider):
            c = APIClient(); c.force_authenticate(u); self.clients[u.email] = c
        self.url = f"/api/accommodation/team-favourites/{self.company.id}/{self.bravo.id}/"

    def search(self, who, **params):
        r = self.clients[who].get("/api/accommodation/searching/accommodations/", params)
        return [(x["name"], x["favourite_kind"]) for x in r.json()]

    def test_manager_sets_staff_sees_first(self):
        self.assertEqual(self.clients["m@x.test"].post(self.url).status_code, 200)
        self.assertEqual(self.search("s@x.test", search="Serengeti"), [("Serengeti Bravo Lodge", "team"), ("Serengeti Alpha Lodge", "")])
        self.assertEqual(self.search("s@x.test", favourites="1"), [("Serengeti Bravo Lodge", "team")])
        self.assertEqual(self.search("o@x.test", favourites="1"), [])                       # other company
        lib = self.clients["s@x.test"].get("/api/accommodation/library/").json()
        self.assertEqual(lib["companies"], [{"id": str(self.company.id), "name": "Trails", "can_edit": False}])
        self.assertEqual({x["name"]: x["team_companies"] for x in lib["lodges"]},
                         {"Serengeti Alpha Lodge": [], "Serengeti Bravo Lodge": [str(self.company.id)]})

    def test_mine_and_team_together(self):
        self.clients["m@x.test"].post(self.url)
        self.clients["s@x.test"].post(f"/api/accommodation/favourites/{self.bravo.id}/")
        self.clients["s@x.test"].post(f"/api/accommodation/favourites/{self.alpha.id}/")
        self.assertEqual(self.search("s@x.test", favourites="1"), [("Serengeti Alpha Lodge", "mine"), ("Serengeti Bravo Lodge", "both")])

    def test_only_the_company_manager_can_change(self):
        self.assertEqual(self.clients["s@x.test"].post(self.url).status_code, 403)          # staff
        self.assertEqual(self.clients["o@x.test"].post(self.url).status_code, 403)          # other company's manager
        self.clients["m@x.test"].post(self.url)
        self.assertEqual(self.clients["m@x.test"].delete(self.url).status_code, 200)
        self.assertEqual(self.search("s@x.test", favourites="1"), [])
