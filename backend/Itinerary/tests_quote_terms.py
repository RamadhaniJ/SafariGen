"""
Quote terms: included/excluded, payment terms and optional extras (Itinerary/quote_terms.py).

Run with:  .venv/bin/python manage.py test Itinerary.tests_quote_terms
"""
from datetime import date
from decimal import Decimal as D

from Activities.models import ActivityLocation
from Destinations.models import Destination
from Itinerary.models import ItineraryPricingSnapshot
from Itinerary.quote_terms import DEFAULT_EXCLUDED, DEFAULT_INCLUDED, build_quote_terms
from Itinerary.tests import PricingTestCase, make_accommodation, make_activity, make_client_request, make_day, make_version
from Meal.models import MealPlan, OptionalMeal
from Users.models import Company


class QuoteTermsBase(PricingTestCase):

    def setUp(self):
        super().setUp()
        self.company = Company.objects.create(name="Co")
        self.req = make_client_request(start=date(2027, 3, 1), travellers=[("ADULT", 7, False), ("INFANT", 1, False)])
        client = self.req.client_requested
        client.company = self.company
        client.save()
        self.req.tour_length = 5
        self.req.save()
        self.version = make_version(self.req)
        ItineraryPricingSnapshot.objects.create(version=self.version, grand_total=D("10000"))
        self.town = Destination.objects.create(name="Arusha", destination_type="City")
        self.park = Destination.objects.create(name="Serengeti", destination_type="Park")
        self.lodge = make_accommodation("Kubu Kubu", inside_park=True, conc=(1, 1, 1, 1))

    def terms(self, today=date(2026, 12, 10)):
        return build_quote_terms(self.version, today=today)


class QuoteTermsTests(QuoteTermsBase):

    def test_included_lines_come_from_the_quote_then_the_company(self):
        d1 = make_day(self.version, 1, 1, self.town)
        d1.included_meals = "Dinner"
        d1.save()
        d2 = make_day(self.version, 2, 3, self.park, self.lodge)
        d2.included_meals = "Breakfast, Lunch, Dinner"
        d2.save()
        make_activity(d2, title="Game drive")
        make_activity(d2, title="Balloon", is_optional=True, optional_activity_price=500, price_per="PerPersonal")
        inc = self.terms()["included"]
        self.assertEqual(inc[0], "3 nights accommodation: Kubu Kubu (3)")
        self.assertIn("Park entrance fees (incl. VAT): Serengeti", inc)  # parks default to 18% VAT
        self.assertIn("Concession fees for lodges inside the parks", inc)
        self.assertIn("2 private safari vehicles for 5 days", inc)  # 7 paying travellers, infant free
        self.assertIn("Meals: 3 breakfasts, 3 lunches and 4 dinners, as shown on each day", inc)
        self.assertIn("Activities: Game drive", inc)  # the optional balloon is not "included"
        self.assertEqual(inc[-len(DEFAULT_INCLUDED):], DEFAULT_INCLUDED)

    def test_no_park_no_park_fee_line(self):
        make_day(self.version, 1, 2, self.town)
        self.assertFalse(any("Park" in line for line in self.terms()["included"]))

    def test_company_texts_replace_the_defaults(self):
        self.company.quote_included = "Flying Doctors cover\n\n- Welcome drink"
        self.company.quote_excluded = "Visas"
        self.company.save()
        t = self.terms()
        self.assertEqual(t["included"][-2:], ["Flying Doctors cover", "Welcome drink"])
        self.assertEqual(t["excluded"], ["Visas"])
        self.company.quote_excluded = ""
        self.company.save()
        self.assertEqual(self.terms()["excluded"], DEFAULT_EXCLUDED)

    def test_deposit_and_balance_use_the_company_terms_and_the_saved_total(self):
        self.company.deposit_percent = 25
        self.company.balance_due_days = 45
        self.company.save()
        p = self.terms()["payment"]
        self.assertEqual((p["deposit_amount"], p["balance_amount"]), (2500.0, 7500.0))
        self.assertEqual(p["balance_due_date"], "2027-01-15")
        self.assertFalse(p["full_payment_now"])

    def test_full_payment_when_the_tour_is_close(self):
        p = self.terms(today=date(2027, 2, 20))["payment"]  # 30-day deadline already passed
        self.assertTrue(p["full_payment_now"])
        self.assertEqual(p["deposit_amount"], 10000.0)
        self.assertEqual(self.terms(today=date(2027, 2, 20))["terms"][0]["title"], "Deposit")

    def test_extras_are_the_quotes_own_optional_items_in_day_order(self):
        d = make_day(self.version, 2, 2, self.park, self.lodge)
        loc = ActivityLocation.objects.create(location_name="Central Serengeti")
        make_activity(d, title="Balloon", is_optional=True, optional_activity_price=599, price_per="PerPersonal",
                      main_location=loc, day_offset=1)
        OptionalMeal.objects.create(day_optional_meal=d, meal=MealPlan.objects.create(name="Bush breakfast"),
                                    is_optional=True, price=45, day_offset=0)
        make_activity(d, title="Game drive")  # included, not an extra
        extras = self.terms()["extras"]
        self.assertEqual([(x["name"], x["day"], x["place"], x["price_label"]) for x in extras], [
            ("Bush breakfast", 2, "Kubu Kubu", "$45 per person"),
            ("Balloon", 3, "Central Serengeti", "$599 per person"),
        ])

    def test_guest_preview_data_has_quote_terms(self):
        from Itinerary.Serializer import MainItineraryPreviewSerializer
        make_day(self.version, 1, 1, self.town)
        data = MainItineraryPreviewSerializer(self.version).data
        self.assertEqual(set(data["quote_terms"]), {"included", "excluded", "payment", "terms", "documents", "extras", "paying_travellers"})


