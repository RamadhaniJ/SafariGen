"""
"Confirm booking" on the guest page.

The guest (not signed in) clicks Confirm booking. We then:
1. mark the quote version "Accepted by Guest" (its price is frozen from then on),
2. email the company (company email, else the company owner's) with a copy to the staff
   member who made the quote; replying goes to the guest,
3. email the guest a short "we've received your booking" note (from the company's name).

A second click on an accepted quote sends nothing again. If the company email can't be
sent, nothing is saved, so a booking never goes unnoticed.
"""
import logging
from email.utils import formataddr, parseaddr

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import transaction
from django.utils.html import escape

from Users.send_opt_service import brand_logo_url
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from ActivityLog.models import ActivitiesLogs
from Itinerary.models import ItineraryVersion

logger = logging.getLogger(__name__)

CLOSED_STATUSES = ("REJECTED", "ARCHIVED")


def _money(value):
    try:
        return f"USD {float(value):,.2f}"
    except (TypeError, ValueError):
        return ""


def _travellers(request_info):
    counts = {}
    for t in request_info.travellers.all():
        counts[t.age_category] = counts.get(t.age_category, 0) + (t.number or 0)
    words = {"ADULT": "adult", "CHILD": "child", "INFANT": "infant"}
    parts = []
    for key in ("ADULT", "CHILD", "INFANT"):
        n = counts.get(key)
        if n:
            word = words[key] + ("ren" if key == "CHILD" and n > 1 else "s" if n > 1 else "")
            parts.append(f"{n} {word}")
    return ", ".join(parts)


def booking_summary(version):
    """The facts both emails show, as (label, value) rows."""
    req = version.client_request
    client = req.client_requested
    snap = getattr(version, "version_pricing_snapshot", None)
    rows = [
        ("Tour", version.snapshot_tour_title or req.tour_title),
        ("Tour code", req.tour_code or ""),
        ("Start date", req.tour_start_date.strftime("%-d %B %Y") if req.tour_start_date else ""),
        ("Length", f"{req.tour_length} days" if req.tour_length else ""),
        ("Travellers", _travellers(req)),
        ("Total", _money(snap.grand_total) if snap else ""),
        ("Quote version", str(version.version_number)),
    ]
    guest = [
        ("Guest", " ".join(filter(None, [client.first_name, client.last_name]))),
        ("Email", client.email or ""),
        ("Phone", client.phone or ""),
        ("Country", client.country or ""),
    ]
    return [r for r in rows if r[1]], [r for r in guest if r[1]]


def guest_page_url(version):
    base = getattr(settings, "FRONTEND_URL", "").rstrip("/")
    return f"{base}/preview/safari/itinerary/{version.client_request_id}/{version.id}"


def _html(heading, intro, sections, link_label, link, safarigen=False):
    """safarigen=True: SafariGen header (email to the company). The guest's copy
    stays plain, since it goes out in the company's name."""
    blocks = []
    for title, rows in sections:
        if not rows:
            continue
        trs = "".join(
            f'<tr><td style="padding:4px 12px 4px 0;color:#5E6352">{escape(k)}</td>'
            f'<td style="padding:4px 0;font-weight:600">{escape(v)}</td></tr>'
            for k, v in rows
        )
        blocks.append(f'<h3 style="margin:20px 0 6px;font-size:14px">{escape(title)}</h3><table>{trs}</table>')
    header = ""
    if safarigen:
        logo = brand_logo_url()
        img = (f'<img src="{escape(logo)}" width="30" height="30" alt="" '
               'style="vertical-align:middle;border:0;margin-right:8px">') if logo else ""
        header = (
            '<div style="background:#25291E;padding:16px 20px;border-radius:10px 10px 0 0;'
            'border-bottom:3px solid #C9D49A;margin-bottom:20px">'
            f'{img}<span style="vertical-align:middle;font-size:20px;font-weight:800;color:#FFFFFF">'
            'Safari<span style="color:#C9D49A">Gen</span></span></div>'
        )
    return (
        '<div style="font-family:Arial,sans-serif;font-size:14px;color:#25291E;max-width:560px">'
        + header
        + f'<h2 style="margin:0 0 12px">{escape(heading)}</h2><p>{escape(intro)}</p>'
        + "".join(blocks)
        + f'<p style="margin-top:24px"><a href="{escape(link)}" style="color:#50583A;font-weight:600">'
        f'{escape(link_label)}</a></p></div>'
    )


def _text(heading, intro, sections, link_label, link):
    lines = [heading, "", intro]
    for title, rows in sections:
        if rows:
            lines += ["", title] + [f"  {k}: {v}" for k, v in rows]
    lines += ["", f"{link_label}: {link}"]
    return "\n".join(lines)


def _sender(company_name):
    """From address: the site's sending address, shown with the company's name."""
    _, address = parseaddr(settings.DEFAULT_FROM_EMAIL)
    return formataddr((company_name, address)) if address else settings.DEFAULT_FROM_EMAIL


