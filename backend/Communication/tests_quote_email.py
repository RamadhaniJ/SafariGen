"""
Quote emails (Communication/quote_email.py, "Email the quote" / "Follow up").

Run with:  .venv/bin/python manage.py test Communication.tests_quote_email
"""
from datetime import date
from decimal import Decimal as D

from django.core import mail
from django.test import override_settings
from rest_framework.test import APIClient

from Communication.models import CommunicationLog
from Destinations.models import Destination
from Itinerary.models import ItineraryPricingSnapshot
from Itinerary.tests import PricingTestCase, make_client_request, make_day, make_version
from Users.models import Company, CustomUserModel

MAILERS = {"default": {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}}


@override_settings(MAILERS=MAILERS, EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
                   DEFAULT_FROM_EMAIL="SafariGen <noreply@safarigen.test>", FRONTEND_URL="https://app.test")
class QuoteEmailTests(PricingTestCase):

    def setUp(self):
        super().setUp()
        self.staff = CustomUserModel.objects.create_user(
            email="s@x.test", password="x-Strong-pass-1", full_name="Sam Staff", role="STAFF", is_active=True)
        self.company = Company.objects.create(name="Kilele Safaris", email="hello@kilele.test",
                                              brand_primary_color="#8A3B12", website="https://kilele.test")
        self.staff.companies.add(self.company)
        self.req = make_client_request(start=date(2027, 3, 1), travellers=[("ADULT", 2, False)])
        client = self.req.client_requested
        client.company = self.company
        client.save()
        self.version = make_version(self.req)
        make_day(self.version, 1, 3, Destination.objects.create(name="Serengeti", destination_type="Park"))
        ItineraryPricingSnapshot.objects.create(version=self.version, grand_total=D("5684.91"), price_per_person=D("2842.46"))
        self.api = APIClient()
        self.api.force_authenticate(self.staff)
        self.base = f"/api/communications/quote-email/{self.req.id}/{self.version.id}/"
        self.send_url = f"/api/communications/send-email/quote/{self.req.id}/{self.version.id}/"

    def test_draft_has_three_designs_written_for_this_quote(self):
        data = self.api.get(self.base).json()
        self.assertEqual([d["key"] for d in data["designs"]], ["new_quote", "updated_quote", "follow_up"])
        self.assertEqual(data["default"], "new_quote")
        self.assertEqual(data["from_name"], "Kilele Safaris")
        new = data["designs"][0]
        self.assertIn("Test Safari", new["subject"])
        self.assertTrue(new["message"].startswith("Dear Mr Test Guest"))
        self.assertNotIn("{", new["message"])

    def test_the_email_has_a_working_link_and_the_company_design(self):
        r = self.api.post(self.send_url, {"design": "new_quote", "subject": "Your safari",
                                          "message": "Dear guest,\n\nHere it is <b>now</b>."}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(len(mail.outbox), 1)
        m = mail.outbox[0]
        html = m.alternatives[0][0]
        link = f"https://app.test/preview/safari/itinerary/{self.req.id}/{self.version.id}"
        self.assertIn(f'href="{link}"', html)                 # the button is a real link (the old editor lost it)
        self.assertNotIn("team=1", html)                      # guests get the counted guest link
        self.assertIn("#8A3B12", html)                        # the company's brand colour
        self.assertIn("1 March 2027 – 3 March 2027", html)
        self.assertIn("$5,685", html)
        self.assertIn("&lt;b&gt;now&lt;/b&gt;", html)         # staff text is escaped, never raw HTML
        self.assertIn("Sam Staff", html)
        self.assertIn(link, m.body)                           # plain-text part too
        self.assertEqual(m.from_email, "Kilele Safaris <noreply@safarigen.test>")
        self.assertEqual(m.reply_to, ["s@x.test"])
        self.assertEqual(CommunicationLog.objects.get().status, "SENT")
        self.version.refresh_from_db()
        self.assertEqual(self.version.status, "SENT")
        # sending again still opens the quote design; the follow-up is only picked by "Follow up"
        self.assertEqual(self.api.get(self.base).json()["default"], "new_quote")

    def test_empty_contact_details_are_left_out(self):
        html = self.api.post(f"{self.base}preview/", {"design": "follow_up", "message": "Hi"}, format="json").json()["html"]
        self.assertIn("hello@kilele.test", html)
        self.assertNotIn("WhatsApp", html)  # the company has no WhatsApp number

    def test_another_companys_quote_is_not_found(self):
        other = CustomUserModel.objects.create_user(
            email="o@x.test", password="x-Strong-pass-1", full_name="O", role="STAFF", is_active=True)
        other.companies.add(Company.objects.create(name="Other", email="o@o.test"))
        c = APIClient(); c.force_authenticate(other)
        self.assertEqual(c.get(self.base).status_code, 404)
        self.assertEqual(c.post(self.send_url, {"design": "new_quote", "subject": "x", "message": "y"}, format="json").status_code, 404)

    def test_bad_input_is_refused(self):
        self.assertEqual(self.api.post(self.send_url, {"design": "nope", "subject": "x", "message": "y"}, format="json").status_code, 400)
        self.assertEqual(self.api.post(self.send_url, {"design": "new_quote", "subject": "", "message": "y"}, format="json").status_code, 400)
        self.assertEqual(len(mail.outbox), 0)

    def test_follow_up_is_a_short_letter_without_the_cover_photo(self):
        from Communication import quote_email
        dest = self.version.version_daybyday.first().destination
        dest.featured_img.name = "featuredImg/serengeti.jpg"
        dest.save()
        new_html, _ = quote_email.render(self.version, "new_quote", "Hi")
        follow_html, follow_text = quote_email.render(self.version, "follow_up", "Hi")
        self.assertIn("serengeti.jpg", new_html)
        self.assertNotIn("serengeti.jpg", follow_html)
        self.assertIn("Open your proposal", follow_html)
        self.assertIn(f"/preview/safari/itinerary/{self.req.id}/{self.version.id}", follow_html)
        self.assertNotIn("Travellers:", follow_text)
        draft = {d["key"]: d for d in self.api.get(self.base).json()["designs"]}
        self.assertEqual(draft["follow_up"]["subject"], "Following up on your safari proposal")

    def test_email_the_quote_opens_new_quote_even_on_version_2(self):
        from Communication.quote_email import default_design
        self.version.version_number = 2
        self.version.save()
        self.assertEqual(default_design(self.version), "new_quote")
