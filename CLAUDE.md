# SafariGen

A SaaS for safari tour operators: build day-by-day itineraries, price them
automatically, send quotes and generate PDFs.

- **Backend:** Django 6.1 + Django REST Framework, in `backend/`
- **Frontend:** React 19 + Vite + Tailwind, in `frontend/`
- **Production frontend:** https://app.safarigen.io

## Working with the owner

- The owner is not a full-time developer. Explain every change in plain
  language: what changed, why, and what it means for operators and guests.
- **Ask before anything risky**: database migrations, deleting data or files,
  changing prices or pricing rules, anything touching production, auth, or
  secrets. Committing and pushing also need a yes.
- Work on a new git branch per issue. Never commit to `main` directly.
- Never commit `.env` files or secrets. Use `.env.example` for documentation.
- Code comments are a mix of English and Swahili. Keep that as you find it.

## Known issues (from the code review, in priority order)

1. ~~`DEBUG = True` and `ALLOWED_HOSTS = ['*']` hard-coded in settings.~~
   Fixed on branch `fix/debug-allowed-hosts-from-env`: both are now read from
   the environment (`backend/backend/env.py`). DEBUG defaults to off.
   ALLOWED_HOSTS defaults to `app.safarigen.io, localhost, 127.0.0.1, [::1]`.
   In production nginx serves `/media/` and `/static/` itself, so DEBUG off
   doesn't affect images or admin CSS.
2. There were no automated tests. Pricing tests now live in `backend/Itinerary/tests.py`.
3. ~~Pricing calculated in several places.~~ Fixed on branch `fix/single-pricing-source`:
   `compute_pricing()` in `Itinerary/pricing.py` is the only calculation. Saving uses it, and
   the builder/edit screens call `POST /api/itinerary/price-preview/` (`Itinerary/price_preview.py`),
   which runs the same function without saving. `useItineraryPrice.js` no longer calculates;
   it sends the days (built by `Helpers/buildDaysPayload.js`) and shows the result.
   The per-destination/lodge fee hints in the pickers (`calculated_park_fee`,
   `calculated_concesion_fee`) are still estimates by tour start date; totals don't use them.
4. ~~Silent wrong prices.~~ Fixed on branch `fix/no-guessed-prices`: the engine never guesses.
   A room with no rate for the night's season and no all-year rate, a park/mountain with no
   park fee (or a mountain with no rescue fee) for a travelling guest type or season, an empty
   child fee when children travel, or no vehicle price (company or default) is listed in
   `PricingResult.missing`. Saving raises `MissingPricesError` (the create/edit APIs answer 400
   with `missing_prices`, nothing is saved); the live price shows them in red and Save is
   refused; re-pricing keeps the old price and reports them. A genuine all-year rate is still used.
5. ~~Seasons have no year.~~ Fixed on branch `fix/season-years`: `AccommodationSeason.year` and
   `DestinationSeason.year` (empty = every year; set = only that year, the year the season starts, so
   "20 Dec – 5 Jan 2026" runs into Jan 2027). `pick_season()` in `Itinerary/season_match.py` (used by pricing and
   the picker fee hints) prefers a season dated for the night's year over an every-year one; an `ALL_YEAR` park
   season with a year wins over one without. The price grid lists gaps per year from this year on.
   Next year's rates: add new seasons with the year (and their prices); existing quotes keep their saved prices.
6. ~~Vehicle pricing is one global row.~~ Fixed on branch `fix/vehicle-price-per-company`:
   `Company.vehicle_rate_per_day`, set in Company → Edit → Pricing or the admin. The
   global `ConfigurationData` row is now only the default for companies without one.
   Its two transit fee fields are unused (transit fees are set per activity).
   Changing a company's vehicle price re-prices its open quotes automatically (signal in
   `Users/signals.py` → `reprice_company_quotes()` in `Itinerary/pricing.py`): current
   versions only, not ACCEPTED/REJECTED/ARCHIVED; commission % and route map are kept.
   A frozen quote that's reopened (back to DRAFT/SENT/CHANGES_REQUESTED, or made current
   again) is re-priced at that moment (`Itinerary/signals.py`), so it never keeps a stale rate.
   Other rate changes (default vehicle price, lodge rates, park fees) don't re-price saved
   quotes; use Admin → Itineraries → "Recalculate prices with current rates".
7. SQLite is the configured database. It should move to PostgreSQL.
8. About 530 lines of commented-out old engine at the top of `Itinerary/pricing.py`,
   plus stray files: `Itinerary/testonly.py`, `Itinerary/test.py`,
   `Itinerary/test_compress.py`, `Accommodation/models_v2.py` (all commented
   out), and `Destinations/tests.py` (contains a copy of a view, not tests).
   The commented-out first copy of `useItineraryPrice.js` is the same kind of leftover.

Other things noticed while reading (not yet fixed):
- `Itinerary/test.py` fails to import (`PricingSnapshotSerializer` undefined),
  so a plain `manage.py test` reports 1 error. Run `manage.py test Itinerary.tests` until it is removed.
- `REACT_PRINT_URL` is read by `pdf_view.py` (expects `.../print`) and
  `pricing_pdf.py` (expects the bare site URL and adds `/print/...`). One value
  can't satisfy both.
- `is_eac_country` matches by substring, so "Sudan" and "Congo" count as EAC
  members (pinned in tests as current behaviour).
