"""
Characterisation tests for the pricing engine (Itinerary/pricing.py).

These tests pin down what calculate_and_save_pricing_snapshot() returns TODAY,
including behaviour we already know is questionable (marked "CURRENT
BEHAVIOUR"). They are a safety net: when pricing is changed on purpose, the
affected test should be updated in the same change, with the reason.

Run with:
    cd backend && .venv/bin/python manage.py test Itinerary.tests
"""

from datetime import date
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase

from Accommodation.models import (
    Accommodation,
    AccommodationRoomType,
    AccommodationSeason,
    RoomRate,
)
from Activities.models import Activity, ActivityType
from Clients.models import ClientInformation, ClientRequestInformation, Traveller
from Clients.utils.residency import determine_residency, is_eac_country
from Configuration.models import ConfigurationData
from Destinations.models import Destination, DestinationFee, DestinationSeason
from Itinerary.models import (
    ItineraryPricingSnapshot,
    ItineraryVersion,
    MainDayByDayItinerary,
    SelectedDayRoom,
)
from Itinerary.pricing import MissingPricesError, calculate_and_save_pricing_snapshot
from Meal.models import MealPlan, OptionalMeal

D = Decimal


# ---------------------------------------------------------------------------
# Small builders so each test only states what matters to it
# ---------------------------------------------------------------------------

_counter = {"n": 0}


def _uid():
    _counter["n"] += 1
    return _counter["n"]


def make_client_request(country="United States", start=date(2026, 7, 10), travellers=()):
    """travellers: iterable of (age_category, number, is_resident)."""
    client = ClientInformation.objects.create(
        email=f"guest{_uid()}@example.com",
        salutation="Mr",
        first_name="Test",
        last_name="Guest",
        country=country,
    )
    req = ClientRequestInformation.objects.create(
        client_requested=client,
        tour_title="Test Safari",
        tour_type="Private",
        country_visited="Tanzania",
        tour_start_date=start,
    )
    for age, number, resident in travellers:
        Traveller.objects.create(request=req, age_category=age, number=number, is_resident=resident)
    return req


def make_version(client_request):
    return ItineraryVersion.objects.create(client_request=client_request, version_number=1)


def make_destination(name, kind, vat=D("0")):
    # The fee tests below pin fees before VAT, so test destinations default to 0% VAT.
    # Real destinations default to 18% (see ParkFeeVatTests).
    return Destination.objects.create(name=name, destination_type=kind, featured_img="x.jpg", vat_percent=vat)


def make_accommodation(name, inside_park=False, conc=(0, 0, 0, 0), destination=None):
    """conc = (adult_non_resident, child_non_resident, adult_resident, child_resident)."""
    kwargs = {}
    if inside_park:
        kwargs = dict(
            concession_fee_adult_non_resident=conc[0],
            concession_fee_child_non_resident=conc[1],
            concession_fee_adult_resident=conc[2],
            concession_fee_child_resident=conc[3],
        )
    return Accommodation.objects.create(
        name=name,
        destination=destination,
        tag_label="Lodge",
        park_status="InsidePark" if inside_park else "OutsidePark",
        featured_image="x.jpg",
        **kwargs,
    )


def make_acc_season(acc, name, start, end):
    """start/end are (day, month)."""
    return AccommodationSeason.objects.create(
        accommodation=acc, name=name,
        start_day=start[0], start_month=start[1],
        end_day=end[0], end_month=end[1],
    )


def make_room(acc, name, rates):
    """rates: iterable of (season_or_None, price)."""
    room = AccommodationRoomType.objects.create(accommodation=acc, name=name)
    for season, price in rates:
        RoomRate.objects.create(room_type=room, season=season, meal_plan="FB", price_per_night=price)
    return room


def make_dest_season(dest, name, start=None, end=None):
    return DestinationSeason.objects.create(
        destination=dest, season_name=name,
        start_day=start[0] if start else None, start_month=start[1] if start else None,
        end_day=end[0] if end else None, end_month=end[1] if end else None,
    )


def make_fee(dest, season, category, residency, adult, child=None):
    return DestinationFee.objects.create(
        destination=dest, seasons=season, fee_category=category,
        residency_label=residency, adult_fee=adult, child_fee=child,
    )


def make_day(version, day_number, nights=1, destination=None, accommodation=None, rooms=()):
    day = MainDayByDayItinerary.objects.create(
        version=version, day_number=day_number, nights_number=nights,
        destination=destination, accommodation=accommodation,
    )
    for room, qty in rooms:
        SelectedDayRoom.objects.create(day_itinerary=day, room_type=room, quantity=qty)
    return day


_activity_type = {}


def make_activity(day, title="Game Drive", **kwargs):
    if title not in _activity_type or not ActivityType.objects.filter(pk=_activity_type[title].pk).exists():
        _activity_type[title] = ActivityType.objects.create(title=title)
    kwargs.setdefault("moment", "5_FULL_DAY")
    return Activity.objects.create(day_itinerary=day, activity_type=_activity_type[title], **kwargs)


def make_meal(day, name="Bush Dinner", is_optional=True, price=0):
    plan = MealPlan.objects.create(name=name)
    return OptionalMeal.objects.create(day_optional_meal=day, meal=plan, is_optional=is_optional, price=price)


class PricingTestCase(TestCase):
    """Base class: never call Mapbox from tests."""

    def setUp(self):
        patcher = patch("Itinerary.pricing.generate_and_save_safari_map", return_value=True)
        self.mock_map = patcher.start()
        self.addCleanup(patcher.stop)

    def price(self, version, commission=0):
        snap = calculate_and_save_pricing_snapshot(version, commission_percentage=commission)
        snap.refresh_from_db()  # read back the stored, rounded values
        return snap

    def items(self, snap, category=None):
        qs = snap.breakdown_items.all()
        if category:
            qs = qs.filter(category=category)
        return list(qs)


# ---------------------------------------------------------------------------
# 1. A complete safari, totals checked line by line
# ---------------------------------------------------------------------------

