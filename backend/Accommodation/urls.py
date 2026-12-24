from django.urls import path
from Accommodation.views import LiveSearchAccommodationView
from Accommodation.favourites import AccommodationLibraryView, FavouriteAccommodationView, TeamFavouriteAccommodationView


urlpatterns = [
    path("searching/accommodations/", LiveSearchAccommodationView.as_view(), name="search_accommodations"),
    # Accommodations page and favourites (Accommodation/favourites.py)
    path("library/", AccommodationLibraryView.as_view(), name="accommodation_library"),
    path("favourites/<int:pk>/", FavouriteAccommodationView.as_view(), name="favourite_accommodation"),
    path("team-favourites/<uuid:company_id>/<int:pk>/", TeamFavouriteAccommodationView.as_view(), name="team_favourite_accommodation"),
]