- `FRONTEND_URL`, CORS and CSRF origins are hard-coded in settings.
- The guest preview API (`PreviewClientSafariItineraryView`) crashes with a 500
  when the client has no company (`get_company_logo` in `Itinerary/Serializer.py`
  assumes one).
- The pricing PDF (`pricing_pdf.py`) is rendered with the caller's cookies
  and its endpoint has no permission check. Don't cache it until that's sorted.
- Photo credits: `Destination.featured_img_credit` (Admin → Destinations → General, "Photo credit") for free photos
  that must name the photographer (CC BY / CC BY-SA, e.g. from Wikimedia Commons). The guest data sends
  `photo_credits` (one line per destination of the quote with a photo and a credit); the guest web page shows them
  at the bottom of the contact footer (`FooterSection5.jsx`) and each PDF style on its back cover (`PhotoCredits`
  in `PdfPage/Styles/common.jsx`). Never use such a photo without filling in its credit.
- Guest-facing company details (address, WhatsApp, six social links) live on
  `Company` and are edited in Companies → Edit company (or the admin). Never
  hard-code another company's details as a fallback: hide the item when the
  company's own value is empty.
- Company brand colours: `Company.brand_primary_color` / `brand_secondary_color` (hex, empty =
  default look), set in the manager menu → Style design (or the admin). The guest web
  page and the guest PDF read them from `client_info.company_brand_primary/secondary`;
  `frontend/src/SafariPreview/brand.js` turns them into CSS variables, and Tailwind has the colours
  `brand`, `brand-dark`, `brand2`, `brand2-light` (`tailwind.config.js`). Use those instead of
  hard-coded greens/golds on guest-facing pages. Defaults: web page green, PDF gold.
- Guest web page styles: `Company.quote_style` = `dusk` (default: Cinematic layout, dark), `ivory`
  (Journal layout: framed cover, serif titles, stacked photos, lodge overview; `DigitalPage/Layouts/JournalLayout.jsx`)
  or `clean` (Timeline layout: full-width cover, days along a line; `Layouts/TimelineLayout.jsx`;
  shared pieces in `Layouts/shared.jsx`), picked in the manager menu → Style design
  (`ManagerPages/StyleDesign/StyleDesign.jsx`, together with the brand colours)
  (or the admin). Sent as `client_info.company_quote_style`; `frontend/src/SafariPreview/looks.js`
  turns it into CSS variables read by `C` in `Cinematic/cinematic.js` and the Tailwind colours
  `page`, `panel`, `band`, `fg`, `fg-strong`, `fg-muted`. Text on photos stays white in every style.
  Use those instead of hard-coded charcoal/white on the guest web page.
- Guest PDF per style: `/print/<client>/<version>` renders `SafariPreview/PdfPage/Styles/PdfStyled.jsx`, which picks
  its own design per `quote_style` (they don't copy the web page): `DuskPdf.jsx` (dark travel magazine, Playfair
  Display), `IvoryPdf.jsx` (heritage field journal: arches, roman numerals, ledger, postcards; Cormorant/EB Garamond),
  `CleanPdf.jsx` (Swiss grid: big figures, route strip, time-of-day columns; Inter Tight/Inter). Content comes from
  `pdfModel.js`; page rules and shared pieces from `common.jsx`. Pages have no top margin and a bottom margin for the
  footer (`pdf_footer_html()` in `Itinerary/pdf_view.py`); `.pad` repeats its top padding on continued pages
  (box-decoration-break: clone), so a page can open with a full-bleed photo; covers use the named page `full`.
  The design's Google fonts load on the print page only; `DownloadPdf.jsx` waits for them before `__PDF_READY__`.
  Sections marked `data-fit` (each day, price page …) are measured before printing (`fitSheets()` in `common.jsx`):
  if one is a little too tall, its `data-fit-drop` extra photo is hidden, then it is shrunk to fit (CSS zoom, min 0.8). `?style=&primary=&secondary=` previews other looks.
  Included/not included and terms come from `quote_terms` (see Quote terms below; `pdfModel.js` keeps fallbacks). The old `PdfPage/PdfSections/*` are unused.
  Bump `PDF_CACHE_VERSION` after changing the PDF design (now 12).
  Style design shows each style as the company's latest quote in a small frame: `GET
  /api/itinerary/style-sample/<company_id>/` finds the quote, and the guest page accepts
  `?style=&primary=&secondary=&embed=1` to show other styles/colours without saving (`embed=1`
  also skips the sign-in check, like `/print` pages, and hides staff buttons).
- Preview & Edit (quote builder step 3, `GlobalShare/Itinerary/PreviewEdit/PreviewEditPage.jsx`, route
  `…/quotes/preview-edit/<clientId>/<versionId>`): after saving days (create or edit) staff land here, see the
  guest page in a frame (`?embed=1`) and change, per quote, the tour title, a letter under the cover
  (`client_info.cover_intro`), the cover photo, and each day's story/photos and lodge text/photos. Photos come from
  the library, or staff upload their own ("Upload a photo" in each photo list; `Itinerary/company_photos.py`, API
  `POST /api/itinerary/content/<version_id>/photos/`): saved as `CompanyPhoto` of the quote's company (cover,
  destination or lodge), offered again in that company's quotes ("Yours"), never to other companies; turned upright
  and saved as JPEG without EXIF (uploads arrive 1200 px wide from the image middleware). Admin → Company photos; the bin on a "Yours"
  photo deletes it (`DELETE /api/itinerary/company-photos/<id>/`, any member of that company; 409 with the count when
  quotes use it, `?confirm=1` takes it out of them too, they fall back to their other photos or automatic). Stored in `ItineraryVersion.content_edits` (`Itinerary/content_edits.py`, API
  `GET/PUT /api/itinerary/content/<version_id>/`), applied to the guest page and PDF data, and copied to the next
  version; a day's edit is ignored once that day gets another destination (lodge edits: another lodge).
- Confirm booking (guest page buttons → `ConfirmBookingDialog.jsx` → `POST /api/itinerary/confirm-booking/<client_request_id>/<version_id>/`,
  `Itinerary/booking.py`, no sign-in): marks the version ACCEPTED (price frozen), emails the company (company email, else
  the owner's; copy to the quote's creator; reply goes to the guest) and sends the guest a copy. Clicking an accepted quote
  again sends nothing. If the company email fails nothing is saved (502). Emails go out from `DEFAULT_FROM_EMAIL`
  (Gmail SMTP, `EMAIL_HOST_USER`/`EMAIL_HOST_PASSWORD`), shown with the company's name.
- SafariGen's own look (staff/manager app, admin, sign-in code and company booking emails): olive `#50583A`,
  sage `#E5EBCF`, charcoal `#25291E`, white; lighter accent `#C9D49A` on dark backgrounds. Text on olive is white.
  The icon is `frontend/public/safarigen-icon.svg` (PNG sizes beside it; `Component/BrandMark.jsx` in the app,
  `backend/static/safarigen/` for the admin, `icon-192.png` on the web app for emails). The admin colours are
  `UNFOLD["COLORS"]` (primary = olive, base = olive-tinted greys). Guest pages, guest PDFs and emails sent in a
  company's name keep the company's own colours, not these.