class FullItineraryTests(PricingTestCase):
    """
    3 paying guests (2 adults + 1 child, non-resident, US) + 1 infant (free).
    Day 1   Arusha (City)       Hotel outside park, Double x1, 1 night
    Day 2-3 Serengeti (Park)    Lodge inside park, Double x1 + Single x1, 2 nights,
                                activities and meals
    Day 4   Arusha (City)       no accommodation (departure)
    Vehicle rate from ConfigurationData = 300/day, 10% commission.
    """

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("300"))

        req = make_client_request(travellers=[
            ("ADULT", 2, False), ("CHILD", 1, False), ("INFANT", 1, False),
        ])
        self.req = req
        self.version = make_version(req)

        arusha = make_destination("Arusha", "City")
        serengeti = make_destination("Serengeti", "Park")

        hotel = make_accommodation("Arusha Hotel")
        hotel_double = make_room(hotel, "Double", [(None, D("120"))])

        lodge = make_accommodation("Serengeti Lodge", inside_park=True, conc=(70, 20, 10, 5))
        high = make_acc_season(lodge, "High", (1, 6), (31, 10))
        lodge_double = make_room(lodge, "Double", [(high, D("400")), (None, D("300"))])
        lodge_single = make_room(lodge, "Single", [(high, D("250"))])

        s_high = make_dest_season(serengeti, "High", (1, 7), (30, 9))
        s_all = make_dest_season(serengeti, "ALL_YEAR")
        make_fee(serengeti, s_high, "ParkFee", "NON_RESIDENT", D("82"), D("23.60"))
        make_fee(serengeti, s_all, "ParkFee", "NON_RESIDENT", D("70"), D("20"))   # not used: High wins
        make_fee(serengeti, s_all, "RescueFee", "NON_RESIDENT", D("1"), D("1"))   # fallback to ALL_YEAR

        make_day(self.version, 1, 1, arusha, hotel, rooms=[(hotel_double, 1)])
        day2 = make_day(self.version, 2, 2, serengeti, lodge, rooms=[(lodge_double, 1), (lodge_single, 1)])
        make_day(self.version, 4, 1, arusha, None)

        make_activity(day2, "Game Drive", is_optional=True, optional_activity_price=50, price_per="PerPersonal")
        make_activity(day2, "Balloon", is_optional=True, optional_activity_price=600, price_per="PerVehicle")
        make_activity(day2, "Included Walk", is_optional=False)   # included, no cost: free
        make_activity(day2, "Transfer", transit_fee_included=True, transit_fee=30, transit_fee_per="Pax")
        make_activity(day2, "Crater Transit", transit_fee_included=True, transit_fee=15, transit_fee_per="Vehicle")
        make_meal(day2, "Bush Dinner", is_optional=True, price=45)
        make_meal(day2, "Included Lunch", is_optional=False, price=10)

        self.snap = self.price(self.version, commission=10)

    def test_category_totals(self):
        s = self.snap
        self.assertEqual(s.total_accommodation, D("1420.00"))   # 120 + (400 + 250) x 2
        self.assertEqual(s.total_concession_fees, D("320.00"))  # (70x2 + 20x1) x 2 nights
        self.assertEqual(s.total_park_fees, D("378.20"))        # park (82x2 + 23.60) x2 + rescue (1x3) once per trip
        self.assertEqual(s.total_activities, D("855.00"))       # 50x3 + 600x1 + 30x3 + 15x1
        self.assertEqual(s.total_optional_meals, D("135.00"))   # 45 x 3
        self.assertEqual(s.total_transport_vehicle, D("1200.00"))  # 1 vehicle x 4 days x 300

    def test_grand_totals(self):
        s = self.snap
        self.assertEqual(s.subtotal_net, D("4308.20"))
        self.assertEqual(s.commission_percentage, D("10.00"))
        self.assertEqual(s.commission_amount, D("430.82"))
        self.assertEqual(s.grand_total, D("4739.02"))
        self.assertEqual(s.price_per_person, D("1579.67"))  # infant not counted

    def test_client_request_summary_updated(self):
        self.req.refresh_from_db()
        self.assertEqual(self.req.safari_grand_total, D("4739.02"))
        self.assertEqual(self.req.price_per_personal, D("1579.67"))

    def test_breakdown_lines(self):
        lines = [
            (i.day_number, i.category, i.item_title, i.unit_price, i.quantity, i.line_total)
            for i in self.items(self.snap)
        ]
        self.assertCountEqual(lines, [
            (0, "VEHICLE", "4WD Safari Vehicle (Land Cruiser)", D("300"), D("4"), D("1200")),
            (1, "ACCOMMODATION", "Arusha Hotel — Double", D("120"), D("1"), D("120")),
            (2, "ACCOMMODATION", "Serengeti Lodge — Double", D("400"), D("2"), D("800")),
            (2, "ACCOMMODATION", "Serengeti Lodge — Single", D("250"), D("2"), D("500")),
            (2, "CONCESSION", "Serengeti Lodge — Adult Concession", D("70"), D("4"), D("280")),
            (2, "CONCESSION", "Serengeti Lodge — Child Concession", D("20"), D("2"), D("40")),
            (2, "PARK_FEE", "Serengeti — Adult Park Entry Fee", D("82"), D("4"), D("328")),
            (2, "PARK_FEE", "Serengeti — Child Park Entry Fee", D("23.60"), D("2"), D("47.20")),
            (2, "PARK_FEE", "Serengeti — Adult Rescue Fee", D("1"), D("2"), D("2")),  # per trip
            (2, "PARK_FEE", "Serengeti — Child Rescue Fee", D("1"), D("1"), D("1")),
            (2, "ACTIVITY", "Game Drive (Optional)", D("50"), D("3"), D("150")),
            (2, "ACTIVITY", "Balloon (Optional)", D("600"), D("1"), D("600")),
            (2, "ACTIVITY", "Transfer — Transit Fee", D("30"), D("3"), D("90")),
            (2, "ACTIVITY", "Crater Transit — Transit Fee", D("15"), D("1"), D("15")),
            (2, "OPTIONAL_MEAL", "Bush Dinner", D("45"), D("3"), D("135")),
        ])

    def test_descriptions_and_dates(self):
        by_title = {i.item_title: i for i in self.items(self.snap)}
        self.assertEqual(by_title["Arusha Hotel — Double"].date_display, "10 Jul 2026")
        self.assertEqual(by_title["Arusha Hotel — Double"].item_description, "Full Board (Breakfast, Lunch, Dinner) | All Year | 1 night")
        self.assertEqual(by_title["Arusha Hotel — Double"].unit_label, "room")
        dbl = by_title["Serengeti Lodge — Double"]
        self.assertEqual(dbl.date_display, "11-12 Jul 2026")
        self.assertEqual(dbl.item_description, "Full Board (Breakfast, Lunch, Dinner) | High | 2 nights")
        self.assertEqual(dbl.unit_label, "room-night")
        self.assertEqual(by_title["Serengeti — Adult Park Entry Fee"].item_description, "High | NON_RESIDENT | 2 nights")
        self.assertEqual(by_title["Serengeti Lodge — Adult Concession"].item_description, "Inside Park | NON_RESIDENT | 2 nights")
        self.assertEqual(by_title["Game Drive (Optional)"].item_description, "Full Day | PerPersonal × 3")
        veh = by_title["4WD Safari Vehicle (Land Cruiser)"]
        self.assertEqual(veh.date_display, "All 4 Days")
        self.assertEqual(veh.item_description, "1 vehicle × 4 days")

    def test_recalculating_replaces_the_snapshot(self):
        self.price(self.version, commission=0)
        self.assertEqual(ItineraryPricingSnapshot.objects.filter(version=self.version).count(), 1)
        snap = ItineraryPricingSnapshot.objects.get(version=self.version)
        self.assertEqual(snap.grand_total, D("4308.20"))
        self.assertEqual(snap.breakdown_items.count(), 15)

    def test_map_generation_is_attempted(self):
        self.assertTrue(self.mock_map.called)


# ---------------------------------------------------------------------------
# 2. Travellers, vehicles, commission
# ---------------------------------------------------------------------------

class TravellerAndVehicleTests(PricingTestCase):

    def _vehicle_only(self, travellers, commission=0, config_rate="100"):
        if config_rate is not None:
            ConfigurationData.objects.create(vehicle_rent_pricing=D(config_rate))
        version = make_version(make_client_request(travellers=travellers))
        make_day(version, 1, 2)
        return self.price(version, commission)

    def test_one_vehicle_per_six_paying_travellers(self):
        snap = self._vehicle_only([("ADULT", 6, False)])
        self.assertEqual(snap.total_transport_vehicle, D("200.00"))  # 1 x 2 days x 100
        snap = self._vehicle_only([("ADULT", 7, False)], config_rate=None)
        self.assertEqual(snap.total_transport_vehicle, D("400.00"))  # 2 x 2 x 100 (first config row)

    def test_infants_do_not_count_for_vehicles_or_per_person(self):
        snap = self._vehicle_only([("ADULT", 6, False), ("INFANT", 3, False)])
        self.assertEqual(snap.total_transport_vehicle, D("200.00"))
        self.assertEqual(snap.price_per_person, D("33.33"))  # 200 / 6

    def test_only_infants_gives_one_vehicle_and_zero_per_person(self):
        snap = self._vehicle_only([("INFANT", 2, False)])
        self.assertEqual(snap.total_transport_vehicle, D("200.00"))
        self.assertEqual(snap.price_per_person, D("0.00"))

    def test_no_vehicle_price_anywhere_blocks_saving(self):
        # Was: a hard-coded $250/day used silently (review issue 4, fixed).
        with self.assertRaises(MissingPricesError) as ctx:
            self._vehicle_only([("ADULT", 2, False)], config_rate=None)
        self.assertEqual([m["kind"] for m in ctx.exception.missing], ["VEHICLE"])
        self.assertFalse(ItineraryPricingSnapshot.objects.exists())

    def test_first_configuration_row_wins(self):
        # CURRENT BEHAVIOUR (review issue 6): one global row, shared by all companies.
        ConfigurationData.objects.create(vehicle_rent_pricing=D("180"))
        ConfigurationData.objects.create(vehicle_rent_pricing=D("999"))
        snap = self._vehicle_only([("ADULT", 2, False)], config_rate=None)
        self.assertEqual(snap.total_transport_vehicle, D("360.00"))

    def test_vehicle_days_use_furthest_day_reached(self):
        ConfigurationData.objects.create(vehicle_rent_pricing=D("100"))
        version = make_version(make_client_request(travellers=[("ADULT", 2, False)]))
        make_day(version, 1, 3)  # days 1-3
        make_day(version, 4, 2)  # days 4-5
        snap = self.price(version)
        self.assertEqual(snap.total_transport_vehicle, D("500.00"))

    def test_commission_rounding(self):
        snap = self._vehicle_only([("ADULT", 3, False)], commission="12.5", config_rate="33.33")
        self.assertEqual(snap.subtotal_net, D("66.66"))
        self.assertEqual(snap.commission_amount, D("8.33"))   # 8.3325 stored as 8.33
        self.assertEqual(snap.grand_total, D("74.99"))        # 74.9925
        self.assertEqual(snap.price_per_person, D("25.00"))   # 24.9975

    def test_no_days_still_creates_snapshot(self):
        version = make_version(make_client_request(travellers=[("ADULT", 2, False)]))
        snap = self.price(version)
        self.assertEqual(snap.total_transport_vehicle, D("0.00"))
        self.assertEqual(snap.grand_total, D("0.00"))
        self.assertEqual([i.date_display for i in self.items(snap, "VEHICLE")], ["All 0 Days"])


# ---------------------------------------------------------------------------
# 3. Accommodation rates and seasons
# ---------------------------------------------------------------------------

