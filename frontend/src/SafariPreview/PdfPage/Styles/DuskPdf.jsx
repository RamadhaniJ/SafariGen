// Dusk PDF: a dark luxury travel magazine.
// Masthead cover, contents + letter spread, chapter bands with outlined numbers, days that
// open on a full-bleed photo with a pull quote, drop cap and a dark "The day" sidebar.
import { Check, Minus, Plus, Utensils, BedDouble } from "lucide-react";
import { usd } from "./pdfModel";
import { BRAND, BRAND2, brandA, Logo, Photo, RouteMap, letterSize, webHost, PhotoCredits, VideoLinks, ActivityNote, TermsDocsPage } from "./common";
import { money } from "../../DigitalPage/Cinematic/cinematic";
import { prettyTag } from "../../DigitalPage/Layouts/shared";

const D = "'Playfair Display', Georgia, serif";
const S = "'Plus Jakarta Sans', system-ui, sans-serif";
export const DUSK_PAPER = "#FBFAF6";
const K = { ink: "#111312", ink2: "#181B19", paper: DUSK_PAPER, text: "#2C2E2D", muted: "#77786F", line: "#E5E1D6", soft: "#F2EFE7" };

const Kicker = ({ children, color = BRAND, className = "" }) => (
  <p className={`text-[8.5px] font-bold uppercase tracking-[0.28em] ${className}`} style={{ color, fontFamily: S }}>{children}</p>
);

const monthYear = (m) => {
  const d = m.ci.tour_start_date ? new Date(`${m.ci.tour_start_date}T00:00:00`) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : "";
};

