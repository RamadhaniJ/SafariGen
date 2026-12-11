from decimal import Decimal
from django.core.validators import MaxValueValidator, MinValueValidator
from django.core.validators import RegexValidator
from django.db import models
from django.contrib.auth.models import BaseUserManager, PermissionsMixin, AbstractBaseUser
from uuid6 import uuid7
from django.utils import timezone

# Create your models here.
# james@james.com
 
class CustomBaseUserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("Email is required")

        email = self.normalize_email(email)
        user = self.model(email = email, **extra_fields)
        user.set_password(password)
        user.save(using = self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_superuser", True)  
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_active", True)
        extra_fields.setdefault("role", CustomUserModel.UserRoles.ADMIN )

        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have a is superuser True")

        if extra_fields.get("is_staff") is not True:
                    raise ValueError("Superuser must have a is Staff True")


        return self.create_user(email=email, password=password, **extra_fields)


 

  
  

# ==========================================
HEX_COLOR = RegexValidator(r"^#[0-9A-Fa-f]{6}$", "Use a colour like #1F6B43 (# and 6 letters/numbers).")


class Company(models.Model):
    class Meta:
        verbose_name = "company"
        verbose_name_plural = "companies"

    id = models.UUIDField(primary_key=True, editable=False, default=uuid7)
    owner = models.ForeignKey(
         "CustomUserModel",
         on_delete=models.SET_NULL,
         blank=True,
         null=True,
         related_name="owned_companies"
    )
    name = models.CharField(max_length=250)
    email = models.EmailField(blank=True, null=True)
    phone_number = models.CharField(max_length=20, blank=True, null=True)

    logo = models.ImageField(upload_to='CompanyLogo/', blank=True, null=True)
    website = models.URLField(blank=True, null=True)
    country = models.CharField(max_length=60, blank=True, null=True)
    about = models.TextField( blank=True, null=True)

    # Contact details shown to guests (quote page footer and PDF). Optional.
    address = models.CharField(max_length=255, blank=True, default="",
                               help_text="Office address, e.g. 'Sekei Rd, Arusha'")
    whatsapp_number = models.CharField(max_length=20, blank=True, default="")

    # Pricing used for this company's quotes.
    vehicle_rate_per_day = models.DecimalField(
        "vehicle price per day (USD)",
        max_digits=10, decimal_places=2, blank=True, null=True,
        help_text="Price for one safari vehicle per day (USD). Leave empty to use the SafariGen default.",
    )

    # Brand colours for this company's guest itinerary (web page and PDF).
    # Hex like "#1F6B43". Empty = SafariGen's default look.
    brand_primary_color = models.CharField(
        "main brand colour", max_length=7, blank=True, default="",
        validators=[HEX_COLOR],
        help_text="Buttons, highlight boxes and the route on the map. Hex, e.g. #1F6B43. Empty = default.",
    )
    brand_secondary_color = models.CharField(
        "second brand colour", max_length=7, blank=True, default="",
        validators=[HEX_COLOR],
        help_text="Smaller accents: labels, icons, lines. Hex, e.g. #5DBB82. Empty = default.",
    )

    # Look of this company's guest web page: layout, background, text colours and heading font.
    # Brand colours above still apply on top of any style.
    QUOTE_STYLE_CHOICES = [
        ("dusk", "Dusk: cinematic layout, dark page (default)"),
        ("ivory", "Ivory: journal layout, warm light page, serif titles"),
        ("clean", "Clean: timeline layout, bright light page"),
    ]
    quote_style = models.CharField(
        "guest page style", max_length=20, choices=QUOTE_STYLE_CHOICES, default="dusk",
        help_text="Layout and look of the guest web page. Brand colours apply on top of it.",
    )

    # "Request a safari" card that the company puts on its own website
    # (Clients/request_card.py). Off until the manager turns it on.
    request_card_enabled = models.BooleanField(
        "website request card on", default=False,
        help_text="Guests can send trip requests from the card on the company's website.",
    )

    # Terms on quotes (guest page "Price details" and the PDF), edited in the manager menu
    # → Quote terms (ManagerPages/QuoteTerms). Empty texts use SafariGen's defaults
    # (Itinerary/quote_terms.py). Lines the quote itself proves (nights, parks, vehicle,
    # meals, activities) are added automatically.
    quote_included = models.TextField(
        "always included", blank=True, default="",
        help_text="One item per line, added after the items worked out from each quote. Empty = default list.",
    )
    quote_excluded = models.TextField(
        "not included", blank=True, default="",
        help_text="One item per line. Empty = default list.",
    )
    deposit_percent = models.PositiveSmallIntegerField(
        "deposit (%)", default=30, validators=[MaxValueValidator(100)],
        help_text="Share of the grand total paid to confirm a booking. 0 = no deposit (full payment on confirmation).",
    )
    balance_due_days = models.PositiveSmallIntegerField(
        "balance due (days before arrival)", default=30,
        help_text="The rest is due this many days before the tour starts.",
    )
    payment_methods = models.TextField(
        blank=True, default="",
        help_text="One method per line, e.g. 'Bank transfer'. Empty = default list.",
    )
    cancellation_terms = models.TextField(
        blank=True, default="",
        help_text="Cancellation and late-payment policy shown to guests. Empty = default text.",
    )

    # Guests also see prices in this currency, approximately ("$5,000 (≈ €4,600)"). Quotes stay in US dollars.
    guest_currency = models.CharField(
        "guest currency", max_length=3, blank=True, default="",
        choices=[("", "US dollars only"), ("EUR", "Euro (EUR)"), ("GBP", "British pound (GBP)"),
                 ("CHF", "Swiss franc (CHF)"), ("AUD", "Australian dollar (AUD)"), ("CAD", "Canadian dollar (CAD)"),
                 ("ZAR", "South African rand (ZAR)"), ("KES", "Kenyan shilling (KES)"),
                 ("TZS", "Tanzanian shilling (TZS)")],
        help_text="Also show guests the price in this currency, as an approximate amount.",
    )
    guest_currency_rate = models.DecimalField(
        "rate (1 USD =)", max_digits=12, decimal_places=4, null=True, blank=True,
        validators=[MinValueValidator(Decimal("0.0001"))],
        help_text="How much of that currency one US dollar buys, e.g. 0.92 for euros. Update it when the rate moves.",
    )

    # Social media links shown to guests. Leave empty to hide.
    facebook_url = models.URLField(blank=True, default="")
    instagram_url = models.URLField(blank=True, default="")
    tiktok_url = models.URLField(blank=True, default="")
    youtube_url = models.URLField(blank=True, default="")
    twitter_url = models.URLField(blank=True, default="", help_text="X (Twitter) profile link")
    threads_url = models.URLField(blank=True, default="")
     
    # Verification Docs
    certificate_of_incorporation = models.FileField(upload_to="CompanyDocs/Incorporation/", blank=True, null=True)
    tax_id_certificate = models.FileField(upload_to="CompanyDocs/TaxId/", blank=True, null=True)
    tax_id_number = models.CharField(max_length=60, blank=True, null=True)

    status = models.CharField(max_length=10, choices=[
                                                  ("PENDING","Pending"),
                                                  ("VERIFIED","Verified"),
                                                  ("REJECTED","Rejected"),
                                             ], default='PENDING')
 
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    SOCIAL_FIELDS = [
        ("Facebook", "facebook_url"),
        ("Instagram", "instagram_url"),
        ("TikTok", "tiktok_url"),
        ("YouTube", "youtube_url"),
        ("Twitter", "twitter_url"),
        ("Threads", "threads_url"),
    ]

    def social_links(self):
        """[{name, url, handle}] for the links this company has filled in."""
        links = []
        for name, field in self.SOCIAL_FIELDS:
            url = (getattr(self, field, "") or "").strip()
            if not url:
                continue
            handle = url.rstrip("/").split("/")[-1].split("?")[0]
            links.append({"name": name, "url": url, "handle": handle if handle.startswith("@") else f"@{handle}"})
        return links

    def __str__(self):
        return self.name


 













 # MANAGER CAN ONLY REGISTER?.


class CustomUserModel(AbstractBaseUser, PermissionsMixin):
     class Meta:
          verbose_name = "user account"
          verbose_name_plural = "user accounts"

     class UserRoles(models.TextChoices):
          ADMIN = "ADMIN", "Admin"
          MANAGER = "MANAGER", "Manager"
          STAFF = "STAFF", "Staff"

     id = models.UUIDField(primary_key=True, editable=False, default=uuid7)

     companies = models.ManyToManyField(
          Company,
          related_name="manager_companies",
          blank=True,
     )
 

     full_name = models.CharField(max_length=200, blank=True, null= True)
     email = models.EmailField(unique=True) # Official email. 

 

     role = models.CharField(
            max_length=20, 
            choices=UserRoles.choices,
            default=UserRoles.MANAGER
            ) 
     
     status = models.CharField(max_length=10, choices=[
          ("Banned", "Banned"),
          ("Active", "Active"),
     ],
       default='Active'
    )
     
     reasons = models.TextField(blank=True, null=True)
     joined_at = models.DateTimeField(auto_now_add=True)



     created_by = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null= True,
        blank = True,
        related_name="team_members"
     )


     current_session_id = models.UUIDField( blank=True, null=True)
     is_active = models.BooleanField(default=False)
     is_staff = models.BooleanField(default=False)

     objects = CustomBaseUserManager()

     USERNAME_FIELD = "email"
     REQUIRED_FIELDS = ["full_name"]


     def __str__(self):
          return self.email



