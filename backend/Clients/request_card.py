"""
"Request a safari" card for a company's own website.

The card is a page on SafariGen (/request/<company_id>, frontend `RequestCard/RequestCardPage.jsx`) that the
company shows on its website in a frame. A guest fills it in, and:
  - a WebsiteRequest is saved (always, exactly as sent);
  - the guest is added as a client of that company (source "Website") with a tour request, unless the email
    already belongs to a client of another company (then staff add it by hand);
  - the company gets an email, the guest gets a short "we received it" email in the company's name.

Public, no sign-in:
  GET  /api/clients/request-card/<company_id>/   company name, logo, colours (404 when the card is off)
  POST /api/clients/request-card/<company_id>/   send a request
Staff and managers:
  GET   /api/clients/website-requests/?status=NEW
  PATCH /api/clients/website-requests/<id>/      {"status": "IN_PROGRESS" | "DONE" | "SPAM" | "NEW"}
"""
import hashlib
import logging
from datetime import timedelta

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Clients.models import ClientInformation, ClientRequestInformation, Traveller, WebsiteRequest
from Itinerary.booking import _html, _sender, _text
from Users.authentication import CustomJwtCookiesAuth
from Users.models import Company
from Users.view_auth import IsStaffOrManager

log = logging.getLogger(__name__)

SALUTATIONS = ("Mr", "Ms", "Mrs", "Dr", "Prof")
INTERESTS = (
    "Wildlife safari", "Great Migration", "Mountain climbing", "Beach holiday",
    "Culture & people", "Honeymoon", "Family trip", "Photography",
)
BUDGETS = ("Under $3,000", "$3,000 – $5,000", "$5,000 – $8,000", "Over $8,000")

# Sending limits (counted in the database, so they hold across server workers)
PER_SENDER_PER_HOUR = 5
PER_EMAIL_PER_DAY = 3
PER_COMPANY_PER_DAY = 200


def _sender_hash(request):
    ip = request.META.get("HTTP_X_REAL_IP") or request.META.get("REMOTE_ADDR") or ""
    return hashlib.sha256(f"{settings.SECRET_KEY}:{ip}".encode()).hexdigest()[:32]


def _card_company(company_id):
    return get_object_or_404(Company, id=company_id, request_card_enabled=True)


