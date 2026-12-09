"""Numbers for the manager and staff dashboards.

GET /api/itinerary/dashboard-stats/ -> figures for the companies the signed-in user belongs to
(the same quotes they see in the quote list), plus a "me" block with the user's own quotes.
Only current versions count (one per tour request). Amounts are the saved grand totals.
"""
from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Count, F, Q, Sum
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Clients.models import ClientInformation, WebsiteRequest
from Itinerary.models import ItineraryVersion, MainDayByDayItinerary
from Users.authentication import CustomJwtCookiesAuth
from Users.models import CustomUserModel
from Users.view_auth import IsStaffOrManager

OPEN = ("DRAFT", "SENT", "CHANGES_REQUESTED")
REACHED_GUEST = ("SENT", "CHANGES_REQUESTED", "ACCEPTED", "REJECTED")
STATUSES = ("DRAFT", "SENT", "CHANGES_REQUESTED", "ACCEPTED", "REJECTED", "ARCHIVED")


def _money(value):
    return float(round(value or Decimal("0"), 2))


def _total(qs):
    return qs.aggregate(t=Sum("version_pricing_snapshot__grand_total"))["t"]


def _month_start(d, back=0):
    """First day of the month `back` months before d's month."""
    index = d.year * 12 + (d.month - 1) - back
    return date(index // 12, index % 12 + 1, 1)


def _row(v):
    req = v.client_request
    client = req.client_requested
    snap = getattr(v, "version_pricing_snapshot", None)
    return {
        "client_request_id": str(req.id),
        "version_id": str(v.id),
        "title": v.snapshot_tour_title or req.tour_title,
        "code": req.tour_code,
        "client": " ".join(filter(None, [client.first_name, client.last_name])),
        "company": client.company.name if client.company_id else "",
        "start": req.tour_start_date.isoformat() if req.tour_start_date else None,
        "days": v.snapshot_tour_length or req.tour_length,
        "status": v.status,
        "total": _money(snap.grand_total) if snap else None,
        "created": req.created_at.isoformat(),
        "by": (v.created_by.full_name or v.created_by.email) if v.created_by_id else "",
    }


def _summary(versions, now):
    """Headline figures for a set of current versions."""
    this_month = _month_start(now.date())
    last_month = _month_start(now.date(), 1)
    year_ago = now - timedelta(days=365)
    booked = versions.filter(status="ACCEPTED", updated_at__gte=year_ago)
    open_ = versions.filter(status__in=OPEN)
    reached = versions.filter(status__in=REACHED_GUEST).count()
    accepted = versions.filter(status="ACCEPTED").count()
    priced = versions.filter(version_pricing_snapshot__isnull=False, client_request__created_at__gte=year_ago)
    priced_count = priced.count()
    return {
        "quotes_this_month": versions.filter(client_request__created_at__date__gte=this_month).count(),
        "quotes_last_month": versions.filter(
            client_request__created_at__date__gte=last_month, client_request__created_at__date__lt=this_month
        ).count(),
        "quotes_total": versions.count(),
        "open_count": open_.count(),
        "open_value": _money(_total(open_)),
        "booked_count": booked.count(),
        "booked_value": _money(_total(booked)),
        "win_rate": round(accepted * 100 / reached) if reached else None,
        "avg_quote_value": _money(_total(priced) / priced_count) if priced_count else 0,
    }


class DashboardStatsView(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]

    def get(self, request):
        user = request.user
        now = timezone.now()
        today = now.date()
        company_ids = list(user.companies.values_list("id", flat=True))

        versions = (
            ItineraryVersion.objects.filter(
                is_current=True, client_request__client_requested__company_id__in=company_ids
            )
            .select_related(
                "client_request__client_requested__company", "version_pricing_snapshot", "created_by"
            )
        )
        mine = versions.filter(created_by=user)

        # Quotes and bookings per month, last 6 months (by the month the request was made)
        monthly = []
        for back in range(5, -1, -1):
            start = _month_start(today, back)
            end = _month_start(today, back - 1) if back else _month_start(today, -1)
            in_month = versions.filter(
                client_request__created_at__date__gte=start, client_request__created_at__date__lt=end
            )
            booked = in_month.filter(status="ACCEPTED")
            monthly.append({
                "month": start.strftime("%Y-%m"),
                "label": start.strftime("%b"),
                "quotes": in_month.count(),
                "booked": booked.count(),
                "value": _money(_total(in_month)),
                "booked_value": _money(_total(booked)),
            })

        by_status = dict(versions.values_list("status").annotate(n=Count("id")).values_list("status", "n"))
        status = [{"status": s, "count": by_status.get(s, 0)} for s in STATUSES]

        upcoming = (
            versions.exclude(status__in=("REJECTED", "ARCHIVED"))
            .filter(client_request__tour_start_date__gte=today,
                    client_request__tour_start_date__lte=today + timedelta(days=90))
            .order_by("client_request__tour_start_date")[:6]
        )
        recent = versions.order_by("-client_request__created_at")[:6]

        top_destinations = list(
            MainDayByDayItinerary.objects.filter(
                version__in=versions.filter(client_request__created_at__gte=now - timedelta(days=365)),
                destination__isnull=False,
            )
            .values("destination__name")
            .annotate(n=Count("version", distinct=True))
            .order_by("-n", "destination__name")[:5]
            .values_list("destination__name", "n")
        )

        clients = ClientInformation.objects.filter(company_id__in=company_ids)
        data = {
            "role": user.role,
            "companies": list(user.companies.values_list("name", flat=True)),
            "company": _summary(versions, now),
            "me": _summary(mine, now),
            "clients": {
                "total": clients.count(),
                "new_30d": clients.filter(created_at__gte=now - timedelta(days=30)).count(),
                "mine": clients.filter(created_by=user).count(),
            },
            "website_requests_new": WebsiteRequest.objects.filter(company_id__in=company_ids, status="NEW").count(),
            "monthly": monthly,
            "status": status,
            "upcoming": [_row(v) for v in upcoming],
            "recent": [_row(v) for v in recent],
            "top_destinations": [{"name": n, "quotes": c} for n, c in top_destinations],
        }

        if user.role == CustomUserModel.UserRoles.MANAGER:
            staff = CustomUserModel.objects.filter(companies__in=company_ids).exclude(id=user.id).distinct()
            data["staff_count"] = staff.filter(role=CustomUserModel.UserRoles.STAFF).count()
            since = now - timedelta(days=90)
            team = (
                versions.filter(client_request__created_at__gte=since, created_by__isnull=False)
                .values("created_by", "created_by__full_name", "created_by__email")
                .annotate(
                    quotes=Count("id"),
                    booked=Count("id", filter=Q(status="ACCEPTED")),
                    booked_value=Sum("version_pricing_snapshot__grand_total", filter=Q(status="ACCEPTED")),
                )
                .order_by(F("booked_value").desc(nulls_last=True), "-quotes")[:6]
            )
            data["team"] = [
                {
                    "name": t["created_by__full_name"] or t["created_by__email"],
                    "is_me": t["created_by"] == user.id,
                    "quotes": t["quotes"],
                    "booked": t["booked"],
                    "booked_value": _money(t["booked_value"]),
                }
                for t in team
            ]
        return Response(data)