class AccommodationRateTests(PricingTestCase):

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("0.01"))
        self.acc = make_accommodation("Camp")

    def _room_price(self, start, room, nights=1, day_number=1):
        version = make_version(make_client_request(start=start, travellers=[("ADULT", 2, False)]))
        make_day(version, day_number, nights, None, self.acc, rooms=[(room, 1)])
        snap = self.price(version)
        return snap.total_accommodation, self.items(snap, "ACCOMMODATION")

    def test_season_that_wraps_over_new_year(self):
        peak = make_acc_season(self.acc, "Peak", (15, 12), (15, 3))
        room = make_room(self.acc, "Tent", [(peak, D("500")), (None, D("200"))])
        self.assertEqual(self._room_price(date(2027, 1, 5), room)[0], D("500.00"))
        self.assertEqual(self._room_price(date(2026, 12, 20), room)[0], D("500.00"))
        self.assertEqual(self._room_price(date(2026, 6, 1), room)[0], D("200.00"))

    def test_season_boundaries_are_inclusive(self):
        high = make_acc_season(self.acc, "High", (1, 7), (31, 8))
        room = make_room(self.acc, "Tent", [(high, D("500")), (None, D("200"))])
        self.assertEqual(self._room_price(date(2026, 7, 1), room)[0], D("500.00"))
        self.assertEqual(self._room_price(date(2026, 8, 31), room)[0], D("500.00"))
        self.assertEqual(self._room_price(date(2026, 9, 1), room)[0], D("200.00"))

    def test_season_is_picked_by_first_night_of_the_stay(self):
        # Stay starts 30 Jun (Low) and runs into July (High): whole stay at the first night's rate.
        high = make_acc_season(self.acc, "High", (1, 7), (31, 8))
        room = make_room(self.acc, "Tent", [(high, D("500")), (None, D("200"))])
        self.assertEqual(self._room_price(date(2026, 6, 30), room, nights=3)[0], D("600.00"))

    def test_season_uses_the_day_date_not_the_tour_start(self):
        high = make_acc_season(self.acc, "High", (1, 7), (31, 8))
        room = make_room(self.acc, "Tent", [(high, D("500")), (None, D("200"))])
        # tour starts 28 Jun, this accommodation is on day 4 = 1 Jul
        self.assertEqual(self._room_price(date(2026, 6, 28), room, day_number=4)[0], D("500.00"))

    def test_no_matching_season_uses_all_year_rate(self):
        high = make_acc_season(self.acc, "High", (1, 7), (31, 8))
        room = make_room(self.acc, "Tent", [(high, D("500")), (None, D("200"))])
        total, items = self._room_price(date(2026, 2, 1), room)
        self.assertEqual(total, D("200.00"))
        self.assertIn("| All Year |", items[0].item_description)

    def test_no_matching_season_and_no_all_year_rate_blocks_saving(self):
        # Was: silently charged another season's rate labelled "All Year" (issue 4, fixed).
        high = make_acc_season(self.acc, "High", (1, 7), (31, 8))
        peak = make_acc_season(self.acc, "Peak", (20, 12), (5, 1))
        room = make_room(self.acc, "Tent", [(high, D("500")), (peak, D("900"))])
        with self.assertRaises(MissingPricesError) as ctx:
            self._room_price(date(2026, 2, 1), room)
        (m,) = ctx.exception.missing
        self.assertEqual(m["kind"], "ROOM_RATE")
        self.assertIn("Camp — Tent: no price for 01 Feb 2026", m["message"])
        self.assertIn("no all-year price", m["message"])

    def test_season_matched_but_room_has_no_rate_for_it_uses_all_year_rate(self):
        # A genuine all-year price is still used; the line now says so (it used to say "High").
        make_acc_season(self.acc, "High", (1, 7), (31, 8))
        room = make_room(self.acc, "Tent", [(None, D("200"))])
        total, items = self._room_price(date(2026, 7, 10), room)
        self.assertEqual(total, D("200.00"))
        self.assertIn("| All Year |", items[0].item_description)

    def test_room_with_no_rates_blocks_saving(self):
        # Was: silently left out ($0). Now it's a missing price.
        room = make_room(self.acc, "Tent", [])
        with self.assertRaises(MissingPricesError):
            self._room_price(date(2026, 7, 10), room)

    def test_overlapping_seasons_pick_lowest_start_day(self):
        # CURRENT BEHAVIOUR: AccommodationSeason is ordered by (start_day, start_month),
        # so with overlaps the season whose start DAY-OF-MONTH is smallest wins.
        a = make_acc_season(self.acc, "Long", (10, 6), (31, 10))
        b = make_acc_season(self.acc, "Short", (5, 7), (20, 7))
        room = make_room(self.acc, "Tent", [(a, D("300")), (b, D("700"))])
        self.assertEqual(self._room_price(date(2026, 7, 10), room)[0], D("700.00"))

    def test_seasons_ignore_the_year(self):
        # CURRENT BEHAVIOUR (review issue 5): seasons have no year, so the same
        # rate applies in 2026 and 2027.
        high = make_acc_season(self.acc, "High", (1, 7), (31, 8))
        room = make_room(self.acc, "Tent", [(high, D("500")), (None, D("200"))])
        self.assertEqual(self._room_price(date(2026, 7, 10), room)[0], D("500.00"))
        self.assertEqual(self._room_price(date(2027, 7, 10), room)[0], D("500.00"))

    def test_quantity_and_nights_multiply(self):
        room = make_room(self.acc, "Tent", [(None, D("150"))])
        version = make_version(make_client_request(travellers=[("ADULT", 6, False)]))
        make_day(version, 1, 3, None, self.acc, rooms=[(room, 3)])
        snap = self.price(version)
        self.assertEqual(snap.total_accommodation, D("1350.00"))


# ---------------------------------------------------------------------------
# 4. Residency, concession fees, park and rescue fees
# ---------------------------------------------------------------------------

