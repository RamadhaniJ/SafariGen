"""
Preview & Edit: staff upload their own photos for a quote (cover, a day's destination, a lodge).

POST itinerary/content/<version_id>/photos/  (multipart: image, kind = cover|day|lodge,
day_number for day/lodge, description). The photo is saved as a `CompanyPhoto` of the quote's
company, so it is offered again in that company's other quotes (same destination / lodge, or any
cover) and never to other companies. Pictures are turned upright, shrunk to at most 2400 px and
saved as JPEG, so guest pages and PDFs stay light. Picking it is still done in the editor.
DELETE itinerary/company-photos/<id>/ removes one (see CompanyPhotoDeleteView).
"""
import io
import uuid

from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Itinerary.models import CompanyPhoto, ItineraryVersion
from Users.authentication import CustomJwtCookiesAuth
from Users.view_auth import IsStaffOrManager

MAX_BYTES = 10 * 1024 * 1024
# The site's image middleware (IMAGE_OPTIMIZER_WIDTH) already shrinks uploads to 1200 px wide,
# so the size check allows for that.
MIN_LONG, MIN_SHORT = 1000, 600
MAX_SIDE = 2400
KINDS = {"cover": "COVER", "day": "DESTINATION", "lodge": "LODGE"}


def company_photos_for(company, kind, destination=None, accommodation=None):
    """The company's own photos for a cover, a destination or a lodge (newest first)."""
    if company is None:
        return CompanyPhoto.objects.none()
    qs = CompanyPhoto.objects.filter(company=company, kind=kind)
    if kind == "DESTINATION":
        qs = qs.filter(destination=destination) if destination else qs.none()
    elif kind == "LODGE":
        qs = qs.filter(accommodation=accommodation) if accommodation else qs.none()
    return qs


def prepare_image(upload):
    """Check the upload and return (jpeg bytes, error)."""
    if upload.size > MAX_BYTES:
        return None, "Use a picture under 10 MB."
    try:
        img = Image.open(upload)
        img.load()
    except (UnidentifiedImageError, OSError, ValueError):
        return None, "Use a JPG, PNG or WebP picture."
    if (img.format or "").upper() not in ("JPEG", "PNG", "WEBP", "MPO"):
        return None, "Use a JPG, PNG or WebP picture."
    img = ImageOps.exif_transpose(img)
    w, h = img.size
    if max(w, h) < MIN_LONG or min(w, h) < MIN_SHORT:
        return None, f"This picture is too small ({w}×{h} px). Use a bigger one, at least {MIN_LONG} px on its long side, so it looks sharp."
    if img.mode not in ("RGB", "L"):
        bg = Image.new("RGB", img.size, (255, 255, 255))
        rgba = img.convert("RGBA")
        bg.paste(rgba, mask=rgba.split()[-1])
        img = bg
    img = img.convert("RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    out = io.BytesIO()
    img.save(out, "JPEG", quality=85, optimize=True, progressive=True)  # no EXIF (no GPS) kept
    return out.getvalue(), None


class QuotePhotoUploadView(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]

    def post(self, request, version_id):
        version = (ItineraryVersion.objects.select_related("client_request__client_requested__company")
                   .filter(id=version_id).first())
        company = version and version.client_request.client_requested.company
        if version is None or company is None or not request.user.companies.filter(id=company.id).exists():
            raise NotFound("Quote not found.")

        kind = KINDS.get(str(request.data.get("kind") or ""))
        if kind is None:
            return Response({"detail": "Say where the photo goes: cover, day or lodge."}, status=status.HTTP_400_BAD_REQUEST)
        destination = accommodation = None
        if kind != "COVER":
            number = str(request.data.get("day_number") or "")
            day = (version.version_daybyday.select_related("destination", "accommodation")
                   .filter(day_number=int(number)).first() if number.isdigit() else None)
            if day is None:
                return Response({"detail": "That day isn't part of this quote."}, status=status.HTTP_400_BAD_REQUEST)
            if kind == "DESTINATION":
                destination = day.destination
                if destination is None:
                    return Response({"detail": "This day has no destination to add a photo to."}, status=status.HTTP_400_BAD_REQUEST)
            else:
                accommodation = day.accommodation
                if accommodation is None:
                    return Response({"detail": "This day has no lodge to add a photo to."}, status=status.HTTP_400_BAD_REQUEST)

        upload = request.FILES.get("image")
        if not upload:
            return Response({"detail": "Choose a picture to upload."}, status=status.HTTP_400_BAD_REQUEST)
        data, error = prepare_image(upload)
        if error:
            return Response({"detail": error}, status=status.HTTP_400_BAD_REQUEST)

        description = str(request.data.get("description") or "").strip()[:200]
        photo = CompanyPhoto(company=company, kind=kind, destination=destination, accommodation=accommodation,
                             description=description, uploaded_by=request.user)
        photo.image.save(f"{uuid.uuid4().hex}.jpg", ContentFile(data), save=True)
        from Itinerary.content_edits import own_photo
        return Response({"photo": own_photo(request, photo)}, status=status.HTTP_201_CREATED)


def _without(edits, path):
    """content_edits with `path` taken out of the cover and every day's photo lists."""
    edits = dict(edits or {})
    changed = False
    cover = dict(edits.get("cover") or {})
    if cover.get("photo") == path:
        cover["photo"] = ""
        changed = True
        if cover.get("intro"):
            edits["cover"] = cover
        else:
            edits.pop("cover", None)
    days = {}
    for key, day in (edits.get("days") or {}).items():
        day = dict(day)
        for field in ("photos", "lodge_photos"):
            if path in (day.get(field) or []):
                day[field] = [p for p in day[field] if p != path]
                changed = True
        if any(day.get(k) for k in ("story", "photos", "lodge_text", "lodge_photos")):
            days[key] = day
    if "days" in edits:
        if days:
            edits["days"] = days
        else:
            edits.pop("days")
    return edits, changed


def versions_using(photo):
    """The company's quote versions whose Preview & Edit choices use this photo."""
    path = photo.image.name
    versions = ItineraryVersion.objects.filter(
        client_request__client_requested__company=photo.company).exclude(content_edits={})
    return [v for v in versions if _without(v.content_edits, path)[1]]


class CompanyPhotoDeleteView(APIView):
    """DELETE itinerary/company-photos/<id>/ : any manager or staff member of the photo's company.

    If quotes use the photo the server answers 409 with how many; send `?confirm=1` to take it
    out of those quotes too (they fall back to their other chosen photos, or automatic) and delete it.
    """
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]

    def delete(self, request, pk):
        photo = CompanyPhoto.objects.filter(pk=pk, company__in=request.user.companies.all()).first()
        if photo is None:
            raise NotFound("Photo not found.")
        using = versions_using(photo)
        if using and request.query_params.get("confirm") != "1":
            n = len(using)
            return Response({"detail": f"This photo is used in {n} quote{'s' if n != 1 else ''}.", "quotes_using": n},
                            status=status.HTTP_409_CONFLICT)
        from Itinerary.pdf_cache import schedule_warm
        path = photo.image.name
        for version in using:
            version.content_edits = _without(version.content_edits, path)[0]
            version.save()  # updated_at changes, so its saved PDF is rebuilt
            schedule_warm(version.id)
        photo.image.delete(save=False)
        photo.delete()
        return Response({"deleted": path, "quotes_changed": len(using)})
