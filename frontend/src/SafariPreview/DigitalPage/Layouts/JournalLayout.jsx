// "Journal" layout, used by the Ivory style (looks.js).
// Reads like a printed travel journal: a framed cover photo with a see-through
// title panel, small label chips with a thin rule, serif day titles, story text,
// big photos one under another, an outlined activities box and the lodge,
// then a list of all stays at the end.
import { motion } from "framer-motion";
import { MapPin, BedDouble } from "lucide-react";
import { C, serif, reveal, dayId, dayRangeLabel, nightsLabel, formatLongDate, countriesWithFlags } from "../Cinematic/cinematic";
import RouteMap from "../Cinematic/RouteMap";
import { Chip, CoverIntro, PhotoStack, ActivityLine, activityRows, MealsLine, LodgeSummary, dayParts, prettyTag, AlternativeStays, VideoEmbed } from "./shared";

export default function JournalLayout({ clientInfo, days, heroImage, nights }) {
  return (
    <>
      <JournalCover clientInfo={clientInfo} heroImage={heroImage} nights={nights} />
      <CoverIntro clientInfo={clientInfo} className="lg:pl-44" />
      <div className="px-4 sm:px-8 lg:pl-44">
        <div className="mx-auto max-w-3xl">
          <Chip rule className="mt-14">Map</Chip>
        </div>
      </div>
      <RouteMap days={days} clientInfo={clientInfo} stacked hideTitle />
      <div className="px-4 pb-24 sm:px-8 lg:pl-44">
        <div className="mx-auto max-w-3xl space-y-20">
          {days.map((day) => (
            <JournalDay key={day.id} day={day} />
          ))}
          <LodgeSummary days={days} heading={<><Chip rule>Your stays</Chip><h2 className="mt-5 text-3xl" style={{ ...serif, color: C.strong }}>Accommodation overview</h2></>} />
        </div>
      </div>
    </>
  );
}

function JournalCover({ clientInfo, heroImage, nights }) {
  const days = clientInfo?.tour_length;
  const countries = countriesWithFlags(clientInfo?.country_visited);
  const agent = clientInfo?.creator_full_name;
  const company = clientInfo?.company_name;
  const guest = [clientInfo?.salutation && `${clientInfo.salutation}.`, clientInfo?.first_name, clientInfo?.last_name].filter(Boolean).join(" ");
  return (
    <section id="overview" className="px-3 pb-4 pt-20 sm:px-5">
      <div className="relative mx-auto flex min-h-[82svh] max-w-7xl items-center overflow-hidden rounded-sm lg:ml-40">
        {heroImage ? (
          <motion.img
            src={heroImage}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            initial={{ scale: 1.08 }}
            animate={{ scale: 1 }}
            transition={{ duration: 6, ease: "easeOut" }}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#4A4337] to-[#1E1B16]" />
        )}
        <div className="absolute inset-0 bg-black/20" />

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="relative m-4 max-w-xl p-6 backdrop-blur-md sm:m-10 sm:p-9"
          style={{ background: "rgb(var(--panel-rgb) / 0.86)" }}
        >
          {days ? (
            <span className="inline-block rounded-sm bg-brand px-3 py-1.5 text-[13px] font-bold text-white">
              {days} Days / {nights} Night{nights === 1 ? "" : "s"}
            </span>
          ) : null}
          {clientInfo?.total_travellers && (
            <p className="mt-3 text-sm" style={{ color: C.muted }}>{clientInfo.total_travellers}</p>
          )}
          <h1 className="mt-3 text-[clamp(2rem,4.6vw,3.2rem)] leading-[1.1]" style={{ ...serif, fontWeight: "var(--hero-weight, 600)", color: C.strong }}>
            {clientInfo?.tour_title || "Your Safari"}
          </h1>
          {countries.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
              {countries.map((c) => (
                <span key={c.name} className="inline-flex items-center gap-2 text-sm" style={{ color: C.cream }}>
                  {c.flag && <img src={c.flag} alt="" className="h-[13px] w-[19px] rounded-[2px] object-cover" />}
                  {c.name}
                </span>
              ))}
            </div>
          )}
          {clientInfo?.tour_start_date && (
            <p className="mt-2 text-sm" style={{ color: C.muted }}>From {formatLongDate(clientInfo.tour_start_date)}</p>
          )}
          {guest && (
            <p className="mt-5 text-sm" style={{ color: C.cream }}>
              Prepared for <strong style={{ color: C.strong }}>{guest}</strong>
            </p>
          )}
          {(agent || company) && (
            <div className="mt-5 flex items-center gap-3 border-t pt-4" style={{ borderColor: C.line }}>
              {clientInfo?.company_logo && (
                <img src={clientInfo.company_logo} alt="" className="h-10 w-10 rounded-full bg-white object-contain p-0.5" />
              )}
              <p className="text-sm leading-tight" style={{ color: C.cream }}>
                <span className="block text-[11px] uppercase tracking-[0.16em]" style={{ color: C.muted }}>Created by</span>
                <strong style={{ color: C.strong }}>{agent || company}</strong>
                {agent && company ? <span style={{ color: C.muted }}> · {company}</span> : null}
              </p>
            </div>
          )}
        </motion.div>
      </div>
    </section>
  );
}

