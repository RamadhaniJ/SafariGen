from django.db import models
from uuid6 import uuid7
from Destinations.models import Destination
from Accommodation.models import Accommodation, AccommodationRoomType
# from Activities.models import Activity
from Clients.models import ClientRequestInformation
from Users.models import CustomUserModel

# Create your models here.
   
  
class MainDayByDayItinerary(models.Model):
    id = models.UUIDField(default=uuid7, primary_key=True, editable=False)
    version = models.ForeignKey(
        "ItineraryVersion", 
        on_delete=models.CASCADE,
        related_name="version_daybyday",
     )

    day_number = models.PositiveSmallIntegerField(
        help_text="current Day in safari (Day 1, Day 2, Day 3.)"
    )
    nights_number = models.PositiveSmallIntegerField(
        default=1,
        help_text="Numbre of nights staying on this destination/accommodation"
        )

    destination = models.ForeignKey( 
        Destination,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="destination_daybyday"
    )

    accommodation = models.ForeignKey(
                                        Accommodation,
                                        on_delete=models.SET_NULL,
                                        blank=True,
                                        null=True,
                                        related_name="accommodation_daybyday"
                                    )
 

    included_meals = models.CharField(
                                        max_length=240, 
                                        help_text="Array Fields, Breakfast, lunch, dinner",
                                        null=True,
                                        blank=True
                                     )
    

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


    class Meta:
        verbose_name = "itinerary day"
        verbose_name_plural = "itinerary days"
        ordering = ["day_number"]


    def __str__(self):
        client = self.version.client_request.client_requested
        return f"Tour for {client.salutation}. {client.first_name} {client.last_name} ({self.version.client_request.tour_length} Days)"






# chagua siku then add room selected that day ....
class SelectedDayRoom(models.Model):
    class Meta:
        verbose_name = "room on a day"
        verbose_name_plural = "rooms on days"

    id = models.UUIDField(primary_key=True, editable=False, default=uuid7)

    day_itinerary = models.ForeignKey(
        MainDayByDayItinerary,
        on_delete=models.CASCADE,
        related_name="selected_rooms"
    )
 
    room_type = models.ForeignKey(
        AccommodationRoomType,
        on_delete=models.CASCADE
    )

    quantity = models.PositiveSmallIntegerField()

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.quantity} x {self.room_type.name} (Day {self.day_itinerary.day_number})"













# PRICING.....................


class ItineraryPricingSnapshot(models.Model):
    class Meta:
        verbose_name = "quote price"
        verbose_name_plural = "quote prices"


    id = models.UUIDField(
        default=uuid7, primary_key=True, editable=False

    )

    version = models.OneToOneField(
        "ItineraryVersion",
        on_delete=models.CASCADE,
        related_name="version_pricing_snapshot",
    ) 



    total_accommodation = models.DecimalField(
        max_digits=12,
        decimal_places=2, default=0.00
    )
    total_park_fees = models.DecimalField(
        max_digits=12,
        decimal_places=2, default=0.00
    )

    total_concession_fees = models.DecimalField(
        max_digits=12,
        decimal_places=2, default=0.00
    )

    total_transport_vehicle = models.DecimalField(
        max_digits=12,
        decimal_places=2, default=0.00
    )

    total_activities = models.DecimalField(
        max_digits=12,
        decimal_places=2, default=0.00
    )

    total_optional_meals = models.DecimalField(
        max_digits=12,
        decimal_places=2, default=0.00
    )


 


    subtotal_net = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00
        )
    commission_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0.00
    )
    commission_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2, default=0.00
    )
    # Taken off after commission (from the version's discount); grand_total is already net of it.
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount_label = models.CharField(max_length=160, blank=True, default="")




    grand_total = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00
    )
    price_per_person = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00
    ) 
 

 
    generated_by = models.ForeignKey(
        CustomUserModel,
        on_delete=models.SET_NULL,
        null=True,
        blank=True

    )

    map_image = models.ImageField(
        upload_to="safari_maps",
        blank=True,
        null=True,
        help_text="Cached map image from Mapbox"
    )

    map_generated_at = models.DateTimeField(
        blank=True, 
        null=True,
        help_text="When map was generated"
    )



    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Snapshot: {self.version.client_request.tour_code} v{self.version.version_number} - ${self.grand_total}"






