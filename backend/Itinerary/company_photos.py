"""
Preview & Edit: staff upload their own photos for a quote (cover, a day's destination, a lodge).

POST itinerary/content/<version_id>/photos/  (multipart: image, kind = cover|day|lodge,
day_number for day/lodge, description). The photo is saved as a `CompanyPhoto` of the quote's
company, so it is offered again in that company's other quotes (same destination / lodge, or any
cover) and never to other companies. Pictures are turned upright, shrunk to at most 2400 px and
saved as JPEG, so guest pages and PDFs stay light. Picking it is still done in the editor.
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
