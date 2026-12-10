from django.db import models
from Users.models import StaffProfile, CustomUserModel, Company
from Destinations.models import Destination
from uuid6 import uuid7
from django.utils import timezone
import uuid
  
# Create your models here.
 
class ClientInformation(models.Model):
    class Meta:
        verbose_name = "client"
        verbose_name_plural = "clients"

    id = models.UUIDField(editable=False, primary_key=True, default=uuid7)

    company = models.ForeignKey(
        Company,
        on_delete=models.CASCADE,
        related_name="clients",
        null=True,
        blank=True 
    )  

    created_by = models.ForeignKey(
        CustomUserModel,
        on_delete=models.SET_NULL,
        related_name="created_clients",
        null=True, blank=True
    )

  
    email = models.EmailField(unique=True)
    salutation = models.CharField(max_length=10, choices=[
                                                            ("Mr","Mr"),
                                                            ("Ms","Ms"),
                                                            ("Mrs","Mrs"),
                                                            ("Prof","Prof"),
                                                            ("Dr","Dr"),
                                                         ])
    
    first_name = models.CharField(max_length=200) 
    last_name = models.CharField(max_length=200)

    country = models.CharField(max_length=50, blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    source = models.CharField(max_length=20, blank=True, null=True, help_text="eg. Website, Facebook..")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.salutation}. {self.first_name} {self.last_name}"

    @property
    def creator_label(self):
        """Who added this client, for activity log texts. Website clients have no staff creator."""
        if self.created_by:
            return self.created_by.full_name or self.created_by.email
        return "the website request card" if self.source == "Website" else "an unknown user"

    # 1. --------------------CLIENT INFORMATION -------------------------





 
 
 
 

    # 2. --------------------CLIENT REQUEST INFORMATION  -------------------------


 
class ClientRequestInformation(models.Model):
    class Meta:
        verbose_name = "tour request"
        verbose_name_plural = "tour requests"

    id = models.UUIDField(
        editable=False, primary_key=True,
        default=uuid7 
    ) 

    tour_code = models.CharField(
                                   max_length=60, 
                                   blank=True, 
                                   null=True,
                                   unique=True
                                   )
     
    client_requested = models.ForeignKey(
        ClientInformation,
        on_delete=models.CASCADE,
        related_name="client_request_info"
    )
    tour_title = models.CharField(max_length=250)
    tour_type = models.CharField(max_length=100)

    tour_length = models.PositiveSmallIntegerField(default=1, help_text="Duration in days (e.g. 10)")
    country_visited = models.CharField(max_length=250, help_text="Comma-separated eg. Tanzania, kenya,")

    tour_start_date = models.DateField()
    start_destination = models.ForeignKey(
                                        Destination, 
                                        on_delete=models.SET_NULL,
                                        related_name="user_start_dest",
                                        blank=True,
                                        null=True
                                        )

    
    end_destination = models.ForeignKey(
                                        Destination, 
                                        on_delete=models.SET_NULL,
                                        related_name="user_end_dest",
                                        blank=True,
                                        null=True
                                        )
 
    request_info = models.TextField( blank=True, null=True )

    price_per_personal = models.DecimalField(
        max_digits=12, 
        decimal_places=2, 
        default=0.00, 
        blank=True, null=True
        )

    safari_grand_total = models.DecimalField(
        max_digits=12, 
        decimal_places=2, 
        default=0.00, 
        blank=True, null=True
        )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.tour_code:
            current_year = timezone.now().year
            random_hash = uuid.uuid4().hex[:8].upper()
            self.tour_code = f"TOUR-{current_year}-{random_hash}"

            while ClientRequestInformation.objects.filter(tour_code = self.tour_code).exists():
                    random_hash = uuid.uuid4().hex[:8].upper()
                    self.tour_code = f"TOUR-{current_year}-{random_hash}"


        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.client_requested.salutation} {self.client_requested.first_name} {self.client_requested.last_name}"

    @property
    def room_breakdown(self):
        return list(
            self.room_selected.values('label','number')
        )


    @property
    def traveller_breakdown(self):
        return list(
            self.travellers.values('label','number')
        )


 


 

 
