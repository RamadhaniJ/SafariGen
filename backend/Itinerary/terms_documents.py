"""
Terms & conditions documents (model `TermsDocument`): each company keeps its T&Cs as a PDF, a text or a
link to its website (manager menu → Terms & conditions, frontend `ManagerPages/TermsDocuments/`).

- "Always add to quotes" documents go on every quote of the company.
- Others can be ticked for one quote in Preview & Edit (`content_edits["terms_docs"]`, a list of ids);
  a document added there is saved to the list too.
- Guests see them in Price details → Payment terms (guest web page) and on the PDF's "Terms & conditions"
  page: text printed in full, PDFs and links as clickable links. Sent as `quote_terms["documents"]`.
- Today's "Cancellation terms" (Quote terms) stay as they are.

APIs (company = one the user owns or works for; managers and staff):
- GET  itinerary/terms-documents/<company>/?q=&category=      list
- POST itinerary/terms-documents/<company>/                   add (multipart: title, category, kind, file | text | url, always_add)
- PATCH/DELETE itinerary/terms-documents/<company>/<id>/      change (title, category, text, url, always_add, file) / delete
"""
import uuid

from django.core.files.base import ContentFile
from django.db.models import Q
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Accommodation.favourites import companies_of
from Itinerary.models import TermsDocument
from Users.authentication import CustomJwtCookiesAuth
from Users.view_auth import IsStaffOrManager

MAX_PDF = 10 * 1024 * 1024
MAX_TEXT = 30000
CATEGORIES = dict(TermsDocument.CATEGORY_CHOICES)


def _truthy(value):
    return str(value).lower() in ("1", "true", "yes", "on")


def doc_link(doc, request=None):
    if doc.kind == "PDF" and doc.file:
        return request.build_absolute_uri(doc.file.url) if request else doc.file.url
    if doc.kind == "URL":
        return doc.url
    return None


def doc_json(doc, request=None, picked=None):
    data = {
        "id": doc.id, "title": doc.title, "category": doc.category, "category_label": doc.get_category_display(),
        "kind": doc.kind, "text": doc.text if doc.kind == "TEXT" else "", "url": doc.url if doc.kind == "URL" else "",
        "link": doc_link(doc, request), "file_name": doc.file.name.rsplit("/", 1)[-1] if doc.file else "",
        "always_add": doc.always_add, "created_at": doc.created_at.isoformat(),
        "created_by": doc.created_by.full_name if doc.created_by else None,
    }
    if picked is not None:
        data["picked"] = picked
    return data


def picked_ids(version):
    return [int(i) for i in ((version.content_edits or {}).get("terms_docs") or []) if str(i).isdigit()]


def documents_for(version, request=None):
    """The documents a guest sees on this quote: always-add ones, then the ones picked for it."""
    company = version.client_request.client_requested.company
    if company is None:
        return []
    picked = picked_ids(version)
    docs = TermsDocument.objects.filter(company=company).filter(Q(always_add=True) | Q(id__in=picked)).order_by("created_at")
    return [{"title": d.title, "category": d.get_category_display(), "kind": d.kind,
             "text": d.text if d.kind == "TEXT" else "", "link": doc_link(d, request)} for d in docs]


def clean_picked(version, value):
    """Ids of the company's documents staff ticked for this quote (others are dropped)."""
    from rest_framework import serializers
    if value in (None, ""):
        return []
    if not isinstance(value, list):
        raise serializers.ValidationError({"terms_docs": "Send a list of document ids."})
    company = version.client_request.client_requested.company
    ids = {int(v) for v in value if str(v).isdigit()}
    allowed = set(TermsDocument.objects.filter(company=company, id__in=ids, always_add=False).values_list("id", flat=True))
    return sorted(allowed)


def check_pdf(upload):
    if upload.size > MAX_PDF:
        return "Use a PDF under 10 MB."
    head = upload.read(5)
    upload.seek(0)
    if head != b"%PDF-":
        return "That file isn't a PDF."
    return None


