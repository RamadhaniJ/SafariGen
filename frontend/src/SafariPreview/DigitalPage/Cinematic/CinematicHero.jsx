import { useRef } from "react";
import { motion, useScroll, useTransform, useReducedMotion } from "framer-motion";
import { ArrowDown } from "lucide-react";
import { C, EASE, serif, formatLongDate, countriesWithFlags } from "./cinematic";

/**
 * First screen: full photo with a slow zoom, then the essentials on top —
 * country, length of the tour, the tour title in large type, who created it,
 * and a round "Tour preview" button that scrolls to the map.
 */
export default function CinematicHero({ clientInfo, heroImage, nights, onExplore }) {
  const ref = useRef(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const textY = useTransform(scrollYProgress, [0, 1], [0, still ? 0 : -100]);
  const fade = useTransform(scrollYProgress, [0, 0.75], [1, 0]);
  const photoY = useTransform(scrollYProgress, [0, 1], ["0%", still ? "0%" : "16%"]);

  const title = clientInfo?.tour_title || "Your Safari";
  const words = title.split(" ");
  const days = clientInfo?.tour_length;
  const countries = countriesWithFlags(clientInfo?.country_visited);
  const agent = clientInfo?.creator_full_name;
  const company = clientInfo?.company_name;
  const guest = [clientInfo?.salutation && `${clientInfo.salutation}.`, clientInfo?.first_name, clientInfo?.last_name]
    .filter(Boolean)
    .join(" ");

  const appear = (delay) => ({
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, ease: EASE, delay },
  });

  return (
    <section ref={ref} id="overview" className="relative h-[100svh] min-h-[600px] overflow-hidden" style={{ background: C.photoBg }}>
      {/* Photo with a slow zoom and parallax */}
      <motion.div className="absolute inset-0" style={{ y: photoY }}>
        {heroImage ? (
          <motion.img
            src={heroImage}
            alt=""
            className="h-full w-full object-cover"
            initial={{ scale: still ? 1 : 1.15 }}
            animate={{ scale: 1.02 }}
            transition={{ duration: still ? 0 : 14, ease: "easeOut" }}
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#33403A] via-[#262827] to-black" />
        )}
      </motion.div>
      {/* darken the left and bottom so the white text always reads */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#262827] via-transparent to-black/20" />

      <motion.div
        style={{ y: textY, opacity: fade }}
        className="relative z-10 mx-auto flex h-full max-w-6xl flex-col justify-center px-5 pb-24 pt-24 sm:px-10 lg:pl-44"
      >
        {/* country + flag */}
        {countries.length > 0 && (
          <motion.div {...appear(0.15)} className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {countries.map((c) => (
              <span key={c.name} className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: C.onPhoto }}>
                {c.flag && <img src={c.flag} alt="" className="h-[14px] w-[21px] rounded-[2px] object-cover shadow" />}
                {c.name}
              </span>
            ))}
          </motion.div>
        )}

        {/* length of the tour and who's travelling */}
        <motion.p {...appear(0.25)} className="mt-3 text-[15px]" style={{ color: C.onPhoto }}>
          {days ? (
            <>
              <strong>{days} Days / {nights} Night{nights === 1 ? "" : "s"}</strong> Tour
            </>
          ) : null}
          {clientInfo?.total_travellers ? <span style={{ color: C.onPhotoMuted }}> · {clientInfo.total_travellers}</span> : null}
          {clientInfo?.tour_start_date ? (
            <span style={{ color: C.onPhotoMuted }}> · from {formatLongDate(clientInfo.tour_start_date)}</span>
          ) : null}
        </motion.p>

        {/* title: each word slides up; a green bar marks the start */}
        <div className="mt-5 flex gap-4 sm:gap-5">
          <motion.span
            className="w-[5px] shrink-0 origin-top rounded-full"
            style={{ background: C.gold }}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.9, ease: EASE, delay: 0.3 }}
          />
          <h1
            className="max-w-4xl text-[clamp(2.3rem,6.2vw,4.8rem)] leading-[1.04]"
            style={{ ...serif, fontWeight: "var(--hero-weight, 800)", color: "#fff", textShadow: "0 2px 24px rgba(0,0,0,0.45)" }}
          >
            {words.map((w, i) => (
              <span key={i} className="inline-block overflow-hidden pb-1 align-bottom">
                <motion.span
                  className="inline-block"
                  initial={{ y: still ? 0 : "110%" }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.85, ease: EASE, delay: 0.4 + i * 0.06 }}
                >
                  {w}&nbsp;
                </motion.span>
              </span>
            ))}
          </h1>
        </div>

        {guest && (
          <motion.p {...appear(0.7 + words.length * 0.06)} className="mt-5 text-sm" style={{ color: C.onPhoto }}>
            Prepared for <strong>{guest}</strong>
          </motion.p>
        )}

        {/* created by */}
        {(agent || company) && (
          <motion.div {...appear(0.85 + words.length * 0.06)} className="mt-7 flex items-center gap-3">
            {clientInfo?.company_logo ? (
              <img src={clientInfo.company_logo} alt="" className="h-11 w-11 rounded-full bg-white object-contain p-0.5 ring-2 ring-white/20" />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-full text-base font-bold text-white" style={{ background: C.deep }}>
                {(agent || company).charAt(0)}
              </span>
            )}
            <div className="leading-tight">
              <p className="text-[11px] uppercase tracking-[0.18em]" style={{ color: C.onPhotoMuted }}>Created by</p>
              <p className="text-[15px]" style={{ color: "#fff" }}>
                <strong>{agent || company}</strong>
                {agent && company ? <span style={{ color: C.onPhotoMuted }}> – {company}</span> : null}
              </p>
            </div>
          </motion.div>
        )}
      </motion.div>

      {/* round "Tour preview" button that scrolls to the map */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center">
      <motion.button
        type="button"
        onClick={onExplore}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.4, duration: 0.8, ease: EASE }}
        className="group pointer-events-auto flex h-[92px] w-[184px] flex-col items-center justify-center gap-1.5 rounded-t-full border border-b-0 pt-3 text-[11px] font-semibold uppercase tracking-[0.2em] backdrop-blur-md transition hover:bg-white/10"
        style={{ borderColor: "rgba(255,255,255,0.35)", color: "#fff", background: "rgba(38,40,39,0.35)" }}
        aria-label="Tour preview: go to the map"
      >
        <motion.span
          animate={still ? {} : { y: [0, 5, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          className="flex h-8 w-8 items-center justify-center rounded-full"
          style={{ background: C.deep }}
        >
          <ArrowDown className="h-4 w-4 text-white" />
        </motion.span>
        Tour preview
      </motion.button>
      </div>
    </section>
  );
}
