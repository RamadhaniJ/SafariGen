// Ivory PDF: a heritage field journal.
// Warm paper, double-ruled frames, a medallion logo, arch-shaped photos, roman numerals,
// coordinates, a postmark on the letter, an account "ledger" with dotted leaders and each
// stay shown as a postcard with a stamp.
import { useId } from "react";
import { roman, usd } from "./pdfModel";
import { BRAND, brandA, Logo, Photo, RouteMap, letterSize, webHost, PhotoCredits, VideoLinks, TermsDocsPage } from "./common";
import { money } from "../../DigitalPage/Cinematic/cinematic";
import { prettyTag } from "../../DigitalPage/Layouts/shared";

const C = "'Cormorant Garamond', Georgia, serif";
const G = "'EB Garamond', Georgia, serif";
export const IVORY_PAPER = "#F3EDE1";
const K = { paper: IVORY_PAPER, card: "#FBF8F1", ink: "#2A251E", text: "#3B352C", muted: "#857B6B", line: "#D8CDB9" };

const Caps = ({ children, className = "", color = K.muted }) => (
  <p className={`text-[8.5px] font-semibold uppercase tracking-[0.26em] ${className}`} style={{ fontFamily: G, color }}>{children}</p>
);

function Flourish({ width = 64, className = "" }) {
  return (
    <div className={`flex items-center justify-center gap-2 ${className}`}>
      <span className="h-px" style={{ width, background: brandA(0.55) }} />
      <span className="h-1 w-1 rounded-full" style={{ background: BRAND }} />
      <span className="h-2 w-2 rotate-45 border" style={{ borderColor: BRAND }} />
      <span className="h-1 w-1 rounded-full" style={{ background: BRAND }} />
      <span className="h-px" style={{ width, background: brandA(0.55) }} />
    </div>
  );
}

function Frame({ inset = 8 }) {
  return (
    <>
      <div className="pointer-events-none absolute border" style={{ inset: `${inset}mm`, borderColor: brandA(0.55) }} />
      <div className="pointer-events-none absolute border" style={{ inset: `${inset + 1.6}mm`, borderColor: brandA(0.25) }} />
    </>
  );
}

function Postmark({ top, bottom, center, size = 30, className = "", style }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 100 100" className={className} style={{ width: `${size}mm`, height: `${size}mm`, transform: "rotate(-11deg)", ...style }}>
      <defs>
        <path id={`t${id}`} d="M 15,50 A 35,35 0 0 1 85,50" />
        <path id={`b${id}`} d="M 11,50 A 39,39 0 0 0 89,50" />
      </defs>
      <circle cx="50" cy="50" r="47" fill="none" stroke={BRAND} strokeWidth="1.4" opacity="0.85" />
      <circle cx="50" cy="50" r="30" fill="none" stroke={BRAND} strokeWidth="0.9" opacity="0.7" />
      <text fontSize="8.2" letterSpacing="1.6" fill={BRAND} fontFamily={G} fontWeight="600">
        <textPath href={`#t${id}`} startOffset="50%" textAnchor="middle">{(top || "").toUpperCase().slice(0, 26)}</textPath>
      </text>
      <text fontSize="7.4" letterSpacing="1.4" fill={BRAND} fontFamily={G} fontWeight="600">
        <textPath href={`#b${id}`} startOffset="50%" textAnchor="middle">{(bottom || "").toUpperCase().slice(0, 28)}</textPath>
      </text>
      <text x="50" y="55" textAnchor="middle" fontSize="15" fill={BRAND} fontFamily={C} fontStyle="italic" fontWeight="600">{center}</text>
    </svg>
  );
}

/** A photo in an arch (round top) with a thin outline a little outside it. */
function Arch({ src, className = "", height }) {
  return (
    <div className={`relative ${className}`} style={{ height }}>
      <div className="absolute -inset-[2mm] border" style={{ borderColor: brandA(0.45), borderTopLeftRadius: 9999, borderTopRightRadius: 9999 }} />
      <div className="h-full overflow-hidden" style={{ borderTopLeftRadius: 9999, borderTopRightRadius: 9999 }}><Photo src={src} /></div>
    </div>
  );
}

