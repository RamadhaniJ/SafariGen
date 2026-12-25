"""
Preview & Edit: per-quote changes to the texts and photos the guest sees.

Without edits the guest page picks texts and photos automatically from the destination
and lodge library (and a random cover photo). Staff can change them for one quote in the
quote builder's step 3 "Preview & Edit". The changes are stored on the version in
`ItineraryVersion.content_edits`:

    {
      "cover": {"intro": "Dear …", "photo": "heroImgs/serengeti.jpg"},
      "days": {
        "3": {                                  # day_number
          "destination_id": "<uuid>",           # the edit only applies while the day keeps
          "accommodation_id": "<uuid>",         # this destination / lodge
          "story": "…", "photos": ["destination/a.jpg", …],
          "lodge_text": "…", "lodge_photos": ["AccommodationImgs/b.jpg", …]
        }
      },
      "terms": {                                # included / not included for this quote only
        "included_hidden": ["…"], "included_extra": ["Return flights …"],
        "excluded_hidden": ["International and domestic flights …"], "excluded_extra": []
      }
    }

Hidden lines are matched by their text, so a line worked out from the itinerary that later
changes (e.g. more nights) shows again. Applied in Itinerary/quote_terms.py.

Photos are stored as file names from the library (never outside links). The library includes
the photos the quote's company uploaded itself (`CompanyPhoto`, Itinerary/company_photos.py). An empty or missing
value means "automatic". Edits are copied to the next version when the quote is edited again.
"""
from django.core.files.storage import default_storage
from rest_framework import serializers

from Configuration.models import HeroSectionImages

MAX_TEXT = 6000
MAX_INTRO = 3000
MAX_PHOTOS = 8
MAX_LINE = 300
MAX_LINES = 30
TERMS_KEYS = ("included_hidden", "included_extra", "excluded_hidden", "excluded_extra")


def _url(request, name):
    url = default_storage.url(name)
    return request.build_absolute_uri(url) if request else url


def _photo(request, field, label=""):
    return {"path": field.name, "url": _url(request, field.name), "label": label}


def own_photo(request, photo):
    """A photo the company uploaded itself, marked so the picker can show "Your photos"."""
    return {**_photo(request, photo.image, photo.description or "Your photo"), "own": True, "id": photo.id}


def _company_of(version):
    return version.client_request.client_requested.company


def day_library(day, request=None, company=None):
    """Texts and photos staff can choose from for one day (the company's own photos first)."""
    from Itinerary.company_photos import company_photos_for
    from Itinerary.content_library import library_texts
    dest, lodge = day.destination, day.accommodation
    lib = {
        "story_options": [], "photo_options": [],
        "lodge_text_options": [], "lodge_photo_options": [],
    }
    if dest:
        lib["photo_options"] += [own_photo(request, p) for p in company_photos_for(company, "DESTINATION", destination=dest)]
        if dest.featured_img:
            lib["photo_options"].append(_photo(request, dest.featured_img, "Main photo"))
        lib["photo_options"] += [_photo(request, i.images) for i in dest.destination_images.all() if i.images]
        lib["story_options"] = [d.content for d in dest.destination_desc.all() if d.content]
        own = library_texts(company, destination=dest)
        if own:
            lib["story_options"] = [own] + [t for t in lib["story_options"] if t != own]
    if lodge:
        lib["lodge_photo_options"] += [own_photo(request, p) for p in company_photos_for(company, "LODGE", accommodation=lodge)]
        if lodge.featured_image:
            lib["lodge_photo_options"].append(_photo(request, lodge.featured_image, "Main photo"))
        lib["lodge_photo_options"] += [
            _photo(request, i.images, i.get_tag_display() if hasattr(i, "get_tag_display") else "")
            for i in lodge.accommodation_images.all() if i.images
        ]
        lib["lodge_text_options"] = [d.description for d in lodge.accommodation_desc.all() if d.description]
        own = library_texts(company, accommodation=lodge)
        if own:
            lib["lodge_text_options"] = [own] + [t for t in lib["lodge_text_options"] if t != own]
    return lib


def cover_library(version, request=None):
    """Cover photo choices: the company's own cover photos, the quote cover photos, then photos
    of the trip's destinations."""
    from Itinerary.company_photos import company_photos_for
    company = _company_of(version)
    photos = [own_photo(request, p) for p in company_photos_for(company, "COVER")]
    photos += [_photo(request, h.image, h.image_tag or "Cover photo") for h in HeroSectionImages.objects.all() if h.image]
    seen = {p["path"] for p in photos}
    for day in version.version_daybyday.select_related("destination").order_by("day_number"):
        for p in day_library(day, request, company)["photo_options"]:
            if p["path"] not in seen:
                seen.add(p["path"])
                photos.append({**p, "label": day.destination.name if day.destination else p["label"]})
    return photos


def day_edit(version, day):
    """This day's saved edit, if it still matches the day's destination and lodge."""
    edit = ((version.content_edits or {}).get("days") or {}).get(str(day.day_number))
    if not edit:
        return {}
    if str(edit.get("destination_id") or "") != str(day.destination_id or ""):
        return {}
    lodge_matches = str(edit.get("accommodation_id") or "") == str(day.accommodation_id or "")
    return {k: v for k, v in edit.items() if lodge_matches or not k.startswith("lodge_")}


