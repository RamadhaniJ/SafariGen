// "Timeline" layout, used by the Clean style (looks.js).
// A full-width cover with the title on solid colour bars, then the whole trip
// hangs on a thin line down the left side: each part (Map, Day 1, …) gets a dot
// and a label on that line. Each day opens with a wide photo that fades into
// the page, with the title overlapping it.
import { motion } from "framer-motion";
import { MapPin, ArrowDown, BedDouble } from "lucide-react";
import { C, serif, reveal, dayId, dayRangeLabel, nightsLabel, formatLongDate, countriesWithFlags, EASE } from "../Cinematic/cinematic";
import RouteMap from "../Cinematic/RouteMap";
import { Chip, CoverIntro, ActivityLine, activityRows, MealsLine, LodgeSummary, dayParts, prettyTag, AlternativeStays, VideoEmbed } from "./shared";

export default function TimelineLayout({ clientInfo, days, heroImage, nights }) {
  return (
    <>
      <TimelineCover clientInfo={clientInfo} heroImage={heroImage} nights={nights} />
      <CoverIntro clientInfo={clientInfo} />
      <div className="relative">
        {/* the line everything hangs on */}
        <span aria-hidden className="absolute bottom-0 left-5 top-0 w-px bg-fg-strong/15 sm:left-8 lg:left-12" />
        <Stop label="Map">
          <RouteMap days={days} clientInfo={clientInfo} stacked hideTitle plain />
        </Stop>
        {days.map((day) => (
          <TimelineDay key={day.id} day={day} />
        ))}
        <Stop label="Your stays" id="stays">
          <div className="pb-20 pr-4 sm:pr-8">
            <div className="max-w-4xl">
              <LodgeSummary days={days} id="stays-list" heading={<h2 className="text-3xl" style={{ ...serif, color: C.strong }}>Accommodation overview</h2>} />
            </div>
          </div>
        </Stop>
      </div>
    </>
  );
}

/** One stop on the line: a dot, a label, then the content to the right. */
function Stop({ label, id, children }) {
  return (
    <section id={id} className="relative scroll-mt-16 pl-11 pt-14 sm:pl-16 lg:pl-24">
      <span aria-hidden className="absolute left-5 top-[66px] h-3 w-3 -translate-x-1/2 rounded-full border-2 border-brand bg-page sm:left-8 lg:left-12" />
      <Chip className="mb-6 block">{label}</Chip>
      {children}
    </section>
  );
}

function TimelineCover({ clientInfo, heroImage, nights }) {
  const days = clientInfo?.tour_length;
  const countries = countriesWithFlags(clientInfo?.country_visited);
  const agent = clientInfo?.creator_full_name;
  const company = clientInfo?.company_name;
  const guest = [clientInfo?.salutation && `${clientInfo.salutation}.`, clientInfo?.first_name, clientInfo?.last_name].filter(Boolean).join(" ");
  return (
    <section id="overview" className="relative flex h-[100svh] min-h-[600px] items-end overflow-hidden" style={{ background: C.photoBg }}>
      {heroImage && (
        <motion.img
          src={heroImage}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          initial={{ scale: 1.1 }}
          animate={{ scale: 1 }}
          transition={{ duration: 8, ease: "easeOut" }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/10" />

      <div className="relative w-full px-5 pb-28 sm:px-10 lg:pl-24">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE, delay: 0.1 }}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" style={{ color: C.onPhoto }}>
            {countries.map((c) => (
              <span key={c.name} className="inline-flex items-center gap-2 font-semibold">
                {c.flag && <img src={c.flag} alt="" className="h-[13px] w-[19px] rounded-[2px] object-cover" />}
                {c.name}
              </span>
            ))}
            {days ? <span><strong>{days} Days / {nights} Night{nights === 1 ? "" : "s"}</strong></span> : null}
            {clientInfo?.total_travellers && <span>{clientInfo.total_travellers}</span>}
            {clientInfo?.tour_start_date && <span>from {formatLongDate(clientInfo.tour_start_date)}</span>}
          </div>
        </motion.div>

        {/* title on solid colour bars, one bar per line */}
        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: EASE, delay: 0.25 }}
          className="mt-4 max-w-4xl text-[clamp(2rem,5.4vw,4rem)] leading-[1.32]"
          style={{ ...serif, fontWeight: "var(--hero-weight, 800)" }}
        >
          <span className="bg-brand px-3 text-white [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">
            {clientInfo?.tour_title || "Your Safari"}
          </span>
        </motion.h1>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7, duration: 0.6 }} className="mt-6 text-sm leading-snug" style={{ color: C.onPhoto }}>
          {guest && <p>Prepared for <strong>{guest}</strong></p>}
          {(agent || company) && (
            <p className="mt-1" style={{ color: C.onPhotoMuted }}>
              Created by <strong style={{ color: C.onPhoto }}>{agent || company}</strong>{agent && company ? ` · ${company}` : ""}
            </p>
          )}
        </motion.div>
      </div>

      <button
        type="button"
        onClick={() => document.getElementById("route")?.scrollIntoView({ behavior: "smooth" })}
        className="absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white"
        aria-label="Tour preview: go to the map"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-brand">
          <ArrowDown className="h-4 w-4" />
        </span>
        Tour preview
      </button>
    </section>
  );
}