function JournalDay({ day }) {
  const p = dayParts(day);
  const rows = activityRows(day, p);
  return (
    <article id={dayId(day)} className="scroll-mt-20">
      <Chip rule>{dayRangeLabel(day).replace(" – ", " & ")}</Chip>
      <motion.h2 {...reveal(0, 20)} className="mt-5 text-[clamp(2rem,5vw,2.8rem)] leading-tight" style={{ ...serif, color: C.strong }}>
        {p.dest.name || "Free day"}
      </motion.h2>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" style={{ color: C.muted }}>
        {p.dest.location && (
          <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" style={{ color: C.gold }} /> {p.dest.location}</span>
        )}
        {day.date_display && <span>{day.date_display}</span>}
      </p>

      {p.story.length > 0 && (
        <div className="mt-6 space-y-4 text-[16px] leading-relaxed" style={{ color: C.cream }}>
          {p.story.map((t, i) => <p key={i}>{t}</p>)}
        </div>
      )}
      <VideoEmbed url={day.destination_video} title={p.dest.name} className="mt-6" />

      <PhotoStack photos={p.photos} caption={p.dest.name} className="mt-8" />

      {(rows.length > 0 || p.optional.length > 0) && (
        <motion.div {...reveal(0, 24)} className="mt-8 rounded-sm border-2 p-5 sm:p-7" style={{ borderColor: "rgb(var(--brand-rgb) / 0.35)", background: C.panel }}>
          <h3 className="text-2xl" style={{ ...serif, color: C.strong }}>
            Activities <span style={{ color: C.muted, fontWeight: 400 }}>{dayRangeLabel(day)}</span>
          </h3>
          {rows.length > 0 && (
            <ul className="mt-5 space-y-3.5">
              {rows.map((r) => <ActivityLine key={r.key} a={r.a} text={r.text} place={r.place} heading={r.heading} />)}
            </ul>
          )}
          {p.optional.length > 0 && (
            <>
              <p className="mt-6 border-t pt-5 text-sm font-bold uppercase tracking-[0.14em]" style={{ borderColor: C.line, color: C.strong }}>
                Optional extras
              </p>
              <ul className="mt-3 space-y-3.5">
                {p.optional.map((a) => <ActivityLine key={a.id} a={a} optional when={p.whenOf(a)} />)}
              </ul>
            </>
          )}
        </motion.div>
      )}

      {p.acc && (
        <div className="mt-12">
          <h3 className="text-xl" style={{ ...serif, color: C.strong }}>
            Accommodation <span style={{ color: C.muted, fontWeight: 400 }}>{dayRangeLabel(day)}</span>
          </h3>
          <p className="mt-3 flex items-center gap-2 text-[26px] leading-tight" style={{ ...serif, color: C.strong }}>
            <BedDouble className="h-5 w-5 shrink-0" style={{ color: C.gold }} /> {p.acc.name}
          </p>
          <p className="mt-1.5 text-sm" style={{ color: C.muted }}>
            {[prettyTag(p.acc.tag_label), p.acc.location, nightsLabel(p.nights), p.rooms].filter(Boolean).join(" · ")}
          </p>
          {day.accommodation_description && (
            <p className="mt-4 text-[15px] leading-relaxed" style={{ color: C.cream }}>{day.accommodation_description}</p>
          )}
          <VideoEmbed url={day.accommodation_video} title={day.accommodation_info?.name} className="mt-5" />
          <PhotoStack photos={p.lodgePhotos} caption={p.acc.name} max={2} className="mt-6" />
          <AlternativeStays day={day} className="mt-6" />
        </div>
      )}

      <div className="mt-6">
        <MealsLine parts={p} />
      </div>
    </article>
  );
}