def apply_day_edits(version, days, data, request=None):
    """Put the saved edits into the serialized days (the guest page and PDF data)."""
    by_number = {d.day_number: d for d in days}
    for item in data:
        day = by_number.get(item.get("day_number"))
        if day is None:
            continue
        edit = day_edit(version, day)
        if edit.get("story"):
            item["destination_description"] = edit["story"]
        if edit.get("photos") and item.get("destination_info") is not None:
            urls = [_url(request, p) for p in edit["photos"]]
            item["destination_info"] = {**item["destination_info"], "featured_image": urls[0]}
            item["destination_images"] = urls[1:]
        if edit.get("lodge_text"):
            item["accommodation_description"] = edit["lodge_text"]
        if edit.get("lodge_photos") and item.get("accommodation_info") is not None:
            urls = [_url(request, p) for p in edit["lodge_photos"]]
            item["accommodation_info"] = {**item["accommodation_info"], "featured_image": urls[0]}
            item["accommodation_images"] = urls[1:]
    return data


def terms_edit(version):
    """This quote's changes to the included / not included lists (all four keys, lists)."""
    saved = (version.content_edits or {}).get("terms") or {}
    return {k: [str(x) for x in (saved.get(k) or []) if str(x).strip()] for k in TERMS_KEYS}


def _clean_lines(value, label):
    if value in (None, ""):
        return []
    if isinstance(value, str):
        value = value.splitlines()
    if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
        raise serializers.ValidationError({label: "Send a list of lines."})
    lines = [v.strip(" -•\t") for v in value]
    lines = list(dict.fromkeys(v for v in lines if v))
    if len(lines) > MAX_LINES:
        raise serializers.ValidationError({label: f"Keep it to {MAX_LINES} lines."})
    if any(len(v) > MAX_LINE for v in lines):
        raise serializers.ValidationError({label: f"Keep each line under {MAX_LINE} characters."})
    return lines


def cover_photo_url(version, request=None):
    name = ((version.content_edits or {}).get("cover") or {}).get("photo")
    return _url(request, name) if name else None


def cover_intro(version):
    return ((version.content_edits or {}).get("cover") or {}).get("intro") or ""


# ---------------------------------------------------------------------------
# Saving
# ---------------------------------------------------------------------------

def _text(value, limit, label):
    value = (value or "").strip() if isinstance(value, str) else ""
    if len(value) > limit:
        raise serializers.ValidationError({label: f"Keep this under {limit} characters."})
    return value


def _photos(value, allowed, label):
    if value in (None, ""):
        return []
    if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
        raise serializers.ValidationError({label: "Send a list of photos."})
    if len(value) > MAX_PHOTOS:
        raise serializers.ValidationError({label: f"Choose at most {MAX_PHOTOS} photos."})
    bad = [v for v in value if v not in allowed]
    if bad:
        raise serializers.ValidationError({label: "Choose photos from the library for this place."})
    return list(dict.fromkeys(value))  # no duplicates, keep order


def clean_edits(version, payload):
    """Check what staff sent and return the dict to store. Raises ValidationError."""
    payload = payload or {}
    cover_in = payload.get("cover") or {}
    cover_paths = {p["path"] for p in cover_library(version)}
    cover = {
        "intro": _text(cover_in.get("intro"), MAX_INTRO, "cover.intro"),
        "photo": "",
    }
    photo = cover_in.get("photo") or ""
    if photo:
        if photo not in cover_paths:
            raise serializers.ValidationError({"cover.photo": "Choose a cover photo from the library."})
        cover["photo"] = photo

    days_out = {}
    company = _company_of(version)
    days = {d.day_number: d for d in version.version_daybyday.select_related("destination", "accommodation")}
    for key, edit in (payload.get("days") or {}).items():
        try:
            day = days[int(key)]
        except (ValueError, KeyError):
            raise serializers.ValidationError({"days": f"Day {key} isn't part of this quote."})
        edit = edit or {}
        lib = day_library(day, company=company)
        label = f"days.{key}"
        cleaned = {
            "destination_id": str(day.destination_id) if day.destination_id else "",
            "accommodation_id": str(day.accommodation_id) if day.accommodation_id else "",
            "story": _text(edit.get("story"), MAX_TEXT, f"{label}.story"),
            "photos": _photos(edit.get("photos"), {p["path"] for p in lib["photo_options"]}, f"{label}.photos"),
            "lodge_text": _text(edit.get("lodge_text"), MAX_TEXT, f"{label}.lodge_text"),
            "lodge_photos": _photos(edit.get("lodge_photos"), {p["path"] for p in lib["lodge_photo_options"]}, f"{label}.lodge_photos"),
        }
        if any(cleaned[k] for k in ("story", "photos", "lodge_text", "lodge_photos")):
            days_out[str(day.day_number)] = cleaned

    terms_in = payload.get("terms") or {}
    terms = {k: _clean_lines(terms_in.get(k), f"terms.{k}") for k in TERMS_KEYS}

    out = {}
    # T&C documents ticked for this quote (Itinerary/terms_documents.py); not sent = keep the current ticks
    from Itinerary.terms_documents import clean_picked, picked_ids
    docs = clean_picked(version, payload["terms_docs"]) if "terms_docs" in payload else picked_ids(version)
    if docs:
        out["terms_docs"] = docs
    if any(terms.values()):
        out["terms"] = terms
    if cover["intro"] or cover["photo"]:
        out["cover"] = cover
    if days_out:
        out["days"] = days_out
    return out
