"""
Content Library: a company's own description, photos, cover photo and video for destinations,
lodges and activities (model `CompanyContent`). Managers and staff of the company edit it in
menu → Content library (frontend `GlobalShare/ContentLibrary/`).

Every quote of that company uses it automatically instead of SafariGen's content
(`apply_library`, called when the guest page / PDF data is built); a change made to one quote in
Preview & Edit (Itinerary/content_edits.py) still wins for that quote. Archived content is kept
but not used. Photos are the company's own `CompanyPhoto`s (uploaded here or in Preview & Edit).

APIs (company = one the user owns or works for):
- GET    itinerary/content-library/                                       the user's companies
- GET    itinerary/content-library/<company>/?kind=DESTINATION|LODGE|ACTIVITY&tab=with|without|archived&q=&type=
- GET    itinerary/content-library/<company>/search/?kind=&q=           items to add content to
- GET    itinerary/content-library/<company>/<kind>/<item_id>/           one item: content + photo choices
- PUT    same                                                              save (description, photos, cover, video, archived)
- DELETE same                                                              remove the content (photos stay)
- POST   itinerary/content-library/<company>/<kind>/<item_id>/photos/    upload a photo (multipart `image`)
- POST   itinerary/content-library/<company>/new/                       add a destination / lodge / activity that
         isn't on the list ("Create a new … named …"): {kind, name, destination_type (City|Beach), destination_id
         (lodges)}. Same name already visible = that one is reused. Saved as the company's own (only it sees it).
"""
import re
import uuid

from django.core.files.base import ContentFile
from django.db.models import Q
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Accommodation.favourites import companies_of
from Accommodation.models import Accommodation
from Activities.models import Activity, ActivityType
from Destinations.models import Destination
from Itinerary.models import CompanyContent, CompanyPhoto, MainDayByDayItinerary
from Users.authentication import CustomJwtCookiesAuth
from Users.view_auth import IsStaffOrManager

KINDS = ("DESTINATION", "LODGE", "ACTIVITY")
FK = {"DESTINATION": "destination", "LODGE": "accommodation", "ACTIVITY": "activity_type"}
MAX_TEXT = 6000
MAX_PHOTOS = 8
VIDEO_RE = re.compile(r"^https?://(www\.|m\.)?(youtube\.com/(watch\?|embed/|shorts/)|youtu\.be/|(player\.)?vimeo\.com/)\S+$", re.I)


# ---------------------------------------------------------------------------
# Items (destinations, lodges, activities) a company can see
# ---------------------------------------------------------------------------

def items_for(company, kind):
    if kind == "DESTINATION":
        return Destination.objects.filter(Q(company__isnull=True) | Q(company=company))
    if kind == "LODGE":
        return Accommodation.objects.filter(Q(company__isnull=True) | Q(company=company)).select_related("destination")
    return ActivityType.objects.filter(Q(company__isnull=True) | Q(company=company))


def item_name(kind, item):
    return item.title if kind == "ACTIVITY" else item.name


def item_subtitle(kind, item):
    text = _item_subtitle(kind, item)
    return " · ".join(x for x in [text, "Added by your company" if getattr(item, "company_id", None) else ""] if x)


def _item_subtitle(kind, item):
    if kind == "DESTINATION":
        return " · ".join(x for x in [item.destination_type, item.location] if x)
    if kind == "LODGE":
        return " · ".join(x for x in [item.get_tag_label_display() if item.tag_label else "",
                                       item.destination.name if item.destination else ""] if x)
    return "Transfer" if item.involve_transport else "Activity"


def used_ids(company, kind):
    """Items of this kind in the company's current quotes."""
    days = MainDayByDayItinerary.objects.filter(version__client_request__client_requested__company=company,
                                                version__is_current=True)
    if kind == "DESTINATION":
        return set(days.exclude(destination=None).values_list("destination_id", flat=True))
    if kind == "LODGE":
        return set(days.exclude(accommodation=None).values_list("accommodation_id", flat=True))
    return set(Activity.objects.filter(day_itinerary__in=days).values_list("activity_type_id", flat=True))


