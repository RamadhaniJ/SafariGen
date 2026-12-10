"""
Counting how often guests open the live web page of a quote ("Opened 3 times, last 7 hours ago").

The guest page calls `POST /api/itinerary/guest-open/<client_request_id>/<version_id>/` once it has
loaded. It is not counted when:
  - the page is the team link (`?team=1`) or a style preview (`?embed=1`): the page doesn't call;
  - the visitor is signed in as a member of the quote's company (or an admin), even if they
    opened the guest link by mistake: checked here from the sign-in cookies;
  - it is the PDF renderer (HeadlessChrome);
  - the same browser already counted in the last 30 minutes (reloads, going back and forth).
"""
import hashlib
import re
from datetime import timedelta

from django.utils import timezone
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from Itinerary.models import GuestQuoteOpen, ItineraryVersion
from Users.models import CustomUserModel

REPEAT_WINDOW = timedelta(minutes=30)
MAX_PER_DAY = 300  # per quote version; protects the table from a script calling in a loop
VISITOR_RE = re.compile(r"^[A-Za-z0-9-]{8,64}$")


def team_user(request):
    """The signed-in SafariGen user behind this request's cookies, or None (also when expired)."""
    for name, token_class in (("access_code", AccessToken), ("refresh_code", RefreshToken)):
        raw = request.COOKIES.get(name)
        if not raw:
            continue
        try:
            user_id = token_class(raw).get("user_id")
        except Exception:
            continue
        user = CustomUserModel.objects.filter(id=user_id).first()
        if user:
            return user
    return None


def is_team(request, company_id):
    user = team_user(request)
    if user is None:
        return False
    if user.is_superuser or getattr(user, "role", "") == "ADMIN":
        return True
    return bool(company_id) and user.companies.filter(id=company_id).exists()


def device_label(user_agent):
    ua = user_agent or ""
    device = next((name for key, name in (
        ("iPhone", "iPhone"), ("iPad", "iPad"), ("Android", "Android"), ("Macintosh", "Mac"),
        ("Windows", "Windows"), ("Linux", "Linux"),
    ) if key in ua), "")
    browser = next((name for key, name in (
        ("Edg/", "Edge"), ("OPR/", "Opera"), ("Firefox/", "Firefox"), ("CriOS", "Chrome"),
        ("Chrome/", "Chrome"), ("Safari/", "Safari"),
    ) if key in ua), "")
    return " · ".join(x for x in (device, browser) if x)[:60]


def visitor_id(request, sent):
    if isinstance(sent, str) and VISITOR_RE.match(sent):
        return sent
    # no id from the browser: a hash of address and browser (never stored in plain form)
    ip = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip() or request.META.get("REMOTE_ADDR", "")
    raw = f"{ip}|{request.META.get('HTTP_USER_AGENT', '')}"
    return "h-" + hashlib.sha256(raw.encode()).hexdigest()[:40]


def record_open(request, version, sent_visitor=None, now=None):
    """Save one guest open if it counts. Returns (counted, reason)."""
    now = now or timezone.now()
    ua = request.META.get("HTTP_USER_AGENT", "")
    if "HeadlessChrome" in ua:
        return False, "pdf"
    company_id = version.client_request.client_requested.company_id
    if is_team(request, company_id):
        return False, "team"
    visitor = visitor_id(request, sent_visitor)
    opens = GuestQuoteOpen.objects.filter(version=version)
    if opens.filter(visitor=visitor, opened_at__gte=now - REPEAT_WINDOW).exists():
        return False, "repeat"
    if opens.filter(opened_at__gte=now - timedelta(days=1)).count() >= MAX_PER_DAY:
        return False, "limit"
    GuestQuoteOpen.objects.create(version=version, visitor=visitor, device=device_label(ua))
    return True, "counted"


def summary(version):
    """{"count", "last_opened_at", "recent": [{"at", "device"}]} for staff screens.
    Uses prefetched `guest_opens` when there (ordered newest first)."""
    opens = list(version.guest_opens.all())
    return {
        "count": len(opens),
        "last_opened_at": opens[0].opened_at if opens else None,
        "recent": [{"at": o.opened_at, "device": o.device} for o in opens[:5]],
    }


class GuestOpenView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []  # never refuse a guest; the team check reads the cookies itself

    def post(self, request, client_id, version_id):
        version = (ItineraryVersion.objects.select_related("client_request__client_requested")
                   .filter(id=version_id, client_request_id=client_id).first())
        if version is None:
            return Response({"detail": "Quote not found."}, status=404)
        counted, reason = record_open(request, version, (request.data or {}).get("visitor"))
        return Response({"counted": counted, "reason": reason})