class ResidencyAndFeeTests(PricingTestCase):

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("0.01"))
        self.park = make_destination("Tarangire", "Park")
        self.all_year = make_dest_season(self.park, "ALL_YEAR")
        for residency, adult, child in [("NON_RESIDENT", 60, 20), ("EAC_MEMBER", 10, 5), ("RESIDENT", 4, 2)]:
            make_fee(self.park, self.all_year, "ParkFee", residency, D(adult), D(child))
        self.lodge = make_accommodation("Tree Lodge", inside_park=True, conc=(50, 15, 8, 3))

    def _price(self, country, travellers, destination=None, accommodation=None, start=date(2026, 3, 1)):
        version = make_version(make_client_request(country=country, start=start, travellers=travellers))
        make_day(version, 1, 1, destination, accommodation)
        return self.price(version)

    def test_non_resident(self):
        snap = self._price("Germany", [("ADULT", 2, False), ("CHILD", 1, False)], self.park, self.lodge)
        self.assertEqual(snap.total_park_fees, D("140.00"))      # 60x2 + 20
        self.assertEqual(snap.total_concession_fees, D("115.00"))  # 50x2 + 15

    def test_eac_country_uses_eac_park_fee_and_resident_concession(self):
        snap = self._price("Kenya", [("ADULT", 2, False)], self.park, self.lodge)
        self.assertEqual(snap.total_park_fees, D("20.00"))
        self.assertEqual(snap.total_concession_fees, D("16.00"))

    def test_resident_flag_wins_over_country(self):
        snap = self._price("Germany", [("ADULT", 1, True), ("ADULT", 1, False)], self.park, self.lodge)
        self.assertEqual(snap.total_park_fees, D("64.00"))         # 4 + 60
        self.assertEqual(snap.total_concession_fees, D("58.00"))   # 8 + 50
        labels = sorted(i.item_description.split(" | ")[1] for i in self.items(snap, "PARK_FEE"))
        self.assertEqual(labels, ["NON_RESIDENT", "RESIDENT"])

    def test_city_and_beach_have_no_park_fees(self):
        for kind in ("City", "Beach"):
            dest = make_destination(f"Somewhere {kind}", kind)
            season = make_dest_season(dest, "ALL_YEAR")
            make_fee(dest, season, "ParkFee", "NON_RESIDENT", D("60"), D("20"))
            snap = self._price("Germany", [("ADULT", 2, False)], dest)
            self.assertEqual(snap.total_park_fees, D("0.00"))

    def test_mountain_is_charged_like_a_park(self):
        mountain = make_destination("Kilimanjaro", "Mountain")
        all_year = make_dest_season(mountain, "all_year")
        make_fee(mountain, all_year, "ParkFee", "NON_RESIDENT", D("70"), D("20"))
        make_fee(mountain, all_year, "RescueFee", "NON_RESIDENT", D("20"), D("10"))
        snap = self._price("Germany", [("ADULT", 2, False)], mountain)
        self.assertEqual(snap.total_park_fees, D("180.00"))  # (70 + 20) x 2; ALL_YEAR match is case-insensitive

    def test_mountain_without_rescue_fee_blocks_saving(self):
        mountain = make_destination("Meru", "Mountain")
        make_fee(mountain, make_dest_season(mountain, "ALL_YEAR"), "ParkFee", "NON_RESIDENT", D("50"), D("15"))
        with self.assertRaises(MissingPricesError) as ctx:
            self._price("Germany", [("ADULT", 1, False)], mountain)
        self.assertIn("no rescue fee", ctx.exception.missing[0]["message"])

    def test_park_without_rescue_fee_is_fine(self):
        # Rescue fees are for mountains; a park without one is normal.
        self.assertEqual(self._price("Germany", [("ADULT", 1, False)], self.park).total_park_fees, D("60.00"))

    def test_seasonal_park_fee_beats_all_year(self):
        high = make_dest_season(self.park, "High", (1, 7), (31, 10))
        make_fee(self.park, high, "ParkFee", "NON_RESIDENT", D("80"), D("25"))
        self.assertEqual(self._price("Germany", [("ADULT", 1, False)], self.park, start=date(2026, 8, 1)).total_park_fees, D("80.00"))
        self.assertEqual(self._price("Germany", [("ADULT", 1, False)], self.park, start=date(2026, 3, 1)).total_park_fees, D("60.00"))

    def test_missing_fee_for_a_residency_blocks_saving(self):
        # Was: silently charged $0 park fees to East African guests (issue 4, fixed).
        park = make_destination("Mikumi", "Park")
        make_fee(park, make_dest_season(park, "ALL_YEAR"), "ParkFee", "NON_RESIDENT", D("30"), D("10"))
        with self.assertRaises(MissingPricesError) as ctx:
            self._price("Kenya", [("ADULT", 2, False)], park)
        self.assertIn("Mikumi: no park entry fee for eac member guests", ctx.exception.missing[0]["message"])

    def test_empty_child_fee_blocks_saving_when_children_travel(self):
        park = make_destination("Ruaha", "Park")
        make_fee(park, make_dest_season(park, "ALL_YEAR"), "ParkFee", "NON_RESIDENT", D("30"), None)
        with self.assertRaises(MissingPricesError) as ctx:
            self._price("Germany", [("ADULT", 1, False), ("CHILD", 2, False)], park)
        self.assertIn("park entry fee for children (non resident) is empty", ctx.exception.missing[0]["message"])
        # ...but adults-only trips are fine.
        self.assertEqual(self._price("Germany", [("ADULT", 1, False)], park).total_park_fees, D("30.00"))

    def test_concession_only_inside_park_and_per_night(self):
        outside = make_accommodation("Town Lodge")
        self.assertEqual(self._price("Germany", [("ADULT", 2, False)], None, outside).total_concession_fees, D("0.00"))
        version = make_version(make_client_request(country="Germany", travellers=[("ADULT", 2, False)]))
        make_day(version, 1, 3, None, self.lodge)
        self.assertEqual(self.price(version).total_concession_fees, D("300.00"))  # 50 x 2 x 3

    def test_park_fee_charged_per_night_not_per_day(self):
        version = make_version(make_client_request(country="Germany", travellers=[("ADULT", 1, False)]))
        make_day(version, 1, 3, self.park)
        self.assertEqual(self.price(version).total_park_fees, D("180.00"))  # 60 x 3 nights

    def test_infants_pay_no_fees(self):
        snap = self._price("Germany", [("ADULT", 1, False), ("INFANT", 2, False)], self.park, self.lodge)
        self.assertEqual(snap.total_park_fees, D("60.00"))
        self.assertEqual(snap.total_concession_fees, D("50.00"))


class ParkFeeVatTests(PricingTestCase):
    """VAT on park & rescue fees: Destination.vat_percent (18% by default), added per stay as its own line."""

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("0.01"))

    def _quote(self, dest, nights=1, travellers=(("ADULT", 2, False),)):
        version = make_version(make_client_request(country="Germany", start=date(2026, 3, 1), travellers=list(travellers)))
        make_day(version, 1, nights, dest)
        return self.price(version)

    def test_new_destinations_default_to_18_percent(self):
        dest = Destination.objects.create(name="Serengeti", destination_type="Park", featured_img="x.jpg")
        self.assertEqual(dest.vat_percent, D("18.00"))

    def test_vat_line_added_to_park_and_rescue_fees(self):
        park = make_destination("Kilimanjaro", "Mountain", vat=D("18"))
        season = make_dest_season(park, "ALL_YEAR")
        make_fee(park, season, "ParkFee", "NON_RESIDENT", D("50"), D("15"))
        make_fee(park, season, "RescueFee", "NON_RESIDENT", D("20"), D("10"))
        snap = self._quote(park, nights=2, travellers=(("ADULT", 2, False), ("CHILD", 1, False)))
        # fees: (50x2 + 15) x 2 nights = 230, rescue once per trip (20x2 + 10) = 50 → 280; VAT 18% = 50.40
        self.assertEqual(snap.total_park_fees, D("330.40"))
        vat = [i for i in self.items(snap, "PARK_FEE") if "VAT" in i.item_title]
        self.assertEqual(len(vat), 1)
        self.assertEqual(vat[0].line_total, D("50.40"))
        self.assertIn("(18%)", vat[0].item_title)
        self.assertEqual(snap.subtotal_net, D("330.40") + snap.total_transport_vehicle)

    def test_zero_vat_adds_no_line(self):
        park = make_destination("Tarangire", "Park", vat=D("0"))
        make_fee(park, make_dest_season(park, "ALL_YEAR"), "ParkFee", "NON_RESIDENT", D("50"), D("15"))
        snap = self._quote(park)
        self.assertEqual(snap.total_park_fees, D("100.00"))
        self.assertFalse([i for i in self.items(snap, "PARK_FEE") if "VAT" in i.item_title])

    def test_each_park_uses_its_own_vat(self):
        a = make_destination("Tarangire", "Park", vat=D("18"))
        b = make_destination("Ngorongoro", "Park", vat=D("0"))
        for d in (a, b):
            make_fee(d, make_dest_season(d, "ALL_YEAR"), "ParkFee", "NON_RESIDENT", D("100"), D("10"))
        version = make_version(make_client_request(country="Germany", start=date(2026, 3, 1), travellers=[("ADULT", 1, False)]))
        make_day(version, 1, 1, a)
        make_day(version, 2, 1, b)
        snap = self.price(version)
        self.assertEqual(snap.total_park_fees, D("218.00"))  # 100 + 18 VAT + 100


class RescueFeePerTripTests(PricingTestCase):
    """TANAPA: the rescue fee for Kilimanjaro and Meru is per person per trip, not per night."""

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("0.01"))
        self.kili = make_destination("Kilimanjaro", "Mountain")
        season = make_dest_season(self.kili, "ALL_YEAR")
        make_fee(self.kili, season, "ParkFee", "NON_RESIDENT", D("70"), D("20"))
        make_fee(self.kili, season, "RescueFee", "NON_RESIDENT", D("20"), D("20"))

    def test_six_night_climb_pays_rescue_once(self):
        version = make_version(make_client_request(country="Germany", start=date(2026, 3, 1), travellers=[("ADULT", 2, False)]))
        make_day(version, 1, 6, self.kili)
        snap = self.price(version)
        rescue = [i for i in self.items(snap, "PARK_FEE") if "Rescue" in i.item_title]
        self.assertEqual(len(rescue), 1)
        self.assertEqual(rescue[0].line_total, D("40.00"))          # 20 x 2 people, once
        self.assertEqual(rescue[0].unit_label, "pax-trip")
        self.assertEqual(snap.total_park_fees, D("880.00"))         # park 70 x 2 x 6 = 840, rescue 40

    def test_mountain_split_over_several_days_still_pays_once(self):
        version = make_version(make_client_request(country="Germany", start=date(2026, 3, 1), travellers=[("ADULT", 1, False)]))
        make_day(version, 1, 2, self.kili)
        make_day(version, 3, 3, self.kili)
        snap = self.price(version)
        rescue = [i for i in self.items(snap, "PARK_FEE") if "Rescue" in i.item_title]
        self.assertEqual([i.line_total for i in rescue], [D("20.00")])
        self.assertEqual(snap.total_park_fees, D("370.00"))         # park 70 x 5 nights + rescue 20