def photos_of(company, kind, item):
    return CompanyPhoto.objects.filter(company=company, kind=kind, **{FK[kind]: item})


def _own(request, photo):
    from Itinerary.content_edits import own_photo
    return own_photo(request, photo)


def _ordered_photos(content, request=None):
    """The content's photos in their order (ones deleted since are skipped)."""
    by_id = {p.id: p for p in CompanyPhoto.objects.filter(id__in=content.photos or [], company=content.company)}
    return [by_id[i] for i in (content.photos or []) if i in by_id]


def _row(kind, item, content):
    return {
        "item_id": item.id, "name": item_name(kind, item), "subtitle": item_subtitle(kind, item),
        "has_description": bool(content and content.description.strip()),
        "photos": len([i for i in (content.photos or [])]) if content else 0,
        "cover": bool(content and content.cover_photo_id),
        "video": bool(content and content.video_url),
        "archived": bool(content and content.archived),
        "updated_at": content.updated_at.isoformat() if content else None,
    }


# ---------------------------------------------------------------------------
# Using it in quotes
# ---------------------------------------------------------------------------

def library_for(company, days):
    """{(kind, item_id): CompanyContent} of the company's active content for these days."""
    if company is None:
        return {}
    dest = {d.destination_id for d in days if d.destination_id}
    lodge = {d.accommodation_id for d in days if d.accommodation_id}
    acts = set(Activity.objects.filter(day_itinerary__in=days).values_list("activity_type_id", flat=True))
    qs = CompanyContent.objects.filter(company=company, archived=False).filter(
        Q(kind="DESTINATION", destination_id__in=dest) | Q(kind="LODGE", accommodation_id__in=lodge)
        | Q(kind="ACTIVITY", activity_type_id__in=acts)).select_related("cover_photo")
    return {(c.kind, getattr(c, FK[c.kind] + "_id")): c for c in qs}


def apply_library(version, days, data, request=None):
    """Put the company's content into the serialized days (before Preview & Edit changes)."""
    from Itinerary.content_edits import _company_of, _url
    lib = library_for(_company_of(version), days)
    if not lib:
        return data
    url = lambda p: _url(request, p.image.name)
    by_number = {d.day_number: d for d in days}
    act_types = dict(Activity.objects.filter(day_itinerary__in=days).values_list("id", "activity_type_id"))
    for item in data:
        day = by_number.get(item.get("day_number"))
        if day is None:
            continue
        dest = lib.get(("DESTINATION", day.destination_id))
        if dest:
            if dest.description.strip():
                item["destination_description"] = dest.description
            photos = _ordered_photos(dest)
            if photos and item.get("destination_info") is not None:
                item["destination_info"] = {**item["destination_info"], "featured_image": url(photos[0])}
                item["destination_images"] = [url(p) for p in photos[1:]]
            if dest.video_url:
                item["destination_video"] = dest.video_url
        lodge = lib.get(("LODGE", day.accommodation_id))
        if lodge:
            if lodge.description.strip():
                item["accommodation_description"] = lodge.description
            photos = _ordered_photos(lodge)
            if photos and item.get("accommodation_info") is not None:
                item["accommodation_info"] = {**item["accommodation_info"], "featured_image": url(photos[0])}
                item["accommodation_images"] = [url(p) for p in photos[1:]]
            if lodge.video_url:
                item["accommodation_video"] = lodge.video_url
        for act in item.get("activities") or []:
            content = lib.get(("ACTIVITY", act_types.get(_uuid(act.get("id")))))
            if content:
                photos = _ordered_photos(content)
                act["library"] = {"description": content.description.strip(),
                                  "photo": url(photos[0]) if photos else None,
                                  "video": content.video_url or None}
    return data


