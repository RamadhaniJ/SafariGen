"""Company lodges and company rates (Accommodation/company_rates.py, Itinerary/pricing.py _room_rate_for)."""
from datetime import date
from decimal import Decimal as D

from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from Accommodation.models import Accommodation, AccommodationSeason, RoomRate
from Accommodation.price_grid import build_grid
from Configuration.models import ConfigurationData
from Itinerary.models import ItineraryPricingSnapshot
from Itinerary.tests import (PricingTestCase, make_acc_season, make_accommodation, make_client_request, make_day,
                             make_destination, make_room, make_version)
from Users.models import Company, CustomUserModel

def png():
    import io
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (80, 88, 58)).save(buf, "PNG")
    return SimpleUploadedFile("p.png", buf.getvalue(), content_type="image/png")


def user(email, role):
    return CustomUserModel.objects.create_user(email=email, password="x-Strong-pass-1", full_name=email,
                                               role=role, is_active=True, status="Active")


class CompanyRatesTests(PricingTestCase):
    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("0"))
        self.manager, self.staff, self.rival_mgr = user("m@x.test", "MANAGER"), user("s@x.test", "STAFF"), user("r@x.test", "MANAGER")
        self.company = Company.objects.create(owner=self.manager, name="Trails", email="t@x.test", vehicle_rate_per_day=0)
        self.staff.companies.add(self.company)
        self.rival = Company.objects.create(owner=self.rival_mgr, name="Rival", email="r@x.test", vehicle_rate_per_day=0)
        self.town = make_destination("Arusha", "City")
        self.lodge = make_accommodation("Shared Lodge", destination=self.town)
        high = make_acc_season(self.lodge, "SafariGen High", (1, 7), (31, 10))
        self.double = make_room(self.lodge, "Double", [(high, D("400")), (None, D("300"))])
        self.api = {u.email: self.client_for(u) for u in (self.manager, self.staff, self.rival_mgr)}
        self.sheet_url = f"/api/accommodation/company/{self.company.id}/lodges/{self.lodge.id}/rates/"

    def client_for(self, u):
        c = APIClient(); c.force_authenticate(u); return c

    def quote(self, company, start=date(2026, 6, 29), status="DRAFT"):
        req = make_client_request(start=start, travellers=[("ADULT", 2, False)])
        req.client_requested.company = company
        req.client_requested.save()
        v = make_version(req)
        v.is_current, v.status = True, status
        v.save()
        make_day(v, 1, 1, self.town, self.lodge, rooms=[(self.double, 1)])     # 29 Jun
        make_day(v, 2, 1, self.town, self.lodge, rooms=[(self.double, 1)])     # 30 Jun
        make_day(v, 5, 1, self.town, self.lodge, rooms=[(self.double, 1)])     # 3 Jul
        return v

    def nights(self, snap):
        return {i.day_number: (i.unit_price, "Your company rate" in i.item_description)
                for i in snap.breakdown_items.filter(category="ACCOMMODATION")}

    def save_sheet(self, who="m@x.test", **sheet):
        r = self.api[who].put(self.sheet_url, sheet, format="json")
        return r

    def test_company_rates_with_own_seasons_and_fallback(self):
        # Contract: High from 30 Jun at $350 (no all-year price): 29 Jun falls back to SafariGen's $300
        r = self.save_sheet(seasons=[{"key": "h", "name": "High", "start_day": 30, "start_month": 6, "end_day": 31, "end_month": 10}],
                            room_types=[{"id": self.double.id}],
                            rates=[{"room_type": self.double.id, "season": "h", "meal_plan": "FB", "price": "350"}])
        self.assertEqual(r.status_code, 200, r.content)
        mine = self.price(self.quote(self.company))
        self.assertEqual(self.nights(mine), {1: (D("300.00"), False), 2: (D("350.00"), True), 5: (D("350.00"), True)})
        theirs = self.price(self.quote(self.rival))                         # another company: SafariGen's only
        self.assertEqual(self.nights(theirs), {1: (D("300.00"), False), 2: (D("300.00"), False), 5: (D("400.00"), False)})
        self.assertEqual(AccommodationSeason.objects.filter(company=self.company).count(), 1)

    def test_saving_reprices_open_quotes_only(self):
        open_q, booked = self.quote(self.company), self.quote(self.company, status="ACCEPTED")
        self.price(open_q); self.price(booked)
        r = self.save_sheet(who="s@x.test", seasons=[], room_types=[{"id": self.double.id}],     # staff may do it too
                            rates=[{"room_type": self.double.id, "season": None, "meal_plan": "FB", "price": "250"}])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["quotes"], {"repriced": 1, "kept_missing_prices": 0})
        self.assertEqual(ItineraryPricingSnapshot.objects.get(version=open_q).total_accommodation, D("750.00"))
        self.assertEqual(ItineraryPricingSnapshot.objects.get(version=booked).total_accommodation, D("1000.00"))

    def test_own_room_on_a_shared_lodge_is_private(self):
        r = self.save_sheet(seasons=[], room_types=[{"id": self.double.id}, {"key": "n", "name": "Honeymoon Suite", "capacity": 2}],
                            rates=[{"room_type": "n", "season": None, "meal_plan": "FB", "price": "600"}])
        self.assertEqual(r.status_code, 200, r.content)
        names = lambda who, co: [x["room_name"] for x in self._rooms_hint(who, co)]
        self.assertEqual(names("m@x.test", self.company), ["Double", "Honeymoon Suite"])
        self.assertEqual(names("r@x.test", self.rival), ["Double"])
        grid = build_grid(self.lodge)                                                  # admin grid: SafariGen's only
        self.assertEqual({r["room"].name for r in grid["rows"]}, {"Double"})

    def _rooms_hint(self, who, company):
        req = make_client_request(start=date(2026, 7, 10), travellers=[("ADULT", 2, False)])
        req.client_requested.company = company
        req.client_requested.save()
        res = self.api[who].get("/api/accommodation/searching/accommodations/", {"search": "Shared", "client_id": req.id})
        return res.json()[0]["available_room_rates"]

    def test_bad_sheet_is_refused_and_nothing_saved(self):
        r = self.save_sheet(seasons=[{"key": "x", "name": "", "start_day": 31, "start_month": 2, "end_day": 1, "end_month": 3}],
                            room_types=[{"id": self.double.id}],
                            rates=[{"room_type": self.double.id, "season": None, "meal_plan": "FB", "price": "-5"}])
        self.assertEqual(r.status_code, 400)
        self.assertTrue(r.json()["errors"])
        self.assertFalse(RoomRate.objects.filter(company=self.company).exists())

    def test_other_company_cannot_touch_the_sheet(self):
        self.assertEqual(self.api["r@x.test"].get(self.sheet_url).status_code, 403)
        self.assertEqual(self.api["r@x.test"].put(self.sheet_url, {}, format="json").status_code, 403)

    def test_own_lodge_add_price_and_delete(self):
        url = f"/api/accommodation/company/{self.company.id}/lodges/"
        r = self.api["s@x.test"].post(url, {"name": "Bush Hideout", "destination": self.town.id, "tag_label": "TentedCamp",
                                            "park_status": "OutsidePark", "description": "Six tents by the river.",
                                            "featured_image": png()})
        self.assertEqual(r.status_code, 201, r.content)
        lodge = Accommodation.objects.get(pk=r.json()["id"])
        self.assertEqual(lodge.company, self.company)
        dup = self.api["m@x.test"].post(url, {"name": "shared lodge", "destination": self.town.id,
                                              "featured_image": png()})
        self.assertEqual(dup.status_code, 400)                                          # already on the list
        search = lambda who: [x["name"] for x in self.api[who].get("/api/accommodation/searching/accommodations/", {"search": "Bush"}).json()]
        self.assertEqual(search("m@x.test"), ["Bush Hideout"])
        self.assertEqual(search("r@x.test"), [])                                        # private to the company
        sheet = f"{url}{lodge.id}/rates/"
        r = self.api["m@x.test"].put(sheet, {"seasons": [], "room_types": [{"key": "t", "name": "Tent", "capacity": 2}],
                                             "rates": [{"room_type": "t", "season": None, "meal_plan": "FB", "price": "180"}]}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        tent = lodge.room_type.get()
        req = make_client_request(start=date(2026, 7, 10), travellers=[("ADULT", 2, False)])
        req.client_requested.company = self.company
        req.client_requested.save()
        v = make_version(req)
        make_day(v, 1, 2, self.town, lodge, rooms=[(tent, 1)])
        self.assertEqual(self.price(v).total_accommodation, D("360.00"))
        self.assertEqual(self.api["m@x.test"].delete(f"{url}{lodge.id}/").status_code, 400)  # used in a quote
        self.assertEqual(self.api["r@x.test"].delete(f"{url}{lodge.id}/").status_code, 403)
