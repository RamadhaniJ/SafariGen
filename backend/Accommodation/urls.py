from django.urls import path
from Accommodation.views import LiveSearchAccommodationView
from Accommodation.favourites import AccommodationLibraryView, FavouriteAccommodationView, TeamFavouriteAccommodationView
from Accommodation.company_rates import CompanyLodgesView, CompanyLodgeView, CompanyLodgeRatesView


urlpatterns = [
    path("searching/accommodations/", LiveSearchAccommodationView.as_view(), name="search_accommodations"),
    # Accommodations page and favourites (Accommodation/favourites.py)
    path("library/", AccommodationLibraryView.as_view(), name="accommodation_library"),
    path("favourites/<int:pk>/", FavouriteAccommodationView.as_view(), name="favourite_accommodation"),
    path("team-favourites/<uuid:company_id>/<int:pk>/", TeamFavouriteAccommodationView.as_view(), name="team_favourite_accommodation"),
    # Company lodges and company rates (Accommodation/company_rates.py)
    path("company/<uuid:company_id>/lodges/", CompanyLodgesView.as_view(), name="company_lodges"),
    path("company/<uuid:company_id>/lodges/<int:lodge_id>/", CompanyLodgeView.as_view(), name="company_lodge"),
    path("company/<uuid:company_id>/lodges/<int:lodge_id>/rates/", CompanyLodgeRatesView.as_view(), name="company_lodge_rates"),
]