def _uuid(value):
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError):
        return value


def library_cover_url(version, request=None):
    """The cover photo of the first destination of the quote that has one in the library."""
    from Itinerary.content_edits import _company_of, _url
    days = list(version.version_daybyday.order_by("day_number"))
    lib = library_for(_company_of(version), days)
    for day in days:
        content = lib.get(("DESTINATION", day.destination_id))
        if content and content.cover_photo_id and content.cover_photo:
            return _url(request, content.cover_photo.image.name)
    return None


def library_texts(company, destination=None, accommodation=None):
    """The company's description for Preview & Edit's text choices (first in the list)."""
    if company is None:
        return None
    if destination is not None:
        c = CompanyContent.objects.filter(company=company, kind="DESTINATION", destination=destination, archived=False).first()
    elif accommodation is not None:
        c = CompanyContent.objects.filter(company=company, kind="LODGE", accommodation=accommodation, archived=False).first()
    else:
        return None
    return c.description.strip() if c and c.description.strip() else None


# ---------------------------------------------------------------------------
# API
# ---------------------------------------------------------------------------

class _Base(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]

    def company(self, request, company_id):
        return companies_of(request.user).filter(id=company_id).first()

    def refuse(self):
        return Response({"detail": "You can only manage your own company's content."}, status=status.HTTP_403_FORBIDDEN)

    def kind(self, value):
        value = str(value or "").upper()
        return value if value in KINDS else None


class ContentLibraryCompaniesView(_Base):
    def get(self, request):
        return Response([{"id": str(c.id), "name": c.name} for c in companies_of(request.user).order_by("name")])


class ContentLibraryListView(_Base):
    def get(self, request, company_id):
        company = self.company(request, company_id)
        if company is None:
            return self.refuse()
        kind = self.kind(request.query_params.get("kind") or "DESTINATION")
        if kind is None:
            return Response({"detail": "Unknown kind."}, status=status.HTTP_400_BAD_REQUEST)
        tab = request.query_params.get("tab") or "with"
        q = (request.query_params.get("q") or "").strip()
        dtype = (request.query_params.get("type") or "").strip()

        contents = {getattr(c, FK[kind] + "_id"): c for c in CompanyContent.objects.filter(company=company, kind=kind)}
        active = {i for i, c in contents.items() if not c.archived}
        archived = {i for i, c in contents.items() if c.archived}
        # Items in the company's current quotes, plus everything the company made itself (custom activities,
        # own lodges and destinations from the quote builder, Company lodges or here), until they get content.
        own = set(items_for(company, kind).filter(company=company).values_list("id", flat=True))
        without = (used_ids(company, kind) | own) - set(contents)
        ids = {"with": active, "without": without, "archived": archived}.get(tab, active)

        items = items_for(company, kind).filter(id__in=ids)
        if q:
            items = items.filter(**{("title" if kind == "ACTIVITY" else "name") + "__icontains": q})
        if dtype and kind == "DESTINATION":
            items = items.filter(destination_type=dtype)
        rows = sorted((_row(kind, it, contents.get(it.id)) for it in items), key=lambda r: r["name"].lower())
        return Response({"kind": kind, "tab": tab, "rows": rows,
                         "counts": {"with": len(active), "without": len(without), "archived": len(archived)}})


class ContentLibrarySearchView(_Base):
    def get(self, request, company_id):
        company = self.company(request, company_id)
        if company is None:
            return self.refuse()
        kind = self.kind(request.query_params.get("kind"))
        if kind is None:
            return Response({"detail": "Unknown kind."}, status=status.HTTP_400_BAD_REQUEST)
        q = (request.query_params.get("q") or "").strip()
        items = items_for(company, kind)
        if q:
            items = items.filter(**{("title" if kind == "ACTIVITY" else "name") + "__icontains": q})
        has = set(CompanyContent.objects.filter(company=company, kind=kind).values_list(FK[kind] + "_id", flat=True))
        items = items.order_by("title" if kind == "ACTIVITY" else "name")[:20]
        return Response([{"item_id": it.id, "name": item_name(kind, it), "subtitle": item_subtitle(kind, it),
                          "has_content": it.id in has} for it in items])


