from django.urls import path
from .views import (SendItineraryQuoteViaEmailView, ListCommunicationChannelView, ListEmailTemplatesView,
                    QuoteEmailDraftView, QuoteEmailPreviewView)

urlpatterns = [
    path('send-email/quote/<uuid:client_id>/<uuid:version_id>/', SendItineraryQuoteViaEmailView.as_view(), name='send_itinerary_email'),
    path('quote-email/<uuid:client_id>/<uuid:version_id>/', QuoteEmailDraftView.as_view(), name='quote_email_draft'),
    path('quote-email/<uuid:client_id>/<uuid:version_id>/preview/', QuoteEmailPreviewView.as_view(), name='quote_email_preview'),

    path('list-channels/', ListCommunicationChannelView.as_view(), name='send_itinerary_email'),

    path("list/templates/", ListEmailTemplatesView.as_view(), name="list_email_templates")

] 