"""
Terms & conditions documents (Itinerary/terms_documents.py).
    cd backend && .venv/bin/python manage.py test Itinerary.tests_terms_documents
"""
import shutil
import tempfile
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, override_settings
from rest_framework.test import APIClient

from Itinerary.models import TermsDocument
from Itinerary.pdf_cache import fingerprint
from Itinerary.tests_pdf_cache import PdfCacheTestBase
from Users.models import Company, CustomUserModel


def pdf(name="terms.pdf", body=b"%PDF-1.4\n%fake\n"):
    return SimpleUploadedFile(name, body, content_type="application/pdf")


class TermsDocumentTests(PdfCacheTestBase):

    def setUp(self):
        super().setUp()
        media = tempfile.mkdtemp(prefix="media-test-")
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        o = override_settings(MEDIA_ROOT=media)
        o.enable()
        self.addCleanup(o.disable)
        self.company = self.req.client_requested.company
        self.manager = CustomUserModel.objects.create_user(
            email="m@terms.test", password="x-Strong-pass-123", full_name="Manager", role="MANAGER", is_active=True)
        self.manager.companies.add(self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.manager)
        self.base = f"/api/itinerary/terms-documents/{self.company.id}/"
        self.content = f"/api/itinerary/content/{self.version.id}/"
        self.preview = f"/api/itinerary/preview/client/safari/data/{self.req.id}/{self.version.id}/"

    def add(self, **data):
        return self.api.post(self.base, data, format="multipart")

    def guest_docs(self):
        with patch("Itinerary.views.schedule_warm"):
            return Client().get(self.preview).json()["itinerary"]["quote_terms"]["documents"]

    def test_three_kinds_and_checks(self):
        r = self.add(kind="PDF", title="Booking conditions 2027", category="BOOKING", file=pdf(), always_add="true")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(r.json()["link"].endswith(".pdf"))
        self.assertEqual(self.add(kind="TEXT", title="Park rules", category="PARK", text="Stay in the car.").status_code, 201)
        r = self.add(kind="URL", title="Website terms", category="OTHER", url="sarafutravel.com/terms")
        self.assertEqual(r.json()["url"], "https://sarafutravel.com/terms")

        self.assertEqual(self.add(kind="PDF", title="Fake", file=pdf(body=b"hello")).status_code, 400)  # not a PDF
        self.assertEqual(self.add(kind="TEXT", title="Empty", text="").status_code, 400)
        self.assertEqual(self.add(kind="URL", title="Bad", url="not a link").status_code, 400)
        self.assertEqual(self.add(kind="WORD", title="x").status_code, 400)

        listed = self.api.get(self.base, {"category": "PARK"}).json()["documents"]
        self.assertEqual([d["title"] for d in listed], ["Park rules"])

    def test_guests_see_always_add_and_picked_documents(self):
        always = self.add(kind="TEXT", title="Booking conditions", text="Full terms…", always_add="true").json()
        optional = self.add(kind="URL", title="Gorilla permit rules", url="https://example.com/gorilla").json()
        self.assertEqual([d["title"] for d in self.guest_docs()], ["Booking conditions"])

        # Preview & Edit: tick the optional one for this quote
        data = self.api.get(self.content).json()
        self.assertEqual({d["title"]: d["picked"] for d in data["terms_documents"]},
                         {"Booking conditions": True, "Gorilla permit rules": False})
        with patch("Itinerary.views.schedule_warm"):
            r = self.api.put(self.content, {"terms_docs": [optional["id"], always["id"]]}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        docs = self.guest_docs()
        self.assertEqual([d["title"] for d in docs], ["Booking conditions", "Gorilla permit rules"])
        self.assertEqual(docs[0]["text"], "Full terms…")
        self.assertEqual(docs[1]["link"], "https://example.com/gorilla")

        # saving other changes without terms_docs keeps the ticks
        with patch("Itinerary.views.schedule_warm"):
            self.api.put(self.content, {"cover": {"intro": "Dear guest"}}, format="json")
        self.assertEqual(len(self.guest_docs()), 2)

    def test_add_from_a_quote_saves_to_list_and_ticks_it(self):
        r = self.api.post(self.content + "terms-documents/", {"kind": "TEXT", "title": "Honeymoon extras", "text": "…"},
                          format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(TermsDocument.objects.filter(company=self.company, title="Honeymoon extras").exists())
        self.assertEqual([d["title"] for d in self.guest_docs()], ["Honeymoon extras"])

    def test_other_companies_cannot_see_change_or_pick(self):
        doc = TermsDocument.objects.create(company=self.company, title="Ours", kind="TEXT", text="x")
        other = Company.objects.create(name="Other Ltd")
        theirs = TermsDocument.objects.create(company=other, title="Theirs", kind="TEXT", text="y")
        outsider = CustomUserModel.objects.create_user(
            email="o@terms.test", password="x-Strong-pass-123", full_name="Out", role="STAFF", is_active=True)
        outsider.companies.add(other)
        api = APIClient()
        api.force_authenticate(outsider)
        self.assertEqual(api.get(self.base).status_code, 403)
        self.assertEqual(api.patch(f"{self.base}{doc.id}/", {"always_add": True}, format="json").status_code, 403)
        with patch("Itinerary.views.schedule_warm"):
            self.api.put(self.content, {"terms_docs": [theirs.id]}, format="json")
        self.assertEqual(self.guest_docs(), [])  # another company's document is dropped

    def test_changes_rebuild_the_pdf_and_delete(self):
        before = fingerprint(self.version)
        doc = self.add(kind="TEXT", title="T&C", text="x", always_add="true").json()
        self.assertNotEqual(fingerprint(self.version), before)
        self.assertEqual(self.api.patch(f"{self.base}{doc['id']}/", {"always_add": False}, format="json").json()["always_add"], False)
        self.assertEqual(self.api.delete(f"{self.base}{doc['id']}/").status_code, 204)
        self.assertFalse(TermsDocument.objects.exists())
