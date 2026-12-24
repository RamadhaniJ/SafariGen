from django.conf import settings
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models
from uuid6 import uuid7
from Destinations.models import Destination

# Create your models here.

 

 
# ACCOMMODATION TO LIST TO USER TO SELECT
class Accommodation(models.Model):
    destination = models.ForeignKey(
        Destination,
        on_delete=models.CASCADE,
        related_name="accommodation_dest",
        blank=True, 
        null=True 
   ) 

    name = models.CharField(max_length=240)
    is_sponsored = models.BooleanField(
        default=False,
        help_text="Is this Hotel sponsored (If the owner pay the sponsored fee)"
    )
    sponsored_priority = models.PositiveSmallIntegerField(
        default=0,
        help_text="1 = High (Top 3), 2 = Medium (Top 5), 3 = Low (Top 10)"
    )
    
    sponsored_until = models.DateTimeField(
        blank=True,
        null=True,
        help_text="Date where the sponsored deal ends"

    )
    tag_label = models.CharField(max_length=30,
                       choices=[
                           ("Hotel","Hotel"),
                           ("Lodge","Lodge"),
                           ("Resort","Resort"),
                           ("BoutiqueHotel","Boutique Hotel"),
                           ("TentedCamp","Tented Camp"),
                           ("LuxuryGlamping","Luxury Glamping"),
                           ("GuestHouse","Guest House"),
                        ])

    park_status = models.CharField(
        max_length=15,
        choices=[
            ("InsidePark","Inside Park"),
            ("OutsidePark","Outside Park"),
        ],
        help_text="is this accommodation inside the park? (to add the concession fee)"
        )
    

    # Per person per night tax/levy the lodge adds on top of its room prices (adults and children; infants free).
    levy_per_person_night = models.DecimalField(
        "Levy per person per night", max_digits=8, decimal_places=2, blank=True, null=True,
        validators=[MinValueValidator(0)],
        help_text="Added on top of room prices for each adult and child per night, e.g. a tourism levy or bed-night fee. "
                  "Empty = none.",
    )
    levy_label = models.CharField(
        "Levy name", max_length=80, blank=True, default="",
        help_text="Shown on the quote, e.g. \"Tourism levy\".",
    )

    # Child sleeping in a room with adults, when the booked rooms have no bed left for them
    # (Itinerary/pricing.py): % of one person's share of the room price (room price ÷ 2) per night.
    # Empty = not set yet: the child is free and staff see a warning. 0 = free on purpose.
    child_sharing_percent = models.DecimalField(
        "Child sharing a room (% of an adult's share)",
        max_digits=5, decimal_places=2, blank=True, null=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="e.g. 50 = a child sharing a room with adults pays 50% of (room price ÷ 2) per night. "
                  "Only children with no bed left in the booked rooms pay it. 0 = free. Empty = not set yet.",
    )

    concession_fee_adult_non_resident = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        help_text="Adult (Non Resident) Concession fee per night (inside park Accommodations)",
        blank=True,
        null=True
    )
    concession_fee_child_non_resident  = models.DecimalField(
            max_digits=8,
            decimal_places=2,
            help_text="Child (Non Resident) Concession fee for child per night (inside the park Accommodations)",
            blank=True,
            null=True

        )


    concession_fee_adult_resident  = models.DecimalField(
                max_digits=8,
                decimal_places=2,
                help_text="Adult (Resident)/EAC Concession fee per night (inside the park Accommodations)",
                blank=True,
                null=True
    
            )

    concession_fee_child_resident  = models.DecimalField(
                max_digits=8,
                decimal_places=2,
                help_text="Child (Resident)/EAC Concession fee per night (inside the park Accommodations)",
                blank=True,
                null=True
    
            )

    featured_image = models.ImageField(upload_to="accommodation/")

    # Empty = SafariGen's shared data. Set = typed by that company's managers/staff (Accommodation/company_rates.py):
    # only that company sees it and only its quotes use it. A company's own lodge (not in SafariGen's list).
    company = models.ForeignKey("Users.Company", on_delete=models.CASCADE, null=True, blank=True,
                                related_name="own_accommodations", help_text="Empty = SafariGen's shared data.")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name="+")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

 
    class Meta:
        verbose_name = "lodge / hotel"
        verbose_name_plural = "lodges & hotels"
        ordering = ["-is_sponsored","sponsored_priority","name"]


    def save(self, *args, **kwargs):
        if self.park_status == "InsidePark":
            if  (
                self.concession_fee_adult_non_resident is None or 
                self.concession_fee_adult_resident is None or 

                self.concession_fee_child_non_resident is None or 
                self.concession_fee_child_resident is None
                ):
               
               raise ValueError("Concession fee is required when accommodation is Inside a Park")
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name







class AccommodationSeason(models.Model):
    accommodation = models.ForeignKey(
        Accommodation,
        on_delete=models.CASCADE,
        related_name="seasons"
    ) 
    # Empty = SafariGen's shared data. Set = typed by that company's managers/staff (Accommodation/company_rates.py):
    # only that company sees it and only its quotes use it. A company's contract seasons; its rates use them.
    company = models.ForeignKey("Users.Company", on_delete=models.CASCADE, null=True, blank=True,
                                related_name="accommodation_seasons", help_text="Empty = SafariGen's shared data.")

    name = models.CharField(
        max_length=100,
        help_text="eg. High Season, Green/Low Season, Peak"
    )


    start_day = models.PositiveSmallIntegerField(help_text="Day which a season start")
    start_month = models.PositiveSmallIntegerField(help_text="Month which a season start")

    end_day = models.PositiveSmallIntegerField(help_text="Day which a season End")
    end_month = models.PositiveSmallIntegerField(help_text="Month which a season End")
    # Empty = every year. Set it to keep e.g. 2026 and 2027 rates side by side (the year the season
    # starts; Itinerary/season_match.py). A season for the tour's year wins over an every-year one.
    year = models.PositiveSmallIntegerField(
        blank=True, null=True,
        validators=[MinValueValidator(2020), MaxValueValidator(2100)],
        help_text="Empty = every year. Set it (e.g. 2027) when this year's rates differ. "
                  "For seasons over New Year, the year they start.",
    )


    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        verbose_name = "lodge season"
        verbose_name_plural = "lodge seasons"
        ordering = ['start_day','start_month']


    def __str__(self):
        yr = f" {self.year}" if self.year else ""
        return f"{self.accommodation.name}-{self.name}{yr} ({self.start_day} / {self.start_month}) - ({self.end_day} / {self.end_month})"





