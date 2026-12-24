"""
Photos staff upload in Preview & Edit (Itinerary/company_photos.py).
    cd backend && .venv/bin/python manage.py test Itinerary.tests_company_photos
"""
import io
import shutil
import tempfile
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APIClient

from Itinerary.models import CompanyPhoto
from Itinerary.tests_pdf_cache import PdfCacheTestBase
from Users.models import Company, CustomUserModel


def picture(w=1600, h=1200, fmt="PNG", name="photo.png"):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), (120, 140, 90)).save(buf, fmt)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=f"image/{fmt.lower()}")


class CompanyPhotoTests(PdfCacheTestBase):

    def setUp(self):
        super().setUp()
        media = tempfile.mkdtemp(prefix="media-test-")
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        o = override_settings(MEDIA_ROOT=media)
        o.enable()
        self.addCleanup(o.disable)
        self.company = self.req.client_requested.company
        self.staff = CustomUserModel.objects.create_user(
            email="staff@photo.test", password="x-Strong-pass-123", full_name="Staff", role="STAFF", is_active=True)
        self.staff.companies.add(self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.staff)
        self.url = f"/api/itinerary/content/{self.version.id}/"

    def upload(self, api=None, **data):
        data.setdefault("image", picture())
        return (api or self.api).post(self.url + "photos/", data, format="multipart")

    def test_upload_for_day_lodge_and_cover_joins_the_choices(self):
        r = self.upload(kind="day", day_number=1, description="Lions at dawn")
        self.assertEqual(r.status_code, 201, r.content)
        day_photo = r.json()["photo"]
        self.assertTrue(day_photo["own"])
        self.assertEqual(day_photo["label"], "Lions at dawn")
        lodge_photo = self.upload(kind="lodge", day_number=1).json()["photo"]
        cover_photo = self.upload(kind="cover", image=picture(1240, 1754)).json()["photo"]

        data = self.api.get(self.url).json()
        day = data["days"][0]
        self.assertEqual(day["photo_options"][0]["path"], day_photo["path"])
        self.assertEqual(day["lodge_photo_options"][0]["path"], lodge_photo["path"])
        self.assertEqual(data["cover_photo_options"][0]["path"], cover_photo["path"])

        with patch("Itinerary.views.schedule_warm"):
            r = self.api.put(self.url, {"cover": {"photo": cover_photo["path"]},
                                        "days": {"1": {"photos": [day_photo["path"]],
                                                       "lodge_photos": [lodge_photo["path"]]}}}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

    def test_saved_as_a_light_jpeg(self):
        r = self.upload(kind="day", day_number=1, image=picture(4000, 3000))
        photo = CompanyPhoto.objects.get()
        self.assertTrue(photo.image.name.endswith(".jpg"))
        with Image.open(photo.image.path) as img:
            self.assertEqual(img.format, "JPEG")
            self.assertEqual(img.size, (1200, 900))  # the site's image middleware keeps uploads 1200 px wide
        self.assertEqual(photo.destination, self.dest)
        self.assertEqual(photo.company, self.company)

    def test_small_picture_or_wrong_place_is_refused(self):
        r = self.upload(kind="day", day_number=1, image=picture(800, 600))
        self.assertEqual(r.status_code, 400)
        self.assertIn("800×600", r.json()["detail"])
        self.assertEqual(self.upload(kind="day", day_number=9).status_code, 400)
        self.assertEqual(self.upload(kind="somewhere").status_code, 400)
        self.assertFalse(CompanyPhoto.objects.exists())

    def test_other_companies_neither_upload_nor_see_them(self):
        path = self.upload(kind="day", day_number=1).json()["photo"]["path"]
        other = CustomUserModel.objects.create_user(
            email="other@photo.test", password="x-Strong-pass-123", full_name="O", role="STAFF", is_active=True)
        other.companies.add(Company.objects.create(name="Other Ltd"))
        api = APIClient()
        api.force_authenticate(other)
        self.assertEqual(self.upload(api=api, kind="day", day_number=1).status_code, 404)

        # Another company's quote to the same destination doesn't offer the photo
        from datetime import date
        from Itinerary.tests import make_client_request, make_day, make_version
        req2 = make_client_request(start=date(2026, 8, 1), travellers=[("ADULT", 2, False)])
        req2.client_requested.company = other.companies.first()
        req2.client_requested.save()
        v2 = make_version(req2)
        make_day(v2, 1, 2, self.dest, self.lodge)
        data = api.get(f"/api/itinerary/content/{v2.id}/").json()
        self.assertNotIn(path, [p["path"] for p in data["days"][0]["photo_options"]])
        with patch("Itinerary.views.schedule_warm"):
            r = api.put(f"/api/itinerary/content/{v2.id}/", {"days": {"1": {"photos": [path]}}}, format="json")
        self.assertEqual(r.status_code, 400)

    # --- Deleting -------------------------------------------------------------
    def test_unused_photo_is_deleted_with_its_file(self):
        photo = self.upload(kind="day", day_number=1).json()["photo"]
        stored = CompanyPhoto.objects.get()
        file_path = stored.image.path
        r = self.api.delete(f"/api/itinerary/company-photos/{photo['id']}/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertFalse(CompanyPhoto.objects.exists())
        import os
        self.assertFalse(os.path.exists(file_path))

    def test_used_photo_asks_first_then_leaves_the_quote(self):
        photo = self.upload(kind="day", day_number=1).json()["photo"]
        cover = self.upload(kind="cover").json()["photo"]
        with patch("Itinerary.views.schedule_warm"):
            self.api.put(self.url, {"cover": {"photo": cover["path"], "intro": "Dear Ann"},
                                    "days": {"1": {"photos": [photo["path"]], "story": "Ours."}}},
                         format="json")
        r = self.api.delete(f"/api/itinerary/company-photos/{photo['id']}/")
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.json()["quotes_using"], 1)
        self.assertTrue(CompanyPhoto.objects.filter(id=photo["id"]).exists())

        with patch("Itinerary.pdf_cache.schedule_warm"):
            r = self.api.delete(f"/api/itinerary/company-photos/{photo['id']}/?confirm=1")
            self.assertEqual(r.status_code, 200, r.content)
            self.api.delete(f"/api/itinerary/company-photos/{cover['id']}/?confirm=1")
        self.version.refresh_from_db()
        self.assertEqual(self.version.content_edits["days"]["1"]["photos"], [])
        self.assertEqual(self.version.content_edits["days"]["1"]["story"], "Ours.")
        self.assertEqual(self.version.content_edits["cover"], {"intro": "Dear Ann", "photo": ""})

    def test_other_companies_cannot_delete(self):
        photo = self.upload(kind="day", day_number=1).json()["photo"]
        other = CustomUserModel.objects.create_user(
            email="x@photo.test", password="x-Strong-pass-123", full_name="X", role="STAFF", is_active=True)
        other.companies.add(Company.objects.create(name="Else Ltd"))
        api = APIClient()
        api.force_authenticate(other)
        self.assertEqual(api.delete(f"/api/itinerary/company-photos/{photo['id']}/?confirm=1").status_code, 404)
        self.assertTrue(CompanyPhoto.objects.exists())