class SeasonYearTests(PricingTestCase):
    """Seasons can carry a year (issue 5): a season for the tour's year wins over an every-year one,
    so 2026 and 2027 rates live side by side. Empty year = every year (as before)."""

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("0.01"))
        self.acc = make_accommodation("Camp")

    def _room(self, start, room):
        version = make_version(make_client_request(start=start, travellers=[("ADULT", 2, False)]))
        make_day(version, 1, 1, None, self.acc, rooms=[(room, 1)])
        return self.price(version).total_accommodation

    def _season(self, name, start, end, year=None):
        s = make_acc_season(self.acc, name, start, end)
        s.year = year
        s.save()
        return s

    def test_dated_season_wins_for_its_year_only(self):
        high = self._season("High", (1, 7), (31, 10))               # every year
        high27 = self._season("High", (1, 7), (31, 10), 2027)
        room = make_room(self.acc, "Tent", [(high, D("400")), (high27, D("450"))])
        self.assertEqual(self._room(date(2026, 7, 10), room), D("400.00"))
        self.assertEqual(self._room(date(2027, 7, 10), room), D("450.00"))
        self.assertEqual(self._room(date(2028, 7, 10), room), D("400.00"))

    def test_two_dated_years_side_by_side(self):
        h26 = self._season("High", (1, 7), (31, 10), 2026)
        h27 = self._season("High", (1, 7), (31, 10), 2027)
        room = make_room(self.acc, "Tent", [(h26, D("400")), (h27, D("450"))])
        self.assertEqual(self._room(date(2026, 8, 1), room), D("400.00"))
        self.assertEqual(self._room(date(2027, 8, 1), room), D("450.00"))
        # 2028 has no season and no all-year price: missing, never guessed
        version = make_version(make_client_request(start=date(2028, 8, 1), travellers=[("ADULT", 2, False)]))
        make_day(version, 1, 1, None, self.acc, rooms=[(room, 1)])
        with self.assertRaises(MissingPricesError):
            self.price(version)

    def test_new_year_season_belongs_to_the_year_it_starts(self):
        xmas = self._season("Festive", (20, 12), (5, 1), 2026)
        room = make_room(self.acc, "Tent", [(xmas, D("600")), (None, D("300"))])
        self.assertEqual(self._room(date(2026, 12, 24), room), D("600.00"))
        self.assertEqual(self._room(date(2027, 1, 3), room), D("600.00"))
        self.assertEqual(self._room(date(2026, 1, 3), room), D("300.00"))   # Jan 2026 = the 2025 festive season
        self.assertEqual(self._room(date(2027, 12, 24), room), D("300.00"))

    def test_park_fees_by_year(self):
        park = make_destination("Serengeti", "Park")
        every = make_dest_season(park, "High", (1, 6), (31, 10))
        y27 = make_dest_season(park, "High", (1, 6), (31, 10)); y27.year = 2027; y27.save()
        make_fee(park, every, "ParkFee", "NON_RESIDENT", D("70"), D("20"))
        make_fee(park, y27, "ParkFee", "NON_RESIDENT", D("80"), D("25"))
        def fees(start):
            v = make_version(make_client_request(country="Germany", start=start, travellers=[("ADULT", 1, False)]))
            make_day(v, 1, 1, park)
            return self.price(v).total_park_fees
        self.assertEqual(fees(date(2026, 7, 1)), D("70.00"))
        self.assertEqual(fees(date(2027, 7, 1)), D("80.00"))

    def test_all_year_fee_by_year(self):
        park = make_destination("Tarangire", "Park")
        every = make_dest_season(park, "ALL_YEAR")
        y27 = make_dest_season(park, "ALL_YEAR"); y27.year = 2027; y27.save()
        make_fee(park, every, "ParkFee", "NON_RESIDENT", D("50"), D("15"))
        make_fee(park, y27, "ParkFee", "NON_RESIDENT", D("60"), D("15"))
        def fees(start):
            v = make_version(make_client_request(country="Germany", start=start, travellers=[("ADULT", 1, False)]))
            make_day(v, 1, 1, park)
            return self.price(v).total_park_fees
        self.assertEqual(fees(date(2026, 3, 1)), D("50.00"))
        self.assertEqual(fees(date(2027, 3, 1)), D("60.00"))


class ChildSharingTests(PricingTestCase):
    """Room prices are per room. A child with no bed left in the booked rooms pays the lodge's
    child_sharing_percent of one person's share (room price ÷ 2) per night; not set = free + a note."""

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("0.01"))
        self.acc = make_accommodation("Camp")
        self.double = make_room(self.acc, "Double", [(None, D("200"))])
        self.double.capacity = 2; self.double.save()
        self.triple = make_room(self.acc, "Triple", [(None, D("270"))])
        self.triple.capacity = 3; self.triple.save()

    def _quote(self, rooms, travellers, nights=2, pct=D("50")):
        self.acc.child_sharing_percent = pct
        self.acc.save()
        version = make_version(make_client_request(start=date(2026, 8, 1), travellers=travellers))
        make_day(version, 1, nights, None, self.acc, rooms=rooms)
        from Itinerary.pricing import compute_pricing
        return self.price(version), version

    def test_child_in_double_with_two_adults_pays_half_a_share(self):
        snap, _ = self._quote([(self.double, 1)], [("ADULT", 2, False), ("CHILD", 1, False)])
        # room 200 x 2 nights = 400; child 50% of (200/2) = 50 x 2 nights = 100
        self.assertEqual(snap.total_accommodation, D("500.00"))
        line = [i for i in self.items(snap, "ACCOMMODATION") if "child sharing" in i.item_title][0]
        self.assertEqual((line.unit_price, line.quantity, line.line_total), (D("50.00"), D("2"), D("100.00")))

    def test_child_in_a_free_bed_pays_nothing_extra(self):
        snap, _ = self._quote([(self.triple, 1)], [("ADULT", 2, False), ("CHILD", 1, False)])
        self.assertEqual(snap.total_accommodation, D("540.00"))
        self.assertFalse([i for i in self.items(snap, "ACCOMMODATION") if "child sharing" in i.item_title])

    def test_only_children_without_a_bed_pay(self):
        # 2 adults + 3 children, one triple: 5 people, 3 beds -> 2 children share
        snap, _ = self._quote([(self.triple, 1)], [("ADULT", 2, False), ("CHILD", 3, False)], nights=1)
        line = [i for i in self.items(snap, "ACCOMMODATION") if "child sharing" in i.item_title][0]
        self.assertEqual((line.unit_price, line.quantity), (D("67.50"), D("2")))   # 50% of 270/2

    def test_infants_are_free(self):
        snap, _ = self._quote([(self.double, 1)], [("ADULT", 2, False), ("INFANT", 1, False)])
        self.assertEqual(snap.total_accommodation, D("400.00"))

    def test_zero_percent_is_free_without_a_note(self):
        snap, version = self._quote([(self.double, 1)], [("ADULT", 2, False), ("CHILD", 1, False)], pct=D("0"))
        self.assertEqual(snap.total_accommodation, D("400.00"))

    def test_not_set_is_free_with_a_note_and_still_saves(self):
        from Itinerary.pricing import compute_pricing, PricingDay
        snap, version = self._quote([(self.double, 1)], [("ADULT", 2, False), ("CHILD", 1, False)], pct=None)
        self.assertEqual(snap.total_accommodation, D("400.00"))   # saved, child free
        cr = version.client_request
        day = PricingDay(day_number=1, nights_number=2, accommodation=self.acc,
                         rooms=[type("R", (), {"room_type": self.double, "quantity": 1})()])
        r = compute_pricing(cr, [day], list(cr.travellers.all()), cr.tour_start_date)
        self.assertEqual(r.missing, [])
        self.assertEqual(len(r.notes), 1)
        self.assertIn("no child price", r.notes[0]["message"])


class ActivityVehicleFeeTests(PricingTestCase):
    """ActivityType.vehicle_fee (e.g. crater service fee): per vehicle, included or optional, in park fees, no VAT."""

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("0.01"))
        self.crater = make_destination("Ngorongoro", "Park", vat=D("18"))
        make_fee(self.crater, make_dest_season(self.crater, "ALL_YEAR"), "ParkFee", "NON_RESIDENT", D("10"), D("5"))

    def _quote(self, people, optional=False, fee=D("295")):
        version = make_version(make_client_request(start=date(2026, 8, 1), travellers=[("ADULT", people, False)]))
        day = make_day(version, 1, 1, self.crater)
        act = make_activity(day, "Crater Floor Game Drive", is_optional=optional)
        act.activity_type.vehicle_fee = fee
        act.activity_type.vehicle_fee_label = "Crater service fee"
        act.activity_type.save()
        return self.price(version)

    def test_charged_per_vehicle_without_vat(self):
        snap = self._quote(7)                      # 7 people -> 2 vehicles
        lines = [i for i in self.items(snap, "PARK_FEE") if "Crater service fee" in i.item_title]
        self.assertEqual(len(lines), 1)
        self.assertEqual((lines[0].quantity, lines[0].line_total), (D("2"), D("590.00")))
        # park fee 7 x 10 = 70 + 18% VAT 12.60; crater fee 590 with no VAT on it
        self.assertEqual(snap.total_park_fees, D("672.60"))

    def test_also_charged_when_optional(self):
        snap = self._quote(2, optional=True)
        self.assertEqual(snap.total_park_fees, D("318.60"))   # 20 + 3.60 VAT + 295

    def test_no_fee_no_line(self):
        snap = self._quote(2, fee=None)
        self.assertEqual(snap.total_park_fees, D("23.60"))

    def test_listed_as_included_for_guests(self):
        from Itinerary.quote_terms import build_quote_terms
        snap = self._quote(2)
        version = snap.version
        self.assertIn("Crater service fee (per vehicle)", build_quote_terms(version)["included"])