class AccommodationRoomType(models.Model):
    class Meta:
        verbose_name = "room type"
        verbose_name_plural = "room types"

    accommodation = models.ForeignKey(
        Accommodation,
        on_delete=models.CASCADE,
        related_name="room_type"
    ) 
    # Empty = SafariGen's shared data. Set = typed by that company's managers/staff (Accommodation/company_rates.py):
    # only that company sees it and only its quotes use it. A room the company added (e.g. a contract room name).
    company = models.ForeignKey("Users.Company", on_delete=models.CASCADE, null=True, blank=True,
                                related_name="accommodation_room_types", help_text="Empty = SafariGen's shared data.")

    name = models.CharField(
        max_length=100,
        help_text="eg. Single, Double, Twin, Triple, Family Suite"
    )
    capacity = models.PositiveSmallIntegerField(
        help_text="Max number of guests",
         blank=True,
         null=True
        )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name









class RoomRate(models.Model):
    class Meta:
        verbose_name = "room price"
        verbose_name_plural = "room prices"


    room_type = models.ForeignKey(
        AccommodationRoomType,
        on_delete=models.CASCADE,
        related_name="rates"
    )
    
    season = models.ForeignKey(
        AccommodationSeason,
        on_delete=models.CASCADE,
        related_name="rates",
        blank=True,
        null=True,
        help_text="Left empty if the price is for whole year"
    )
    # Empty = SafariGen's shared data. Set = typed by that company's managers/staff (Accommodation/company_rates.py):
    # only that company sees it and only its quotes use it. A company's own rate: its quotes use it before SafariGen's.
    company = models.ForeignKey("Users.Company", on_delete=models.CASCADE, null=True, blank=True,
                                related_name="room_rates", help_text="Empty = SafariGen's shared data.")

    meal_plan = models.CharField(
        max_length=50,
        choices=[
            ("FB", "Full Board (Breakfast, Lunch, Dinner)"),
            ("HB", "Half Board (Breakfast, Dinner)"),
            ("BB", "Bed & Breakfast"),
            ("AI", "All Inclusive"),
        ]
    )

    # Lower price some lodges give residents / East Africans. Used only when every paying traveller
    # is a resident or EAC member (Itinerary/pricing.py); otherwise the normal price.
    for_residents = models.BooleanField(
        "Resident price", default=False,
        help_text="Price for residents / East Africans. Used only when all paying travellers are residents.",
    )

    price_per_night = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        help_text="Price of room per night ($ USD)"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    def __str__(self):
        return self.room_type.accommodation.name




class AccommodationDescription(models.Model):
    class Meta:
        verbose_name = "lodge description"
        verbose_name_plural = "lodge descriptions"

    accommodation = models.ForeignKey(
                                        Accommodation, 
                                        on_delete=models.CASCADE, 
                                        related_name="accommodation_desc"
                                        )
    description = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"desc for {self.accommodation.name}"



class AccommodationImages(models.Model):
    class Meta:
        verbose_name = "lodge photo"
        verbose_name_plural = "lodge photos"

    accommodation = models.ForeignKey(
                                        Accommodation,
                                        on_delete=models.CASCADE,
                                        related_name="accommodation_images"
                                        )
    images = models.ImageField(upload_to="AccommodationImgs")
    tag = models.CharField(max_length=20, choices=[ 
        ('EXTERIOR', 'Exterior View'),
        ('ROOM', 'Bed Room'),
        ('DINING', 'Dining & Food'),
        ('POOL', 'Swimming Pool'),
        ('LOUNGE', 'Lounge & Bar'),
        ('VIEW', 'Balcony'),
    ])
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Images for {self.accommodation.name}"



# A manager's or staff member's favourite lodges (Accommodations page → heart).
# They come first in the quote builder's lodge search (Accommodation/favourites.py).
class FavouriteAccommodation(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="favourite_accommodations")
    accommodation = models.ForeignKey(Accommodation, on_delete=models.CASCADE, related_name="favourited_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "favourite lodge"
        verbose_name_plural = "favourite lodges"
        constraints = [models.UniqueConstraint(fields=["user", "accommodation"], name="unique_favourite_accommodation")]

    def __str__(self):
        return f"{self.user} ♥ {self.accommodation.name}"


# Team favourites: lodges a manager picks for the whole company (Accommodations page → "Team favourite").
# Everyone in the company sees them first in the quote builder's lodge search, with their own favourites.
class CompanyFavouriteAccommodation(models.Model):
    company = models.ForeignKey("Users.Company", on_delete=models.CASCADE, related_name="favourite_accommodations")
    accommodation = models.ForeignKey(Accommodation, on_delete=models.CASCADE, related_name="team_favourited_by")
    added_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "team favourite lodge"
        verbose_name_plural = "team favourite lodges"
        constraints = [models.UniqueConstraint(fields=["company", "accommodation"], name="unique_company_favourite_accommodation")]

    def __str__(self):
        return f"{self.company} ♥ {self.accommodation.name}"
