from decimal import Decimal
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models
from django.core.exceptions import ValidationError

# Create your models here.
 

class Destination(models.Model):
    name = models.CharField(max_length=240)
    location = models.CharField(max_length=200, blank=True, null=True)

    location_latitude = models.DecimalField(max_digits=9, decimal_places=6, blank=True, null=True)
    location_longitude = models.DecimalField(max_digits=9, decimal_places=6, blank=True, null=True)

    featured_img = models.ImageField(upload_to="featuredImg/")
    # Needed when the photo is free to use only with the photographer named (e.g. CC BY / CC BY-SA from
    # Wikimedia Commons). Shown to guests in "Photo credits" on the web page and the PDF. Empty = own photo.
    featured_img_credit = models.CharField(
        "Photo credit", max_length=200, blank=True, default="",
        help_text="Only for photos that must name the photographer, e.g. "
                  "\"D. Msirikale, CC BY-SA 4.0, via Wikimedia Commons\". Leave empty for your own photos.",
    )

    destination_type = models.CharField(
        max_length=20,
        choices=[ 
            ("City","City"),
            ("Park","Park"),
            ("Beach","Beach"), 
            ("Mountain","Mountain"),
        ],
        help_text="eg. City (Arusha), Park (Serengeti), Beach (Zanzibar), Mountain (Mt Kilimanjaro)"
    )

    # VAT added on top of this destination's park & rescue fees (the fees are typed before VAT).
    # Set 0 when the fees typed already include VAT.
    vat_percent = models.DecimalField(
        "VAT % on park & rescue fees",
        max_digits=5, decimal_places=2, default=Decimal("18.00"),
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="Added on top of the park and rescue fees on quotes, as its own line. "
                  "18 = Tanzania VAT. Set 0 if the fees below already include VAT.",
    )

    # Empty = SafariGen's shared list. Set = added by that company in its Content Library
    # (Itinerary/content_library.py, "Create a new destination …"): only that company sees it and can use it.
    # Companies add towns/areas and beaches only (no park fees), so their quotes still price correctly.
    company = models.ForeignKey("Users.Company", on_delete=models.CASCADE, null=True, blank=True,
                                related_name="own_destinations", help_text="Empty = shared with every company.")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self): 
        return self.name


def visible_destinations(queryset, user):
    """SafariGen's shared destinations plus the ones the user's companies added."""
    from django.db.models import Q
    from Accommodation.favourites import companies_of
    return queryset.filter(Q(company__isnull=True) | Q(company__in=companies_of(user)))




class DestinationSeason(models.Model):
    destination = models.ForeignKey(
        Destination,
        on_delete=models.CASCADE,
        related_name="destination_season"
    ) 
    season_name = models.CharField(
        max_length=20, help_text="eg. High Season, Low Season, Peak Season. .."
    )
    start_day = models.PositiveSmallIntegerField(help_text="Day where season start", blank=True, null=True)
    start_month = models.PositiveSmallIntegerField(help_text="Month where season start", blank=True, null=True)

    end_day = models.PositiveSmallIntegerField(help_text="Day where season end", blank=True, null=True)
    end_month = models.PositiveSmallIntegerField(help_text="Month where season end", blank=True, null=True)
    # Empty = every year. Set it to keep e.g. 2026 and 2027 rates side by side (the year the season
    # starts; Itinerary/season_match.py). A season for the tour's year wins over an every-year one.
    year = models.PositiveSmallIntegerField(
        blank=True, null=True,
        validators=[MinValueValidator(2020), MaxValueValidator(2100)],
        help_text="Empty = every year. Set it (e.g. 2027) when this year's rates differ. "
                  "For seasons over New Year, the year they start.",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


    def clean(self):
        if None in (self.start_month, self.end_month, self.start_day, self.end_day):
            return
        if not (1 <= self.start_month <= 12) or not (1 <= self.end_month <= 12):
            raise ValidationError("Month values must be between 1 and 12.")

        if not (1 <= self.start_day <= 31) or not (1 <= self.end_day <= 31):
            raise ValidationError("Day values must be between 1 and 31.")
        


    def __str__(self):
        yr = f" {self.year}" if self.year else ""
        return f"{self.season_name}{yr} ({self.start_day}/{self.start_month} - {self.end_day}/{self.end_month})"










class DestinationFee(models.Model):
    class Meta:
        verbose_name = "park / rescue fee"
        verbose_name_plural = "park & rescue fees"

    destination = models.ForeignKey(
        Destination,
        related_name="destination_fee",
        on_delete=models.CASCADE
    )
    seasons = models.ForeignKey(
        DestinationSeason,
        on_delete=models.CASCADE,
        related_name="fee_seasons"
    )

    residency_label = models.CharField(
            max_length=15,
            choices=[
                ("NON_RESIDENT","Non Resident"),
                ("RESIDENT","Resident"),
                ("EAC_MEMBER","EAC Member"),
            ]
        )

    fee_category = models.CharField(
        max_length=20,
        choices=[
            ("ParkFee","Park Fee"),
            ("RescueFee","Rescue Fee"),
        ]
    )




    # ------------FEE------------------
    adult_fee = models.DecimalField(
            decimal_places=2,
            max_digits=10,
            blank=True,
            null=True,
        )
    
    child_fee = models.DecimalField(
                decimal_places=2,
                max_digits=10,
                blank=True,
                null=True,
        )


    

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


    def clean(self):
        from django.core.exceptions import ValidationError
        if self.seasons and self.seasons.destination.destination_type in ["Park","Mountain"]:
            if self.adult_fee <= 0 or self.adult_fee is None:
                raise ValidationError("For Parks and Mountains, adult fee price must be greater than 0.")


    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.get_residency_label_display()}-{self.adult_fee}"
  
    








class DestinationDescription(models.Model): 
    destination = models.ForeignKey(
                                Destination,
                                on_delete=models.CASCADE,
                                related_name="destination_desc"
                            )
    context_type = models.CharField(max_length=50, choices=[
            ("START", "Start / Welcome"),
            ("CENTER", "Center / In-Transit"),
            ("END", "End / Farewell"),
    ])
     
    content = models.TextField(help_text="description about the destination")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.destination.name





class DestinationImage(models.Model):
    destination = models.ForeignKey(
        Destination,
        on_delete=models.CASCADE,
        related_name="destination_images"
    )

    images = models.ImageField(upload_to="destination/")
    tag = models.CharField(max_length=20, choices=[
        ("Arrival","arrival"), 
        ("Wildlife","wildlife"),
        ("Hotel","hotel"),
        ("Sunset","sunset"),
    ], blank=True, null=True)
    caption = models.CharField(max_length=200, blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Destination {self.destination.name}"
    