function TimelineDay({ day }) {
  const p = dayParts(day);
  const rows = activityRows(day, p);
  const [cover, ...more] = p.photos;
  const grid = more.slice(0, 4);
  return (
    <Stop label={dayRangeLabel(day).replace(" – ", " & ")} id={dayId(day)}>
      <div className="pr-4 sm:pr-8">
        <div className="max-w-4xl">
          {/* wide photo fading into the page, title overlapping it */}
          {cover && (
            <motion.div {...reveal(0, 20)} className="relative aspect-[21/9] min-h-[220px] overflow-hidden rounded-sm">
              <img src={cover} alt={p.dest.name || ""} loading="lazy" className="h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-page via-page/10 to-transparent" />
            </motion.div>
          )}
          <motion.h2
            {...reveal(0.05, 16)}
            className={`relative text-[clamp(2rem,5vw,3.2rem)] leading-tight ${cover ? "-mt-12 sm:-mt-16" : ""}`}
            style={{ ...serif, color: C.strong }}
          >
            {p.dest.name || "Free day"}
          </motion.h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" style={{ color: C.muted }}>
            {p.dest.location && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" style={{ color: C.gold }} /> {p.dest.location}</span>}
            {day.date_display && <span>{day.date_display}</span>}
            <span>{nightsLabel(p.nights)}</span>
          </p>

          {p.story.length > 0 && (
            <div className="mt-5 max-w-3xl space-y-4 text-[16px] leading-relaxed" style={{ color: C.cream }}>
              {p.story.map((t, i) => <p key={i}>{t}</p>)}
            </div>
          )}
          <VideoEmbed url={day.destination_video} title={p.dest.name} className="mt-6 max-w-3xl" />

          {grid.length > 0 && (
            <div className={`mt-7 grid gap-2 ${grid.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
              {grid.map((src, i) => (
                <motion.div key={src} {...reveal(i * 0.05, 16)} className={`overflow-hidden rounded-sm ${grid.length === 3 && i === 0 ? "col-span-2" : ""}`}>
                  <img src={src} alt="" loading="lazy" className="aspect-[4/3] h-full w-full object-cover" />
                </motion.div>
              ))}
            </div>
          )}

          <div className="mt-8 grid gap-8 md:grid-cols-2">
            {rows.length > 0 && (
              <div>
                <h3 className="text-sm font-bold uppercase tracking-[0.16em]" style={{ color: C.strong }}>Activities</h3>
                <ul className="mt-4 space-y-3.5">
                  {rows.map((r) => <ActivityLine key={r.key} a={r.a} text={r.text} place={r.place} heading={r.heading} />)}
                </ul>
              </div>
            )}
            {p.optional.length > 0 && (
              <div className="rounded-sm p-5" style={{ background: "rgb(var(--brand-rgb) / 0.07)" }}>
                <h3 className="text-sm font-bold uppercase tracking-[0.16em]" style={{ color: C.strong }}>Optional extras</h3>
                <ul className="mt-4 space-y-3.5">
                  {p.optional.map((a) => <ActivityLine key={a.id} a={a} optional when={p.whenOf(a)} />)}
                </ul>
              </div>
            )}
          </div>

          {p.acc && (
            <motion.div {...reveal(0, 20)} className="mt-10 grid overflow-hidden rounded-sm border md:grid-cols-[2fr_3fr]" style={{ borderColor: C.line, background: C.panel }}>
              {p.lodgePhotos[0] && (
                <img src={p.lodgePhotos[0]} alt={p.acc.name} loading="lazy" className="h-full min-h-[200px] w-full object-cover" />
              )}
              <div className="p-5 sm:p-7">
                <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.16em]" style={{ color: C.gold }}>
                  <BedDouble className="h-4 w-4" /> Your stay · {nightsLabel(p.nights)}
                </p>
                <p className="mt-2 text-2xl leading-tight" style={{ ...serif, color: C.strong }}>{p.acc.name}</p>
                <p className="mt-1 text-sm" style={{ color: C.muted }}>
                  {[prettyTag(p.acc.tag_label), p.acc.location, p.rooms].filter(Boolean).join(" · ")}
                </p>
                {day.accommodation_description && (
                  <p className="mt-3 text-[15px] leading-relaxed" style={{ color: C.cream }}>{day.accommodation_description}</p>
                )}
                <VideoEmbed url={day.accommodation_video} title={day.accommodation_info?.name} className="mt-4" />
                {p.lodgePhotos.length > 1 && (
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {p.lodgePhotos.slice(1, 4).map((src) => (
                      <img key={src} src={src} alt="" loading="lazy" className="aspect-square w-full rounded-sm object-cover" />
                    ))}
                  </div>
                )}
                <AlternativeStays day={day} className="mt-5" />
              </div>
            </motion.div>
          )}

          <div className="mt-6 pb-6">
            <MealsLine parts={p} />
          </div>
        </div>
      </div>
    </Stop>
  );
}
