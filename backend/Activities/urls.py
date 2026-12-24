from django.urls import path
from Activities.views import ListActivitiesLocationView, ListActivitiesTypesView
from Activities.custom import CreateActivityTypeView, CreateActivityPlaceView

urlpatterns = [
    path("live/search/activity/location/", ListActivitiesLocationView.as_view(), name="search_activity_location"),
    path("live/search/activity/types/", ListActivitiesTypesView.as_view(), name="search_activity_types"),
    # "Create a new activity / place" in the quote builder (Activities/custom.py)
    path("custom/activity-type/", CreateActivityTypeView.as_view(), name="create_activity_type"),
    path("custom/place/", CreateActivityPlaceView.as_view(), name="create_activity_place"),
]
