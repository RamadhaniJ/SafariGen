// Pieces shared by the "Journal" (Ivory) and "Timeline" (Clean) guest page layouts.
// Colours and fonts come from the company's style (../../looks.js) through `C` and the
// Tailwind colours page / panel / band / fg / fg-strong / fg-muted / brand / brand2.
import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Plus, BedDouble, Images } from "lucide-react";
import { C, serif, reveal, dayRangeLabel, nightsLabel, splitMeals, money, activityOffset, stayDayLabel } from "../Cinematic/cinematic";

const PER_LABEL = { "Per Personal": "per person", "Per Group": "per group", "Per Vehicle": "per vehicle" };

/** Everything a layout needs about one day, worked out once. */
export function dayParts(day) {
  const dest = day.destination_info || {};
  const acc = day.accommodation_info || null;
  // Earlier days of a stay first (stable sort keeps the saved order within a day).
  const byDay = (list) => [...list].sort((x, y) => activityOffset(x, day.nights_number) - activityOffset(y, day.nights_number));
  const activities = byDay(day.activities || []);
  return {
    dest,
    acc,
    included: activities.filter((a) => !a.is_optional),
    optional: activities.filter((a) => a.is_optional),
    meals: splitMeals(day.included_meals),
    optionalMeals: byDay(day.optional_meals || []),
    story: (day.destination_description || "").split(/\n+/).map((p) => p.trim()).filter(Boolean),
    photos: [dest.featured_image, ...(day.destination_images || [])].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i),
    lodgePhotos: acc ? [acc.featured_image, ...(day.accommodation_images || [])].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i) : [],
    rooms: (day.selected_rooms || []).map((r) => `${r.quantity} × ${r.room_type_name}`).join(", "),
    nights: day.nights_number || 1,
    // For a stay of several nights: "Day 4" for an activity on its second day ("" for one night).
    whenOf: (a) => ((day.nights_number || 1) > 1 ? `Day ${day.day_number + activityOffset(a, day.nights_number)}` : ""),
  };
}

export const prettyTag = (t) => (t || "").replace(/([a-z])([A-Z])/g, "$1 $2");

export const placeOf = (a) =>
  a.main_location_name || [a.start_location_name, a.via_location_name, a.end_location_name].filter(Boolean).join(" → ");

/** Small coloured label, e.g. "Day 1 & 2". With `rule`, a thin line runs on to the right. */
export function Chip({ children, rule = false, className = "" }) {
  const chip = (
    <span className="inline-flex shrink-0 items-center rounded-sm bg-brand px-2.5 py-1 text-[12px] font-bold text-white">
      {children}
    </span>
  );
  if (!rule) return <span className={className}>{chip}</span>;
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {chip}
      <span className="h-px flex-1 bg-fg-strong/10" />
    </div>
  );
}

/**
 * Photos one under another, each with a caption. Shows `max` photos; the last one
 * gets a "+N more" button that opens the rest.
 */
export function PhotoStack({ photos, caption, max = 3, aspect = "aspect-[16/10]", className = "" }) {
  const [all, setAll] = useState(false);
  if (!photos.length) return null;
  const shown = all ? photos : photos.slice(0, max);
  const hidden = photos.length - shown.length;
  return (
    <div className={`space-y-3 ${className}`}>
      {shown.map((src, i) => {
        const last = i === shown.length - 1 && hidden > 0;
        return (
          <motion.figure key={src} {...reveal(0, 24)} className={`relative overflow-hidden rounded-sm ${aspect}`}>
            <img src={src} alt={caption || ""} loading="lazy" className="h-full w-full object-cover" />
            {caption && (
              <figcaption className="absolute bottom-0 left-0 bg-black/75 px-2.5 py-1 text-[11px] text-white">{caption}</figcaption>
            )}
            {last && (
              <button
                type="button"
                onClick={() => setAll(true)}
                className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/45 text-white transition hover:bg-black/55"
              >
                <Images className="h-6 w-6" />
                <span className="text-xl font-bold">+{hidden}</span>
                <span className="text-xs">more photos</span>
              </button>
            )}
          </motion.figure>
        );
      })}
    </div>
  );
}