const Leader = ({ left, right, size = 13, strong = false, leftStyle, rightStyle }) => (
  <div className="flex items-baseline gap-2" style={{ fontFamily: G, fontSize: size, color: strong ? K.ink : K.text }}>
    <span style={leftStyle}>{left}</span>
    <span className="mb-[0.28em] flex-1 border-b border-dotted" style={{ borderColor: K.muted, opacity: 0.6 }} />
    <span className="text-right" style={{ fontWeight: strong ? 600 : 500, ...rightStyle }}>{right}</span>
  </div>
);

function ChapterHead({ no, title, note }) {
  return (
    <header className="keep mb-9 text-center">
      <p className="text-[46px] italic leading-none" style={{ fontFamily: C, fontWeight: 500, color: BRAND }}>{roman(no)}.</p>
      <h2 className="mt-3 text-[25px] uppercase leading-tight tracking-[0.14em]" style={{ fontFamily: C, fontWeight: 600, color: K.ink }}>{title}</h2>
      <Flourish className="mt-4" />
      {note && <p className="mx-auto mt-4 max-w-[130mm] text-[13px] italic leading-relaxed" style={{ fontFamily: G, color: K.muted }}>{note}</p>}
    </header>
  );
}

function Cover({ m }) {
  return (
    <section className="pdf-full" style={{ background: K.paper }}>
      <Frame />
      <div className="absolute inset-x-0 top-[19mm] flex flex-col items-center text-center">
        <div className="flex h-[24mm] w-[24mm] items-center justify-center rounded-full border bg-white" style={{ borderColor: brandA(0.5), boxShadow: `0 0 0 1.6mm ${K.paper}, 0 0 0 calc(1.6mm + 1px) ${brandA(0.3)}` }}>
          <Logo m={m} className="h-[13mm] max-w-[18mm]" />
        </div>
        <Caps className="mt-7" color={BRAND}>A private journey</Caps>
        <h1 className="mt-3 max-w-[165mm] text-[44px] leading-[1.04]" style={{ fontFamily: C, fontWeight: 600, color: K.ink }}>{m.title}</h1>
        <p className="mt-2 text-[16px] italic" style={{ fontFamily: C, color: K.muted }}>prepared for {m.guest}</p>
      </div>
      <div className="absolute left-[46mm] right-[46mm] top-[108mm]"><Arch src={m.coverPhoto} height="122mm" /></div>
      <div className="absolute inset-x-[20mm] bottom-[22mm] text-center">
        <p className="text-[19px] italic" style={{ fontFamily: C, fontWeight: 500, color: K.ink }}>{m.start}{m.end ? ` – ${m.end}` : ""}</p>
        <Caps className="mt-2">{[m.countries, m.duration, m.travellers].filter(Boolean).join("   ·   ")}</Caps>
      </div>
      <div className="absolute inset-x-[16mm] bottom-[13mm] flex justify-between">
        <Caps>{m.startCoords}</Caps>
        <Caps>{m.code ? `Ref. ${m.code}` : ""}</Caps>
      </div>
    </section>
  );
}

