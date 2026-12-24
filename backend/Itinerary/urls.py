from Itinerary.guest_opens import GuestOpenView
from django.urls import path 
from Itinerary.booking import ConfirmBookingView
from Itinerary.dashboard_stats import DashboardStatsView
from Itinerary.views import ( BulkCreateDayByDayItineraryView,
                              PreviewClientSafariItineraryView,
                                PricingBreakdownToStaffView ,
                                 ListItineraryWithVersionView,
                                  DeleteSpecificItineraryVersionView,
                                  CompanyStyleSampleView,
                                  QuoteContentEditView,
                                     )

from Itinerary.view_itinerary_edit import (
                                           GetVersionForEditView,
                                           SaveEditedItineraryView 
                                           )
from Itinerary.pdf_view import generate_safari_pdf
from Itinerary.company_photos import CompanyPhotoDeleteView, QuotePhotoUploadView
from Itinerary.price_preview import ItineraryPricePreviewView
from Itinerary.pricing_pdf import generate_pricing_pdf

urlpatterns = [
    path("bulk/create/daybyday/", BulkCreateDayByDayItineraryView.as_view(), name="create_day_by_day"),
    # Live price while building/editing (same engine as saving; writes nothing)
    path("dashboard-stats/", DashboardStatsView.as_view(), name="dashboard_stats"),
    path("price-preview/", ItineraryPricePreviewView.as_view(), name="itinerary_price_preview"),

    path("confirm-booking/<uuid:client_id>/<uuid:version_id>/", ConfirmBookingView.as_view(), name="confirm_booking"),
    path("preview/client/safari/data/<uuid:client_id>/<uuid:version_id>/", PreviewClientSafariItineraryView.as_view(), name="preview_client_safari_day_by_day"),

    path("view/pdf/<uuid:client_id>/<uuid:version_id>/", generate_safari_pdf, name="generate_safari_pdf"),




    path("pricing-breakdown/<uuid:client_id>/<uuid:version_id>/", PricingBreakdownToStaffView.as_view(), name="staff-pricng-breakdown"),
    path("view/pricing/pdf/<uuid:client_id>/<uuid:version_id>/", generate_pricing_pdf, name="generate_pricing_pdf"),




     

    #================LIST========ITINERARY===============
    path("content/<uuid:version_id>/", QuoteContentEditView.as_view(), name="quote_content_edit"),
    path("content/<uuid:version_id>/photos/", QuotePhotoUploadView.as_view(), name="quote_photo_upload"),
    path("company-photos/<int:pk>/", CompanyPhotoDeleteView.as_view(), name="company_photo_delete"),
    path("style-sample/<uuid:company_id>/", CompanyStyleSampleView.as_view(), name="company_style_sample"),
    path("guest-open/<uuid:client_id>/<uuid:version_id>/", GuestOpenView.as_view(), name="guest_open"),
    path("list/itinerary/quotes/", ListItineraryWithVersionView.as_view(), name="list_itinerary_to_staff"),


    #==========================DELETE SPECIFIC=ITINERARY VERSION=========
    path('delete/version/itinerary/<uuid:version_id>/', DeleteSpecificItineraryVersionView.as_view(), name="delete_itinerary_version"),




    #==========================EDITING=====================
      path(
        "edit/itinerary/<uuid:version_id>/", 
        GetVersionForEditView.as_view(), 
        name="get_version_for_edit"
    ),

      path(
        "edit/save/itinerary/<uuid:version_id>/<uuid:client_id>/", 
        SaveEditedItineraryView.as_view(), 
        name="get_version_for_edit"
    ),





]  