class MealPlanResidentLevyTests(PricingTestCase):
    """The room price follows the day's meals (BB/HB/FB), residents get resident prices only when all are,
    and a lodge levy is per adult and child per night."""

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("0.01"))
        self.acc = make_accommodation("Lodge")
        self.room = AccommodationRoomType.objects.create(accommodation=self.acc, name="Double", capacity=2)
        for plan, price in (("BB", "100"), ("HB", "150"), ("FB", "200")):
            RoomRate.objects.create(room_type=self.room, meal_plan=plan, price_per_night=D(price))

    def _quote(self, meals="Breakfast, Lunch, Dinner", travellers=(("ADULT", 2, False),), country="Germany"):
        version = make_version(make_client_request(country=country, start=date(2026, 8, 1), travellers=list(travellers)))
        day = make_day(version, 1, 1, None, self.acc, rooms=[(self.room, 1)])
        day.included_meals = meals
        day.save()
        return self.price(version)

    def test_meal_plan_follows_the_days_meals(self):
        self.assertEqual(self._quote("Breakfast").total_accommodation, D("100.00"))
        self.assertEqual(self._quote("Breakfast, Dinner").total_accommodation, D("150.00"))
        self.assertEqual(self._quote("Lunch, Dinner, Breakfast").total_accommodation, D("200.00"))
        self.assertEqual(self._quote("Dinner").total_accommodation, D("150.00"))     # cheapest plan with dinner
        self.assertEqual(self._quote("").total_accommodation, D("100.00"))

    def test_single_plan_is_used_whatever_the_meals(self):
        other = AccommodationRoomType.objects.create(accommodation=self.acc, name="Tent", capacity=2)
        RoomRate.objects.create(room_type=other, meal_plan="BB", price_per_night=D("80"))
        version = make_version(make_client_request(start=date(2026, 8, 1), travellers=[("ADULT", 2, False)]))
        day = make_day(version, 1, 1, None, self.acc, rooms=[(other, 1)])
        day.included_meals = "Breakfast, Lunch, Dinner"; day.save()
        self.assertEqual(self.price(version).total_accommodation, D("80.00"))

    def test_resident_price_only_when_all_are_residents(self):
        RoomRate.objects.create(room_type=self.room, meal_plan="FB", price_per_night=D("120"), for_residents=True)
        self.assertEqual(self._quote(travellers=[("ADULT", 2, True)]).total_accommodation, D("120.00"))
        self.assertEqual(self._quote(country="Kenya").total_accommodation, D("120.00"))     # EAC
        mixed = self._quote(travellers=[("ADULT", 1, True), ("ADULT", 1, False)])
        self.assertEqual(mixed.total_accommodation, D("200.00"))
        self.assertEqual(self._quote().total_accommodation, D("200.00"))

    def test_resident_without_a_resident_price_pays_the_normal_one(self):
        self.assertEqual(self._quote(travellers=[("ADULT", 2, True)]).total_accommodation, D("200.00"))

    def test_levy_per_adult_and_child_per_night(self):
        self.acc.levy_per_person_night = D("3.50"); self.acc.levy_label = "Tourism levy"; self.acc.save()
        version = make_version(make_client_request(start=date(2026, 8, 1),
                                                   travellers=[("ADULT", 2, False), ("CHILD", 1, False), ("INFANT", 1, False)]))
        day = make_day(version, 1, 2, None, self.acc, rooms=[(self.room, 2)])
        day.included_meals = "Breakfast"; day.save()
        snap = self.price(version)
        line = [i for i in self.items(snap, "ACCOMMODATION") if "Tourism levy" in i.item_title][0]
        self.assertEqual((line.quantity, line.line_total), (D("6"), D("21.00")))   # 3 paying x 2 nights x 3.50
        self.assertEqual(snap.total_accommodation, D("421.00"))                    # 2 rooms x 2 nights x 100 + 21


class BeachDaysVehicleTests(PricingTestCase):
    """No safari vehicle on days spent only at a Beach destination."""

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("100"))
        self.town = make_destination("Arusha", "City")
        self.beach = make_destination("Zanzibar", "Beach")

    def _quote(self, rows):
        version = make_version(make_client_request(start=date(2026, 8, 1), travellers=[("ADULT", 2, False)]))
        for day_number, nights, dest in rows:
            make_day(version, day_number, nights, dest)
        return self.price(version), version

    def test_beach_days_are_not_charged(self):
        snap, _ = self._quote([(1, 2, self.town), (3, 3, self.beach)])   # days 1-2 town, 3-5 beach
        self.assertEqual(snap.total_transport_vehicle, D("200.00"))
        line = self.items(snap, "VEHICLE")[0]
        self.assertIn("no vehicle on 3 beach days", line.item_description)

    def test_a_day_shared_with_a_safari_stop_keeps_the_vehicle(self):
        snap, _ = self._quote([(1, 2, self.town), (2, 2, self.beach)])  # day 2 both
        self.assertEqual(snap.total_transport_vehicle, D("200.00"))      # days 1-2; day 3 beach only

    def test_no_beach_no_change(self):
        snap, _ = self._quote([(1, 3, self.town)])
        self.assertEqual(snap.total_transport_vehicle, D("300.00"))

    def test_guests_see_vehicle_days(self):
        from Itinerary.quote_terms import build_quote_terms
        _, version = self._quote([(1, 2, self.town), (3, 3, self.beach)])
        version.client_request.tour_length = 5
        version.client_request.save()
        version.refresh_from_db()
        self.assertTrue(any("for 2 days" in line for line in build_quote_terms(version)["included"]))


class QuoteDiscountTests(PricingTestCase):
    """Discount on a quote: % or $ off (subtotal + commission), stored on the version, kept when re-priced."""

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("100"))
        self.version = make_version(make_client_request(start=date(2026, 8, 1), travellers=[("ADULT", 2, False)]))
        make_day(self.version, 1, 10, make_destination("Arusha", "City"))   # 10 days x 100 = 1000

    def _price(self, kind, value, reason="", commission=10):
        self.version.discount_type, self.version.discount_value, self.version.discount_reason = kind, D(value), reason
        self.version.save()
        return self.price(self.version, commission=commission)

    def test_percent_off_after_commission(self):
        snap = self._price("PERCENT", "5", "Honeymoon")       # 1000 + 100 commission = 1100; 5% = 55
        self.assertEqual((snap.discount_amount, snap.grand_total, snap.price_per_person), (D("55.00"), D("1045.00"), D("522.50")))
        self.assertEqual(snap.discount_label, "5% discount (Honeymoon)")

    def test_amount_off(self):
        snap = self._price("AMOUNT", "200")
        self.assertEqual((snap.discount_amount, snap.grand_total), (D("200.00"), D("900.00")))
        self.assertEqual(snap.discount_label, "Discount")

    def test_never_more_than_the_total(self):
        self.assertEqual(self._price("AMOUNT", "5000").grand_total, D("0.00"))
        self.assertEqual(self._price("PERCENT", "150").grand_total, D("0.00"))

    def test_no_discount(self):
        snap = self._price("", "0")
        self.assertEqual((snap.discount_amount, snap.grand_total), (D("0.00"), D("1100.00")))

    def test_kept_when_re_priced(self):
        from Itinerary.pricing import reprice_versions
        self._price("AMOUNT", "100")
        reprice_versions([self.version])
        self.assertEqual(self.version.version_pricing_snapshot.__class__.objects.get(version=self.version).discount_amount, D("100.00"))


class ResidencyHelperTests(TestCase):

    def test_eac_countries(self):
        for country in ["Tanzania", "kenya", " Uganda ", "🇷🇼 Rwanda", "Democratic Republic of the Congo"]:
            self.assertTrue(is_eac_country(country), country)
        for country in ["Germany", "United States", "", None]:
            self.assertFalse(is_eac_country(country), country)

    def test_substring_matching_quirks(self):
        # CURRENT BEHAVIOUR: matching is by substring, so these non-EAC
        # countries are treated as EAC members and get EAC park fees.
        self.assertTrue(is_eac_country("Sudan"))   # inside "south sudan"
        self.assertTrue(is_eac_country("Congo"))   # inside "democratic republic of the congo"

    def test_determine_residency(self):
        req = make_client_request(country="Kenya")
        resident = Traveller(request=req, age_category="ADULT", number=1, is_resident=True)
        visitor = Traveller(request=req, age_category="ADULT", number=1, is_resident=False)
        self.assertEqual(determine_residency(resident, req), "RESIDENT")
        self.assertEqual(determine_residency(visitor, req), "EAC_MEMBER")
        req.client_requested.country = "France"
        self.assertEqual(determine_residency(visitor, req), "NON_RESIDENT")


