import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { C, CARD, serif, reveal, dayId, dayRangeLabel, nightsLabel, splitMeals, firstPhoto, money } from "./cinematic";

const PER_LABEL = { "Per Personal": "per person", "Per Group": "per group", "Per Vehicle": "per vehicle" };

/**
 * One day of the trip: the destination photo stays pinned while the day's
 * story, activities, lodge and meals scroll over it.
 */
export default function DaySection({ day, index, total }) {
  // The day's title fades out once the cards start covering it.
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const introFade = useTransform(scrollYProgress, [0.2, 0.36], [1, 0]);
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
        {photo && <img src={photo} alt={dest.name || ""} className="h-full w-full object-cover" loading="lazy" />}
        <div className="absolute inset-0" style={{ background: "rgba(20,22,21,0.5)" }} />

        <motion.div style={{ opacity: introFade }} className="absolute inset-x-0 bottom-0 mx-auto max-w-6xl px-5 pb-[14svh] sm:px-10 lg:pl-44">
          <motion.div {...reveal(0)}>
            <p className="text-sm" style={{ color: C.cream }}>
              <span className="mr-2 rounded px-2.5 py-1 font-semibold text-white" style={{ background: C.deep }}>
                {dayRangeLabel(day)}
              </span>
              {day.date_display}
            </p>
            <h2 className="mt-4 text-[clamp(2.2rem,6vw,4.4rem)] leading-[1.05]" style={{ ...serif, color: "#fff" }}>
              {dest.name || "Free day"}
            </h2>
            {dest.location && <p className="mt-2 text-sm" style={{ color: C.cream }}>{dest.location}</p>}
            <p className="mt-6 text-xs" style={{ color: C.cream }}>
              Stop {index + 1} of {total}
            </p>
          </motion.div>
        </motion.div>
      </div>

      {/* content scrolling over the photo */}
      <div className="relative z-10 -mt-[100svh] px-4 pb-24 pt-[92svh] sm:px-8 lg:pl-44">
        <div className="mx-auto max-w-3xl space-y-4">
          {story.length > 0 && (
            <Card>
              <Heading>{dayRangeLabel(day)} · {nightsLabel(day.nights_number || 1)}</Heading>
              <div className="mt-3 space-y-4 text-[16px] leading-relaxed" style={{ color: "rgba(255,255,255,0.86)" }}>
                {story.map((p, i) => <p key={i}>{p}</p>)}
              </div>
            </Card>
          )}

          {gallery.length > 0 && (
            <motion.div {...reveal(0)} className={`grid gap-2 ${gallery.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
              {gallery.map((src, i) => (
                <img
                  key={src}
                  src={src}
                  alt=""
                  loading="lazy"
                  className={`aspect-[4/3] h-full w-full rounded object-cover ${gallery.length === 3 && i === 0 ? "col-span-2" : ""}`}
                />
              ))}
            </motion.div>
          )}

          {(included.length > 0 || optional.length > 0 || day.accommodation_info) && (
            <ActivitiesBox day={day} included={included} optional={optional} />
          )}

          {day.accommodation_info && <StayCard day={day} />}

          {(meals.length > 0 || (day.optional_meals || []).length > 0) && (
            <Card>
              <Heading>Meals</Heading>
              {meals.length > 0 && (
                <p className="mt-3 text-[15px]" style={{ color: C.cream }}>{meals.join(", ")}</p>
              )}
              {(day.optional_meals || []).map((m) => (
                <p key={m.id} className="mt-3 flex items-center justify-between gap-4 text-sm" style={{ color: C.cream }}>
                  <span>{m.meal_name} <span style={{ color: C.muted }}>(optional)</span></span>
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

function Card({ children }) {
  return (
    <motion.div {...reveal(0)} className={`${CARD} p-6 sm:p-8`}>
      {children}
    </motion.div>
  );
}

function Heading({ children }) {
  return <h3 className="text-lg font-bold" style={{ color: "#fff" }}>{children}</h3>;
}

/** "Activities Day 1": a plain list of what happens, then a separate part for paid extras. */
function ActivitiesBox({ day, included, optional }) {
  const lodge = day.accommodation_info?.name;
  const nights = day.nights_number || 1;
  const rows = [
    ...included.map((a) => ({ key: a.id, a })),
    ...(lodge ? [{ key: "check-in", text: "Check-in", place: lodge }] : []),
    ...(lodge ? [{ key: "overnight", text: nights > 1 ? `Overnight stay (${nights} nights)` : "Overnight stay", place: lodge }] : []),
  ];
  return (
    <motion.div {...reveal(0)} className="overflow-hidden rounded border" style={{ borderColor: C.line }}>
      <div className="p-6 sm:p-8" style={{ background: C.deep }}>
        <h3 className="text-lg font-bold text-white">Activities, {dayRangeLabel(day)}</h3>
        <ul className="mt-3 divide-y divide-white/15">
          {rows.map((r) => <ActivityRow key={r.key} row={r} />)}
        </ul>
      </div>
      {optional.length > 0 && (
        <div className="p-6 sm:px-8" style={{ background: C.panel }}>
          <h3 className="text-lg font-bold text-white">Optional extras</h3>
          <ul className="mt-3 divide-y divide-white/10">
            {optional.map((a) => <ActivityRow key={a.id} row={{ a }} optional />)}
          </ul>
        </div>
      )}
    </motion.div>
  );
}

function ActivityRow({ row, optional }) {
  const { a } = row;
  const place = a
    ? a.main_location_name || [a.start_location_name, a.via_location_name, a.end_location_name].filter(Boolean).join(" to ")
    : row.place;
  return (
    <li className="flex items-baseline justify-between gap-4 py-2.5 text-[15px] leading-snug text-white">
      <span className="min-w-0">
        {a ? a.activity_type_name : row.text}
        {place ? <>, <strong>{place}</strong></> : null}
        {optional && Number(a?.optional_activity_price) > 0 && (
          <span className="block text-sm" style={{ color: C.goldSoft }}>
            {money(a.optional_activity_price)} {PER_LABEL[a.price_per] || ""}
          </span>
        )}
      </span>
      {a?.moment_display && <span className="shrink-0 text-[13px]" style={{ color: "rgba(255,255,255,0.7)" }}>{a.moment_display}</span>}
    </li>
  );
}

function StayCard({ day }) {
  const acc = day.accommodation_info;
  const photos = [acc.featured_image, ...(day.accommodation_images || [])].filter(Boolean);
  const rooms = (day.selected_rooms || []).map((r) => `${r.quantity} × ${r.room_type_name}`).join(", ");
  return (
    <motion.div {...reveal(0)} className={`${CARD} overflow-hidden`}>
      {photos[0] && <img src={photos[0]} alt={acc.name} loading="lazy" className="aspect-[16/9] w-full object-cover" />}
      <div className="p-6 sm:p-8">
        <p className="text-sm" style={{ color: C.muted }}>
          Your stay · {nightsLabel(day.nights_number || 1)}
          {acc.tag_label ? ` · ${acc.tag_label.replace(/([a-z])([A-Z])/g, "$1 $2")}` : ""}
        </p>
        <h3 className="mt-1 text-2xl" style={{ ...serif, color: "#fff" }}>{acc.name}</h3>
        {(acc.location || rooms) && (
          <p className="mt-2 text-sm" style={{ color: C.muted }}>
            {[acc.location, rooms].filter(Boolean).join(" · ")}
          </p>
        )}
        {day.accommodation_description && (
          <p className="mt-4 text-[15px] leading-relaxed" style={{ color: "rgba(255,255,255,0.82)" }}>{day.accommodation_description}</p>
        )}
        {photos.length > 1 && (
          <div className="mt-5 grid grid-cols-3 gap-2">
            {photos.slice(1, 4).map((src) => (
              <img key={src} src={src} alt="" loading="lazy" className="aspect-square w-full rounded object-cover" />
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
