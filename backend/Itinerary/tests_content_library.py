"""
Content Library: a company's own texts, photos, cover and video (Itinerary/content_library.py).
    cd backend && .venv/bin/python manage.py test Itinerary.tests_content_library
"""
import shutil
import tempfile
from unittest.mock import patch

from django.test import Client, override_settings
from rest_framework.test import APIClient

from Itinerary.models import CompanyContent, CompanyPhoto
from Itinerary.pdf_cache import fingerprint
from Itinerary.tests import make_activity, make_destination
from Itinerary.tests_company_photos import picture
from Itinerary.tests_pdf_cache import PdfCacheTestBase
from Users.models import Company, CustomUserModel


class ContentLibraryTests(PdfCacheTestBase):

    def setUp(self):
        super().setUp()
        media = tempfile.mkdtemp(prefix="media-test-")
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        o = override_settings(MEDIA_ROOT=media)
        o.enable()
        self.addCleanup(o.disable)
        self.company = self.req.client_requested.company
        self.staff = CustomUserModel.objects.create_user(
            email="staff@library.test", password="x-Strong-pass-123", full_name="Staff", role="STAFF", is_active=True)
        self.staff.companies.add(self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.staff)
        self.base = f"/api/itinerary/content-library/{self.company.id}/"
        self.preview = f"/api/itinerary/preview/client/safari/data/{self.req.id}/{self.version.id}/"

    def item(self, kind, item_id):
        return f"{self.base}{kind}/{item_id}/"

    def upload(self, kind, item_id):
        r = self.api.post(self.item(kind, item_id) + "photos/", {"image": picture()}, format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        return r.json()["photo"]["id"]

    def guest_day(self):
        with patch("Itinerary.views.schedule_warm"):
            data = Client().get(self.preview).json()
        return data, data["itinerary"]["days"][0]

    def test_companies_list_and_without_content_tab(self):
        r = self.api.get("/api/itinerary/content-library/")
        self.assertEqual([c["id"] for c in r.json()], [str(self.company.id)])
        data = self.api.get(self.base, {"kind": "DESTINATION", "tab": "without"}).json()
        self.assertEqual([row["name"] for row in data["rows"]], ["Serengeti"])  # in a current quote, no content yet
        self.assertEqual(data["counts"], {"with": 0, "without": 1, "archived": 0})

    def test_destination_content_replaces_safarigen_text_photos_and_cover(self):
        p1, p2 = self.upload("DESTINATION", self.dest.id), self.upload("DESTINATION", self.dest.id)
        r = self.api.put(self.item("DESTINATION", self.dest.id), {
            "description": "Our own words about the Serengeti.", "photos": [p2, p1], "cover_photo_id": p1,
            "video_url": "https://www.youtube.com/watch?v=abc123XYZ"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

        data, day = self.guest_day()
        self.assertEqual(day["destination_description"], "Our own words about the Serengeti.")
        main = CompanyPhoto.objects.get(id=p2).image.name
        self.assertTrue(day["destination_info"]["featured_image"].endswith(main))
        self.assertEqual(len(day["destination_images"]), 1)
        self.assertEqual(day["destination_video"], "https://www.youtube.com/watch?v=abc123XYZ")
        self.assertTrue(data["hero_image"].endswith(CompanyPhoto.objects.get(id=p1).image.name))

        tabs = self.api.get(self.base, {"kind": "DESTINATION"}).json()
        self.assertEqual(tabs["counts"], {"with": 1, "without": 0, "archived": 0})
        self.assertEqual(tabs["rows"][0]["photos"], 2)

    def test_preview_edit_change_still_wins_and_archived_is_not_used(self):
        self.api.put(self.item("DESTINATION", self.dest.id), {"description": "Library text"}, format="json")
        self.version.content_edits = {"days": {"1": {"destination_id": str(self.dest.id), "story": "Just for this quote"}}}
        self.version.save()
        self.assertEqual(self.guest_day()[1]["destination_description"], "Just for this quote")

        self.version.content_edits = {}
        self.version.save()
        self.api.put(self.item("DESTINATION", self.dest.id), {"description": "Library text", "archived": True}, format="json")
        self.assertNotEqual(self.guest_day()[1]["destination_description"], "Library text")

    def test_lodge_and_activity_content(self):
        act = make_activity(self.day, "Balloon safari")
        self.api.put(self.item("LODGE", self.lodge.id), {"description": "Our lodge notes",
                                                         "video_url": "https://vimeo.com/12345"}, format="json")
        photo = self.upload("ACTIVITY", act.activity_type_id)
        self.api.put(self.item("ACTIVITY", act.activity_type_id), {"description": "Float over the plains.", "photos": [photo]},
                     format="json")
        _, day = self.guest_day()
        self.assertEqual(day["accommodation_description"], "Our lodge notes")
        self.assertEqual(day["accommodation_video"], "https://vimeo.com/12345")
        lib = day["activities"][0]["library"]
        self.assertEqual(lib["description"], "Float over the plains.")
        self.assertTrue(lib["photo"])

    def test_other_companies_dont_see_or_use_it(self):
        self.api.put(self.item("DESTINATION", self.dest.id), {"description": "Secret recipe"}, format="json")
        other = Company.objects.create(name="Other Ltd")
        self.assertEqual(self.api.get(f"/api/itinerary/content-library/{other.id}/").status_code, 403)
        outsider = CustomUserModel.objects.create_user(
            email="out@library.test", password="x-Strong-pass-123", full_name="Out", role="STAFF", is_active=True)
        outsider.companies.add(other)
        api = APIClient()
        api.force_authenticate(outsider)
        self.assertEqual(api.get(self.base).status_code, 403)
        self.assertEqual(api.put(self.item("DESTINATION", self.dest.id), {"description": "x"}, format="json").status_code, 403)

    def test_checks(self):
        url = self.item("DESTINATION", self.dest.id)
        self.assertEqual(self.api.put(url, {}, format="json").status_code, 400)  # nothing to save
        self.assertEqual(self.api.put(url, {"video_url": "https://example.com/v.mp4"}, format="json").status_code, 400)
        other_dest = make_destination("Tarangire", "Park")
        foreign = self.upload("DESTINATION", other_dest.id)
        self.assertEqual(self.api.put(url, {"photos": [foreign]}, format="json").status_code, 400)
        self.assertEqual(self.api.put(self.item("LODGE", self.lodge.id),
                                      {"description": "x", "cover_photo_id": foreign}, format="json").status_code, 400)

    def test_changing_content_rebuilds_the_pdf(self):
        before = fingerprint(self.version)
        self.api.put(self.item("DESTINATION", self.dest.id), {"description": "New"}, format="json")
        self.assertNotEqual(fingerprint(self.version), before)
        middle = fingerprint(self.version)
        self.api.delete(self.item("DESTINATION", self.dest.id))
        self.assertFalse(CompanyContent.objects.exists())
        self.assertNotEqual(fingerprint(self.version), middle)


class ContentLibraryCreateTests(ContentLibraryTests):
    """Adding a destination, lodge or activity that isn't on the list ("Create a new … named …")."""

    def new(self, api=None, **data):
        return (api or self.api).post(self.base + "new/", data, format="json")

    def test_new_destination_is_the_companys_own_and_hidden_from_others(self):
        from Destinations.models import Destination
        r = self.new(kind="DESTINATION", name="  Mzima   Springs ", destination_type="Beach")
        self.assertEqual(r.status_code, 201, r.content)
        dest = Destination.objects.get(id=r.json()["item_id"])
        self.assertEqual((dest.name, dest.destination_type, dest.company), ("Mzima Springs", "Beach", self.company))
        # same name again (any case) reuses it
        self.assertEqual(self.new(kind="DESTINATION", name="mzima springs").json(), {"item_id": dest.id, "name": "Mzima Springs", "created": False})
        # its content can be saved, and it shows in this company's quote-builder search
        self.assertEqual(self.api.put(self.item("DESTINATION", dest.id), {"description": "Clear springs"}, format="json").status_code, 200)
        self.assertEqual([d["name"] for d in self.api.get("/api/destination/live/search/destination/", {"search": "mzima"}).json()], ["Mzima Springs"])

        other = Company.objects.create(name="Other Ltd")
        outsider = CustomUserModel.objects.create_user(
            email="out2@library.test", password="x-Strong-pass-123", full_name="Out", role="STAFF", is_active=True)
        outsider.companies.add(other)
        api = APIClient()
        api.force_authenticate(outsider)
        self.assertEqual(api.get("/api/destination/live/search/destination/", {"search": "mzima"}).json(), [])
        self.assertEqual(api.get(f"/api/itinerary/content-library/{other.id}/search/", {"kind": "DESTINATION", "q": "mzima"}).json(), [])
        self.assertEqual(api.get(f"/api/itinerary/content-library/{other.id}/DESTINATION/{dest.id}/").status_code, 404)

    def test_parks_are_not_added_by_companies(self):
        self.assertEqual(self.new(kind="DESTINATION", name="New Park", destination_type="Park").status_code, 400)
        self.assertEqual(self.new(kind="DESTINATION", name="x").status_code, 400)

    def test_new_lodge_needs_a_place_and_new_activity(self):
        from Accommodation.models import Accommodation
        from Activities.models import ActivityType
        self.assertEqual(self.new(kind="LODGE", name="Mzima Camp").status_code, 400)
        r = self.new(kind="LODGE", name="Mzima Camp", destination_id=self.dest.id)
        self.assertEqual(r.status_code, 201, r.content)
        lodge = Accommodation.objects.get(id=r.json()["item_id"])
        self.assertEqual((lodge.company, lodge.destination), (self.company, self.dest))
        # an existing lodge name is reused, not duplicated
        self.assertEqual(self.new(kind="LODGE", name=self.lodge.name, destination_id=self.dest.id).json()["item_id"], self.lodge.id)

        r = self.new(kind="ACTIVITY", name="Spring snorkelling")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(ActivityType.objects.get(id=r.json()["item_id"]).company, self.company)


class OwnItemsListedTests(ContentLibraryTests):
    """Custom activities, own lodges and destinations made anywhere (e.g. the quote builder) are listed in the library."""

    def test_company_made_items_show_without_content_until_filled(self):
        from Activities.models import ActivityType
        from Accommodation.models import Accommodation
        ActivityType.objects.create(title="Spring snorkelling", company=self.company)
        Accommodation.objects.create(name="Mzima Camp", destination=self.dest, company=self.company)
        ActivityType.objects.create(title="Other company's walk", company=Company.objects.create(name="Other Ltd"))

        acts = self.api.get(self.base, {"kind": "ACTIVITY", "tab": "without"}).json()
        self.assertEqual([r["name"] for r in acts["rows"]], ["Spring snorkelling"])
        lodges = self.api.get(self.base, {"kind": "LODGE", "tab": "without"}).json()
        self.assertEqual(sorted(r["name"] for r in lodges["rows"]), ["Lodge", "Mzima Camp"])

        act_id = acts["rows"][0]["item_id"]
        self.api.put(self.item("ACTIVITY", act_id), {"description": "Clear water"}, format="json")
        acts = self.api.get(self.base, {"kind": "ACTIVITY", "tab": "without"}).json()
        self.assertEqual(acts["rows"], [])
        self.assertEqual(acts["counts"]["with"], 1)