/** One activity line: what, where, when, and for optional ones the price. */
export function ActivityLine({ a, text, place, optional, heading, when }) {
  if (heading) {
    return (
      <li className="pt-2 text-[12px] font-bold uppercase tracking-[0.16em] first:pt-0" style={{ color: C.strong }}>
        {heading}
      </li>
    );
  }
  const where = a ? placeOf(a) : place;
  const eyebrow = [when, a?.moment_display].filter(Boolean).join(" · ");
  return (
    <li className="flex gap-3 text-[15px] leading-snug" style={{ color: C.cream }}>
      {optional ? (
        <Plus className="mt-0.5 h-4 w-4 shrink-0" style={{ color: C.gold }} />
      ) : (
        <ArrowRight className="mt-0.5 h-4 w-4 shrink-0" style={{ color: C.gold }} />
      )}
      <span className="min-w-0 flex-1">
        {eyebrow && (
          <span className="block text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: C.muted }}>
            {eyebrow}
          </span>
        )}
        {a ? a.activity_type_name : text}
        {where ? <>, <strong style={{ color: C.strong }}>{where}</strong></> : null}
        {optional && Number(a?.optional_activity_price) > 0 && (
          <span className="block text-sm font-semibold" style={{ color: C.goldSoft }}>
            {money(a.optional_activity_price)} {PER_LABEL[a.price_per] || ""}
          </span>
        )}
        <ActivityExtra a={a} />
      </span>
    </li>
  );
}