class ItineraryPricingBreakdownItem(models.Model):

    id = models.UUIDField(primary_key=True, editable=False, default=uuid7)

    snapshot = models.ForeignKey(
        ItineraryPricingSnapshot,
        on_delete=models.CASCADE,
        related_name="breakdown_items"
    )

    day_number = models.PositiveSmallIntegerField(
        help_text="Day number (0 = applies to all days, e.g. Commission)"
    )
 
    date_display = models.CharField(
        max_length=50, 
        blank=True, null=True,
        help_text="e.g. '15 Oct 2026' or '15-17 Oct 2026'"
    )

    CATEGORY_CHOICES = [
        ("ACCOMMODATION", "Accommodation"),
        ("PARK_FEE", "Park / Rescue Fee"),
        ("CONCESSION", "Concession Fee (Inside Park)"),
        ("ACTIVITY", "Activity (Optional/Transit)"),
        ("OPTIONAL_MEAL", "Optional Meal"),
        ("VEHICLE", "Vehicle Rental"),
        ("COMMISSION", "Agency Commission"),
    ]

    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES)

    item_title = models.CharField(
        max_length=250,
        help_text="e.g. 'Arusha Coffee Lodge - Double Room'"
    )

    item_description = models.TextField(
        blank=True, null=True,
        help_text="Extra details: 'Inside Park', 'High Season', 'Full Board', etc."
    )



    unit_price = models.DecimalField(
        max_digits=10, decimal_places=2, default=0.00,
        help_text="Price per unit (e.g. $82 per pax for park fee)"
    )
    quantity = models.DecimalField(
        max_digits=6, decimal_places=2, default=1.00,
        help_text="Quantity (e.g. 4 pax, or 5 days, or 2 rooms)"
    )
    unit_label = models.CharField(
        max_length=30, 
        default="pax",
        help_text="Label for quantity: 'pax', 'nights', 'days', 'rooms', 'vehicles'"
    )
    line_total = models.DecimalField(
        max_digits=12, decimal_places=2, default=0.00,
        help_text="unit_price × quantity = line_total"
    )

    sort_order = models.PositiveSmallIntegerField(
        default=0,
        help_text="Order within the same day (1=Accommodation, 2=Park Fee, etc.)"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "price line"
        verbose_name_plural = "price lines"
        ordering = ["day_number", "sort_order"]


    def __str__(self):
        return f"Day {self.day_number}: {self.item_title} = ${self.line_total}"


   
   


class ItineraryVersion(models.Model):
    id = models.UUIDField(
        primary_key=True,
        default=uuid7,
        editable=False 
    )

    client_request = models.ForeignKey(
        ClientRequestInformation,
        on_delete=models.CASCADE,
        related_name="itinerary_versions"
    )

    version_number = models.PositiveIntegerField(
        help_text="1,2,3..."
    )

    STATUS_CHOICES = [
        ("DRAFT",               "Draft"),
        ("SENT",                "Sent to Guest"),
        ("CHANGES_REQUESTED",   "Guest Requested Changes"),
        ("ACCEPTED",            "Accepted by Guest"),
        ("REJECTED",            "Rejected by Guest"),
        ("ARCHIVED", "Archived")
    ]
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default="DRAFT")
    is_current = models.BooleanField(
        default=True,
        help_text="Current version which is edited"
    ) 

    based_on = models.ForeignKey(
        "self", null=True, blank=True,
        on_delete=models.SET_NULL,
        related_name="derived_versions",
        help_text="version used as a primary for this "
         )


    # Added new fields 

    snapshot_tour_title = models.CharField(
          max_length=255,
            help_text="current version Tour Title ",
            blank=True,
            null=True
        )

    snapshot_tour_type = models.CharField(
          max_length=255,
            help_text="current version Tour type ",
            blank=True,
            null=True
        )

    snapshot_tour_country_visited = models.CharField(
            max_length=255,
            help_text="current version Tour length ",
            blank=True,
            null=True
        )


    snapshot_tour_length = models.PositiveSmallIntegerField(
            help_text="current version Tour length ",
            blank=True,
            null=True
        )

    snapshot_tour_start_date = models.DateField(
            help_text="Current version of Start date ",
            blank=True,
            null=True
        )

    snapshot_travellers_json = models.JSONField(
        default=list,
        blank=True,
        null=True,
        help_text="Current version of Snapshot of  travellers: [{'age_category': 'ADULT', 'number': 2, 'is_resident': False}]"
    )

    snapshot_rooms_json = models.JSONField(
        default=list,
        help_text="Current Version of Snapshot of rooms: [{'label': 'DOUBLE', 'number': 1}]",
        blank=True,
        null=True
    )


    snapshot_start_destination = models.ForeignKey(
        Destination,
        related_name="snaped_start_destination",
        on_delete=models.SET_NULL,
        help_text="Current Version of Snapshot of start destination",
        blank=True,
        null=True
    )

    snapshot_end_destination = models.ForeignKey(
        Destination,
        related_name="snaped_end_destination",
        on_delete=models.SET_NULL,
        help_text="Current Version of Snapshot of End Destination",
        blank=True,
        null=True
    )

    # Added new fields 
 
    change_summary = models.TextField(
        blank=True, 
        null=True,
        help_text="changes made on this version"
    )
   

    created_by = models.ForeignKey(
        CustomUserModel, null=True, blank=True, on_delete=models.SET_NULL
    )


    # Preview & Edit: this quote's own texts and photos (see Itinerary/content_edits.py).
    # Empty = everything picked automatically from the library.
    content_edits = models.JSONField(default=dict, blank=True, help_text="Texts and photos changed in Preview & Edit")

    # Discount off the final price (Itinerary/pricing.py): PERCENT of (subtotal + commission) or a fixed AMOUNT.
    # Kept on the version so re-pricing keeps it. The reason is shown to guests, e.g. "Honeymoon".
    discount_type = models.CharField(
        max_length=10, blank=True, default="",
        choices=[("", "No discount"), ("PERCENT", "% off"), ("AMOUNT", "$ off")],
    )
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_reason = models.CharField(max_length=120, blank=True, default="")

    updated_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "itinerary"
        verbose_name_plural = "itineraries"
        unique_together = ("client_request","version_number")
        ordering = ['-version_number']
        constraints = [
            models.UniqueConstraint(
                fields=["client_request"],
                condition=models.Q(is_current=True),
                name="unique_current_version_per_client"
            )
        ]

        indexes = [
            models.Index(fields=["client_request", "-version_number"]),
            models.Index(fields=["client_request", "status"]),
        ]


    def __str__(self):
        return f"{self.client_request.tour_code} v {self.version_number} [{self.status}]"