- Manager and staff dashboards (`GlobalShare/Dashboard/DashboardHome.jsx`, used by `ManagerPages/DashBoard.jsx` and
  `StaffPages/Dashboard.jsx`) read `GET /api/itinerary/dashboard-stats/` (`Itinerary/dashboard_stats.py`): figures for
  the user's companies (latest version of each quote only), a `me` block for their own quotes, and for managers a
  team table (last 90 days). "Booked" = ACCEPTED, dated by the version's last update; months count by request date.
- Website request card: a "Plan your safari" form a company puts on its own website (iframe of `/request/<company_id>`,
  `frontend/src/RequestCard/RequestCardPage.jsx`, no sign-in, company's brand colour). Switched on per company
  (`Company.request_card_enabled`) in the manager menu → Website card (`ManagerPages/RequestCard/RequestCardSettings.jsx`,
  shows the code to paste and a link). Backend `Clients/request_card.py`: public `GET/POST /api/clients/request-card/<id>/`
  (404 when off; honeypot field `website`; limits 5 per sender per hour, 3 per guest email and 200 per company per day,
  counted in the database). Each request is saved as `WebsiteRequest`, the guest becomes a client of the company
  (source "Website") with a tour request and travellers, the company is emailed (reply goes to the guest) and the guest
  gets a copy. A guest whose email already belongs to another company's client is saved with a note instead
  (`ClientInformation.email` is unique across all companies). Staff and managers follow them up in Website requests
  (`GlobalShare/WebsiteRequests/WebsiteRequestsPage.jsx`, `GET /api/clients/website-requests/`, PATCH status
  NEW/IN_PROGRESS/DONE/SPAM); dashboards show a notice for new ones. No prices are shown to guests.
- Activities and optional meals per day of a stay: `Activity.day_offset` and `OptionalMeal.day_offset` (0 = first day
  of a multi-night stay, kept inside the stay when saved). The quote builder and edit screens show one list per day for
  each (`GlobalShare/Itinerary/StayActivities.jsx`, reused for meals); guest pages and PDFs label optional meals and
  extras with their day ("Day 4") and list them in day order.
  The guest data sends each day's dates (`day_dates`); the guest web page (`activityRows` in `Layouts/shared.jsx`, used by
  all three layouts) and the PDF (`momentsOf` in `pdfModel.js`) list activities under "Day 4 · Sun 14 Feb". Prices don't
  depend on the day. Activities and meals saved before this change sit on the stay's first day.
- Quote terms: what a quote includes, how guests pay and its optional extras. `Itinerary/quote_terms.py`
  (`build_quote_terms`) mixes facts from the itinerary (nights per lodge, park/rescue/concession fees only when the
  quote has them, vehicles × days, meal counts, included activities, optional activities and meals with day and price)
  with the company's own terms: `Company.quote_included`, `quote_excluded`, `deposit_percent`, `balance_due_days`,
  `payment_methods`, `cancellation_terms` (empty = defaults in that file, naming no company), edited in the manager
  menu → Quote terms (`ManagerPages/QuoteTerms/QuoteTermsSettings.jsx`, tabs) or the admin. Deposit and balance amounts
  come from the saved grand total; if the balance date has passed, guests are asked to pay in full. Sent as
  `quote_terms` in the guest preview data; staff can hide or add included/not included lines for one quote in
  Preview & Edit → "Included & not included" (`content_edits["terms"]`, e.g. flights); shown in the guest page's "Price details" panel
  (`DigitalPage/SubSections/SideBar-Pricing.jsx`, tabs) and the PDF price pages. No prices change.
