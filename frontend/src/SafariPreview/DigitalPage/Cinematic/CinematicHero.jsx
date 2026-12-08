import { motion } from "framer-motion";
import { C, EASE, serif, formatLongDate, countriesWithFlags } from "./cinematic";

/**
 * First screen: the cover photo with the essentials on top — country, length
 * of the tour, the tour title, who it is for, who created it, and a button
 * that scrolls to the map.
 */
export default function CinematicHero({ clientInfo, heroImage, nights, onExplore }) {
  const title = clientInfo?.tour_title || "Your Safari";
  const days = clientInfo?.tour_length;
  const countries = countriesWithFlags(clientInfo?.country_visited);
  const agent = clientInfo?.creator_full_name;
  const company = clientInfo?.company_name;
  const guest = [clientInfo?.salutation && `${clientInfo.salutation}.`, clientInfo?.first_name, clientInfo?.last_name]
    .filter(Boolean)
    .join(" ");

  return (
    <section id="overview" className="relative h-[100svh] min-h-[600px] overflow-hidden" style={{ background: C.ink }}>
      {heroImage && <img src={heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      {/* one plain dark layer so the white text always reads */}
      <div className="absolute inset-0" style={{ background: "rgba(20,22,21,0.55)" }} />

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, ease: EASE }}
        className="relative z-10 mx-auto flex h-full max-w-6xl flex-col justify-center px-5 pb-24 pt-24 sm:px-10 lg:pl-44"
      >
        {countries.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {countries.map((c) => (
              <span key={c.name} className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: C.cream }}>
                {c.flag && <img src={c.flag} alt="" className="h-[14px] w-[21px] rounded object-cover" />}
                {c.name}
              </span>
            ))}
          </div>
        )}

        <p className="mt-3 text-[15px]" style={{ color: C.cream }}>
          {days ? (
            <>
              <strong>{days} Days / {nights} Night{nights === 1 ? "" : "s"}</strong> Tour
            </>
          ) : null}
          {clientInfo?.total_travellers ? <span> · {clientInfo.total_travellers}</span> : null}
          {clientInfo?.tour_start_date ? <span> · from {formatLongDate(clientInfo.tour_start_date)}</span> : null}
        </p>

        <h1
          className="mt-4 max-w-4xl text-[clamp(2.2rem,5.8vw,4.4rem)] leading-[1.08]"
          style={{ ...serif, fontWeight: 800, color: "#fff" }}
        >
          {title}
        </h1>

        {guest && (
          <p className="mt-5 text-sm" style={{ color: C.cream }}>
            Prepared for <strong>{guest}</strong>
          </p>
        )}

        {(agent || company) && (
          <div className="mt-7 flex items-center gap-3">
            {clientInfo?.company_logo ? (
              <img src={clientInfo.company_logo} alt="" className="h-11 w-11 rounded bg-white object-contain p-0.5" />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded text-base font-bold text-white" style={{ background: C.deep }}>
                {(agent || company).charAt(0)}
              </span>
            )}
            <div className="leading-tight">
              <p className="text-xs" style={{ color: C.cream }}>Created by</p>
              <p className="text-[15px]" style={{ color: "#fff" }}>
                <strong>{agent || company}</strong>
                {agent && company ? <span style={{ color: C.cream }}> – {company}</span> : null}
              </p>
            </div>
          </div>
        )}

        <div className="mt-9">
          <button
            type="button"
            onClick={onExplore}
            className="rounded px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:brightness-110"
            style={{ background: C.deep }}
          >
            See the tour
          </button>
        </div>
      </motion.div>
    </section>
  );
}