class Traveller(models.Model):
    class Meta:
        verbose_name = "traveller group"
        verbose_name_plural = "traveller groups"

    id = models.UUIDField(editable=False, primary_key=True, default=uuid7)
    request = models.ForeignKey(
                                ClientRequestInformation,
                                on_delete=models.CASCADE,
                                related_name='travellers'
                            )

    age_category = models.CharField(
        max_length=20,
        choices=[
            ("ADULT","Adult (16+)"), 
            ("CHILD","Child (5-15)"),
            ("INFANT","Infant (0-4)"),
        ])
    is_resident = models.BooleanField(default=False)
    number = models.PositiveSmallIntegerField(help_text="Number of traveller eg. 2, 4")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Traveller {self.age_category}-{self.number}"










class RoomSelection(models.Model):
    class Meta:
        verbose_name = "requested room"
        verbose_name_plural = "requested rooms"

    id = models.UUIDField(editable=False, primary_key=True, default=uuid7)
    request = models.ForeignKey(
                                    ClientRequestInformation, 
                                    on_delete=models.CASCADE, 
                                    related_name="room_selected"
                                    )

    label = models.CharField(max_length=50, choices=[
                                                        ("SINGLE", "Single Room"),
                                                        ("DOUBLE", "Double Room"),
                                                        ("TWIN", "Twin Room"),
                                                        ("TRIPLE", "Triple Room"),
                                                        ("FAMILY", "Family Suite"),
                                                    ])
    number = models.PositiveSmallIntegerField(help_text="Number of room selected eg. 1, 2, 4")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.get_label_display()} X {self.number}"













 


class WebsiteRequest(models.Model):
    """A trip request a guest sent from the card on a company's website
    (Clients/request_card.py). Kept as sent; staff follow it up from "Website requests"."""

    class Meta:
        verbose_name = "website request"
        verbose_name_plural = "website requests"
        ordering = ["-created_at"]

    STATUS_CHOICES = [
        ("NEW", "New"),
        ("IN_PROGRESS", "In progress"),
        ("DONE", "Done"),
        ("SPAM", "Spam"),
    ]

    id = models.UUIDField(editable=False, primary_key=True, default=uuid7)
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="website_requests")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="NEW")

    # Guest
    salutation = models.CharField(max_length=10, blank=True, default="")
    first_name = models.CharField(max_length=200)
    last_name = models.CharField(max_length=200)
    email = models.EmailField()
    phone = models.CharField(max_length=30, blank=True, default="")
    country = models.CharField(max_length=60, blank=True, default="")

    # Trip
    start_date = models.DateField()
    flexible_dates = models.BooleanField(default=False)
    days = models.PositiveSmallIntegerField(default=7)
    adults = models.PositiveSmallIntegerField(default=2)
    children = models.PositiveSmallIntegerField(default=0)
    interests = models.CharField(max_length=300, blank=True, default="", help_text="Comma-separated")
    budget = models.CharField(max_length=40, blank=True, default="")
    message = models.TextField(blank=True, default="")

    # Created in SafariGen from this request (empty if it couldn't be added automatically)
    client = models.ForeignKey(ClientInformation, on_delete=models.SET_NULL, null=True, blank=True,
                               related_name="website_requests")
    client_request = models.ForeignKey(ClientRequestInformation, on_delete=models.SET_NULL, null=True, blank=True,
                                       related_name="website_requests")
    note = models.CharField(max_length=255, blank=True, default="", help_text="Why it wasn't added automatically")

    page_url = models.URLField(max_length=500, blank=True, default="", help_text="Website page the card was on")
    sender_hash = models.CharField(max_length=64, blank=True, default="", help_text="Hashed IP, for the sending limit")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.first_name} {self.last_name} → {self.company} ({self.get_status_display()})"
