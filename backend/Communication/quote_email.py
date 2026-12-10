"""
Quote emails to guests ("Send quote to client" and "Follow up" in the quotes list).

Staff pick a design and write the subject and a plain-text message; the server wraps the message
in the company's own email design: logo or name in the company's brand colour, the quote's cover
photo, a trip card (dates, travellers, price) with a "View your safari" button to the guest link,
and the sender's signature with the company's contact details (empty ones are left out, never
another company's). Guests can't see the team link, only the counted guest link.

Designs (DESIGNS below):
  new_quote      first time the quote is sent
  updated_quote  a new version of a quote the guest already had
  follow_up      a short personal note for a quote that was already sent (letter layout, no photo)
"""
from datetime import timedelta
from email.utils import formataddr, parseaddr
from html import escape

from django.conf import settings
from django.core.files.storage import default_storage

DEFAULT_BRAND = "#1F6B43"  # the guest web page's default green (frontend/src/SafariPreview/brand.js)

DESIGNS = {
    "new_quote": {
        "name": "New quote",
        "hint": "First time you send this quote",
        "subject": "Your safari proposal: {tour_title}",
        "kicker": "Your safari proposal",
        "message": (
            "Dear {client_name},\n\n"
            "Thank you for planning your safari with us. Your private itinerary, {tour_title}, is ready.\n\n"
            "Open it to see each day, where you'll stay, what's included and the price. If you'd like "
            "anything changed, simply reply to this email and we'll adjust it for you."
        ),
        "button": "View your safari",
    },
    "updated_quote": {
        "name": "Updated quote",
        "hint": "A new version of a quote the guest already has",
        "subject": "Your updated safari proposal: {tour_title}",
        "kicker": "Updated proposal",
        "message": (
            "Dear {client_name},\n\n"
            "As promised, here is the updated version of {tour_title} with the changes we discussed.\n\n"
            "Please have a look and let us know what you think. We're happy to fine-tune it further."
        ),
        "button": "View the updated safari",
    },
    "follow_up": {
        "name": "Follow-up",
        "hint": "A short personal note after sending",
        "subject": "Following up on your safari proposal",
        "kicker": "",
        "message": (
            "Dear {client_name},\n\n"
            "I hope you're well. I'm following up on the safari proposal we sent you, {tour_title}.\n\n"
            "Have you had a chance to look at it? If you have any questions, or would like us to change "
            "anything (dates, lodges, activities), just reply to this email and I'll take care of it."
        ),
        "button": "Open your proposal",
        # a letter, not a brochure: no cover photo, a one-line trip reference, a smaller button
        "letter": True,
    },
}


def guest_link(version):
    base = getattr(settings, "FRONTEND_URL", "").rstrip("/")
    return f"{base}/preview/safari/itinerary/{version.client_request_id}/{version.id}"


def _abs_media(name):
    if not name:
        return ""
    url = default_storage.url(name)
    if url.startswith("http"):
        return url
    return getattr(settings, "FRONTEND_URL", "").rstrip("/") + url


def _hex(value, fallback):
    v = (value or "").strip()
    return v if len(v) == 7 and v.startswith("#") else fallback


def _money(value):
    try:
        return f"${float(value):,.0f}"
    except (TypeError, ValueError):
        return ""


def _date(d):
    return f"{d.day} {d:%B %Y}" if d else ""


def default_design(version):
    """Design picked when staff click "Email the quote": always "New quote" (staff can switch to
    "Updated quote" themselves). The follow-up is only picked by the "Follow up" button."""
    return "new_quote"


def facts(version):
    """Values used in subjects, messages and the trip card."""
    from Itinerary.booking import _travellers

    req = version.client_request
    client = req.client_requested
    company = client.company
    name = " ".join(x for x in (client.salutation, client.first_name, client.last_name) if x).strip() or "there"
    days = list(version.version_daybyday.select_related("destination").order_by("day_number"))
    tour_days = max([d.day_number + max(d.nights_number or 1, 1) - 1 for d in days] or [0])
    start = req.tour_start_date
    end = start + timedelta(days=tour_days - 1) if start and tour_days else None
    snap = getattr(version, "version_pricing_snapshot", None)
    cover = ""
    edits_photo = ((version.content_edits or {}).get("cover") or {}).get("photo")
    if edits_photo:
        cover = _abs_media(edits_photo)
    else:
        for d in days:
            if d.destination and d.destination.featured_img:
                cover = _abs_media(d.destination.featured_img.name)
                break
    return {
        "client_name": name,
        "first_name": client.first_name or name,
        "tour_title": version.snapshot_tour_title or req.tour_title or "your safari",
        "tour_code": req.tour_code or "",
        "company": company,
        "company_name": company.name if company else "",
        "start": start,
        "end": end,
        "tour_days": tour_days,
        "travellers": _travellers(req),
        "grand_total": _money(snap.grand_total) if snap and snap.grand_total else "",
        "per_person": _money(snap.price_per_person) if snap and snap.price_per_person else "",
        "cover": cover,
        "link": guest_link(version),
    }