function Letter({ m, chapters }) {
  const size = letterSize(m, 13.5);
  const first = m.days[0]?.parts.dest.name || m.countries;
  return (
    <section className="sheet" data-fit="letter">
      <div className="pad relative" data-fit-body="">
        <Postmark top={first} bottom={m.start} center={m.year || ""} size={32} className="absolute right-[18mm] top-[11mm]" />
        <Caps color={BRAND}>Correspondence</Caps>
        <p className="mt-7 text-[34px] italic leading-tight" style={{ fontFamily: C, fontWeight: 500, color: K.ink }}>{m.greeting}</p>
        <div className="mt-6 max-w-[150mm] space-y-4" style={{ fontFamily: G, fontSize: size, lineHeight: 1.72, color: K.text }}>
          {m.letter.map((p, i) => <p key={i}>{p}</p>)}
        </div>
        {m.agent && (
          <div className="mt-8">
            <p className="text-[13px] italic" style={{ fontFamily: G, color: K.muted }}>With warm regards,</p>
            <p className="mt-1 text-[32px] italic leading-none" style={{ fontFamily: C, fontWeight: 500, color: BRAND }}>{m.agent}</p>
            {m.agentCompany && <Caps className="mt-2">{m.agentCompany}</Caps>}
          </div>
        )}
        <div className="keep mx-auto mt-14 max-w-[140mm] border-y py-7" style={{ borderColor: K.line }}>
          <Caps className="mb-5 text-center" color={BRAND}>In these pages</Caps>
          <div className="space-y-2.5">
            {chapters.map((c) => (
              <Leader key={c.no} size={14}
                left={<><span className="mr-3 inline-block w-8 italic" style={{ fontFamily: C, color: BRAND, fontWeight: 600 }}>{roman(c.no)}.</span>{c.title}</>}
                right={<span className="italic" style={{ color: K.muted }}>{c.note}</span>} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Account({ m, no }) {
  return (
    <section className="sheet" data-fit="account">
      <div className="pad" data-fit-body="">
        <ChapterHead no={no} title="The account" note={`The cost of your journey for ${m.travellers || "your party"}, in US dollars.`} />
        <div className="keep relative mx-auto max-w-[132mm] px-10 py-8" style={{ background: K.card }}>
          <div className="absolute inset-[2mm] border" style={{ borderColor: brandA(0.35) }} />
          <div className="relative space-y-3">
            <Leader left="Travellers" right={m.travellers || "—"} />
            <Leader left="Price per person" right={m.perPerson ? usd(m.perPerson) : "—"} />
            {m.discount > 0 && <Leader left={m.discountLabel} right={`−${usd(m.discount)}`} />}
            <div className="pt-3" style={{ borderTop: `3px double ${K.line}` }}>
              <Leader left={<span className="italic">Total</span>} right={m.total ? usd(m.total) : "—"} size={30} strong
                leftStyle={{ fontFamily: C }} rightStyle={{ fontFamily: C, color: BRAND }} />
              {m.approxTotal && <p className="mt-1 text-right text-[13px] italic" style={{ fontFamily: C, color: K.muted }}>{m.approxTotal}</p>}
              {m.approxNote && <p className="mt-1 text-right text-[10px]" style={{ color: K.muted }}>{m.approxNote}</p>}
            </div>
          </div>
        </div>
        <div className="mt-12 grid grid-cols-2">
          {[["Included", m.included, true], ["Not included", m.excluded, false]].map(([title, items, ok], i) => (
            <div key={title} className="keep" style={{ paddingLeft: i ? "8mm" : 0, paddingRight: i ? 0 : "8mm", borderLeft: i ? `1px solid ${K.line}` : "none" }}>
              <p className="mb-4 text-center text-[22px] italic" style={{ fontFamily: C, fontWeight: 500, color: K.ink }}>{title}</p>
              <ul className="space-y-2.5">
                {items.map((t) => (
                  <li key={t} className="flex gap-3 text-[12.5px] leading-snug" style={{ fontFamily: G, color: K.text }}>
                    <span className="w-3 shrink-0 text-center" style={{ color: ok ? BRAND : K.muted, fontFamily: C, fontWeight: 700 }}>{ok ? "✓" : "✗"}</span>{t}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Alternatives({ m, no }) {
  if (!m.alternatives.length) return null;
  return (
    <section className="sheet">
      <div className="pad">
        <ChapterHead no={no} title="Alternative stays" note="Should you prefer another lodge, tell us and we shall arrange it. The total changes by the amount shown." />
        <div className="space-y-7">
          {m.alternatives.map((d) => (
            <div key={d.key} className="keep">
              <p className="text-[16px] italic" style={{ fontFamily: C, fontWeight: 600, color: K.ink }}>
                <span style={{ color: BRAND }}>{d.label}.</span> In place of {d.main}
              </p>
              <div className="mt-2 space-y-2.5">
                {d.options.map((o) => (
                  <div key={o.name}>
                    <Leader size={13.5} left={o.name} right={o.price} />
                    {(o.kind || o.rooms) && (
                      <p className="mt-0.5 text-[11px] italic" style={{ fontFamily: G, color: K.muted }}>{[o.kind, o.rooms].filter(Boolean).join(" · ")}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Conditions({ m, no }) {
  return (
    <section className="sheet" data-fit="conditions">
      <div className="pad" data-fit-body="">
        <ChapterHead no={no} title="Conditions" note="To confirm and secure your journey, the following terms apply." />
        <div className="cols-2 text-[12px] leading-[1.65]" style={{ fontFamily: G, color: K.text }}>
          {m.terms.map((t, i) => (
            <div key={t.title} className="mb-5">
              <p className="mb-1 text-[16px] italic" style={{ fontFamily: C, fontWeight: 600, color: K.ink }}>
                <span style={{ color: BRAND }}>{roman(i + 1)}.</span> {t.title}
              </p>
              <p className="hyph">{t.text}</p>
            </div>
          ))}
        </div>
        {m.extras.length > 0 && (
          <div className="mt-10">
            <div className="keep text-center">
              <p className="text-[24px] italic" style={{ fontFamily: C, fontWeight: 500, color: K.ink }}>Additional excursions</p>
              <p className="mt-1 text-[12px] italic" style={{ fontFamily: G, color: K.muted }}>Not in the total. Tell us which you would like and we shall arrange them.</p>
              <Flourish className="mt-4" width={40} />
            </div>
            <div className="mt-6 space-y-3.5">
              {m.extras.map((x) => (
                <div key={x.key} className="keep">
                  <Leader size={13.5}
                    left={<><span className="mr-2 italic" style={{ fontFamily: C, fontWeight: 600, color: BRAND }}>{x.dayLabel}</span>{x.name}</>}
                    right={x.price} />
                  {x.place && <p className="ml-0 text-[11px] italic" style={{ fontFamily: G, color: K.muted }}>{x.place}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Route({ m, no }) {
  return (
    <section className="sheet">
      <div className="pad">
        <ChapterHead no={no} title="The route" />
        <figure className="keep relative p-[4mm]" style={{ background: K.card }}>
          <div className="absolute inset-[1.6mm] border" style={{ borderColor: brandA(0.35) }} />
          <RouteMap m={m} className="relative" look={{ bg: K.card, grid: "#E9E0CF", label: K.ink, font: G, gridStep: 12 }} />
          <figcaption className="relative mt-3 text-center text-[12px] italic" style={{ fontFamily: G, color: K.muted }}>
            Plate I. The route{m.start ? `, ${m.start} to ${m.end}` : ""}
          </figcaption>
        </figure>
        <div className="mt-9 space-y-3">
          {m.days.map(({ day, parts, short, nights }) => (
            <div key={day.id} className="keep grid grid-cols-[22mm_1fr] items-baseline">
              <span className="text-[17px] italic" style={{ fontFamily: C, fontWeight: 600, color: BRAND }}>Day {short}</span>
              <div>
                <Leader size={13.5} left={<span style={{ fontWeight: 500, color: K.ink }}>{parts.dest.name || "—"}</span>}
                  right={<span className="italic">{parts.acc ? `${parts.acc.name}, ${nights}` : "—"}</span>} />
                {parts.meals.length > 0 && <p className="text-[10.5px] italic" style={{ fontFamily: G, color: K.muted }}>{parts.meals.join(", ")}</p>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Day({ item, heading = null }) {
  const { day, parts, short, nights, moments, coords, lodgeText, videos } = item;
  const last = day.day_number + parts.nights - 1;
  const numeral = last > day.day_number ? `${roman(day.day_number)}–${roman(last)}` : roman(day.day_number);
  const side = parts.photos.slice(1, 2)[0] || parts.lodgePhotos[1];
  return (
    <article className="sheet" data-fit="day">
      <div className="pad" data-fit-body="">
        {heading}
        <header className="keep flex items-end gap-6 border-b pb-5" style={{ borderColor: K.line }}>
          <div className="shrink-0 text-center">
            <Caps>Day</Caps>
            <p className="mt-1 text-[54px] leading-[0.85]" style={{ fontFamily: C, fontWeight: 600, color: BRAND }}>{numeral}</p>
          </div>
          <div className="mb-1 h-[20mm] w-px" style={{ background: K.line }} />
          <div className="min-w-0 flex-1">
            <Caps>{[day.date_display, parts.dest.location].filter(Boolean).join("   ·   ")}</Caps>
            <h3 className="mt-2 text-[34px] leading-[1.02]" style={{ fontFamily: C, fontWeight: 600, color: K.ink }}>{parts.dest.name || "A day at leisure"}</h3>
            {coords && <p className="mt-1 text-[12px] italic" style={{ fontFamily: G, color: K.muted }}>{coords}</p>}
          </div>
        </header>
        <div className="mt-7 grid grid-cols-[66mm_1fr] gap-8">
          <div className="keep">
            <Arch src={parts.photos[0]} height="82mm" />
            {side && (
              <figure data-fit-drop="" className="mt-6 bg-white p-[2mm]" style={{ boxShadow: "0 1px 0 rgba(0,0,0,0.05)", border: `1px solid ${K.line}` }}>
                <div className="h-[30mm]"><Photo src={side} /></div>
                <figcaption className="mt-1.5 text-center text-[10.5px] italic" style={{ fontFamily: G, color: K.muted }}>{parts.dest.name}</figcaption>
              </figure>
            )}
          </div>
          <div>
            <div className="hyph space-y-3 text-[12.5px] leading-[1.72]" style={{ fontFamily: G, color: K.text }}>
              {parts.story.map((p, i) => (
                <p key={i} className={i === 0 ? "first-letter:float-left first-letter:mr-2 first-letter:text-[56px] first-letter:font-semibold first-letter:leading-[0.82] first-letter:text-brand first-letter:[font-family:'Cormorant_Garamond',serif]" : ""}>{p}</p>
              ))}
            </div>
            <VideoLinks videos={videos} className="mt-4 italic" style={{ fontFamily: G, color: BRAND }} />
            <div className="keep mt-7 py-4" style={{ borderTop: `3px double ${K.line}`, borderBottom: `3px double ${K.line}` }}>
              <p className="mb-3 text-[18px] italic" style={{ fontFamily: C, fontWeight: 600, color: K.ink }}>Field notes</p>
              <div className="space-y-2" style={{ fontFamily: G, color: K.text }}>
                {moments.map((g) => (
                  <p key={g.key} className="text-[12px] leading-snug">
                    <span className="italic" style={{ color: BRAND }}>{g.label} —</span>{" "}
                    {g.items.map((a) => `${a.name}${a.place ? `, ${a.place}` : ""}${a.note ? ` (${a.note.length > 140 ? `${a.note.slice(0, 137)}…` : a.note})` : ""}`).join("; ")}
                  </p>
                ))}
                {parts.meals.length > 0 && (
                  <p className="text-[12px]"><span className="italic" style={{ color: BRAND }}>Meals —</span> {parts.meals.join(", ")}</p>
                )}
                {(parts.optional.length > 0 || parts.optionalMeals.length > 0) && (
                  <p className="text-[11.5px] italic" style={{ color: K.muted }}>
                    Optional, at extra cost: {[
                      ...parts.optional.map((a) => `${parts.whenOf(a) ? `${parts.whenOf(a)}: ` : ""}${a.activity_type_name}${Number(a.optional_activity_price) > 0 ? ` (${money(a.optional_activity_price)})` : ""}`),
                      ...parts.optionalMeals.map((x) => `${parts.whenOf(x) ? `${parts.whenOf(x)}: ` : ""}${x.meal_name}${Number(x.price) > 0 ? ` (${money(x.price)} pp)` : ""}`),
                    ].join("; ")}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
        {parts.acc && (
          <div className="keep relative mt-7 p-[3mm]" style={{ background: K.card, boxShadow: "0 8px 18px -14px rgba(60,45,20,0.45)" }}>
            <div className="grid grid-cols-[1fr_44mm] gap-6 border border-dashed p-5" style={{ borderColor: K.line }}>
              <div className="pr-2" style={{ borderRight: `1px solid ${K.line}` }}>
                <Caps color={BRAND}>Where you will rest · {nights}</Caps>
                <p className="mt-2 text-[26px] leading-tight" style={{ fontFamily: C, fontWeight: 600, color: K.ink }}>{parts.acc.name}</p>
                <p className="mt-1 text-[12px] italic" style={{ fontFamily: G, color: K.muted }}>{[prettyTag(parts.acc.tag_label), parts.acc.location, parts.rooms].filter(Boolean).join(", ")}</p>
                {lodgeText[0] && <p className="mt-3 line-clamp-5 pr-4 text-[11.5px] leading-[1.65]" style={{ fontFamily: G, color: K.text }}>{lodgeText[0]}</p>}
              </div>
              <div className="relative">
                <div className="h-[44mm] bg-white p-[2mm]" style={{ outline: `2px dotted ${K.line}`, outlineOffset: "-1px" }}><Photo src={parts.lodgePhotos[0]} /></div>
                <Postmark top={parts.dest.name} bottom={day.date_display} center={short} size={24} className="absolute -bottom-[6mm] -left-[10mm]" style={{ opacity: 0.9 }} />
              </div>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

function Compliments({ m, no }) {
  return (
    <section className="sheet" data-fit="compliments">
      <div className="pad" data-fit-body="">
        <ChapterHead no={no} title="With compliments" note={m.ci.company_about || `Questions, changes, or ready to begin? ${m.agent || "We"} will gladly help.`} />
        <div className="mx-auto max-w-[140mm] space-y-4">
          {m.contacts.map((c) => (
            <Leader key={c.label} size={14} left={<span className="italic" style={{ color: K.muted }}>{c.label}</span>} right={<span style={{ color: K.ink }}>{c.value}</span>} />
          ))}
          {m.socials.map((s) => (
            <Leader key={s.url} size={14} left={<span className="italic" style={{ color: K.muted }}>{s.name}</span>} right={<span style={{ color: K.ink }}>{s.handle || webHost(s.url)}</span>} />
          ))}
        </div>
        {m.agent && (
          <div className="keep mt-14 text-center">
            <p className="text-[13px] italic" style={{ fontFamily: G, color: K.muted }}>Your journey is in the hands of</p>
            <p className="mt-2 text-[36px] italic leading-none" style={{ fontFamily: C, fontWeight: 500, color: BRAND }}>{m.agent}</p>
            {m.agentCompany && <Caps className="mt-3">{m.agentCompany}</Caps>}
          </div>
        )}
      </div>
    </section>
  );
}

function BackCover({ m }) {
  return (
    <section className="pdf-full flex flex-col items-center justify-center text-center" style={{ background: K.paper }}>
      <Frame />
      <div className="flex h-[30mm] w-[30mm] items-center justify-center rounded-full border bg-white" style={{ borderColor: brandA(0.5) }}>
        <Logo m={m} className="h-[16mm] max-w-[22mm]" />
      </div>
      <p className="mt-12 max-w-[140mm] text-[38px] italic leading-tight" style={{ fontFamily: C, fontWeight: 500, color: K.ink }}>We look forward to welcoming you</p>
      <Flourish className="mt-6" />
      <Caps className="mt-6" color={BRAND}>{m.company}</Caps>
      <p className="mt-3 text-[12px] italic" style={{ fontFamily: G, color: K.muted }}>{[m.ci.company_email, m.ci.company_phone, webHost(m.ci.company_website)].filter(Boolean).join("   ·   ")}</p>
      <PhotoCredits m={m} className="absolute bottom-[18mm] left-[24mm] right-[24mm] text-center" style={{ color: K.muted }} />
    </section>
  );
}

export default function IvoryPdf({ m }) {
  const chapters = [];
  const add = (title, note) => { chapters.push({ no: chapters.length + 1, title, note }); return chapters.length; };
  const nAccount = add("The account", "price and inclusions");
  const nConditions = add("Conditions", m.extras.length ? "terms and excursions" : "terms of booking");
  const nAlternatives = m.alternatives.length ? add("Alternative stays", "other lodges to choose") : null;
  const nRoute = add("The route", "the journey at a glance");
  const nDays = add("Day by day", "each day in detail");
  const nThanks = add("With compliments", "how to reach us");
  return (
    <div className="pdf-doc" style={{ background: K.paper, color: K.text, fontFamily: G }}>
      <Cover m={m} />
      <Letter m={m} chapters={chapters} />
      <Account m={m} no={nAccount} />
      <Conditions m={m} no={nConditions} />
      <Alternatives m={m} no={nAlternatives} />
      <Route m={m} no={nRoute} />
      {m.days.map((item, i) => (
        <Day key={item.day.id} item={item}
          heading={i === 0 ? (
            <div className="keep mb-6 flex items-center justify-center gap-4">
              <span className="text-[22px] italic" style={{ fontFamily: C, fontWeight: 600, color: BRAND }}>{roman(nDays)}.</span>
              <span className="text-[15px] uppercase tracking-[0.16em]" style={{ fontFamily: C, fontWeight: 600, color: K.ink }}>The journey, day by day</span>
            </div>
          ) : null} />
      ))}
      <Compliments m={m} no={nThanks} />
      <TermsDocsPage m={m} heading={<div className="mb-6 text-center"><p className="text-[30px] italic" style={{ fontFamily: C, fontWeight: 600, color: K.ink }}>Terms &amp; conditions</p><Flourish className="mt-3" width={40} /></div>}
        titleStyle={{ color: K.ink, fontFamily: C, fontStyle: "italic" }} textStyle={{ color: K.text, fontFamily: G }} linkColor={BRAND} />
      <BackCover m={m} />
    </div>
  );
}
