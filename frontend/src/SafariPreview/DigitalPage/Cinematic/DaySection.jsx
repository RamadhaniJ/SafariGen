import { useRef } from "react";
import { motion, useScroll, useTransform, useReducedMotion } from "framer-motion";
import {
  MapPin, Plus, BedDouble, Utensils, CalendarDays, ArrowRight,
} from "lucide-react";
import { C, serif, reveal, dayId, dayRangeLabel, nightsLabel, splitMeals, firstPhoto, money, activityOffset } from "./cinematic";
import { activityRows, dayParts, AlternativeStays, VideoEmbed, ActivityExtra } from "../Layouts/shared";

const PER_LABEL = { "Per Personal": "per person", "Per Group": "per group", "Per Vehicle": "per vehicle" };

/**
 * One day of the trip: a full-screen destination photo stays pinned while
 * the day's story, activities, lodge and meals slide up over it.
 */
export default function DaySection({ day, index, total }) {
  const ref = useRef(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const scale = useTransform(scrollYProgress, [0, 1], still ? [1, 1] : [1.18, 1]);
  const introFade = useTransform(scrollYProgress, [0.2, 0.42], [1, 0]);
  const introY = useTransform(scrollYProgress, [0.12, 0.42], [0, still ? 0 : -60]);

  const photo = firstPhoto(day);
  const dest = day.destination_info || {};
  const included = (day.activities || []).filter((a) => !a.is_optional);
  const optional = (day.activities || []).filter((a) => a.is_optional);
  const meals = splitMeals(day.included_meals);
  const story = (day.destination_description || "").split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const gallery = (day.destination_images || []).filter(Boolean).slice(0, 4);

  return (
    <section ref={ref} id={dayId(day)} className="relative" style={{ background: C.ink }}>
      {/* pinned photo */}
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        {photo ? (
          <motion.img src={photo} alt={dest.name || ""} style={{ scale }} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#33403A] to-black" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#262827] via-[#262827]/30 to-[#262827]/40" />

        <motion.div style={{ opacity: introFade, y: introY }} className="absolute inset-x-0 bottom-0 mx-auto max-w-6xl px-5 pb-[14svh] sm:px-10 lg:pl-44">
          <motion.div {...reveal(0, 20)} className="flex items-center gap-3">
            <span className="rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.2em]" style={{ background: C.deep, color: "#fff" }}>
              {dayRangeLabel(day)}
            </span>
            <span className="text-xs uppercase tracking-[0.2em]" style={{ color: C.onPhoto }}>
              {day.date_display}
            </span>
          </motion.div>
          <motion.h2 {...reveal(0.1, 30)} className="mt-4 text-[clamp(2.4rem,7vw,5rem)] font-semibold leading-[1.02]" style={{ ...serif, color: C.onPhoto }}>
            {dest.name || "Free day"}
          </motion.h2>
          {dest.location && (
            <motion.p {...reveal(0.2, 16)} className="mt-3 flex items-center gap-2 text-sm" style={{ color: C.onPhoto }}>
              <MapPin className="h-4 w-4" style={{ color: C.gold }} /> {dest.location}
            </motion.p>
          )}
          <p className="mt-8 text-[10px] uppercase tracking-[0.3em]" style={{ color: "rgba(255,255,255,0.55)" }}>
            {index + 1} / {total}
          </p>
        </motion.div>
      </div>

      {/* content sliding over the photo */}
      <div className="relative z-10 -mt-[100svh] px-4 pb-28 pt-[92svh] sm:px-8">
        <div className="mx-auto max-w-3xl space-y-5">
          {story.length > 0 && (
            <Card delay={0}>
              <Eyebrow icon={CalendarDays}>{dayRangeLabel(day)} · {nightsLabel(day.nights_number || 1)}</Eyebrow>
              <div className="mt-4 space-y-4 text-[16px] leading-relaxed" style={{ color: "rgb(var(--fg-strong-rgb) / 0.86)" }}>
                {story.map((p, i) => <p key={i}>{p}</p>)}
              </div>
            </Card>
          )}

          {day.destination_video && (
            <motion.div {...reveal(0.05, 24)}><VideoEmbed url={day.destination_video} title={day.destination_info?.name} /></motion.div>
          )}

          {gallery.length > 0 && (
            <div className={`grid gap-3 ${gallery.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
              {gallery.map((src, i) => (
                <motion.div key={src} {...reveal(i * 0.08, 24)} className={`overflow-hidden rounded-md ${gallery.length === 3 && i === 0 ? "col-span-2" : ""}`}>
                  <img src={src} alt="" loading="lazy" className="aspect-[4/3] h-full w-full object-cover transition duration-700 hover:scale-105" />
                </motion.div>
              ))}
            </div>
          )}

          {(included.length > 0 || optional.length > 0 || day.accommodation_info) && (
            <ActivitiesBox day={day} optional={optional} />
          )}

          {day.accommodation_info && <StayCard day={day} />}

          {(meals.length > 0 || (day.optional_meals || []).length > 0) && (
            <Card delay={0.05}>
              <Eyebrow icon={Utensils}>Meals</Eyebrow>
              {meals.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {meals.map((m) => (
                    <span key={m} className="rounded-full border px-3.5 py-1.5 text-sm" style={{ borderColor: C.line, color: C.cream }}>{m}</span>
                  ))}
                </div>
              )}
              {dayParts(day).optionalMeals.map((m) => (
                <p key={m.id} className="mt-4 flex items-center justify-between gap-4 text-sm" style={{ color: C.cream }}>
                  <span className="flex items-center gap-2"><Plus className="h-4 w-4" style={{ color: C.gold }} /> {m.meal_name} <span style={{ color: C.muted }}>(optional{mealDay(day, m) ? `, ${mealDay(day, m)}` : ""})</span></span>
                  {Number(m.price) > 0 && <span style={{ color: C.goldSoft }}>{money(m.price)} per person</span>}
                </p>
              ))}
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}

function Card({ children, delay = 0 }) {
  return (
    <motion.div
      {...reveal(delay, 48)}
      className="rounded-lg border p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-8"
      style={{ borderColor: C.line, background: "rgb(var(--panel-rgb) / 0.82)" }}
    >
      {children}
    </motion.div>
  );
}

function Eyebrow({ icon: Icon, children }) {
  return (
    <p className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.22em]" style={{ color: C.gold }}>
      <Icon className="h-4 w-4" />
      {children}
    </p>
  );
}

/** "Activities · Day 1": a plain list of what happens, then a separate box for paid extras. */
/** "Day 4" for an optional meal on the second day of a stay ("" for one night). */
function mealDay(day, m) {
  const nights = day.nights_number || 1;
  return nights > 1 ? `Day ${day.day_number + activityOffset(m, nights)}` : "";
}

function ActivitiesBox({ day, optional }) {
  // Same rows as the other layouts: a stay of several nights is split per day (Layouts/shared.jsx).
  const parts = dayParts(day);
  const rows = activityRows(day, parts);
  return (
    <motion.div {...reveal(0.05, 40)} className="overflow-hidden rounded-md shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)]">
      <div className="p-6 sm:p-8" style={{ background: "rgb(var(--brand-rgb) / 0.9)" }}>
        <h3 className="text-2xl text-white" style={serif}>
          Activities <span className="font-normal" style={{ opacity: 0.8 }}>{dayRangeLabel(day)}</span>
        </h3>
        <ul className="mt-5 space-y-3.5">
          {rows.map((r, i) => (
            <ActivityRow key={r.key} row={r} i={i} />
          ))}
        </ul>
      </div>
      {optional.length > 0 && (
        <div className="p-6 sm:px-8" style={{ background: "rgb(var(--page-rgb) / 0.92)" }}>
          <p className="flex items-center gap-2.5 text-lg font-bold text-fg-strong">
            <Plus className="h-5 w-5 text-fg-strong" />
            Optional
          </p>
          <ul className="mt-4 space-y-3.5">
            {optional.map((a, i) => (
              <ActivityRow key={a.id} row={{ a, when: parts.whenOf(a) }} i={i} optional />
            ))}
          </ul>
        </div>
      )}
    </motion.div>
  );
}

function ActivityRow({ row, i, optional }) {
  const { a } = row;
  if (row.heading) {
    return (
      <li className="pt-2 text-[12px] font-bold uppercase tracking-[0.18em] text-white/85 first:pt-0">{row.heading}</li>
    );
  }
  const place = a
    ? a.main_location_name || [a.start_location_name, a.via_location_name, a.end_location_name].filter(Boolean).join(" → ")
    : row.place;
  return (
    <motion.li
      initial={{ opacity: 0, x: -12 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true, amount: 0.8 }}
      transition={{ duration: 0.45, delay: i * 0.06 }}
      className={`flex gap-3 text-[15px] leading-snug ${optional ? "text-fg-strong" : "text-white"}`}
    >
      <ArrowRight className="mt-0.5 h-4 w-4 shrink-0" style={{ opacity: 0.85 }} />
      <span className="min-w-0 flex-1">
        {a ? a.activity_type_name : row.text}
        {place ? <>, <strong>{place}</strong></> : null}
        {(row.when || a?.moment_display) && (
          <span className="ml-2 text-[12px]" style={{ opacity: 0.65 }}>{[row.when, a?.moment_display].filter(Boolean).join(" · ")}</span>
        )}
        {optional && Number(a?.optional_activity_price) > 0 && (
          <span className="block text-sm" style={{ color: C.goldSoft }}>
            {money(a.optional_activity_price)} {PER_LABEL[a.price_per] || ""}
          </span>
        )}
        <ActivityExtra a={a} light={!optional} />
      </span>
    </motion.li>
  );
}

function StayCard({ day }) {
  const acc = day.accommodation_info;
  const photos = [acc.featured_image, ...(day.accommodation_images || [])].filter(Boolean);
  const rooms = (day.selected_rooms || []).map((r) => `${r.quantity} × ${r.room_type_name}`).join(", ");
  return (
    <motion.div
      {...reveal(0.05, 48)}
      className="overflow-hidden rounded-lg border shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]"
      style={{ borderColor: C.line, background: "rgb(var(--panel-rgb) / 0.9)" }}
    >
      {photos[0] && (
        <div className="relative aspect-[16/9] overflow-hidden">
          <motion.img
            src={photos[0]}
            alt={acc.name}
            loading="lazy"
            className="h-full w-full object-cover"
            initial={{ scale: 1.12 }}
            whileInView={{ scale: 1 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 1.6, ease: "easeOut" }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-page via-transparent to-transparent" />
          {acc.tag_label && (
            <span className="absolute left-5 top-5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] backdrop-blur-md" style={{ background: "rgba(38,40,39,0.55)", color: "var(--photo-accent, rgb(var(--brand2-light-rgb)))" }}>
              {acc.tag_label.replace(/([a-z])([A-Z])/g, "$1 $2")}
            </span>
          )}
        </div>
      )}
      <div className="p-6 sm:p-8">
        <p className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.22em]" style={{ color: C.gold }}>
          <BedDouble className="h-4 w-4" /> Your stay · {nightsLabel(day.nights_number || 1)}
        </p>
        <h3 className="mt-3 text-3xl" style={{ ...serif, color: C.strong }}>{acc.name}</h3>
        {(acc.location || rooms) && (
          <p className="mt-2 text-sm" style={{ color: C.muted }}>
            {[acc.location, rooms].filter(Boolean).join(" · ")}
          </p>
        )}
        {day.accommodation_description && (
          <p className="mt-4 text-[15px] leading-relaxed" style={{ color: "rgb(var(--fg-strong-rgb) / 0.82)" }}>{day.accommodation_description}</p>
        )}
        <VideoEmbed url={day.accommodation_video} title={acc.name} className="mt-5" />
        {photos.length > 1 && (
          <div className="mt-5 grid grid-cols-3 gap-2">
            {photos.slice(1, 4).map((src) => (
              <img key={src} src={src} alt="" loading="lazy" className="aspect-square w-full rounded-md object-cover" />
            ))}
          </div>
        )}
        <AlternativeStays day={day} className="mt-6" />
      </div>
    </motion.div>
  );
}
