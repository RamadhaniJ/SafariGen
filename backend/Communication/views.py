import logging
from django.conf import settings
from django.utils import timezone
from django.core.mail import EmailMultiAlternatives

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status, generics
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from Communication import quote_email
 
from Users.authentication import CustomJwtCookiesAuth
from Users.view_auth import IsStaff, IsStaffOrManager
from Communication.serializers import  ListCommunicationChannelSerializer, ListEmailTemplateSerializer
from Communication.models import CommunicationLog, CommunicationChannel, EmailTemplate
from Itinerary.models import ItineraryVersion
from ActivityLog.models import ActivitiesLogs

from django.template import Template, Context, TemplateSyntaxError
from django.db import transaction

logger = logging.getLogger(__name__)





class ListCommunicationChannelView(generics.ListAPIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]
    serializer_class = ListCommunicationChannelSerializer

    def get_queryset(self):
        return  CommunicationChannel.objects.filter(is_active=True)




class ListEmailTemplatesView(generics.ListAPIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]
    serializer_class = ListEmailTemplateSerializer


    def get_queryset(self):
        return EmailTemplate.objects.filter(is_active=True).order_by("name")









class QuoteEmailMixin:
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]

    def _version(self, request, client_id, version_id):
        version = (ItineraryVersion.objects
                   .select_related("client_request__client_requested__company", "version_pricing_snapshot")
                   .filter(id=version_id, client_request_id=client_id).first())
        company = version and version.client_request.client_requested.company
        if version is None or company is None or not (
                company.owner_id == request.user.id or request.user.companies.filter(pk=company.pk).exists()):
            raise NotFound("Quote not found.")
        return version

    def _design_and_message(self, request):
        design = request.data.get("design") or "new_quote"
        if design not in quote_email.DESIGNS:
            raise ValidationError({"design": "Choose one of the email designs."})
        message = str(request.data.get("message") or "").strip()
        if len(message) > 5000:
            raise ValidationError({"message": "Keep the message under 5000 characters."})
        return design, message


class QuoteEmailDraftView(QuoteEmailMixin, APIView):
    """GET: the email designs with subject and message written for this quote, and who it goes to."""

    def get(self, request, client_id, version_id):
        version = self._version(request, client_id, version_id)
        client = version.client_request.client_requested
        return Response({
            "to": client.email or "",
            "from_name": client.company.name,
            "reply_to": request.user.email,
            "default": quote_email.default_design(version),
            "designs": quote_email.defaults(version),
        })


class QuoteEmailPreviewView(QuoteEmailMixin, APIView):
    """POST {design, message}: the email as the guest will see it (HTML)."""

    def post(self, request, client_id, version_id):
        version = self._version(request, client_id, version_id)
        design, message = self._design_and_message(request)
        html, _ = quote_email.render(version, design, message, request.user)
        return Response({"html": html})


class SendItineraryQuoteViaEmailView(QuoteEmailMixin, APIView):
    """POST {design, subject, message}: email the quote to the guest in the company's design.

    The button links to the guest link (counted opens). From: the company's name; replies go to
    the staff member who sent it."""

    def post(self, request, client_id, version_id):
        version = self._version(request, client_id, version_id)
        design, message = self._design_and_message(request)
        subject = str(request.data.get("subject") or "").strip()
        if not subject or len(subject) > 200:
            raise ValidationError({"subject": "Write a subject (up to 200 characters)."})
        if not message:
            raise ValidationError({"message": "Write a message for the guest."})

        client_info = version.client_request.client_requested
        if not client_info.email:
            return Response({"detail": "This client has no email address. Add one in Clients first."},
                            status=status.HTTP_400_BAD_REQUEST)

        html, text = quote_email.render(version, design, message, request.user)
        channel = CommunicationChannel.objects.filter(name__iexact="EMAIL").first()
        if channel is None:
            channel = CommunicationChannel.objects.create(name="EMAIL")
        log = CommunicationLog.objects.create(
            version=version, channel=channel, template=None, recipient=client_info.email,
            sent_by=request.user, status="QUEUED",
        )
        try:
            email = EmailMultiAlternatives(
                subject=subject, body=text,
                from_email=quote_email.sender_address(client_info.company.name),
                to=[client_info.email], reply_to=[request.user.email],
            )
            email.attach_alternative(html, "text/html")
            email.send(fail_silently=False)
        except Exception as e:
            logger.error("Failed to send quote email to %s: %s", client_info.email, e, exc_info=True)
            log.status = "FAILED"
            log.error_message = str(e)
            log.save()
            return Response({"detail": "The email couldn't be sent. Please try again in a moment."},
                            status=status.HTTP_502_BAD_GATEWAY)

        log.status = "SENT"
        log.external_message_id = f"sent_{timezone.now():%Y%m%d%H%M%S}"
        log.save()
        if version.status == "DRAFT":
            version.status = "SENT"
            version.save(update_fields=["status"])
        ActivitiesLogs.objects.create(
            client=client_info, client_request=version.client_request, actor=request.user,
            itinerary_version=version, action="SENT",
            changes={"tour_title": version.snapshot_tour_title, "status": version.status,
                     "version_number": version.version_number, "recipient": client_info.email,
                     "design": design, "subject": subject},
            module="ITINERARY",
            description=f"{request.user.full_name or request.user.email} sent itinerary quote to "
                        f"{client_info.first_name} {client_info.last_name}",
        )
        return Response({"status": "success", "message": "Email sent."}, status=status.HTTP_200_OK)