# ---------------------------------------------------------------------------
# 5. Activities and optional meals
# ---------------------------------------------------------------------------

class ActivityAndMealTests(PricingTestCase):

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("0.01"))
        # 8 paying travellers -> 2 vehicles
        self.version = make_version(make_client_request(travellers=[("ADULT", 7, False), ("CHILD", 1, False), ("INFANT", 1, False)]))
        self.day = make_day(self.version, 1, 2)  # 2 nights must NOT multiply activities or meals

    def total(self):
        return self.price(self.version).total_activities

    def test_optional_activity_price_per(self):
        cases = [("PerPersonal", D("80.00")), ("PerVehicle", D("20.00")), ("PerGroup", D("10.00")), (None, D("10.00"))]
        for per, expected in cases:
            with self.subTest(price_per=per):
                self.day.day_activities.all().delete()
                make_activity(self.day, is_optional=True, optional_activity_price=10, price_per=per)
                self.assertEqual(self.total(), expected)

    def test_included_activity_with_a_price_is_charged(self):
        # Changed on purpose: included activities can now carry a cost (flights, transfers, guide fees).
        # It used to be ignored. 8 paying travellers x 500 = 4000.
        make_activity(self.day, is_optional=False, optional_activity_price=500, price_per="PerPersonal")
        self.assertEqual(self.total(), D("4000.00"))
        line = self.items(self.price(self.version), "ACTIVITY")[0]
        self.assertNotIn("Optional", line.item_title)

    def test_included_activity_without_a_price_is_free(self):
        make_activity(self.day, is_optional=False, optional_activity_price=None)
        self.assertEqual(self.total(), D("0.00"))

    def test_optional_activity_without_price_is_free(self):
        make_activity(self.day, is_optional=True, optional_activity_price=0, price_per="PerPersonal")
        make_activity(self.day, is_optional=True, optional_activity_price=None, price_per="PerPersonal")
        self.assertEqual(self.total(), D("0.00"))

    def test_transit_fee_per(self):
        cases = [("Pax", D("40.00")), ("Vehicle", D("10.00")), ("Group", D("5.00")), (None, D("40.00"))]
        for per, expected in cases:
            with self.subTest(transit_fee_per=per):
                self.day.day_activities.all().delete()
                make_activity(self.day, transit_fee_included=True, transit_fee=5, transit_fee_per=per)
                self.assertEqual(self.total(), expected)

    def test_transit_fee_ignored_unless_included(self):
        make_activity(self.day, transit_fee_included=False, transit_fee=50, transit_fee_per="Pax")
        self.assertEqual(self.total(), D("0.00"))

    def test_activity_can_have_both_price_and_transit(self):
        make_activity(self.day, is_optional=True, optional_activity_price=10, price_per="PerGroup",
                      transit_fee_included=True, transit_fee=3, transit_fee_per="Vehicle")
        snap = self.price(self.version)
        self.assertEqual(snap.total_activities, D("16.00"))
        self.assertEqual(len(self.items(snap, "ACTIVITY")), 2)

    def test_optional_meals_per_paying_traveller(self):
        make_meal(self.day, "Bush Dinner", is_optional=True, price=D("12.50"))
        make_meal(self.day, "Lunch", is_optional=False, price=D("99"))
        make_meal(self.day, "Free Dinner", is_optional=True, price=0)
        snap = self.price(self.version)
        self.assertEqual(snap.total_optional_meals, D("100.00"))  # 12.50 x 8
        self.assertEqual(snap.total_activities, D("0.00"))


# ---------------------------------------------------------------------------
# 6. Vehicle price per company (review issue 6)
# ---------------------------------------------------------------------------

class VehiclePricePerCompanyTests(PricingTestCase):

    def _quote_for(self, company_rate):
        from Users.models import Company, CustomUserModel
        owner = CustomUserModel.objects.create_user(email=f"o{_uid()}@x.test", password="x-Strong-pass-1", full_name="O")
        company = Company.objects.create(owner=owner, name=f"Co {_uid()}", vehicle_rate_per_day=company_rate)
        req = make_client_request(travellers=[("ADULT", 2, False)])
        req.client_requested.company = company
        req.client_requested.save()
        version = make_version(req)
        make_day(version, 1, 3)
        return self.price(version), req

    def test_company_price_is_used(self):
        snap, _ = self._quote_for(D("320"))
        self.assertEqual(snap.total_transport_vehicle, D("960.00"))  # 1 vehicle x 3 days x 320

    def test_company_price_beats_the_default(self):
        ConfigurationData.objects.create(vehicle_rent_pricing=D("200"))
        snap, _ = self._quote_for(D("320"))
        self.assertEqual(snap.total_transport_vehicle, D("960.00"))

    def test_company_without_price_uses_the_default(self):
        ConfigurationData.objects.create(vehicle_rent_pricing=D("200"))
        snap, _ = self._quote_for(None)
        self.assertEqual(snap.total_transport_vehicle, D("600.00"))

    def test_no_company_price_and_no_default_blocks_saving(self):
        with self.assertRaises(MissingPricesError):
            self._quote_for(None)

    def test_two_companies_get_their_own_prices(self):
        ConfigurationData.objects.create(vehicle_rent_pricing=D("200"))
        a, _ = self._quote_for(D("300"))
        b, _ = self._quote_for(D("180"))
        self.assertEqual((a.total_transport_vehicle, b.total_transport_vehicle), (D("900.00"), D("540.00")))

    def test_zero_is_a_real_price(self):
        ConfigurationData.objects.create(vehicle_rent_pricing=D("200"))
        snap, _ = self._quote_for(D("0"))
        self.assertEqual(snap.total_transport_vehicle, D("0.00"))

    def test_live_preview_uses_the_same_rule(self):
        from Clients.Serializer import SmallClientInfoToBuildItinerarySerializer as S
        ConfigurationData.objects.create(vehicle_rent_pricing=D("200"))
        _, req = self._quote_for(D("320"))
        self.assertEqual(S(req).data["vehicle_rent_pricing"], {"vehicle_rent_pricing": 320.0, "source": "company"})
        _, req2 = self._quote_for(None)
        self.assertEqual(S(req2).data["vehicle_rent_pricing"], {"vehicle_rent_pricing": 200.0, "source": "default"})



class RepriceTestBase(PricingTestCase):
    """Shared setup: one company at $250/day, default $150/day."""

    def setUp(self):
        super().setUp()
        from Users.models import Company, CustomUserModel
        owner = CustomUserModel.objects.create_user(email=f"o{_uid()}@x.test", password="x-Strong-pass-1", full_name="O")
        self.company = Company.objects.create(owner=owner, name=f"Co {_uid()}", vehicle_rate_per_day=D("250"))
        ConfigurationData.objects.create(vehicle_rent_pricing=D("150"))

    def quote(self, status="DRAFT", company=None, commission=10):
        req = make_client_request(travellers=[("ADULT", 2, False)])
        req.client_requested.company = company or self.company
        req.client_requested.save()
        version = make_version(req)
        version.status = status
        version.save()
        make_day(version, 1, 4)                     # 4 days, 1 vehicle
        snap = self.price(version, commission)
        return version, snap

    def total(self, version):
        from Itinerary.models import ItineraryPricingSnapshot
        return ItineraryPricingSnapshot.objects.get(version=version)

    def set_rate(self, value):
        self.company.vehicle_rate_per_day = value
        self.company.save()
        return self.company._repriced