class GuestQuoteOpen(models.Model):
    """One time a guest opened the live web page of a quote (Itinerary/guest_opens.py).

    Team members (signed in, or using the team link `?team=1`), style previews and the
    PDF renderer are not counted, and the same browser counts once per 30 minutes.
    """
    version = models.ForeignKey(ItineraryVersion, on_delete=models.CASCADE, related_name="guest_opens")
    opened_at = models.DateTimeField(auto_now_add=True, db_index=True)
    visitor = models.CharField(max_length=64, blank=True, help_text="Random id kept by the guest's browser")
    device = models.CharField(max_length=60, blank=True, help_text="e.g. iPhone · Safari")

    class Meta:
        ordering = ["-opened_at"]

    def __str__(self):
        return f"{self.version_id} opened {self.opened_at:%Y-%m-%d %H:%M}"


class CompanyPhoto(models.Model):
    """A photo a company uploaded itself in Preview & Edit (Itinerary/company_photos.py).

    Only that company sees it: it joins the photo choices of the cover, of the destination
    (`destination`) or of the lodge (`accommodation`) in the company's quotes.
    SafariGen's own library (destination / lodge / cover photos) is not changed.
    """
    KIND_CHOICES = [("COVER", "Cover photo"), ("DESTINATION", "Destination photo"), ("LODGE", "Lodge photo"),
                    ("ACTIVITY", "Activity photo")]

    company = models.ForeignKey("Users.Company", on_delete=models.CASCADE, related_name="photos")
    kind = models.CharField(max_length=12, choices=KIND_CHOICES)
    destination = models.ForeignKey(Destination, null=True, blank=True, on_delete=models.CASCADE, related_name="company_photos")
    accommodation = models.ForeignKey(Accommodation, null=True, blank=True, on_delete=models.CASCADE, related_name="company_photos")
    activity_type = models.ForeignKey("Activities.ActivityType", null=True, blank=True, on_delete=models.CASCADE,
                                      related_name="company_photos")
    image = models.ImageField(upload_to="CompanyPhotos")
    description = models.CharField(max_length=200, blank=True)
    uploaded_by = models.ForeignKey(CustomUserModel, null=True, blank=True, on_delete=models.SET_NULL, related_name="uploaded_photos")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "company photo"
        verbose_name_plural = "company photos"

    def __str__(self):
        place = self.destination or self.accommodation or self.activity_type or "cover"
        return f"{self.company} · {place} · {self.description or self.image.name}"


class AlternativeAccommodation(models.Model):
    """Another lodge the guest could have on this day instead (quote builder, Day by Day).

    Priced like the main lodge (`compute_pricing` runs once more with this lodge and its rooms);
    `price_difference` is what the guest's total would change by (+ costs more, − saves), kept up
    to date every time the quote is priced. Quote totals always use the main lodge.
    """
    day = models.ForeignKey(MainDayByDayItinerary, on_delete=models.CASCADE, related_name="alternatives")
    accommodation = models.ForeignKey(Accommodation, on_delete=models.CASCADE, related_name="alternative_in_days")
    position = models.PositiveSmallIntegerField(default=0)
    price_difference = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)

    class Meta:
        ordering = ["position", "id"]

    def __str__(self):
        return f"Day {self.day.day_number}: alternative {self.accommodation}"