def company_recipients(version):
    """(to, cc): the company email (else the owner's), copy to the quote's staff member."""
    company = version.client_request.client_requested.company
    to = (company.email or (company.owner.email if company.owner_id else "") or "").strip() if company else ""
    creator = version.created_by or version.client_request.client_requested.created_by
    cc = [creator.email] if creator and creator.email and creator.email.lower() != to.lower() else []
    return to, cc


def send_company_email(version):
    req = version.client_request
    client = req.client_requested
    company = client.company
    to, cc = company_recipients(version)
    if not to:
        raise ValueError("The company has no email address and no owner email.")
    trip, guest = booking_summary(version)
    name = " ".join(filter(None, [client.first_name, client.last_name])) or "A guest"
    heading = "Booking confirmed"
    intro = f"{name} confirmed the booking for \"{version.snapshot_tour_title or req.tour_title}\". Reply to this email to contact the guest."
    sections = [("Guest", guest), ("Trip", trip)]
    link = guest_page_url(version)
    msg = EmailMultiAlternatives(
        subject=f"Booking confirmed: {version.snapshot_tour_title or req.tour_title} ({name})",
        body=_text(heading, intro, sections, "Open the itinerary", link),
        from_email=_sender(f"SafariGen · {company.name}" if company else "SafariGen"),
        to=[to], cc=cc,
        reply_to=[client.email] if client.email else None,
    )
    msg.attach_alternative(_html(heading, intro, sections, "Open the itinerary", link, safarigen=True), "text/html")
    msg.send(fail_silently=False)
    return [to, *cc]


def send_guest_email(version):
    req = version.client_request
    client = req.client_requested
    company = client.company
    if not client.email:
        return None
    to_company, _ = company_recipients(version)
    trip, _ = booking_summary(version)
    company_name = company.name if company else "our team"
    heading = f"Thank you, {client.first_name or 'and welcome'}!"
    intro = f"{company_name} has received your booking confirmation and will contact you shortly with the next steps."
    link = guest_page_url(version)
    msg = EmailMultiAlternatives(
        subject=f"Your booking is confirmed: {version.snapshot_tour_title or req.tour_title}",
        body=_text(heading, intro, [("Your trip", trip)], "View your itinerary", link),
        from_email=_sender(company_name),
        to=[client.email],
        reply_to=[to_company] if to_company else None,
    )
    msg.attach_alternative(_html(heading, intro, [("Your trip", trip)], "View your itinerary", link), "text/html")
    msg.send(fail_silently=False)
    return client.email


class ConfirmBookingView(APIView):
    """POST by the guest page. No sign-in: whoever has the quote link can confirm it."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, client_id, version_id):
        version = (
            ItineraryVersion.objects.select_related(
                "client_request__client_requested__company__owner",
                "client_request__client_requested__created_by",
                "created_by", "version_pricing_snapshot",
            )
            .filter(id=version_id, client_request_id=client_id)
            .first()
        )
        if version is None:
            return Response({"detail": "Quote not found."}, status=status.HTTP_404_NOT_FOUND)

        company_name = getattr(version.client_request.client_requested.company, "name", "") or ""
        if version.status == "ACCEPTED":
            return Response({"status": "already_confirmed", "company_name": company_name})
        if not version.is_current or version.status in CLOSED_STATUSES:
            return Response(
                {"detail": "This quote can no longer be booked. Please contact us for an updated quote."},
                status=status.HTTP_409_CONFLICT,
            )

        try:
            with transaction.atomic():
                locked = ItineraryVersion.objects.select_for_update().get(pk=version.pk)
                if locked.status == "ACCEPTED":  # a second click got here first
                    return Response({"status": "already_confirmed", "company_name": company_name})
                old_status = locked.status
                locked.status = "ACCEPTED"
                locked.save(update_fields=["status", "updated_at"])
                # Company first: if it can't be told, the booking isn't saved.
                notified = send_company_email(version)
                ActivitiesLogs.objects.create(
                    client=version.client_request.client_requested,
                    client_request=version.client_request,
                    actor=None,
                    itinerary_version=version,
                    action="STATUS_CHANGED",
                    module="ITINERARY",
                    changes={"status": [old_status, "ACCEPTED"], "notified": notified},
                    description=f"Guest confirmed the booking (version {version.version_number}).",
                )
        except Exception:
            logger.exception("Confirm booking failed for version %s", version_id)
            return Response(
                {"detail": "We couldn't send your booking confirmation. Please try again in a moment or contact us directly."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        guest_email = None
        try:
            guest_email = send_guest_email(version)
        except Exception:  # the booking is saved and the company knows; the guest copy is a bonus
            logger.exception("Guest booking copy failed for version %s", version_id)

        # The guest's address isn't sent back: anyone with the quote link can call this.
        return Response({"status": "confirmed", "company_name": company_name, "guest_copy_sent": bool(guest_email)})