def _fill(text, f):
    values = {k: v for k, v in f.items() if isinstance(v, str)}
    try:
        return text.format(**values)
    except (KeyError, IndexError, ValueError):
        return text


def defaults(version):
    """The designs with subject and message already written for this quote."""
    f = facts(version)
    return [
        {"key": key, "name": d["name"], "hint": d["hint"],
         "subject": _fill(d["subject"], f), "message": _fill(d["message"], f)}
        for key, d in DESIGNS.items()
    ]


def sender_address(company_name):
    """From: the site's sending address, shown with the company's name."""
    _, address = parseaddr(settings.DEFAULT_FROM_EMAIL)
    return formataddr((company_name, address)) if (address and company_name) else settings.DEFAULT_FROM_EMAIL


def _paragraphs(message, color):
    out = []
    for block in (message or "").replace("\r\n", "\n").split("\n\n"):
        block = block.strip()
        if block:
            out.append(
                f'<p style="margin:0 0 16px 0;color:{color};font-size:15px;line-height:24px;'
                f'font-family:Arial,Helvetica,sans-serif;">{escape(block).replace(chr(10), "<br>")}</p>'
            )
    return "".join(out)


def render(version, design, message, sender=None):
    """(html, text) of the email for this quote. `sender` is the staff user sending it."""
    d = DESIGNS.get(design) or DESIGNS["new_quote"]
    f = facts(version)
    company = f["company"]
    brand = _hex(getattr(company, "brand_primary_color", ""), DEFAULT_BRAND)
    ink, muted, line, soft = "#25291E", "#5E6352", "#E4E6DC", "#F6F7F2"
    font = "font-family:Arial,Helvetica,sans-serif;"
    serif = "font-family:Georgia,'Times New Roman',serif;"

    logo = _abs_media(company.logo.name) if company and company.logo else ""
    head = (f'<img src="{escape(logo)}" alt="{escape(f["company_name"])}" height="44" '
            f'style="display:block;height:44px;max-width:220px;border:0;margin:0 auto;">'
            if logo else
            f'<p style="margin:0;color:#ffffff;font-size:18px;font-weight:bold;letter-spacing:1px;{font}">'
            f'{escape(f["company_name"])}</p>')

    letter = bool(d.get("letter"))
    cover = (f'<tr><td style="padding:0;"><img src="{escape(f["cover"])}" width="600" alt="" '
             f'style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>'
             if f["cover"] and not letter else "")

    rows = []
    if f["start"]:
        when = _date(f["start"]) + (f" – {_date(f['end'])}" if f["end"] and f["end"] != f["start"] else "")
        rows.append(("Dates", when))
    if f["tour_days"]:
        rows.append(("Length", f"{f['tour_days']} day{'s' if f['tour_days'] != 1 else ''}"))
    if f["travellers"]:
        rows.append(("Travellers", f["travellers"]))
    if f["grand_total"]:
        rows.append(("Total", f["grand_total"] + (f" ({f['per_person']} per person)" if f["per_person"] else "")))
    card_rows = "".join(
        f'<tr><td style="padding:6px 0;color:{muted};font-size:13px;width:110px;{font}">{escape(k)}</td>'
        f'<td style="padding:6px 0;color:{ink};font-size:14px;font-weight:bold;{font}">{escape(v)}</td></tr>'
        for k, v in rows
    )
    code = (f'<p style="margin:0 0 4px 0;color:{muted};font-size:11px;letter-spacing:2px;text-transform:uppercase;{font}">'
            f'{escape(f["tour_code"])}</p>') if f["tour_code"] else ""

    if letter:
        when = _date(f["start"]) if f["start"] else ""
        ref = " &middot; ".join(escape(x) for x in (f["tour_title"], when, f["grand_total"]) if x)
        card = (
            f'<p style="margin:0 0 14px 0;color:{muted};font-size:13px;line-height:20px;{font}">'
            f'Your proposal: <strong style="color:{ink};">{ref}</strong></p>'
            f'<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>'
            f'<td bgcolor="{brand}" style="background-color:{brand};border-radius:6px;">'
            f'<a href="{escape(f["link"])}" style="display:inline-block;padding:10px 20px;color:#ffffff;'
            f'font-size:14px;font-weight:bold;text-decoration:none;{font}">{escape(d["button"])}</a>'
            f'</td></tr></table>'
        )
    button = (
        f'<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px auto 0 auto;">'
        f'<tr><td bgcolor="{brand}" style="background-color:{brand};border-radius:6px;">'
        f'<a href="{escape(f["link"])}" style="display:inline-block;padding:14px 28px;color:#ffffff;'
        f'font-size:15px;font-weight:bold;text-decoration:none;{font}">{escape(d["button"])} &rarr;</a>'
        f'</td></tr></table>'
    )

    contact = []
    if company:
        if company.email:
            contact.append(f'<a href="mailto:{escape(company.email)}" style="color:{brand};text-decoration:none;">{escape(company.email)}</a>')
        if company.phone_number:
            contact.append(escape(company.phone_number))
        if getattr(company, "whatsapp_number", ""):
            digits = "".join(c for c in company.whatsapp_number if c.isdigit())
            contact.append(f'<a href="https://wa.me/{digits}" style="color:{brand};text-decoration:none;">WhatsApp</a>')
        if company.website:
            contact.append(f'<a href="{escape(company.website)}" style="color:{brand};text-decoration:none;">'
                           f'{escape(company.website.split("//")[-1].rstrip("/"))}</a>')
    sender_name = (getattr(sender, "full_name", "") or "").strip()
    signature = (
        f'<p style="margin:8px 0 0 0;color:{muted};font-size:14px;line-height:22px;{font}">Warm regards,</p>'
        + (f'<p style="margin:2px 0 0 0;color:{ink};font-size:15px;font-weight:bold;{font}">{escape(sender_name)}</p>' if sender_name else "")
        + f'<p style="margin:2px 0 0 0;color:{ink};font-size:14px;{font}">{escape(f["company_name"])}</p>'
        + (f'<p style="margin:6px 0 0 0;color:{muted};font-size:13px;line-height:20px;{font}">{" &middot; ".join(contact)}</p>' if contact else "")
    )
    address = escape(getattr(company, "address", "") or "") if company else ""

    title_block = "" if letter else (
        f'<p style="margin:0 0 6px 0;color:{brand};font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;{font}">{escape(d["kicker"])}</p>'
        f'<h1 style="margin:0 0 20px 0;color:{ink};font-size:26px;line-height:32px;font-weight:normal;{serif}">{escape(f["tour_title"])}</h1>'
    )
    trip_block = card if letter else (
        f'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="{soft}" style="background-color:{soft};border-left:4px solid {brand};">'
        f'<tr><td style="padding:18px 20px;">{code}'
        f'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">{card_rows}</table>'
        f'{button}</td></tr></table>'
    )
    html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{escape(f["tour_title"])}</title></head>