function Cover({ m }) {
  const name = (m.company || "Safari").toUpperCase();
  const mast = Math.min(64, Math.round(560 / Math.max(7, name.length)));
  return (
    <section className="pdf-full" style={{ background: K.ink }}>
      <Photo src={m.coverPhoto} className="absolute inset-0" />
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(10,11,10,0.78) 0%, rgba(10,11,10,0.2) 24%, rgba(10,11,10,0) 42%, rgba(10,11,10,0.55) 62%, rgba(10,11,10,0.96) 88%)" }} />
      <div className="absolute left-[16mm] right-[16mm] top-[13mm] text-white">
        <p className="leading-none" style={{ fontFamily: D, fontWeight: 900, fontSize: mast, letterSpacing: "0.04em" }}>{name}</p>
        <div className="mt-3 flex items-center justify-between border-t pt-2 text-[8px] font-semibold uppercase tracking-[0.3em] text-white/80" style={{ borderColor: "rgba(255,255,255,0.4)", fontFamily: S }}>
          <span>Private safari proposal</span>
          {m.code && <span>No. {m.code}</span>}
          <span>{monthYear(m)}</span>
        </div>
      </div>
      <div className="absolute bottom-[16mm] left-[16mm] right-[16mm] text-white">
        <div className="flex items-end justify-between gap-6">
          <div className="max-w-[140mm]">
            <Kicker color={BRAND2}>Prepared for {m.guest}</Kicker>
            <h1 className="mt-3 text-[52px] leading-[0.98]" style={{ fontFamily: D, fontWeight: 900 }}>{m.title}</h1>
            {m.countries && (
              <p className="mt-3 text-[18px] italic text-white/85" style={{ fontFamily: D }}>{m.duration} through {m.countries}</p>
            )}
          </div>
          <div className="mb-1 shrink-0 rounded-full bg-white p-3"><Logo m={m} className="h-12" /></div>
        </div>
        <div className="mt-7 grid grid-cols-4 border-t" style={{ borderColor: "rgba(255,255,255,0.3)" }}>
          {[["Departure", m.start], ["Return", m.end], ["Duration", m.duration], ["Travellers", m.travellers]].map(([l, v], i) => (
            <div key={l} className="pt-3" style={{ borderLeft: i ? "1px solid rgba(255,255,255,0.18)" : "none", paddingLeft: i ? "4mm" : 0 }}>
              <Kicker color="rgba(255,255,255,0.6)">{l}</Kicker>
              <p className="mt-1 text-[14px]" style={{ fontFamily: D, fontWeight: 600 }}>{v || "—"}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ContentsLetter({ m, chapters }) {
  const size = letterSize(m, 12.5);
  const stats = [["Days", m.stats.days], ["Nights", m.stats.nights], ["Destinations", m.stats.places], ["Parks", m.stats.parks], ["Stays", m.stats.lodges]].filter((x) => x[1]);
  return (
    <section className="pdf-full text-white" style={{ background: K.ink2 }}>
      <div className="absolute inset-0 grid grid-cols-[66mm_1fr]">
        <div className="px-[12mm] pt-[18mm]" style={{ borderRight: "1px solid rgba(255,255,255,0.1)" }}>
          <Kicker color={BRAND2}>In this proposal</Kicker>
          <ol className="mt-7 space-y-5">
            {chapters.map((c) => (
              <li key={c.no} className="flex gap-3">
                <span className="w-7 shrink-0 text-[17px] italic" style={{ fontFamily: D, color: BRAND2 }}>{c.no}</span>
                <span>
                  <span className="block text-[16px] leading-tight" style={{ fontFamily: D, fontWeight: 700 }}>{c.title}</span>
                  <span className="mt-0.5 block text-[9.5px] text-white/55">{c.note}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="px-[14mm] pt-[18mm]">
          <Kicker color={BRAND2}>A letter</Kicker>
          <p className="mt-6 text-[28px] italic leading-tight" style={{ fontFamily: D }}>{m.greeting}</p>
          <div className="mt-6 space-y-4 text-white/80" style={{ fontSize: size, lineHeight: 1.8, fontFamily: S }}>
            {m.letter.map((p, i) => <p key={i}>{p}</p>)}
          </div>
          {m.agent && (
            <div className="mt-9">
              <p className="text-[24px] italic" style={{ fontFamily: D }}>{m.agent}</p>
              {m.agentCompany && <p className="mt-1 text-[9.5px] uppercase tracking-[0.2em] text-white/50">{m.agentCompany}</p>}
            </div>
          )}
        </div>
      </div>
      <div className="absolute bottom-[16mm] left-[12mm] right-[14mm] grid border-t pt-5" style={{ borderColor: "rgba(255,255,255,0.14)", gridTemplateColumns: `repeat(${stats.length}, 1fr)` }}>
        {stats.map(([l, v]) => (
          <div key={l}>
            <p className="text-[38px] leading-none" style={{ fontFamily: D, fontWeight: 900, color: BRAND2 }}>{v}</p>
            <Kicker color="rgba(255,255,255,0.55)" className="mt-2">{l}</Kicker>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Dark band across the top of a chapter's first page. */
function Band({ no, kicker, title, note, photo }) {
  return (
    <header className="keep relative h-[64mm] overflow-hidden text-white" style={{ background: K.ink }}>
      {photo && <Photo src={photo} className="absolute inset-0" style={{ opacity: 0.32 }} />}
      <div className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(17,19,18,0.95) 0%, rgba(17,19,18,0.6) 60%, rgba(17,19,18,0.25) 100%)" }} />
      <div className="absolute bottom-[10mm] left-[16mm] right-[16mm] flex items-end gap-6">
        <span className="leading-[0.8]" style={{ fontFamily: D, fontWeight: 900, fontSize: 112, color: "transparent", WebkitTextStroke: `1.4px ${BRAND2}` }}>{no}</span>
        <div className="pb-1">
          <Kicker color={BRAND2}>{kicker}</Kicker>
          <h2 className="mt-2 text-[38px] leading-none" style={{ fontFamily: D, fontWeight: 700 }}>{title}</h2>
          {note && <p className="mt-2 text-[13px] italic text-white/70" style={{ fontFamily: D }}>{note}</p>}
        </div>
      </div>
      <div className="absolute bottom-0 left-0 right-0 h-[3px]" style={{ background: BRAND }} />
    </header>
  );
}

const SubHead = ({ children, className = "" }) => (
  <h3 className={`keep flex items-center gap-4 text-[20px] italic ${className}`} style={{ fontFamily: D, color: K.ink }}>
    {children}
    <span className="h-px flex-1" style={{ background: K.line }} />
  </h3>
);

function Investment({ m, no, photo }) {
  return (
    <section className="sheet" data-fit="price">
      <Band no={no} kicker="The investment" title="Price & inclusions" note={`For ${m.travellers || "your group"}, in US dollars`} photo={photo} />
      <div className="pad" data-fit-body="">
        <div className="keep grid grid-cols-[1fr_1fr_1.3fr] border-y" style={{ borderColor: K.ink }}>
          {[["Travellers", m.travellers || "—"], ["Per person", m.perPerson ? usd(m.perPerson) : "—"]].map(([l, v]) => (
            <div key={l} className="py-5 pr-4" style={{ borderRight: `1px solid ${K.line}` }}>
              <Kicker color={K.muted}>{l}</Kicker>
              <p className="mt-2 text-[22px]" style={{ fontFamily: D, fontWeight: 700, color: K.ink }}>{v}</p>
            </div>
          ))}
          <div className="py-5 pl-6">
            <Kicker>Total price</Kicker>
            <p className="mt-1 text-[40px] leading-none" style={{ fontFamily: D, fontWeight: 900, color: BRAND }}>{m.total ? usd(m.total) : "—"}</p>
            {m.approxTotal && <p className="mt-1 text-[14px] font-semibold" style={{ color: K.muted }}>{m.approxTotal}</p>}
            {m.discount > 0 && (
              <p className="mt-2 text-[11px]" style={{ color: K.muted }}>{m.discountLabel} −{usd(m.discount)} · included</p>
            )}
            {m.approxNote && <p className="mt-1 text-[10px]" style={{ color: K.muted }}>{m.approxNote}</p>}
          </div>
        </div>
        <div className="mt-9 grid grid-cols-2 gap-10">
          {[["What's included", m.included, true], ["Not included", m.excluded, false]].map(([title, items, ok]) => (
            <div key={title} className="keep">
              <SubHead>{title}</SubHead>
              <ul className="mt-3">
                {items.map((t) => (
                  <li key={t} className="flex gap-3 border-b py-2 text-[11px] leading-snug" style={{ borderColor: K.line, color: K.text }}>
                    {ok ? <Check className="mt-[1px] h-3.5 w-3.5 shrink-0" style={{ color: BRAND }} strokeWidth={2.5} /> : <Minus className="mt-[1px] h-3.5 w-3.5 shrink-0" style={{ color: K.muted }} />}
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <SubHead className="mt-10">The fine print</SubHead>
        <div className="cols-2 mt-4 text-[10.5px] leading-[1.65]" style={{ color: K.text }}>
          {m.terms.map((t) => (
            <div key={t.title} className="mb-4">
              <p className="mb-1 text-[8.5px] font-bold uppercase tracking-[0.2em]" style={{ color: K.ink }}>{t.title}</p>
              <p className="hyph">{t.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Extras({ m, no, photo }) {
  if (!m.extras.length) return null;
  return (
    <section className="sheet">
      <Band no={no} kicker="Make it yours" title="Optional extras" note="Not in the total. Tell us which you'd like and we'll add them." photo={photo} />
      <div className="pad grid grid-cols-2 gap-x-8 gap-y-6">
        {m.extras.map((x) => (
          <div key={x.key} className="keep border-t-2 pt-3" style={{ borderColor: BRAND }}>
            <Kicker color={K.muted}>{x.dayLabel}</Kicker>
            <p className="mt-1.5 text-[17px] leading-tight" style={{ fontFamily: D, fontWeight: 700, color: K.ink }}>{x.name}</p>
            {x.place && <p className="mt-1 text-[10.5px]" style={{ color: K.muted }}>{x.place}</p>}
            <p className="mt-2 text-[15px] italic" style={{ fontFamily: D, color: BRAND }}>{x.price}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Alternatives({ m, no, photo }) {
  if (!m.alternatives.length) return null;
  return (
    <section className="sheet">
      <Band no={no} kicker="Your choice" title="Alternative stays" note="Prefer another lodge? Tell us and we'll switch it. The price changes by the amount shown." photo={photo} />
      <div className="pad space-y-6">
        {m.alternatives.map((d) => (
          <div key={d.key} className="keep border-t-2 pt-3" style={{ borderColor: BRAND }}>
            <Kicker color={K.muted}>{d.label} · {d.nights} · instead of {d.main}</Kicker>
            <div className="mt-2 grid grid-cols-2 gap-x-8 gap-y-3">
              {d.options.map((o) => (
                <div key={o.name}>
                  <p className="text-[17px] leading-tight" style={{ fontFamily: D, fontWeight: 700, color: K.ink }}>{o.name}</p>
                  {o.kind && <p className="mt-1 text-[10.5px]" style={{ color: K.muted }}>{o.kind}</p>}
                  {o.rooms && <p className="mt-0.5 text-[10.5px]" style={{ color: K.muted }}>{o.rooms}</p>}
                  {o.price && <p className="mt-1.5 text-[15px] italic" style={{ fontFamily: D, color: BRAND }}>{o.price} on the total</p>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Route({ m, no, photo }) {
  return (
    <section className="sheet">
      <Band no={no} kicker="The route" title="Your journey at a glance" note={m.start ? `${m.start} – ${m.end}` : m.duration} photo={photo} />
      <div className="pad">
        <RouteMap m={m} className="keep overflow-hidden" look={{ bg: K.soft, grid: K.line, label: K.ink, font: S }} />
        <div className="mt-8">
          {m.days.map(({ day, parts, short, nights }) => (
            <div key={day.id} className="keep grid grid-cols-[22mm_1fr_1fr_34mm] items-baseline gap-4 border-b py-3" style={{ borderColor: K.line }}>
              <span className="text-[24px] italic leading-none" style={{ fontFamily: D, color: BRAND }}>{short}</span>
              <span className="text-[15px]" style={{ fontFamily: D, fontWeight: 700, color: K.ink }}>{parts.dest.name || "—"}</span>
              <span className="text-[11px]" style={{ color: K.text }}>
                {parts.acc ? parts.acc.name : "—"}
                {parts.acc && <span className="block text-[9.5px]" style={{ color: K.muted }}>{nights}{parts.rooms ? ` · ${parts.rooms}` : ""}</span>}
              </span>
              <span className="text-right text-[10px]" style={{ color: K.muted }}>{parts.meals.join(" · ") || "—"}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function DaysOpener({ m, no }) {
  const photo = m.days.map((d) => d.parts.photos[0]).filter(Boolean)[1] || m.coverPhoto;
  return (
    <section className="pdf-full text-white" style={{ background: K.ink }}>
      <div className="absolute inset-x-0 top-0 h-[168mm]"><Photo src={photo} /></div>
      <div className="absolute inset-x-0 top-[80mm] h-[90mm]" style={{ background: `linear-gradient(180deg, rgba(17,19,18,0) 0%, ${K.ink} 96%)` }} />
      <div className="absolute left-[16mm] right-[16mm] top-[132mm]">
        <Kicker color={BRAND2}>Chapter {no}</Kicker>
        <h2 className="mt-2 text-[76px] leading-[0.9]" style={{ fontFamily: D, fontWeight: 900 }}>Day by day</h2>
        <p className="mt-3 text-[17px] italic text-white/75" style={{ fontFamily: D }}>
          {m.stats.days} days{m.stats.places ? `, ${m.stats.places} destinations` : ""}{m.stats.lodges ? `, ${m.stats.lodges} stays` : ""}
        </p>
        <div className="mt-8 grid grid-cols-2 gap-x-10">
          {m.days.map(({ day, parts, short }) => (
            <div key={day.id} className="flex items-baseline gap-4 border-b py-2.5" style={{ borderColor: "rgba(255,255,255,0.12)" }}>
              <span className="w-[13mm] shrink-0 text-[18px] italic" style={{ fontFamily: D, color: BRAND2 }}>{short}</span>
              <span className="text-[13px] font-semibold">{parts.dest.name || "—"}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Day({ item }) {
  const { day, parts, short, nights, moments, coords, lodgeText, quote, videos } = item;
  const big = short.length > 2 ? 96 : 140;
  return (
    <article className="sheet" data-fit="day">
      <div className="keep relative h-[102mm] overflow-hidden" style={{ background: K.ink }}>
        <Photo src={parts.photos[0]} />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(10,11,10,0.35) 0%, rgba(10,11,10,0) 25%, rgba(10,11,10,0) 45%, rgba(10,11,10,0.9) 100%)" }} />
        <p className="absolute left-[16mm] top-[12mm] text-[8.5px] font-semibold uppercase tracking-[0.3em] text-white/80" style={{ fontFamily: S }}>{coords}</p>
        <div className="absolute bottom-[10mm] left-[14mm] right-[16mm] flex items-end gap-5 text-white">
          <span className="leading-[0.78]" style={{ fontFamily: D, fontWeight: 900, fontSize: big }}>{short}</span>
          <div className="pb-1">
            <Kicker color={BRAND2}>{day.date_display}{parts.dest.location ? ` · ${parts.dest.location}` : ""}</Kicker>
            <h3 className="mt-2 text-[34px] leading-[1.02]" style={{ fontFamily: D, fontWeight: 700 }}>{parts.dest.name || "Day at leisure"}</h3>
          </div>
        </div>
      </div>
      <div className="pad" data-fit-body="">
        <div className="grid grid-cols-[1fr_62mm] gap-8">
          <div>
            {quote && (
              <p className="keep mb-5 border-l-[3px] pl-4 text-[17px] italic leading-snug" style={{ fontFamily: D, color: K.ink, borderColor: BRAND }}>“{quote}”</p>
            )}
            <div className="hyph space-y-3 text-[11.5px] leading-[1.78]" style={{ color: K.text }}>
              {parts.story.map((p, i) => (
                <p key={i} className={i === 0 ? "first-letter:float-left first-letter:mr-2 first-letter:mt-1 first-letter:text-[50px] first-letter:font-black first-letter:leading-[0.8] first-letter:text-brand first-letter:[font-family:'Playfair_Display',serif]" : ""}>{p}</p>
              ))}
            </div>
            <VideoLinks videos={videos} className="mt-4 font-semibold" style={{ color: BRAND }} />
          </div>
          <div className="self-start">
          <aside className="keep p-5 text-white" style={{ background: K.ink }}>
            <Kicker color={BRAND2}>The day</Kicker>
            <div className="mt-4 space-y-4">
              {moments.map((g) => (
                <div key={g.key}>
                  <p className="text-[12px] italic" style={{ fontFamily: D, color: BRAND2 }}>{g.label}</p>
                  {g.items.map((a) => (
                    <p key={a.id} className="mt-1 text-[10.5px] leading-snug text-white/90">{a.name}{a.place ? <span className="text-white/55"> · {a.place}</span> : null}<ActivityNote note={a.note} style={{ color: "rgba(255,255,255,0.6)" }} /></p>
                  ))}
                </div>
              ))}
              {parts.meals.length > 0 && (
                <p className="flex items-center gap-2 border-t pt-3 text-[10.5px] text-white/85" style={{ borderColor: "rgba(255,255,255,0.14)" }}>
                  <Utensils className="h-3.5 w-3.5" style={{ color: BRAND2 }} /> {parts.meals.join(", ")}
                </p>
              )}
              {parts.acc && (
                <p className="flex items-start gap-2 text-[10.5px] text-white/85">
                  <BedDouble className="mt-[1px] h-3.5 w-3.5 shrink-0" style={{ color: BRAND2 }} /> {parts.acc.name}
                </p>
              )}
              {(parts.optional.length > 0 || parts.optionalMeals.length > 0) && (
                <div className="border-t pt-3" style={{ borderColor: "rgba(255,255,255,0.14)" }}>
                  <Kicker color="rgba(255,255,255,0.5)">Optional · extra cost</Kicker>
                  {parts.optional.map((a) => (
                    <p key={a.id} className="mt-1.5 flex gap-1.5 text-[10px] text-white/85"><Plus className="mt-[1px] h-3 w-3 shrink-0" style={{ color: BRAND2 }} />
                      <span>{parts.whenOf(a) && <span style={{ opacity: 0.7 }}>{parts.whenOf(a)} · </span>}{a.activity_type_name}{Number(a.optional_activity_price) > 0 && <span style={{ color: BRAND2 }}> · {money(a.optional_activity_price)}</span>}</span></p>
                  ))}
                  {parts.optionalMeals.map((x) => (
                    <p key={x.id} className="mt-1.5 flex gap-1.5 text-[10px] text-white/85"><Plus className="mt-[1px] h-3 w-3 shrink-0" style={{ color: BRAND2 }} />
                      <span>{parts.whenOf(x) && <span style={{ opacity: 0.7 }}>{parts.whenOf(x)} · </span>}{x.meal_name}{Number(x.price) > 0 && <span style={{ color: BRAND2 }}> · {money(x.price)} pp</span>}</span></p>
                  ))}
                </div>
              )}
            </div>
          </aside>
          {/* one more photo; left out by fitSheets() when the day would not fit one page */}
          {parts.photos.slice(1, 2).map((src) => <div key={src} data-fit-drop="" className="keep mt-3 h-[40mm]"><Photo src={src} /></div>)}
          </div>
        </div>
        {parts.acc && (
          <div className="keep mt-5 grid grid-cols-[56mm_1fr] gap-6 border-t pt-5" style={{ borderColor: K.ink }}>
            <div className="h-[38mm]"><Photo src={parts.lodgePhotos[0]} /></div>
            <div>
              <Kicker>Your stay · {nights}</Kicker>
              <p className="mt-2 text-[22px] leading-tight" style={{ fontFamily: D, fontWeight: 700, color: K.ink }}>{parts.acc.name}</p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.14em]" style={{ color: K.muted }}>{[prettyTag(parts.acc.tag_label), parts.acc.location, parts.rooms].filter(Boolean).join("  ·  ")}</p>
              {lodgeText[0] && <p className="mt-3 line-clamp-5 text-[11px] leading-[1.7]" style={{ color: K.text }}>{lodgeText[0]}</p>}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

function Hosts({ m, no, photo }) {
  return (
    <section className="sheet" data-fit="hosts">
      <Band no={no} kicker="Get in touch" title={`About ${m.company || "us"}`} note="Questions, changes or ready to book" photo={photo} />
      <div className="pad" data-fit-body="">
        {m.ci.company_about && <p className="keep mb-8 max-w-[150mm] text-[16px] italic leading-relaxed" style={{ fontFamily: D, color: K.ink }}>{m.ci.company_about}</p>}
        <div className="grid grid-cols-2 gap-x-10">
          {m.contacts.map((c) => (
            <div key={c.label} className="keep border-b py-4" style={{ borderColor: K.line }}>
              <Kicker color={K.muted}>{c.label}</Kicker>
              <p className="mt-1.5 break-words text-[16px]" style={{ fontFamily: D, fontWeight: 600, color: K.ink }}>{c.value}</p>
            </div>
          ))}
        </div>
        {m.socials.length > 0 && (
          <p className="keep mt-6 text-[11px]" style={{ color: K.text }}>
            {m.socials.map((s, i) => (
              <span key={s.url}>{i > 0 && <span className="mx-3" style={{ color: K.line }}>|</span>}<strong style={{ color: K.ink }}>{s.name}</strong> {s.handle || webHost(s.url)}</span>
            ))}
          </p>
        )}
        {m.agent && (
          <div className="keep mt-10 flex items-center justify-between p-7 text-white" style={{ background: K.ink }}>
            <div>
              <Kicker color={BRAND2}>Your safari planner</Kicker>
              <p className="mt-2 text-[28px] italic" style={{ fontFamily: D }}>{m.agent}</p>
              {m.agentCompany && <p className="mt-1 text-[9.5px] uppercase tracking-[0.2em] text-white/55">{m.agentCompany}</p>}
            </div>
            <div className="rounded-full bg-white p-3"><Logo m={m} className="h-10" /></div>
          </div>
        )}
      </div>
    </section>
  );
}

function BackCover({ m }) {
  return (
    <section className="pdf-full flex flex-col items-center justify-center text-center text-white" style={{ background: K.ink }}>
      <Photo src={m.coverPhoto} className="absolute inset-0" style={{ opacity: 0.18 }} />
      <div className="relative flex flex-col items-center">
        <div className="rounded-full bg-white p-4"><Logo m={m} className="h-14" /></div>
        <p className="mt-12 max-w-[150mm] text-[40px] italic leading-tight" style={{ fontFamily: D }}>We look forward to welcoming you</p>
        <div className="mt-6 h-[3px] w-20" style={{ background: BRAND }} />
        <p className="mt-6 text-[9px] font-semibold uppercase tracking-[0.34em] text-white/70" style={{ fontFamily: S }}>{m.company}</p>
        <p className="mt-3 text-[11px] text-white/55">{[m.ci.company_email, m.ci.company_phone, webHost(m.ci.company_website)].filter(Boolean).join("   ·   ")}</p>
      </div>
      <PhotoCredits m={m} className="absolute bottom-[14mm] left-[20mm] right-[20mm] text-center text-white/45" />
    </section>
  );
}

export default function DuskPdf({ m }) {
  const photos = m.days.map((d) => d.parts.photos[0]).filter(Boolean);
  const pick = (i) => photos[i % Math.max(1, photos.length)] || m.coverPhoto;
  const nos = {};
  const chapters = [];
  const add = (key, title, note) => {
    nos[key] = String(chapters.length + 1).padStart(2, "0");
    chapters.push({ no: nos[key], title, note });
  };
  add("price", "Price & inclusions", "The investment and the fine print");
  if (m.extras.length) add("extras", "Optional extras", "Add-ons to make it yours");
  if (m.alternatives.length) add("alternatives", "Alternative stays", "Other lodges you could choose");
  add("route", "Your journey", "The route at a glance");
  add("days", "Day by day", "Every day in detail");
  add("hosts", "Get in touch", `About ${m.company || "us"}`);
  return (
    <div className="pdf-doc" style={{ background: K.paper, color: K.text, fontFamily: S }}>
      <Cover m={m} />
      <ContentsLetter m={m} chapters={chapters} />
      <Investment m={m} no={nos.price} photo={pick(2)} />
      <Extras m={m} no={nos.extras} photo={pick(3)} />
      <Alternatives m={m} no={nos.alternatives} photo={pick(5)} />
      <Route m={m} no={nos.route} photo={pick(4)} />
      <DaysOpener m={m} no={nos.days} />
      {m.days.map((item) => <Day key={item.day.id} item={item} />)}
      <Hosts m={m} no={nos.hosts} photo={pick(0)} />
      <TermsDocsPage m={m} heading={<div className="mb-6"><Kicker color={BRAND}>The small print</Kicker><h2 className="mt-2 text-[30px] leading-tight" style={{ fontFamily: D, fontWeight: 700, color: K.ink }}>Terms &amp; conditions</h2></div>}
        titleStyle={{ color: K.ink, fontFamily: D }} textStyle={{ color: K.text }} linkColor={BRAND} />
      <BackCover m={m} />
    </div>
  );
}