NEW_DESTINATION_TYPES = ("City", "Beach")   # parks/mountains need park fees, which SafariGen keeps


class ContentLibraryCreateView(_Base):
    def post(self, request, company_id):
        company = self.company(request, company_id)
        if company is None:
            return self.refuse()
        data = request.data if isinstance(request.data, dict) else {}
        kind = self.kind(data.get("kind"))
        name = " ".join(str(data.get("name") or "").split())[:200]
        if kind is None:
            return Response({"detail": "Unknown kind."}, status=status.HTTP_400_BAD_REQUEST)
        if len(name) < 2:
            return Response({"detail": "Type the name."}, status=status.HTTP_400_BAD_REQUEST)
        field = "title" if kind == "ACTIVITY" else "name"
        existing = items_for(company, kind).filter(**{field + "__iexact": name}).order_by("company_id").first()
        if existing:
            return Response({"item_id": existing.id, "name": item_name(kind, existing), "created": False})

        if kind == "DESTINATION":
            dtype = data.get("destination_type") or "City"
            if dtype not in NEW_DESTINATION_TYPES:
                return Response({"detail": "Pick town/area or beach. Parks with entry fees are added by SafariGen."},
                                status=status.HTTP_400_BAD_REQUEST)
            location = " ".join(str(data.get("location") or "").split())[:200]
            item = Destination.objects.create(name=name, destination_type=dtype, location=location or None,
                                              vat_percent=0, company=company)
        elif kind == "LODGE":
            dest = items_for(company, "DESTINATION").filter(id=data.get("destination_id") or None).first()
            if dest is None:
                return Response({"detail": "Pick where the lodge is."}, status=status.HTTP_400_BAD_REQUEST)
            item = Accommodation.objects.create(name=name, destination=dest, tag_label="Lodge", park_status="OutsidePark",
                                                company=company, created_by=request.user)
        else:
            transfer = str(data.get("involve_transport", "")).lower() in ("1", "true", "yes", "on")
            item = ActivityType.objects.create(title=name, involve_transport=transfer, company=company,
                                               created_by=request.user)
        return Response({"item_id": item.id, "name": item_name(kind, item), "created": True},
                        status=status.HTTP_201_CREATED)