class PhotoCreditTests(QuoteTermsBase):
    """Free photos that must name the photographer: Destination.featured_img_credit → photo_credits."""

    def test_credits_listed_once_per_destination_with_a_credited_photo(self):
        from Itinerary.Serializer import MainItineraryPreviewSerializer
        self.park.featured_img = "featuredImg/serengeti.jpg"
        self.park.featured_img_credit = "D. Msirikale, CC BY-SA 4.0, via Wikimedia Commons"
        self.park.save()
        self.town.featured_img = "featuredImg/arusha.jpg"   # own photo, no credit
        self.town.save()
        make_day(self.version, 1, 1, self.town)
        make_day(self.version, 2, 2, self.park)
        make_day(self.version, 4, 1, self.park)
        data = MainItineraryPreviewSerializer(self.version).data
        self.assertEqual(data["photo_credits"], [
            {"place": "Serengeti", "credit": "D. Msirikale, CC BY-SA 4.0, via Wikimedia Commons"}])

    def test_no_credit_without_a_photo(self):
        from Itinerary.Serializer import MainItineraryPreviewSerializer
        self.park.featured_img_credit = "Someone, CC BY 4.0"
        self.park.save()
        make_day(self.version, 1, 1, self.park)
        self.assertEqual(MainItineraryPreviewSerializer(self.version).data["photo_credits"], [])


class GuestCurrencyTests(QuoteTermsBase):
    """Company's second currency for guests: client_info.company_currency = {code, rate}, only when both are set."""

    def currency(self):
        from Itinerary.Serializer import MainItineraryPreviewSerializer
        make_day(self.version, 1, 1, self.town)
        return MainItineraryPreviewSerializer(self.version).data["client_info"]["company_currency"]

    def test_code_and_rate(self):
        self.company.guest_currency, self.company.guest_currency_rate = "EUR", D("0.92")
        self.company.save()
        self.assertEqual(self.currency(), {"code": "EUR", "rate": 0.92})

    def test_not_set_or_no_rate(self):
        self.assertIsNone(self.currency())
        self.company.guest_currency = "EUR"     # code without a rate: nothing shown
        self.company.save()
        self.assertIsNone(self.currency())


class QuoteTermsPerQuoteEditTests(QuoteTermsBase):
    """Preview & Edit: lines hidden or added for one quote (content_edits["terms"])."""

    FLIGHTS = "International and domestic flights (unless stated otherwise)"

    def test_hide_and_add_lines_for_this_quote_only(self):
        from Itinerary.content_edits import clean_edits
        make_day(self.version, 1, 1, self.town)
        self.version.content_edits = clean_edits(self.version, {"terms": {
            "included_extra": ["  Return flights Amsterdam – Kilimanjaro (economy) ", ""],
            "excluded_hidden": [self.FLIGHTS],
        }})
        self.version.save()
        t = self.terms()
        self.assertEqual(t["included"][-1], "Return flights Amsterdam – Kilimanjaro (economy)")
        self.assertNotIn(self.FLIGHTS, t["excluded"])
        # the standard lists (what Preview & Edit shows to tick) are unchanged
        plain = build_quote_terms(self.version, today=date(2026, 12, 10), apply_quote_edits=False)
        self.assertIn(self.FLIGHTS, plain["excluded"])
        # another quote of the same company is not affected
        other = make_version(make_client_request(start=date(2027, 3, 1), travellers=[("ADULT", 2, False)]))
        self.assertIn(self.FLIGHTS, build_quote_terms(other)["excluded"])

    def test_empty_terms_edit_is_not_stored(self):
        from Itinerary.content_edits import clean_edits
        self.assertEqual(clean_edits(self.version, {"terms": {"included_extra": ["", "  "]}}), {})

    def test_too_many_or_too_long_lines_are_refused(self):
        from rest_framework.exceptions import ValidationError
        from Itinerary.content_edits import clean_edits
        with self.assertRaises(ValidationError):
            clean_edits(self.version, {"terms": {"included_extra": ["x" * 301]}})
        with self.assertRaises(ValidationError):
            clean_edits(self.version, {"terms": {"excluded_extra": [f"line {i}" for i in range(31)]}})