def _details(request, doc=None):
    """(fields, file bytes, errors) from the request."""
    data, errors, fields, pdf = request.data, [], {}, None
    creating = doc is None
    kind = (data.get("kind") or "").upper() if creating else doc.kind
    if creating:
        if kind not in ("PDF", "TEXT", "URL"):
            errors.append("Choose PDF, text or a link.")
        fields["kind"] = kind
    if creating or "title" in data:
        title = " ".join(str(data.get("title") or "").split())[:200]
        if len(title) < 2:
            errors.append("Give the document a name, e.g. \"Booking conditions 2027\".")
        fields["title"] = title
    if creating or "category" in data:
        cat = data.get("category") or "BOOKING"
        if cat not in CATEGORIES:
            errors.append("Pick a category from the list.")
        fields["category"] = cat
    if "always_add" in data or creating:
        fields["always_add"] = _truthy(data.get("always_add"))
    if kind == "TEXT" and (creating or "text" in data):
        text = str(data.get("text") or "").strip()
        if not text:
            errors.append("Paste or write the text.")
        elif len(text) > MAX_TEXT:
            errors.append(f"Keep the text under {MAX_TEXT:,} characters, or upload it as a PDF.")
        fields["text"] = text
    if kind == "URL" and (creating or "url" in data):
        url = str(data.get("url") or "").strip()
        if url and "://" not in url:
            url = "https://" + url
        if not url.startswith(("https://", "http://")) or "." not in url or " " in url:
            errors.append("Paste the full web address, e.g. https://yourcompany.com/terms")
        fields["url"] = url[:500]
    if kind == "PDF":
        upload = request.FILES.get("file")
        if upload:
            err = check_pdf(upload)
            if err:
                errors.append(err)
            else:
                pdf = upload.read()
        elif creating:
            errors.append("Choose the PDF file.")
    return fields, pdf, errors


class _Base(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def company(self, request, company_id):
        return companies_of(request.user).filter(id=company_id).first()

    def refuse(self):
        return Response({"detail": "You can only manage your own company's terms."}, status=status.HTTP_403_FORBIDDEN)


def save_new(request, company):
    """Create a document from the request; returns (doc, errors)."""
    fields, pdf, errors = _details(request)
    if errors:
        return None, errors
    doc = TermsDocument(company=company, created_by=request.user, **fields)
    if pdf is not None:
        doc.file.save(f"{uuid.uuid4().hex}.pdf", ContentFile(pdf), save=False)
    doc.save()
    return doc, []


class TermsDocumentsView(_Base):
    def get(self, request, company_id):
        company = self.company(request, company_id)
        if company is None:
            return self.refuse()
        docs = TermsDocument.objects.filter(company=company).select_related("created_by")
        q = (request.query_params.get("q") or "").strip()
        if q:
            docs = docs.filter(Q(title__icontains=q) | Q(text__icontains=q))
        cat = request.query_params.get("category")
        if cat:
            docs = docs.filter(category=cat)
        return Response({"documents": [doc_json(d, request) for d in docs],
                         "categories": [{"value": k, "label": v} for k, v in TermsDocument.CATEGORY_CHOICES]})

    def post(self, request, company_id):
        company = self.company(request, company_id)
        if company is None:
            return self.refuse()
        doc, errors = save_new(request, company)
        if errors:
            return Response({"errors": errors}, status=status.HTTP_400_BAD_REQUEST)
        return Response(doc_json(doc, request), status=status.HTTP_201_CREATED)


class TermsDocumentView(_Base):
    def _doc(self, request, company_id, pk):
        company = self.company(request, company_id)
        if company is None:
            return None, self.refuse()
        doc = TermsDocument.objects.filter(company=company, pk=pk).first()
        if doc is None:
            return None, Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return doc, None

    def patch(self, request, company_id, pk):
        doc, error = self._doc(request, company_id, pk)
        if error:
            return error
        fields, pdf, errors = _details(request, doc)
        if errors:
            return Response({"errors": errors}, status=status.HTTP_400_BAD_REQUEST)
        for k, v in fields.items():
            setattr(doc, k, v)
        if pdf is not None:
            old = doc.file.name
            doc.file.save(f"{uuid.uuid4().hex}.pdf", ContentFile(pdf), save=False)
            if old:
                doc.file.storage.delete(old)
        doc.save()
        return Response(doc_json(doc, request))

    def delete(self, request, company_id, pk):
        doc, error = self._doc(request, company_id, pk)
        if error:
            return error
        if doc.file:
            doc.file.storage.delete(doc.file.name)
        doc.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class QuoteTermsDocumentView(APIView):
    """Preview & Edit: add a new document from a quote (saved to the company's list and ticked for this quote)."""
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, version_id):
        from Itinerary.models import ItineraryVersion
        version = ItineraryVersion.objects.select_related("client_request__client_requested").filter(id=version_id).first()
        company = version and version.client_request.client_requested.company
        if version is None or company is None or not companies_of(request.user).filter(id=company.id).exists():
            return Response({"detail": "Quote not found."}, status=status.HTTP_404_NOT_FOUND)
        doc, errors = save_new(request, company)
        if errors:
            return Response({"errors": errors}, status=status.HTTP_400_BAD_REQUEST)
        if not doc.always_add:
            edits = dict(version.content_edits or {})
            edits["terms_docs"] = sorted(set(picked_ids(version)) | {doc.id})
            version.content_edits = edits
            version.save()
        return Response(doc_json(doc, request, picked=True), status=status.HTTP_201_CREATED)