class RequestCardSerializer(serializers.Serializer):
    salutation = serializers.ChoiceField(choices=SALUTATIONS)
    first_name = serializers.CharField(max_length=100)
    last_name = serializers.CharField(max_length=100)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    country = serializers.CharField(max_length=60)
    start_date = serializers.DateField()
    flexible_dates = serializers.BooleanField(required=False, default=False)
    days = serializers.IntegerField(min_value=1, max_value=60)
    adults = serializers.IntegerField(min_value=1, max_value=30)
    children = serializers.IntegerField(min_value=0, max_value=20, required=False, default=0)
    interests = serializers.ListField(child=serializers.ChoiceField(choices=INTERESTS), required=False, default=list)
    budget = serializers.ChoiceField(choices=BUDGETS, required=False, allow_blank=True, default="")
    message = serializers.CharField(max_length=3000, required=False, allow_blank=True, default="")
    page_url = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    # Honeypot: hidden from people, bots fill it in.
    website = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_start_date(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError("Please pick a date in the future.")
        return value


def _summary_rows(wr):
    trip = [
        ("Start", wr.start_date.strftime("%d %b %Y") + (" (flexible)" if wr.flexible_dates else "")),
        ("Length", f"{wr.days} days"),
        ("Travellers", f"{wr.adults} adult{'s' if wr.adults != 1 else ''}"
                       + (f", {wr.children} child{'ren' if wr.children != 1 else ''}" if wr.children else "")),
    ]
    if wr.interests:
        trip.append(("Interests", wr.interests))
    if wr.budget:
        trip.append(("Budget per person", wr.budget))
    if wr.message:
        trip.append(("Message", wr.message))
    guest = [
        ("Name", " ".join(filter(None, [wr.salutation, wr.first_name, wr.last_name]))),
        ("Email", wr.email),
        ("Phone", wr.phone or "–"),
        ("Country", wr.country or "–"),
    ]
    return guest, trip


def _company_to(company):
    return (company.email or (company.owner.email if company.owner_id else "") or "").strip()


def send_request_emails(wr):
    """Tell the company, and confirm to the guest. Failures are logged, the request stays saved."""
    company = wr.company
    guest, trip = _summary_rows(wr)
    link = getattr(settings, "FRONTEND_URL", "").rstrip("/") + "/"
    to = _company_to(company)
    if to:
        heading = "New trip request from your website"
        intro = (f"{wr.first_name} {wr.last_name} sent a request through the card on your website. "
                 "Reply to this email to answer the guest, or open SafariGen to build the quote.")
        if wr.note:
            intro += f" Note: {wr.note}"
        sections = [("Guest", guest), ("Trip", trip)]
        try:
            msg = EmailMultiAlternatives(
                subject=f"New website request: {wr.first_name} {wr.last_name}, {wr.days} days from {wr.start_date:%d %b %Y}",
                body=_text(heading, intro, sections, "Open SafariGen", link),
                from_email=_sender(f"SafariGen · {company.name}"),
                to=[to], reply_to=[wr.email],
            )
            msg.attach_alternative(_html(heading, intro, sections, "Open SafariGen", link, safarigen=True), "text/html")
            msg.send(fail_silently=False)
        except Exception:  # noqa: BLE001 - the request is saved either way
            log.exception("Website request %s: company email failed", wr.id)

    try:
        heading = f"Thank you, {wr.first_name}!"
        intro = f"{company.name} has received your trip request and will reply soon with a proposal."
        msg = EmailMultiAlternatives(
            subject=f"We received your safari request – {company.name}",
            body=_text(heading, intro, [("Your request", trip)], "Visit our website", company.website or link),
            from_email=_sender(company.name),
            to=[wr.email], reply_to=[to] if to else None,
        )
        msg.attach_alternative(
            _html(heading, intro, [("Your request", trip)], "Visit our website", company.website or link), "text/html")
        msg.send(fail_silently=False)
    except Exception:  # noqa: BLE001
        log.exception("Website request %s: guest email failed", wr.id)


def _add_to_safarigen(wr):
    """Create (or reuse) the client and a tour request. Returns a note when it can't."""
    client = ClientInformation.objects.filter(email__iexact=wr.email).first()
    if client and client.company_id != wr.company_id:
        return "This guest's email can't be added automatically. Add the client by hand."
    if client is None:
        client = ClientInformation.objects.create(
            company=wr.company, email=wr.email, salutation=wr.salutation,
            first_name=wr.first_name, last_name=wr.last_name,
            country=wr.country, phone=wr.phone[:20], source="Website",
        )
    details = [f"From the website request card on {timezone.localdate():%d %b %Y}."]
    if wr.flexible_dates:
        details.append("Dates are flexible.")
    if wr.interests:
        details.append(f"Interests: {wr.interests}.")
    if wr.budget:
        details.append(f"Budget per person: {wr.budget}.")
    if wr.message:
        details.append(f"Message: {wr.message}")
    req = ClientRequestInformation.objects.create(
        client_requested=client,
        tour_title=f"{wr.days}-day trip request",
        tour_type="Website request",
        tour_length=wr.days,
        country_visited="",
        tour_start_date=wr.start_date,
        request_info="\n".join(details),
    )
    Traveller.objects.create(request=req, age_category="ADULT", number=wr.adults)
    if wr.children:
        Traveller.objects.create(request=req, age_category="CHILD", number=wr.children)
    wr.client, wr.client_request = client, req
    return ""


class RequestCardView(APIView):
    authentication_classes = []  # public: no cookies, no CSRF
    permission_classes = [AllowAny]

    def get(self, request, company_id):
        company = _card_company(company_id)
        logo = request.build_absolute_uri(company.logo.url) if company.logo else ""
        return Response({
            "id": str(company.id),
            "name": company.name,
            "logo": logo,
            "website": company.website or "",
            "brand_primary": company.brand_primary_color or "",
            "brand_secondary": company.brand_secondary_color or "",
            "interests": INTERESTS,
            "budgets": BUDGETS,
            "salutations": SALUTATIONS,
        })

    def post(self, request, company_id):
        company = _card_company(company_id)
        ser = RequestCardSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data

        if data["website"]:
            # A bot filled the hidden field: pretend it worked, save nothing.
            return Response({"ok": True}, status=status.HTTP_201_CREATED)

        now = timezone.now()
        sender = _sender_hash(request)
        recent = WebsiteRequest.objects.filter(created_at__gte=now - timedelta(days=1))
        if (
            recent.filter(sender_hash=sender, created_at__gte=now - timedelta(hours=1)).count() >= PER_SENDER_PER_HOUR
            or recent.filter(company=company, email__iexact=data["email"]).count() >= PER_EMAIL_PER_DAY
            or recent.filter(company=company).count() >= PER_COMPANY_PER_DAY
        ):
            return Response(
                {"detail": "Too many requests were sent. Please try again later or email us directly."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        page_url = data["page_url"] if data["page_url"].startswith(("http://", "https://")) else ""
        with transaction.atomic():
            wr = WebsiteRequest(
                company=company,
                salutation=data["salutation"],
                first_name=data["first_name"].strip(),
                last_name=data["last_name"].strip(),
                email=data["email"].strip().lower(),
                phone=(data.get("phone") or "").strip(),
                country=data["country"].strip(),
                start_date=data["start_date"],
                flexible_dates=data["flexible_dates"],
                days=data["days"],
                adults=data["adults"],
                children=data["children"],
                interests=", ".join(data["interests"]),
                budget=data["budget"],
                message=data["message"].strip(),
                page_url=page_url[:500],
                sender_hash=sender,
            )
            wr.note = _add_to_safarigen(wr)
            wr.save()

        send_request_emails(wr)
        return Response({"ok": True}, status=status.HTTP_201_CREATED)


class WebsiteRequestSerializer(serializers.ModelSerializer):
    company_name = serializers.CharField(source="company.name", read_only=True)
    client_id = serializers.UUIDField(source="client.id", read_only=True, default=None)
    client_request_id = serializers.UUIDField(source="client_request.id", read_only=True, default=None)

    class Meta:
        model = WebsiteRequest
        fields = (
            "id", "company_name", "status", "salutation", "first_name", "last_name", "email", "phone", "country",
            "start_date", "flexible_dates", "days", "adults", "children", "interests", "budget", "message",
            "client_id", "client_request_id", "note", "page_url", "created_at",
        )
        read_only_fields = tuple(f for f in fields if f != "status")


class WebsiteRequestListView(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]

    def get(self, request):
        qs = WebsiteRequest.objects.filter(company__in=request.user.companies.all()).select_related(
            "company", "client", "client_request")
        wanted = request.query_params.get("status")
        if wanted:
            qs = qs.filter(status=wanted)
        counts = {s: 0 for s, _ in WebsiteRequest.STATUS_CHOICES}
        for row in WebsiteRequest.objects.filter(company__in=request.user.companies.all()).values_list("status", flat=True):
            counts[row] += 1
        return Response({"counts": counts, "results": WebsiteRequestSerializer(qs[:200], many=True).data})


class WebsiteRequestUpdateView(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]

    def patch(self, request, pk):
        wr = get_object_or_404(WebsiteRequest, pk=pk, company__in=request.user.companies.all())
        new = request.data.get("status")
        if new not in dict(WebsiteRequest.STATUS_CHOICES):
            return Response({"status": ["Unknown status."]}, status=status.HTTP_400_BAD_REQUEST)
        wr.status = new
        wr.save(update_fields=["status", "updated_at"])
        return Response(WebsiteRequestSerializer(wr).data)