class UserEmailOTP(models.Model):
     class Meta:
          verbose_name = "email code"
          verbose_name_plural = "email codes"

     id = models.UUIDField(default=uuid7, primary_key=True, editable=False)
     user = models.ForeignKey(CustomUserModel, related_name="email_otps", on_delete=models.CASCADE, blank=True, null=True)
      
     otp_code = models.CharField(max_length=20)
     attempts = models.PositiveSmallIntegerField(default=0) 
     MAX_ATTEMPTS = 5

     is_used = models.BooleanField(default=False)
     expired_at = models.DateTimeField()
     created_at  = models.DateTimeField(auto_now_add=True)

     def __str__(self):
        email = self.user.email if self.user else "Unknown User"
        return f"OTP for {email} (Expires: {self.expired_at})"


     @property
     def is_expired(self):
          return timezone.now() > self.expired_at



 

class ManagerProfile(models.Model):
     id = models.UUIDField(default=uuid7, primary_key=True, editable=False)

     user = models.OneToOneField(CustomUserModel, on_delete=models.CASCADE, related_name="manager_profile")


     phone_number = models.CharField(max_length=20, null = True, blank=True)
     about_me = models.TextField(blank=True, null=True)
     avatar = models.ImageField(upload_to="Profiles/", blank=True, null=True)


     created_at = models.DateTimeField(auto_now_add=True)
     updated_at = models.DateTimeField(auto_now=True)

     
     def __str__(self):
          return f"{self.user.email} (Manager)"
 


class StaffProfile(models.Model):
     id = models.UUIDField(default=uuid7, primary_key=True, editable=False)

     user = models.OneToOneField(CustomUserModel, on_delete=models.CASCADE, related_name="staff_profile")



     phone_number = models.CharField(max_length=20, null = True, blank=True)
     avatar = models.ImageField(upload_to="StaffProfiles/", blank=True, null=True)
     about_me = models.TextField(blank=True, null=True)
 
     created_at = models.DateTimeField(auto_now_add=True)
     updated_at = models.DateTimeField(auto_now=True)

     
     def __str__(self):
          return f"{self.user.email}"

 