class ContentLibraryItemView(_Base):
    parser_classes = [JSONParser]

    def load(self, request, company_id, kind, item_id):
        company = self.company(request, company_id)
        if company is None:
            return None, None, None, self.refuse()
        kind = self.kind(kind)
        item = kind and items_for(company, kind).filter(id=item_id).first()
        if not item:
            return None, None, None, Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return company, kind, item, None

    def payload(self, request, company, kind, item):
        content = CompanyContent.objects.filter(company=company, kind=kind, **{FK[kind]: item}).first()
        from Itinerary.content_edits import _photo
        default = {"description": "", "photo": None}
        if kind == "DESTINATION":
            d = item.destination_desc.first()
            default = {"description": d.content if d else "",
                       "photo": _photo(request, item.featured_img)["url"] if item.featured_img else None}
        elif kind == "LODGE":
            d = item.accommodation_desc.first()
            default = {"description": d.description if d else "",
                       "photo": _photo(request, item.featured_image)["url"] if item.featured_image else None}
        return {
            "kind": kind, "item_id": item.id, "name": item_name(kind, item), "subtitle": item_subtitle(kind, item),
            "safarigen": default,
            "content": None if content is None else {
                "description": content.description, "photos": [p.id for p in _ordered_photos(content)],
                "cover_photo_id": content.cover_photo_id, "video_url": content.video_url,
                "archived": content.archived, "updated_at": content.updated_at.isoformat(),
                "updated_by": content.updated_by.full_name if content.updated_by else None,
            },
            "photo_options": [_own(request, p) for p in photos_of(company, kind, item)],
            "used_in_quotes": item.id in used_ids(company, kind),
        }

    def get(self, request, company_id, kind, item_id):
        company, kind, item, error = self.load(request, company_id, kind, item_id)
        if error:
            return error
        return Response(self.payload(request, company, kind, item))

    def put(self, request, company_id, kind, item_id):
        company, kind, item, error = self.load(request, company_id, kind, item_id)
        if error:
            return error
        data = request.data if isinstance(request.data, dict) else {}
        description = str(data.get("description") or "").strip()
        if len(description) > MAX_TEXT:
            return Response({"detail": f"Keep the description under {MAX_TEXT} characters."}, status=status.HTTP_400_BAD_REQUEST)
        allowed = set(photos_of(company, kind, item).values_list("id", flat=True))
        try:
            photos = [int(i) for i in (data.get("photos") or [])]
        except (TypeError, ValueError):
            return Response({"detail": "Photos must be a list of photo ids."}, status=status.HTTP_400_BAD_REQUEST)
        photos = list(dict.fromkeys(photos))
        if any(i not in allowed for i in photos):
            return Response({"detail": "Use only photos uploaded for this item."}, status=status.HTTP_400_BAD_REQUEST)
        if len(photos) > MAX_PHOTOS:
            return Response({"detail": f"Pick at most {MAX_PHOTOS} photos."}, status=status.HTTP_400_BAD_REQUEST)
        cover = data.get("cover_photo_id")
        cover = int(cover) if str(cover or "").isdigit() else None
        if cover is not None and (kind != "DESTINATION" or cover not in allowed):
            return Response({"detail": "The cover must be one of this destination's photos."}, status=status.HTTP_400_BAD_REQUEST)
        video = str(data.get("video_url") or "").strip()
        if video and not VIDEO_RE.match(video):
            return Response({"detail": "Paste a YouTube or Vimeo link (https://…)."}, status=status.HTTP_400_BAD_REQUEST)
        if not (description or photos or cover or video):
            return Response({"detail": "Add a description, a photo or a video first."}, status=status.HTTP_400_BAD_REQUEST)

        content, _ = CompanyContent.objects.get_or_create(company=company, kind=kind, **{FK[kind]: item})
        content.description = description
        content.photos = photos
        content.cover_photo_id = cover
        content.video_url = video
        content.archived = bool(data.get("archived"))
        content.updated_by = request.user
        content.save()
        return Response(self.payload(request, company, kind, item))

    def delete(self, request, company_id, kind, item_id):
        company, kind, item, error = self.load(request, company_id, kind, item_id)
        if error:
            return error
        CompanyContent.objects.filter(company=company, kind=kind, **{FK[kind]: item}).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ContentLibraryPhotoView(ContentLibraryItemView):
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, company_id, kind, item_id):
        from Itinerary.company_photos import prepare_image
        company, kind, item, error = self.load(request, company_id, kind, item_id)
        if error:
            return error
        upload = request.FILES.get("image")
        if not upload:
            return Response({"detail": "Choose a picture to upload."}, status=status.HTTP_400_BAD_REQUEST)
        data, err = prepare_image(upload)
        if err:
            return Response({"detail": err}, status=status.HTTP_400_BAD_REQUEST)
        photo = CompanyPhoto(company=company, kind=kind, description=str(request.data.get("description") or "").strip()[:200],
                             uploaded_by=request.user, **{FK[kind]: item})
        photo.image.save(f"{uuid.uuid4().hex}.jpg", ContentFile(data), save=True)
        return Response({"photo": _own(request, photo)}, status=status.HTTP_201_CREATED)
