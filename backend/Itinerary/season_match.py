"""
Which season a date falls in, for lodge seasons (AccommodationSeason) and park seasons (DestinationSeason).

A season has start/end day+month and an optional `year`:
- year empty  = the season repeats every year (how all seasons worked before).
- year set    = the season only applies in that year. The year is the year the season STARTS, so a
                "20 Dec – 5 Jan" season with year 2026 covers 20 Dec 2026 – 5 Jan 2027.
A season for the date's own year always wins over an every-year season, so 2027 rates can be added
next to the 2026 (or every-year) ones without touching them. Seasons without dates are skipped.
"""


def _dates(season):
    vals = (season.start_month, season.start_day, season.end_month, season.end_day)
    if None in vals:
        return None
    return (season.start_month, season.start_day), (season.end_month, season.end_day)


def season_covers(season, day, ignore_year=False):
    """True when `day` (a date) falls in `season`."""
    se = _dates(season)
    if not se or not day:
        return False
    start, end = se
    md = (day.month, day.day)
    year = getattr(season, "year", None)
    if start <= end:
        return start <= md <= end and (ignore_year or year is None or day.year == year)
    # Wraps over New Year: the part from `start` is in `year`, the part up to `end` in year + 1.
    if md >= start:
        return ignore_year or year is None or day.year == year
    if md <= end:
        return ignore_year or year is None or day.year == year + 1
    return False


def pick_season(seasons, day):
    """The season for `day`: one dated for that year first, else an every-year one, else None.
    Within each group the first in the given order wins (as before)."""
    if not day:
        return None
    seasons = list(seasons)
    for s in seasons:
        if getattr(s, "year", None) is not None and season_covers(s, day):
            return s
    for s in seasons:
        if getattr(s, "year", None) is None and season_covers(s, day):
            return s
    return None