<body style="margin:0;padding:0;background-color:{soft};">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="{soft}" style="background-color:{soft};">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid {line};">
  <tr><td bgcolor="{brand}" align="center" style="background-color:{brand};padding:{"14px 28px" if letter else "22px 28px"};text-align:center;">{head}</td></tr>
  {cover}
  <tr><td style="padding:32px 32px 8px 32px;">
    {title_block}
    {_paragraphs(message, "#3B3F33")}
  </td></tr>
  <tr><td style="padding:8px 32px 0 32px;">{trip_block}</td></tr>
  <tr><td style="padding:28px 32px 32px 32px;">{signature}</td></tr>
  <tr><td bgcolor="{soft}" style="background-color:{soft};padding:16px 32px;border-top:1px solid {line};">
    <p style="margin:0;color:{muted};font-size:12px;line-height:18px;text-align:center;{font}">
      {escape(f["company_name"])}{(" &middot; " + address) if address else ""}<br>
      If the button doesn't work, copy this link: <a href="{escape(f["link"])}" style="color:{brand};">{escape(f["link"])}</a>
    </p>
  </td></tr>
</table>
</td></tr></table>
</body></html>"""

    text_lines = [(message or "").strip(), "", f"{d['button']}: {f['link']}", ""]
    for k, v in ([] if letter else rows):
        text_lines.append(f"{k}: {v}")
    text_lines += ["", "Warm regards,"] + [x for x in (sender_name, f["company_name"]) if x]
    return html, "\n".join(text_lines)