/** A YouTube / Vimeo link (Content Library) as an embeddable player address, else null. */
export function videoEmbedUrl(url) {
  if (!url) return null;
  let m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0`;
  m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  return null;
}

/** The company's video for a destination or lodge (Content Library). Hidden when there's none. */
export function VideoEmbed({ url, title, className = "" }) {
  const src = videoEmbedUrl(url);
  if (!src) return null;
  return (
    <div className={`overflow-hidden rounded-md bg-black shadow-lg ${className}`}>
      <iframe src={src} title={title || "Video"} loading="lazy" className="aspect-video w-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
    </div>
  );
}

/** The company's own text, photo and video for an activity (Content Library), under the activity's name. */
export function ActivityExtra({ a, light = false }) {
  const lib = a?.library;
  if (!lib || !(lib.description || lib.photo || lib.video)) return null;
  const video = videoEmbedUrl(lib.video);
  return (
    <span className="mt-2 flex gap-3">
      {lib.photo && <img src={lib.photo} alt="" loading="lazy" className="h-16 w-24 shrink-0 rounded object-cover" />}
      <span className="min-w-0 text-[13px] leading-relaxed" style={{ opacity: light ? 0.85 : 0.8 }}>
        {lib.description && <span className="block whitespace-pre-line">{lib.description}</span>}
        {video && (
          <a href={lib.video} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block font-semibold underline">
            ▶ Watch the video
          </a>
        )}
      </span>
    </span>
  );
}

/**
 * Included activities plus check-in / overnight rows for the lodge.
 * A stay of several nights is split per day: a heading row ("Day 4 · Sun 14 Feb") then that day's activities.
 */
export function activityRows(day, parts) {
  const lodge = parts.acc?.name;
  const checkIn = lodge ? [{ key: "check-in", text: "Check-in", place: lodge }] : [];
  const overnight = lodge ? [{ key: "overnight", text: parts.nights > 1 ? `Overnight stay (${parts.nights} nights)` : "Overnight stay", place: lodge }] : [];
  if (parts.nights <= 1) {
    return [...parts.included.map((a) => ({ key: a.id, a })), ...checkIn, ...overnight];
  }
  const rows = [];
  for (let o = 0; o < parts.nights; o += 1) {
    const list = parts.included.filter((a) => activityOffset(a, parts.nights) === o);
    rows.push({ key: `day-${o}`, heading: stayDayLabel(day, o) });
    rows.push(...list.map((a) => ({ key: a.id, a })));
    if (!list.length) rows.push({ key: `leisure-${o}`, text: "Day at leisure", place: lodge || parts.dest.name });
    if (o === 0) rows.push(...checkIn);
  }
  return [...rows, ...overnight];
}

/** Meals included that day, and paid optional meals. */
export function MealsLine({ parts }) {
  if (!parts.meals.length && !parts.optionalMeals.length) return null;
  return (
    <div className="text-sm" style={{ color: C.cream }}>
      {parts.meals.length > 0 && (
        <p>
          <strong style={{ color: C.strong }}>Meals:</strong> {parts.meals.join(", ")}
        </p>
      )}
      {parts.optionalMeals.map((m) => (
        <p key={m.id} className="mt-1">
          <strong style={{ color: C.strong }}>Optional{parts.whenOf(m) ? ` · ${parts.whenOf(m)}` : ""}:</strong> {m.meal_name}
          {Number(m.price) > 0 && <span style={{ color: C.goldSoft }}> · {money(m.price)} per person</span>}
        </p>
      ))}
    </div>
  );
}

/**
 * Short letter to the guest under the cover, written in Preview & Edit
 * (client_info.cover_intro). Shown only when there is one.
 */
export function CoverIntro({ clientInfo, className = "" }) {
  const paragraphs = (clientInfo?.cover_intro || "").split(/\n+/).map((p) => p.trim()).filter(Boolean);
  if (!paragraphs.length) return null;
  const agent = clientInfo?.creator_full_name || clientInfo?.company_name;
  return (
    <section id="welcome" className={`scroll-mt-20 px-5 py-16 sm:px-8 ${className}`}>
      <motion.div {...reveal(0, 20)} className="mx-auto max-w-2xl">
        <div className="space-y-4 text-[17px] leading-relaxed" style={{ ...serif, fontWeight: 400, color: C.cream }}>
          {paragraphs.map((t, i) => <p key={i}>{t}</p>)}
        </div>
        {agent && <p className="mt-6 text-sm font-semibold" style={{ color: C.strong }}>{agent}</p>}
      </motion.div>
    </section>
  );
}

/** "Your stays": every lodge of the trip in one list (shown near the end of the page). */
export function LodgeSummary({ days, id = "stays", heading }) {
  const stays = days.filter((d) => d.accommodation_info);
  if (!stays.length) return null;
  return (
    <section id={id}>
      {heading}
      <div className="mt-6 space-y-3">
        {stays.map((d) => {
          const p = dayParts(d);
          return (
            <motion.div
              key={d.id}
              {...reveal(0, 16)}
              className="rounded-sm border p-4 sm:p-5"
              style={{ borderColor: C.line, background: C.panel }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: C.gold }}>
                  {dayRangeLabel(d)} · {p.dest.name || "—"}
                </p>
                {p.acc.tag_label && (
                  <span className="rounded-sm bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">{prettyTag(p.acc.tag_label)}</span>
                )}
              </div>
              <p className="mt-2 flex items-center gap-2 text-lg" style={{ ...serif, color: C.strong }}>
                <BedDouble className="h-4 w-4 shrink-0" style={{ color: C.muted }} /> {p.acc.name}
              </p>
              <p className="mt-1 text-sm" style={{ color: C.muted }}>
                {[p.acc.location, nightsLabel(p.nights), p.rooms].filter(Boolean).join(" · ")}
              </p>
              {p.meals.length > 0 && (
                <p className="mt-1 text-sm" style={{ color: C.cream }}>
                  <strong style={{ color: C.strong }}>Meals:</strong> {p.meals.join(", ")}
                </p>
              )}
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

/** What an alternative lodge does to the guest's price: "+ $550" / "Saves $176" / "Same price". */
export function alternativePrice(value) {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  if (!n) return "Same price";
  return n > 0 ? `+ ${money(n)}` : `Saves ${money(-n)}`;
}

/** Other lodges the guest could have instead of this day's (Itinerary/alternatives.py), with the
 *  change to the trip's total. Used by all three layouts under the day's lodge. */
export function AlternativeStays({ day, className = "" }) {
  const list = day.alternatives || [];
  if (!list.length) return null;
  return (
    <div className={className}>
      <p className="text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: C.muted }}>
        Prefer another lodge? You could also stay at
      </p>
      <ul className="mt-3 space-y-2">
        {list.map((a) => (
          <li key={a.name} className="flex items-center gap-3 rounded-sm border p-2.5" style={{ borderColor: C.line }}>
            {a.featured_image && (
              <img src={a.featured_image} alt={a.name} loading="lazy" className="h-14 w-20 shrink-0 rounded-sm object-cover" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold" style={{ color: C.strong }}>{a.name}</p>
              <p className="truncate text-xs" style={{ color: C.muted }}>
                {[prettyTag(a.tag_label), a.destination_name, a.rooms?.join(", ")].filter(Boolean).join(" · ")}
              </p>
            </div>
            {alternativePrice(a.price_difference) && (
              <span className="shrink-0 text-right text-sm font-semibold" style={{ color: C.strong }}>
                {alternativePrice(a.price_difference)}
                <span className="block text-[10px] font-normal" style={{ color: C.muted }}>on the trip total</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