class AutoRepriceOnVehicleRateChangeTests(RepriceTestBase):
    """Changing a company's vehicle price re-prices its open saved quotes."""

    def test_open_quote_is_repriced_and_keeps_commission(self):
        version, snap = self.quote()
        self.assertEqual(snap.grand_total, D("1100.00"))            # 250 x 4 + 10%
        repriced = self.set_rate(D("200"))
        new = self.total(version)
        self.assertEqual(new.total_transport_vehicle, D("800.00"))
        self.assertEqual(new.grand_total, D("880.00"))
        self.assertEqual(new.commission_percentage, D("10.00"))
        self.assertEqual([(r.version.pk, r.old_total, r.new_total, r.missing) for r in repriced],
                         [(version.pk, D("1100.00"), D("880.00"), [])])
        version.client_request.refresh_from_db()
        self.assertEqual(version.client_request.safari_grand_total, D("880.00"))

    def test_sent_and_changes_requested_quotes_are_repriced(self):
        sent, _ = self.quote(status="SENT")
        changes, _ = self.quote(status="CHANGES_REQUESTED")
        self.set_rate(D("200"))
        self.assertEqual(self.total(sent).total_transport_vehicle, D("800.00"))
        self.assertEqual(self.total(changes).total_transport_vehicle, D("800.00"))

    def test_accepted_rejected_archived_quotes_keep_their_price(self):
        for status in ("ACCEPTED", "REJECTED", "ARCHIVED"):
            with self.subTest(status=status):
                version, _ = self.quote(status=status)
                self.set_rate(D(str(100 + _uid())))
                self.assertEqual(self.total(version).total_transport_vehicle, D("1000.00"))
                self.company.vehicle_rate_per_day = D("250")
                self.company.save()

    def test_old_versions_keep_their_price(self):
        version, _ = self.quote()
        version.is_current = False
        version.save()
        self.set_rate(D("200"))
        self.assertEqual(self.total(version).total_transport_vehicle, D("1000.00"))

    def test_other_companies_are_not_touched(self):
        from Users.models import Company
        other = Company.objects.create(owner=self.company.owner, name="Other", vehicle_rate_per_day=D("300"))
        version, _ = self.quote(company=other)
        self.set_rate(D("200"))
        self.assertEqual(self.total(version).total_transport_vehicle, D("1200.00"))

    def test_clearing_the_price_falls_back_to_the_default(self):
        version, _ = self.quote()
        self.set_rate(None)
        self.assertEqual(self.total(version).total_transport_vehicle, D("600.00"))   # default 150 x 4

    def test_saving_without_changing_the_price_does_nothing(self):
        version, snap = self.quote()
        self.company.address = "New office"
        self.company.save()
        self.assertEqual(self.company._repriced, [])
        self.assertEqual(self.total(version).pk, snap.pk)            # same snapshot, not rebuilt

    def test_route_map_is_kept_and_mapbox_not_called_again(self):
        version, snap = self.quote()
        snap.map_image.name = "safari_maps/route.png"
        snap.save()
        self.mock_map.reset_mock()
        self.set_rate(D("200"))
        self.assertEqual(self.total(version).map_image.name, "safari_maps/route.png")
        self.mock_map.assert_not_called()



class RepriceWhenQuoteReopenedTests(RepriceTestBase):
    """A frozen quote that's reopened picks up the company's current vehicle price."""

    def test_accept_change_price_then_reopen(self):
        # The exact sequence that left a quote at the old price.
        version, _ = self.quote()
        version.status = "ACCEPTED"; version.save()
        self.set_rate(D("150"))                                     # frozen: not re-priced
        self.assertEqual(self.total(version).total_transport_vehicle, D("1000.00"))
        for status in ("SENT", "CHANGES_REQUESTED", "DRAFT"):
            version.status = status; version.save()
        self.assertEqual(self.total(version).total_transport_vehicle, D("600.00"))   # 150 x 4
        self.assertEqual(self.total(version).commission_percentage, D("10.00"))

    def test_each_reopening_status_triggers(self):
        for reopen_as in ("DRAFT", "SENT", "CHANGES_REQUESTED"):
            with self.subTest(reopen_as=reopen_as):
                version, _ = self.quote(status="REJECTED")
                self.set_rate(D(str(100 + _uid())))
                rate = self.company.vehicle_rate_per_day
                version.status = reopen_as; version.save()
                self.assertEqual(version._repriced[0].new_total, self.total(version).grand_total)
                self.assertEqual(self.total(version).total_transport_vehicle, rate * 4)

    def test_moving_between_open_statuses_does_not_reprice(self):
        version, snap = self.quote()
        version.status = "SENT"; version.save()
        self.assertEqual(version._repriced, [])
        self.assertEqual(self.total(version).pk, snap.pk)

    def test_old_version_made_current_again_is_repriced(self):
        version, _ = self.quote()
        version.is_current = False; version.save()
        self.set_rate(D("175"))                                     # not current: not re-priced
        self.assertEqual(self.total(version).total_transport_vehicle, D("1000.00"))
        version.is_current = True; version.save()
        self.assertEqual(self.total(version).total_transport_vehicle, D("700.00"))

    def test_freezing_a_quote_does_not_reprice(self):
        version, snap = self.quote()
        version.status = "ACCEPTED"; version.save()
        self.assertEqual(version._repriced, [])
        self.assertEqual(self.total(version).pk, snap.pk)



class MissingPricesTests(PricingTestCase):
    """Review issue 4: never guess a price; list what's missing instead."""

    def setUp(self):
        super().setUp()
        ConfigurationData.objects.create(vehicle_rent_pricing=D("200"))
        self.acc = make_accommodation("Planet Lodge")
        jan = make_acc_season(self.acc, "High", (1, 1), (28, 2))
        self.room = make_room(self.acc, "Triple", [(jan, D("197"))])      # no July price, no all-year price

    def test_saving_lists_every_missing_price_and_saves_nothing(self):
        park = make_destination("Mikumi", "Park")
        make_fee(park, make_dest_season(park, "ALL_YEAR"), "ParkFee", "NON_RESIDENT", D("30"), D("10"))
        version = make_version(make_client_request(country="Kenya", start=date(2027, 7, 12),
                                                   travellers=[("ADULT", 2, False)]))
        make_day(version, 1, 1, park, self.acc, rooms=[(self.room, 1)])
        with self.assertRaises(MissingPricesError) as ctx:
            self.price(version)
        kinds = sorted(m["kind"] for m in ctx.exception.missing)
        self.assertEqual(kinds, ["PARK_FEE", "ROOM_RATE"])
        self.assertTrue(all(m["fix"] for m in ctx.exception.missing))
        self.assertFalse(ItineraryPricingSnapshot.objects.filter(version=version).exists())

    def test_reprice_keeps_old_price_and_reports_missing(self):
        from Itinerary.pricing import reprice_versions
        version = make_version(make_client_request(start=date(2027, 1, 20), travellers=[("ADULT", 2, False)]))
        make_day(version, 1, 1, None, self.acc, rooms=[(self.room, 1)])
        old = self.price(version)                                          # January: price exists
        version.client_request.tour_start_date = date(2027, 7, 12)         # move to July: no price
        version.client_request.save()
        (result,) = reprice_versions([version])
        self.assertIsNone(result.new_total)
        self.assertEqual(result.missing[0]["kind"], "ROOM_RATE")
        self.assertEqual(ItineraryPricingSnapshot.objects.get(version=version).pk, old.pk)   # untouched

    def test_save_api_refuses_with_the_list(self):
        from rest_framework.test import APIClient
        from Users.models import Company, CustomUserModel
        m = CustomUserModel.objects.create_user(email="m@x.test", password="x-Strong-pass-1", full_name="M",
                                                role="MANAGER", is_active=True)
        company = Company.objects.create(owner=m, name="Co", email="co@x.test")
        req = make_client_request(start=date(2027, 7, 12), travellers=[("ADULT", 2, False)])
        req.client_requested.company = company
        req.client_requested.created_by = m
        req.client_requested.save()
        dest = make_destination("Arusha", "City")
        api = APIClient()
        api.force_authenticate(m)
        r = api.post("/api/itinerary/bulk/create/daybyday/", {
            "client_id": str(req.id), "commission_percentage": "10",
            "days": [{"day_number": 1, "nights": 1, "destination_id": dest.id, "accommodation_id": self.acc.id,
                      "selected_rooms": [{"room_type_id": self.room.id, "quantity": 1}]}],
        }, format="json")
        self.assertEqual(r.status_code, 400)
        body = r.json()
        self.assertIn("some prices are missing", str(body["detail"]))
        self.assertIn("Planet Lodge — Triple: no price for 12 Jul 2027", str(body["missing_prices"]))
        # The screens read this list to show the red box: one object per gap, with a plain message.
        first = body["missing_prices"][0]
        self.assertEqual(first["kind"], "ROOM_RATE")
        self.assertIsInstance(first["message"], str)
        self.assertIn("no price for 12 Jul 2027", first["message"])
        self.assertFalse(req.itinerary_versions.exists())                 # nothing saved

    def test_preview_shows_missing_and_cannot_save(self):
        from rest_framework.test import APIClient
        from Users.models import Company, CustomUserModel
        m = CustomUserModel.objects.create_user(email="p@x.test", password="x-Strong-pass-1", full_name="P",
                                                role="MANAGER", is_active=True)
        company = Company.objects.create(owner=m, name="Co2", email="co2@x.test")
        req = make_client_request(start=date(2027, 7, 12), travellers=[("ADULT", 2, False)])
        req.client_requested.company = company
        req.client_requested.save()
        api = APIClient()
        api.force_authenticate(m)
        r = api.post("/api/itinerary/price-preview/", {
            "client_id": str(req.id),
            "days": [{"day_number": 1, "nights": 1, "accommodation_id": self.acc.id,
                      "selected_rooms": [{"room_type_id": self.room.id, "quantity": 1}]}],
        }, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertFalse(r.json()["can_save"])
        self.assertEqual(r.json()["missing"][0]["kind"], "ROOM_RATE")
        self.assertEqual(r.json()["totals"]["accommodation"], "0.00")      # never a guessed price