- Guest currency: `Company.guest_currency` (EUR, GBP …, empty = US dollars only) and `guest_currency_rate` (1 USD = …,
  typed by the company), in the manager menu → Quote terms → Payment terms (or the admin). Sent as
  `client_info.company_currency` = {code, rate} only when both are set; `frontend/src/SafariPreview/currency.js`
  (`approx`, `approxNote`) shows "≈ €4,600" under the total and per-person price in Price details and the PDF, with a
  note that it's approximate. Quotes, deposits and payments stay in US dollars; no prices change.
- Favourite accommodations: each manager or staff member hearts lodges on the Accommodations page (menu → Sales →
  Accommodations, `GlobalShare/Accommodations/AccommodationsPage.jsx`: search, type/location/inside-park filters, "My
  favourites" tab). Stored per user as `FavouriteAccommodation` (`Accommodation/favourites.py`; APIs
  `GET accommodation/library/`, `POST/DELETE accommodation/favourites/<id>/`). In the quote builder's lodge box
  (`GlobalShare/Components/Accommodation.jsx`) favourites come first in search results, show as soon as the empty box
  is clicked (`?favourites=1`), and can be hearted from the list. No prices change.
  Team favourites: a manager of a company picks lodges for everyone in it ("Add for the team" on the same page, "Team
  favourites" tab; `CompanyFavouriteAccommodation`, API `POST/DELETE accommodation/team-favourites/<company_id>/<id>/`, only
  managers of that company). Staff see them marked "Team favourite"; in the builder they come first with "Team" next to them,
  together with the user's own (`favourite_kind` mine/team/both). The heart in the builder only changes the user's own list.
- Company lodges and company rates (menu → Accommodations, managers and staff; `Accommodation/company_rates.py`,
  `LodgeFormPage.jsx`, `LodgeRatesPage.jsx`): "Add your own lodge" for one SafariGen doesn't have (listed in the
  "Company lodges" tab, `?tab=own`), and "Add your own rates"
  on any lodge (the company's contract seasons, extra rooms, a price grid room × meal plan × season, normal/resident).
  `company` on `Accommodation`, `AccommodationSeason`, `AccommodationRoomType`, `RoomRate` (empty = SafariGen's shared data):
  only that company sees them and only its quotes use them. Pricing (`_room_rate_for` in `Itinerary/pricing.py`): the
  quote's company's own rate first (its seasons, then its all-year rate), else SafariGen's rate and seasons, also for rooms
  or seasons the company didn't type ("| Your company rate" in the breakdown). Saving re-prices the company's open quotes
  using the lodge (not ACCEPTED/REJECTED/ARCHIVED). A lodge or room used in a quote can't be deleted. The admin price grid and
  "Made by" columns show SafariGen's rows only / who made each. APIs `accommodation/company/<company>/lodges/[<id>/[rates/]]`.
- Custom activities and places: in the quote builder's activity window, typing an activity that isn't on the list offers
  "Create a new activity named …" (or as a transfer, from → to); the place box lists places, destinations and lodges and
  offers "Add a new place named …" (`Activities/custom.py`, APIs `POST activities/custom/activity-type/` and
  `custom/place/`; existing names are reused, any case). They're saved with `company` = the user's company (owned first,
  else the first they work for): that company sees them in its searches, other companies don't; `company` empty = SafariGen's
  shared list (Admin → activity types / places, "Made by" column). A custom activity has no fee per vehicle; its price is
  typed on the day as usual. The activity and optional-meal windows are shown over the whole page (`createPortal`).
- Guest opens: each time a guest opens a quote's live web page it's saved as `GuestQuoteOpen` (`Itinerary/guest_opens.py`;
  the page calls `POST /api/itinerary/guest-open/<client_request_id>/<version_id>/`). Two links to the same page:
  the guest link (plain, used in emails and "Copy guest link") is counted; the team link (`?team=1`, used by every
  button in the app, `frontend/src/SafariPreview/guestLinks.js`) is not. Signed-in members of the quote's company
  (checked from the sign-in cookies, also when the access token expired), `?embed=1`, the PDF renderer and the same
  browser within 30 minutes aren't counted either. The quotes list shows "Opened 3× · last 7 hours ago" per version
  (`guest_opens` in the list API, hover for the last 5 opens).
- Quote emails to guests ("Email the quote" opens the New quote design, "Follow up" the follow-up; both in a
  quote's "…" menu, `GlobalShare/Itinerary/List/Emails/SendEmail.jsx`):
  staff pick a design (new quote, updated quote, follow-up) and edit the subject and a plain-text message; the server
  wraps it in the company's design (`Communication/quote_email.py`: logo or name on the brand colour, cover photo, trip
  card, "View your safari" button to the counted guest link, sender signature and the company's own contact details;
  the follow-up is a short letter: no cover photo, a one-line trip reference, a smaller button).
  APIs: `GET communications/quote-email/<client_request_id>/<version_id>/` (designs with texts written for the quote),
  `POST …/preview/` (the HTML), `POST communications/send-email/quote/<client_request_id>/<version_id>/`. Sent from
  `DEFAULT_FROM_EMAIL` shown with the company's name; replies go to the sender. The `EmailTemplate` rows in the admin are
  no longer used by the app (the old rich-text editor dropped their links and layout). `Emails/RichEditor.jsx` is unused.
- Alternative lodges: up to two other lodges per day, each with its own rooms, picked under the day's lodge in the
  quote builder and edit screens (`GlobalShare/Itinerary/AlternativeLodges.jsx`, "Add an alternative lodge"). Stored as
  `AlternativeAccommodation` + `AlternativeRoom` (`Itinerary/alternatives.py` checks and saves them: not the day's own
  lodge, SafariGen's or the quote's company's lodge, rooms of that lodge). They don't change the quote's price: the engine
  (`_price_alternatives` in `pricing.py`) prices the whole quote again with that day's lodge and rooms swapped and saves the
  difference of the grand total (commission and discount included) as `price_difference`; missing rates of an alternative
  block saving like any other ("Alternative for day 3: …"). The live price returns `alternatives` per day. Guests see them
  under the day's lodge ("Prefer another lodge? You could also stay at", `AlternativeStays` in `Layouts/shared.jsx`, with
  "+ $550" / "Saves $176" on the trip total) and on an "Alternative stays" page in each PDF style (`m.alternatives` in
  `pdfModel.js`). Fixed with it: the live price ignored the day's meals when choosing the lodge's meal plan
  (`included_meals` in `price_preview.py`), and the edit screen saved every room as quantity 1 (it sent `quantity` but
  rooms carry `number`); quotes edited before the fix may have too few rooms.
- Content Library (menu → Content library, managers and staff; `GlobalShare/ContentLibrary/ContentLibraryPage.jsx`,
  `Itinerary/content_library.py`, model `CompanyContent`): a company's own description, photos (its `CompanyPhoto`s, first =
  main), cover photo (destinations) and YouTube/Vimeo link for destinations, lodges and activities. Tabs: with content,
  without (items in the company's current quotes still on SafariGen's content), archived (kept, not used). Used automatically
  in every quote of that company (`apply_library` in the guest data, before Preview & Edit changes, which still win; the
  first destination with a library cover gives the cover when none was picked; Preview & Edit offers the library text first).
  Guest page: `VideoEmbed` / `ActivityExtra` in `Layouts/shared.jsx`; PDF: "Watch the video" links and activity notes
  (`VideoLinks`, `ActivityNote` in `common.jsx`). Guest data adds `destination_video`, `accommodation_video`, and
  `library` on activities. APIs `itinerary/content-library/[<company>/[search/ | <kind>/<id>/[photos/]]]`.
  "Add new content" also creates what isn't on the list ("Create a new … named …", `POST …/<company>/new/`; same name =
  reused): a destination (`Destination.company`, only town/area or beach, no park fees; seen and usable only by that
  company, `visible_destinations()` in the quote builder's search), a company lodge (rates added in Company lodges before
  quoting) or a custom activity.