class AlternativeRoom(models.Model):
    alternative = models.ForeignKey(AlternativeAccommodation, on_delete=models.CASCADE, related_name="rooms")
    room_type = models.ForeignKey(AccommodationRoomType, on_delete=models.CASCADE, related_name="alternative_rooms")
    quantity = models.PositiveIntegerField(default=1)


class CompanyContent(models.Model):
    """A company's own content for a destination, a lodge or an activity (Content Library,
    Itinerary/content_library.py): its description, photos (its own `CompanyPhoto`s, in order,
    the first is the main one), a cover photo (destinations) and a video link.

    Used automatically in every quote of that company instead of SafariGen's text and photos
    (a change made to one quote in Preview & Edit still wins). Archived = kept but not used.
    """
    KIND_CHOICES = [("DESTINATION", "Destination"), ("LODGE", "Lodge"), ("ACTIVITY", "Activity")]

    company = models.ForeignKey("Users.Company", on_delete=models.CASCADE, related_name="content_library")
    kind = models.CharField(max_length=12, choices=KIND_CHOICES)
    destination = models.ForeignKey(Destination, null=True, blank=True, on_delete=models.CASCADE, related_name="company_content")
    accommodation = models.ForeignKey(Accommodation, null=True, blank=True, on_delete=models.CASCADE, related_name="company_content")
    activity_type = models.ForeignKey("Activities.ActivityType", null=True, blank=True, on_delete=models.CASCADE,
                                      related_name="company_content")
    description = models.TextField(blank=True)
    photos = models.JSONField(default=list, blank=True, help_text="CompanyPhoto ids in order; the first is the main photo.")
    cover_photo = models.ForeignKey(CompanyPhoto, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
                                    help_text="Destinations: the quote's cover photo when the quote has none chosen.")
    video_url = models.URLField(blank=True, help_text="YouTube or Vimeo link, played on the guest web page.")
    archived = models.BooleanField(default=False)
    updated_by = models.ForeignKey(CustomUserModel, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "company content"
        verbose_name_plural = "company content library"
        constraints = [
            models.UniqueConstraint(fields=["company", "destination"], condition=models.Q(kind="DESTINATION"),
                                    name="unique_company_destination_content"),
            models.UniqueConstraint(fields=["company", "accommodation"], condition=models.Q(kind="LODGE"),
                                    name="unique_company_lodge_content"),
            models.UniqueConstraint(fields=["company", "activity_type"], condition=models.Q(kind="ACTIVITY"),
                                    name="unique_company_activity_content"),
        ]

    @property
    def item(self):
        return self.destination or self.accommodation or self.activity_type

    def __str__(self):
        return f"{self.company} · {self.get_kind_display()} · {self.item}"


class TermsDocument(models.Model):
    """A company's terms & conditions document (manager menu → Terms & conditions,
    Itinerary/terms_documents.py): a PDF, a text, or a link to its website.

    `always_add` = on every quote of the company. Others can be ticked for one quote in
    Preview & Edit (`content_edits["terms_docs"]`). Guests see them in Price details and on
    the PDF's "Terms & conditions" page (text printed, PDF and link as links).
    """
    KIND_CHOICES = [("PDF", "PDF"), ("TEXT", "Text"), ("URL", "Link")]
    CATEGORY_CHOICES = [
        ("BOOKING", "Booking conditions"), ("CANCELLATION", "Cancellation & refunds"),
        ("PAYMENT", "Payment"), ("TRAVEL", "Travel, health & visas"), ("INSURANCE", "Insurance"),
        ("PARK", "Park & activity rules"), ("OTHER", "Other"),
    ]

    company = models.ForeignKey("Users.Company", on_delete=models.CASCADE, related_name="terms_documents")
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, default="BOOKING")
    kind = models.CharField(max_length=4, choices=KIND_CHOICES)
    file = models.FileField(upload_to="TermsDocuments", blank=True)
    text = models.TextField(blank=True)
    url = models.URLField(max_length=500, blank=True)
    always_add = models.BooleanField("Always add to quotes", default=False)
    created_by = models.ForeignKey(CustomUserModel, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "terms & conditions document"
        verbose_name_plural = "terms & conditions documents"

    def __str__(self):
        return f"{self.company} · {self.title}"
