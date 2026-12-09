"""
Website request card (Clients/request_card.py).

Run with:  .venv/bin/python manage.py test Clients.tests_request_card
"""
from datetime import timedelta

from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from Clients.models import ClientInformation, ClientRequestInformation, WebsiteRequest
from Clients import request_card
from Users.models import Company, CustomUserModel


def payload(**over):
    data = {
        "salutation": "Ms", "first_name": "Ana", "last_name": "Lopez", "email": "ana@guest.test",
        "phone": "+34 600", "country": "Spain",
        "start_date": (timezone.localdate() + timedelta(days=60)).isoformat(),
        "days": 8, "adults": 2, "children": 1,
        "interests": ["Wildlife safari", "Beach holiday"], "budget": "$3,000 – $5,000",
        "message": "Honeymoon!", "website": "",
    }
    data.update(over)
    return data


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", ALLOWED_HOSTS=["*"])
class RequestCardTests(TestCase):

    def setUp(self):
        self.owner = CustomUserModel.objects.create_user(
            email="boss@co.test", password="x-Strong-pass-1", full_name="Boss", role="MANAGER", is_active=True)
        self.company = Company.objects.create(owner=self.owner, name="Co Safaris", email="hello@co.test",
                                              request_card_enabled=True, brand_primary_color="#123456")
        self.owner.companies.add(self.company)
        self.url = f"/api/clients/request-card/{self.company.id}/"
        self.api = APIClient()

    def post(self, **over):
        return self.api.post(self.url, payload(**over), format="json")

    def test_card_info_is_public_and_off_means_404(self):
        res = self.api.get(self.url)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["name"], "Co Safaris")
        self.assertEqual(res.json()["brand_primary"], "#123456")
        Company.objects.filter(pk=self.company.pk).update(request_card_enabled=False)
        self.assertEqual(self.api.get(self.url).status_code, 404)
        self.assertEqual(self.post().status_code, 404)

    def test_request_creates_client_tour_request_and_emails(self):
        res = self.post()
        self.assertEqual(res.status_code, 201)
        wr = WebsiteRequest.objects.get()
        self.assertEqual(wr.status, "NEW")
        self.assertEqual(wr.interests, "Wildlife safari, Beach holiday")
        client = ClientInformation.objects.get(email="ana@guest.test")
        self.assertEqual(client.company, self.company)
        self.assertEqual(client.source, "Website")
        req = ClientRequestInformation.objects.get(client_requested=client)
        self.assertEqual(req.tour_length, 8)
        self.assertIn("Honeymoon!", req.request_info)
        self.assertEqual(sorted(req.travellers.values_list("age_category", "number")), [("ADULT", 2), ("CHILD", 1)])
        self.assertEqual(wr.client_request, req)
        # company + guest
        self.assertEqual(len(mail.outbox), 2)
        self.assertEqual(mail.outbox[0].to, ["hello@co.test"])
        self.assertEqual(mail.outbox[0].reply_to, ["ana@guest.test"])
        self.assertEqual(mail.outbox[1].to, ["ana@guest.test"])

    def test_returning_guest_reuses_client(self):
        self.post()
        self.post(email="ANA@guest.test")
        self.assertEqual(ClientInformation.objects.count(), 1)
        self.assertEqual(ClientRequestInformation.objects.count(), 2)

    def test_guest_of_another_company_is_saved_but_not_attached(self):
        other = Company.objects.create(name="Other")
        ClientInformation.objects.create(company=other, email="ana@guest.test", salutation="Ms",
                                         first_name="Ana", last_name="L")
        self.assertEqual(self.post().status_code, 201)
        wr = WebsiteRequest.objects.get()
        self.assertIsNone(wr.client)
        self.assertTrue(wr.note)
        self.assertEqual(ClientRequestInformation.objects.count(), 0)
        self.assertEqual(ClientInformation.objects.get().company, other)  # untouched

    def test_honeypot_saves_nothing(self):
        res = self.post(website="http://spam.test")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(WebsiteRequest.objects.count(), 0)
        self.assertEqual(len(mail.outbox), 0)

    def test_invalid_fields_and_past_date(self):
        res = self.post(email="nope", start_date=(timezone.localdate() - timedelta(days=1)).isoformat(), adults=0)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(set(res.json()), {"email", "start_date", "adults"})

    def test_sending_limit(self):
        for i in range(request_card.PER_SENDER_PER_HOUR):
            self.assertEqual(self.post(email=f"g{i}@guest.test").status_code, 201)
        self.assertEqual(self.post(email="late@guest.test").status_code, 429)

    def test_staff_inbox_only_shows_own_companies(self):
        self.post()
        other = Company.objects.create(name="Other", request_card_enabled=True)
        self.api.post(f"/api/clients/request-card/{other.id}/", payload(email="z@guest.test"), format="json")
        staff = CustomUserModel.objects.create_user(
            email="s@co.test", password="x-Strong-pass-1", full_name="S", role="STAFF", is_active=True)
        staff.companies.add(self.company)
        api = APIClient()
        api.force_authenticate(staff)
        data = api.get("/api/clients/website-requests/?status=NEW").json()
        self.assertEqual([r["email"] for r in data["results"]], ["ana@guest.test"])
        self.assertEqual(data["counts"]["NEW"], 1)
        wr = WebsiteRequest.objects.get(company=self.company)
        res = api.patch(f"/api/clients/website-requests/{wr.id}/", {"status": "DONE"}, format="json")
        self.assertEqual(res.status_code, 200)
        wr_other = WebsiteRequest.objects.get(company=other)
        self.assertEqual(api.patch(f"/api/clients/website-requests/{wr_other.id}/", {"status": "DONE"},
                                   format="json").status_code, 404)
        self.assertEqual(APIClient().get("/api/clients/website-requests/").status_code, 401)


    def test_client_list_shows_website_clients(self):
        self.post()
        api = APIClient()
        api.force_authenticate(self.owner)
        res = api.get("/api/clients/list/clients/")
        self.assertEqual(res.status_code, 200)
        row = res.json()[0] if isinstance(res.json(), list) else res.json()["results"][0]
        self.assertEqual((row["created_by"], row["user_role"]), ("Website card", "Guest"))
        req = ClientRequestInformation.objects.get()
        self.assertEqual(api.get(f"/api/clients/preview/clients/information/{req.id}/").status_code, 200)