- Terms & conditions documents (manager menu → Terms & conditions, `ManagerPages/TermsDocuments/`; model `TermsDocument`,
  `Itinerary/terms_documents.py`): each company's T&Cs as a PDF (≤10 MB, checked), a text, or a link to its website,
  with a category. "Always add to quotes" = on every quote; others are ticked per quote in Preview & Edit → "Terms &
  conditions" (`content_edits["terms_docs"]`; not sent = kept), where staff can also add a new one (saved to the list and
  ticked, `POST itinerary/content/<version>/terms-documents/`). Sent as `quote_terms["documents"]`; guest page: Price details
  → Payment terms (text opens in place, PDF/link in a new tab); PDF: `TermsDocsPage` in `common.jsx` before the back cover
  (text printed, PDF/link as links). The Quote terms "Cancellation terms" stay as they are.
- Logging out doesn't clear the sign-in cookies (`delete_cookie` without
  `samesite="None"`/`secure`), so a stale session keeps showing "Session Ended".
- Rendering a PDF is slow and uneven (17–108 s locally, 8–9 MB files), mostly
  `page.pdf()`. Large images and effects on the print page are likely causes.

## Repository layout

```
backend/
  backend/            Django project: settings.py, urls.py, wsgi/asgi
  Users/              Custom user (email login), Company, roles, OTP, JWT-in-cookie auth
  Clients/            Clients, tour requests, travellers, room requests, residency helper
  Destinations/       Destinations, seasons, park/rescue fees, images, descriptions
  Accommodation/      Accommodations, seasons, room types, room rates, images
  Activities/         Activity types, locations, activities attached to itinerary days
  Meal/               Meal plans and optional (paid) meals attached to days
  Itinerary/          Versions, day-by-day plan, selected rooms, PRICING ENGINE,
                      pricing snapshot + breakdown, Mapbox map, PDF generation
  Configuration/      Global vehicle rate / transit fees, hero images
  Communication/      Email templates and quote emails (CommunicationLog)
  ActivityLog/        Audit log of staff actions
  templates/          Admin bulk-upload pages, OTP email
frontend/src/
  Apis/               axios client (api.jsx), auth provider, route guards
  Authentication/     Login, registration, forgot password
  ManagerPages/       Manager dashboard, companies, staff, settings
  StaffPages/         Staff dashboard and settings
  GlobalShare/        Shared screens: clients, itinerary create/edit, price breakdown
  SafariPreview/      Digital (web) preview, PDF pages, pricing PDF
    DigitalPage/Cinematic/  The guest web page ("digital file"): charcoal and green
                        design with framer-motion scroll animations (cover with
                        title/agent/"Tour preview", top bar + always-visible left
                        day menu on large screens, "Map" section with a days table
                        and a real Leaflet map, day sections with pinned photos,
                        an Activities box and a separate Optional box). Map tiles:
                        Mapbox if VITE_MAPBOX_PUBLIC_TOKEN is set, else OpenStreetMap.
                        Colours live in `C` in `Cinematic/cinematic.js`. The old
                        DigitalSections/Header1, HeroSection2, MapSection3,
                        DayByDaySection4 and SubSections/Highlights, Navigations
                        are no longer used (kept until the new page is approved).
```

API routes (`backend/backend/urls.py`): `/admin/`, `/api/account/`,
`/api/clients/`, `/api/destination/`, `/api/accommodation/`,
`/api/activities/`, `/api/itinerary/`, `/api/meals/`,
`/api/communications/`, `/api/activities-logs/`.

## Main models

- **Users:** `CustomUserModel` (email login, role ADMIN/MANAGER/STAFF,
  M2M `companies`), `Company`, `ManagerProfile`, `StaffProfile`, `UserEmailOTP`.
- **Clients:** `ClientInformation` (guest, `country`, belongs to a `Company`),
  `ClientRequestInformation` (one tour request: `tour_start_date`, tour code,
  `safari_grand_total`, `price_per_personal`), `Traveller` (`age_category`
  ADULT/CHILD/INFANT, `number`, `is_resident`), `RoomSelection`.
- **Destinations:** `Destination` (`destination_type` City/Park/Beach/Mountain, `vat_percent` on park/rescue fees),
  `DestinationSeason` (day/month range, or a season named `ALL_YEAR` with no dates),
  `DestinationFee` (per season, `fee_category` ParkFee/RescueFee,
  `residency_label` NON_RESIDENT/RESIDENT/EAC_MEMBER, adult and child fee).
- **Accommodation:** `Accommodation` (`park_status` InsidePark/OutsidePark,
  four concession fees: adult/child × resident/non-resident), `AccommodationSeason`,
  `AccommodationRoomType`, `RoomRate` (room type + optional season, meal plan,
  `price_per_night`).
- **Itinerary:** `ItineraryVersion` (versions of a request, one `is_current`),
  `MainDayByDayItinerary` (`day_number`, `nights_number`, destination,
  accommodation), `SelectedDayRoom` (room type × quantity),
  `ItineraryPricingSnapshot` (totals per version, one per version),
  `ItineraryPricingBreakdownItem` (the line items).
- **Activities:** `Activity` on a day: `is_optional` + `optional_activity_price`
  + `price_per` (PerPersonal/PerGroup/PerVehicle); `transit_fee_included` +
  `transit_fee` + `transit_fee_per` (Pax/Group/Vehicle).
- **Meal:** `MealPlan`, `OptionalMeal` on a day (`is_optional`, `price`).
- **Configuration:** `ConfigurationData` (`vehicle_rent_pricing`,
  transit fees, which are unused by the engine).

## How pricing is calculated

Entry point: `calculate_and_save_pricing_snapshot(itinerary_version,
commission_percentage, current_user)` in `backend/Itinerary/pricing.py`.
Called when an itinerary is created (`Itinerary/Serializer.py`) or edited
(`Itinerary/serializer_edit.py`); commission comes from the request.

1. **Travellers.** Count paying travellers: adults + children. Infants are
   free and ignored everywhere.
2. **Residency.** Each traveller gets a bucket (`Clients/utils/residency.py`):
   `is_resident` → RESIDENT; else guest's country in the EAC list → EAC_MEMBER;
   else NON_RESIDENT.
3. **Vehicles.** `max(1, ceil(paying travellers / 6))`.
4. **Tour days.** The furthest day reached: max of `day_number + nights - 1`.
5. **For each itinerary day** (date = tour start + day_number − 1):
   - **A. Accommodation.** Find the accommodation season containing the day's
     date by month/day (seasons may wrap over New Year, ends inclusive; with
     overlaps the first by `start_day, start_month` wins). For each selected
     room, use the rate for that season. If there's none, use the all-year rate
     (season empty). If there's none of those either, the price is **missing**: the quote
     can't be saved until it's added (it used to use any rate, issue 4).
     Line = price per night × rooms × nights. The whole stay uses the first night's season.
     **Meal plan**: rooms in a quote have no meal plan; when a room has several prices for the season, the engine
     takes the cheapest plan that includes every meal of the day (`included_meals`: breakfast = BB, + dinner = HB,
     all three = FB/AI; `_pick_plan`). One plan only = that one. **Resident prices** (`RoomRate.for_residents`, the
     price grid's "Resident prices" view) are used only when every paying traveller is RESIDENT/EAC, else the
     normal price. **Levy** (`Accommodation.levy_per_person_night` + `levy_label`, lodge → Taxes & levies):
     × (adults + children) × nights, an ACCOMMODATION line.
   - **A2. Child sharing a room.** Room prices are per room. Children fill free beds of the booked rooms
     first (beds = room capacity × rooms, capacity empty = 2); each child with no bed left pays the lodge's
     `Accommodation.child_sharing_percent` of one person's share (room price ÷ 2) of the biggest room booked,
     per night (an ACCOMMODATION line "… — child sharing"). Infants are free. Not set = free, and the quote
     screens show a yellow note (`PricingResult.notes`, `notes` in the price preview); it still saves. 0 = free.
     Set in Admin → Lodges & hotels → a lodge → Children.
   - **B. Concession** (only if the accommodation is InsidePark). Per residency
     bucket: RESIDENT and EAC_MEMBER pay resident rates, NON_RESIDENT pay
     non-resident rates. Line = rate × adults (or children) × nights.
   - **C. Park and rescue fees** (only if the destination is Park or Mountain). Find
     the destination season for the day's date (seasons with no dates are
     skipped). For ParkFee and RescueFee, for each residency bucket, use the fee for that
     season, else the fee on the season named `ALL_YEAR` (any case), else
     nothing. Line = fee × adults (or children) × nights; the **rescue fee is per trip** (TANAPA: per person per
     trip): charged once per mountain and residency group, whatever the nights or days. Then **VAT**: the destination's
     `vat_percent` (default 18, set in Admin → Destinations → a destination → General; 0 = fees
     already include VAT) × that stay's park + rescue fees, as its own `PARK_FEE` line
     ("… — VAT on park & rescue fees (18%)"), counted in park fees. The fees tab shows each fee with VAT.
     Test destinations in `Itinerary/tests.py` default to 0% so older pins stay before-VAT.
   - **D. Activities.** Activity with a price (`optional_activity_price`, optional or included): price × travellers
     (PerPersonal), × vehicles (PerVehicle), or × 1 (PerGroup or empty). Included activities can carry a cost
     (flights, transfers, guide fees; the builder's "Cost ($)" box), not shown to guests; without one they're free. Transit fee (if `transit_fee_included`):
     fee × travellers (Pax or empty), × vehicles (Vehicle), × 1 (Group).
     Not multiplied by nights. **Fee per vehicle** on the activity type (`ActivityType.vehicle_fee` +
     `vehicle_fee_label`, e.g. "Ngorongoro Crater Floor Game Drive" → $295 "Crater service fee", VAT included):
     fee × vehicles each time the activity is on a day, included or optional, as a `PARK_FEE` line counted in park
     fees without the park VAT; guests see "Crater service fee (per vehicle)" under Included (`quote_terms.py`).
   - **E. Optional meals.** If `is_optional` and priced: price × paying travellers.
     Not multiplied by nights.
6. **Vehicle.** Daily rate from `vehicle_daily_rate_for()`: the company's
   `vehicle_rate_per_day`, else the default `ConfigurationData.vehicle_rent_pricing`,
   else the price is **missing** and the quote can't be saved (it used to be $250, issue 4).
   Line = vehicles × vehicle days × rate. Vehicle days = tour days minus days spent only at a Beach
   destination (`_vehicle_days`; e.g. Zanzibar, whose transfer is its own priced activity); guests' "Included"
   uses the same count. The live preview in the
   quote builder uses the same function.
7. **Totals.** Subtotal = accommodation + park fees + concession + vehicle +
   activities + meals. Commission = subtotal × % / 100. **Discount** (per quote, entered under commission in the
   builder's price breakdown: % or $ with a reason, stored on `ItineraryVersion.discount_type/value/reason`, kept when
   re-priced and copied by the edit screen): % of (subtotal + commission) or a fixed amount, never more than that
   (`discount_for()`), saved as `snapshot.discount_amount/discount_label`. Grand total = subtotal + commission − discount.
   Staff see "Your profit" = commission − discount; guests see the discount as its own line ("5% discount (Honeymoon)")
   in Price details and on the PDF price page. Price per person = grand total / paying travellers (0 if none).
   Values are stored rounded to 2 decimals.
8. **Save** (one transaction): delete the version's old snapshot, create the
   new snapshot and breakdown items, try to generate the Mapbox map (failures
   are only printed), and copy grand total and per-person price onto the
   `ClientRequestInformation`.

While a quote is being built or edited, the screen gets its live price from
`/api/itinerary/price-preview/`, which runs this same calculation (`compute_pricing()`)
without saving, so the live price always equals the saved price.

## Running locally

Requirements: Python 3.13 (Django 6.1 needs 3.12+; the macOS system
`python3` is 3.9 and won't work), Node 24.

### Backend

```bash
cd backend
python3.13 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env        # then set SECRET_KEY (see below)
.venv/bin/python manage.py migrate
.venv/bin/python manage.py createsuperuser
.venv/bin/python manage.py runserver      # http://localhost:8000
```

Generate a secret key:
`.venv/bin/python -c "from django.core.management.utils import get_random_secret_key as g; print(g())"`

`.env` variables: `SECRET_KEY` (required), `DEBUG` (set `True` locally;
off when unset), `ALLOWED_HOSTS` (comma-separated, optional), `MAPBOX_ACCESS_TOKEN`,
`MAPBOX_STYLE`, email (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_SSL`/`EMAIL_USE_TLS`, `EMAIL_HOST_USER`,
`EMAIL_HOST_PASSWORD`, optional `DEFAULT_FROM_EMAIL`; without `EMAIL_HOST` the old Gmail SMTP is used), `REACT_PRINT_URL`
(see the note above). Seed commands exist, e.g. `manage.py seed_destinations`,
`seed_accommodations`, `seed_activities`, `seed_meals`. PDF generation needs
Playwright's browser (`.venv/bin/playwright install chromium`) and optionally
Ghostscript (`gs`).

### Guest itinerary PDF ("Download quote")

`Itinerary/pdf_cache.py` saves each rendered PDF in `backend/pdf_cache/`
(git-ignored) and serves that copy until something shown in it changes. That
covers the version, its prices, the client, the request, the company, the
destinations and lodges used, and their photos and descriptions. A background
thread pre-builds the PDF after a quote is created or edited and whenever the
guest preview is opened, so the click is usually instant. A lock file
prevents duplicate renders, and a download during a render waits for it.
Settings (all optional): `PDF_CACHE_DIR`, `PDF_CACHE_MAX_AGE_HOURS` (168),
`PDF_CACHE_VERSION` (bump after changing the PDF design so all copies
rebuild), `PDF_PREBUILD_ENABLED` (true), `PDF_MAX_PARALLEL_RENDERS` (2).

### Frontend

```bash
cd frontend
cp .env.example .env        # VITE_API_URL=http://localhost:8000/api/
npm ci
npm run dev                 # http://localhost:5173
```

CORS and CSRF in settings allow only `http://localhost:5173`.

### Admin dashboard

`/admin/` uses the django-unfold theme. The sidebar menu, colours and dashboard are set in
`UNFOLD` in `backend/backend/settings.py`; the home page numbers and "Needs attention" list
come from `backend/backend/admin_dashboard.py` (template `backend/templates/admin/index.html`).
Admin classes must inherit `unfold.admin.ModelAdmin` / `TabularInline` / `StackedInline`.
New models also need an entry in `UNFOLD["SIDEBAR"]["navigation"]` to appear in the menu.
`backend/backend/tests_admin.py` opens every admin page, so a broken screen fails CI.

Lodge prices are typed in a grid: Admin → Lodges & hotels → a lodge → "Open room prices grid"
(`/admin/Accommodation/accommodation/<id>/prices/`, `Accommodation/price_grid.py`). Rows are
room types × meal plans, columns are the lodge's seasons plus "All year"; it lists gaps (seasons
without a price, dates no season covers) that would stop quotes from being saved.

Deploying it: `pip install -r requirements.txt`, `python manage.py migrate`, then
`python manage.py collectstatic --noinput`. nginx must serve `/static/` from `STATIC_ROOT`
(default `backend/staticfiles/`), otherwise the admin loads without its styling.

### Tests

```bash
cd backend
.venv/bin/python manage.py test backend Users Accommodation Itinerary.tests Itinerary.tests_pdf_cache Itinerary.tests_price_preview Itinerary.tests_dashboard Itinerary.tests_activity_days Itinerary.tests_quote_terms Itinerary.tests_guest_opens Communication.tests_quote_email Clients.tests_request_card Activities.tests_custom Accommodation.tests_company_rates Itinerary.tests_company_photos Itinerary.tests_alternatives Itinerary.tests_content_library Itinerary.tests_terms_documents
```

### Production (what the server needs)

Production is nginx (Ubuntu) in front of Django at `app.safarigen.io`. nginx
serves `/static/` and `/media/` directly. On the server's environment (or its
`backend/.env`):
- `SECRET_KEY`: required, secret, different from local.
- `DEBUG`: leave unset or set `False`. Never `True`.
- `ALLOWED_HOSTS`: optional. Set it if the site gets another domain
  (e.g. `app.safarigen.io,www.safarigen.io`). A request for a domain not on
  the list gets "400 Bad Request".
- `MAPBOX_ACCESS_TOKEN`, `MAPBOX_STYLE`, and the sending mailbox. Emails reach inboxes from a mailbox on
  safarigen.io (Hostinger has SPF, DKIM and DMARC for it): `EMAIL_HOST=smtp.hostinger.com`, `EMAIL_PORT=465`,
  `EMAIL_USE_SSL=True`, `EMAIL_HOST_USER=<mailbox>@safarigen.io`, `EMAIL_HOST_PASSWORD`. A personal Gmail account
  sending in a company's name lands in spam.

Error alerts and backups (server settings in `backend/.env`, never in the code):
- `ERROR_ALERT_EMAILS`: who gets an email when the site crashes (error 500) with the full error
  (`backend/error_alerts.py`, `LOGGING` in settings; the same error at most once per `ERROR_ALERT_QUIET_MINUTES`, 15,
  the next email says how many were held back). Errors also go to `journalctl -u safarigen`.
  Check it with `manage.py send_test_alert`.
- Nightly backup: cron `/etc/cron.d/safarigen-backup` runs `manage.py backup_database` at 23:30 UTC (02:30 in
  Tanzania): a checked, compressed copy in `BACKUP_DIR` (`/root/safarigen-backups/nightly`, 14 days kept), emailed to
  `BACKUP_EMAIL`. A failed backup emails `ERROR_ALERT_EMAILS`. Log: `/var/log/safarigen-backup.log`.
- The owner's Mac pulls those copies and all of `media/` every morning (`~/SafariGen-backups/pull-backups.sh`, launchd
  `io.safarigen.pull-backups`, runs on wake if the Mac was off; database copies kept 90 days there; a macOS
  notification when it fails). Manual backups before migrations stay in `/root/safarigen-backups/<date>-before-…`.

`Itinerary/tests.py` pins down today's pricing results, including the known-bad
fallbacks (marked `CURRENT BEHAVIOUR`). When pricing changes on purpose, update
the affected test in the same change and say why. Tests mock the Mapbox call.

GitHub Actions (`.github/workflows/tests.yml`) runs on every pull request and every push
to `main`: Django check, missing-migration check, `manage.py test backend
Users Accommodation Itinerary.tests Itinerary.tests_pdf_cache Itinerary.tests_price_preview Itinerary.tests_dashboard Itinerary.tests_activity_days Itinerary.tests_quote_terms Itinerary.tests_guest_opens Communication.tests_quote_email Clients.tests_request_card Activities.tests_custom Accommodation.tests_company_rates Itinerary.tests_company_photos Itinerary.tests_alternatives Itinerary.tests_content_library Itinerary.tests_terms_documents`, and a frontend `npm ci && npm run build`. When adding test
modules, add them to that command until the stray test files are removed.
