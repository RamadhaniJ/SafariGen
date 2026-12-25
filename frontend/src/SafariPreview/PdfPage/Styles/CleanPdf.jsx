// Clean PDF: modern Swiss grid.
// Split cover (text column + tall photo), numbered sections with a heavy rule, big figures,
// a "metro line" route strip, data tables, and days that show their plan in time-of-day
// columns (Morning / Afternoon / …) under a full-bleed photo with a colour day tile.
import { Plus, Minus } from "lucide-react";
import { usd } from "./pdfModel";
import { BRAND, BRAND_DARK, Logo, Photo, RouteMap, letterSize, webHost, PhotoCredits, VideoLinks, ActivityNote, TermsDocsPage } from "./common";
import { money } from "../../DigitalPage/Cinematic/cinematic";
import { prettyTag } from "../../DigitalPage/Layouts/shared";

const T = "'Inter Tight', 'Plus Jakarta Sans', system-ui, sans-serif";
const I = "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif";
export const CLEAN_PAPER = "#FFFFFF";
const K = { paper: CLEAN_PAPER, ink: "#0E1013", text: "#2B3038", muted: "#6B717C", line: "#E3E6EB", soft: "#F3F4F6" };
const H = { fontFamily: T, fontWeight: 800, letterSpacing: "-0.035em", color: K.ink };

const Label = ({ children, color = K.muted, className = "" }) => (
  <p className={`text-[8px] font-semibold uppercase tracking-[0.16em] ${className}`} style={{ color, fontFamily: I }}>{children}</p>
);

function Cover({ m }) {
  const rows = [["Departure", m.start], ["Return", m.end], ["Duration", m.duration], ["Travellers", m.travellers], ["Reference", m.code]].filter((r) => r[1]);
  return (
    <section className="pdf-full" style={{ background: K.paper }}>
      <div className="absolute bottom-0 right-0 top-0 w-[128mm]">
        <Photo src={m.coverPhoto} />
        <div className="absolute inset-x-0 bottom-0 h-[70mm]" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.55) 100%)" }} />
        <div className="absolute bottom-[14mm] left-[10mm] text-white">
          <p className="text-[120px] leading-[0.8]" style={{ ...H, color: "#fff", fontWeight: 900 }}>{String(m.stats.days).padStart(2, "0")}</p>
          <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em]">days{m.countries ? ` in ${m.countries}` : ""}</p>
        </div>
      </div>
      <div className="absolute bottom-0 left-0 top-0 flex w-[82mm] flex-col px-[12mm] pb-[16mm] pt-[14mm]">
        <Logo m={m} className="h-11 self-start" />
        <div className="mt-auto">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5" style={{ background: BRAND }} />
            <Label color={K.ink}>Safari proposal</Label>
          </div>
          <h1 className="mt-5 text-[31px] leading-[1.02]" style={{ ...H, fontWeight: 900 }}>{m.title}</h1>
          <p className="mt-4 text-[11px]" style={{ color: K.muted }}>Prepared for</p>
          <p className="text-[14px] font-semibold" style={{ color: K.ink }}>{m.guest}</p>
        </div>
        <div className="mt-12">
          {rows.map(([l, v]) => (
            <div key={l} className="flex items-baseline justify-between gap-3 border-t py-2" style={{ borderColor: K.line }}>
              <Label>{l}</Label>
              <span className="text-right text-[11px] font-semibold tabular-nums" style={{ color: K.ink }}>{v}</span>
            </div>
          ))}
          <div className="h-[3px]" style={{ background: BRAND }} />
        </div>
      </div>
    </section>
  );
}

function SectionHead({ no, name, title, intro }) {
  return (
    <header className="keep mb-9">
      <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.16em]" style={{ fontFamily: I }}>
        <span style={{ color: BRAND }}>{String(no).padStart(2, "0")}</span>
        <span style={{ color: K.line }}>/</span>
        <span style={{ color: K.muted }}>{name}</span>
      </div>
      <div className="mt-2 h-[2px]" style={{ background: K.ink }} />
      <div className="mt-5 grid grid-cols-12 items-end gap-6">
        <h2 className="col-span-7 text-[40px] leading-[0.98]" style={H}>{title}</h2>
        {intro && <p className="col-span-5 pb-1 text-[11px] leading-relaxed" style={{ color: K.muted }}>{intro}</p>}
      </div>
    </header>
  );
}

function RouteStrip({ m }) {
  const rows = [];
  for (let i = 0; i < m.days.length; i += 6) rows.push(m.days.slice(i, i + 6));
  return (
    <div className="space-y-8">
      {rows.map((row, r) => (
        <div key={r} className="keep relative grid" style={{ gridTemplateColumns: `repeat(${Math.max(row.length, Math.min(6, m.days.length))}, 1fr)` }}>
          <div className="absolute left-[7px] right-0 top-[27px] h-[3px]" style={{ background: BRAND }} />
          {row.map(({ day, parts, short, nights }) => (
            <div key={day.id} className="relative pr-3">
              <Label color={K.ink}>Day {short}</Label>
              <span className="relative mt-2 block h-4 w-4 rounded-full border-[3px] bg-white" style={{ borderColor: BRAND }} />
              <p className="mt-3 text-[12px] font-bold leading-tight" style={{ fontFamily: T, color: K.ink }}>{parts.dest.name || "—"}</p>
              <p className="mt-1 text-[9.5px] leading-snug" style={{ color: K.muted }}>{parts.acc ? `${parts.acc.name} · ${nights}` : "No overnight"}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Overview({ m, no }) {
  const stats = [["Days", m.stats.days], ["Nights", m.stats.nights], ["Destinations", m.stats.places], ["Parks", m.stats.parks], ["Stays", m.stats.lodges]].filter((x) => x[1]);
  const size = letterSize(m, 12);
  return (
    <section className="sheet" data-fit="overview">
      <div className="pad" data-fit-body="">
        <SectionHead no={no} name="Overview" title="Your trip at a glance" intro={`${m.start}${m.end ? ` – ${m.end}` : ""}. ${m.travellers}.`} />
        <div className="keep grid gap-4" style={{ gridTemplateColumns: `repeat(${stats.length}, 1fr)` }}>
          {stats.map(([l, v]) => (
            <div key={l} className="border-t-[3px] pt-3" style={{ borderColor: BRAND }}>
              <p className="text-[52px] leading-none tabular-nums" style={{ ...H, fontWeight: 900 }}>{String(v).padStart(2, "0")}</p>
              <Label className="mt-2">{l}</Label>
            </div>
          ))}
        </div>
        <div className="mt-12 grid grid-cols-12 gap-6">
          <div className="col-span-4">
            <Label>A note from</Label>
            <p className="mt-1 text-[15px] font-bold leading-tight" style={{ fontFamily: T, color: K.ink }}>{m.agent || m.company}</p>
            {m.agentCompany && <p className="text-[10px]" style={{ color: K.muted }}>{m.agentCompany}</p>}
          </div>
          <div className="col-span-8 space-y-3" style={{ fontSize: size, lineHeight: 1.65, color: K.text }}>
            <p className="font-semibold" style={{ color: K.ink }}>{m.greeting}</p>
            {m.letter.map((p, i) => <p key={i}>{p}</p>)}
          </div>
        </div>
        <div className="mt-12">
          <div className="keep mb-5 flex items-center gap-3">
            <Label color={K.ink}>Route</Label>
            <span className="h-px flex-1" style={{ background: K.line }} />
          </div>
          <RouteStrip m={m} />
        </div>
      </div>
    </section>
  );
}

function Price({ m, no }) {
  return (
    <section className="sheet" data-fit="price">
      <div className="pad" data-fit-body="">
        <SectionHead no={no} name="Price" title="What it costs and what's included" intro="All prices in US dollars. Optional extras are not in the total." />
        <div className="keep grid grid-cols-12 text-white" style={{ background: BRAND_DARK }}>
          <div className="col-span-7 p-7">
            <Label color="rgba(255,255,255,0.7)">Total price</Label>
            <p className="mt-2 text-[56px] leading-none tabular-nums" style={{ ...H, color: "#fff", fontWeight: 900 }}>{m.total ? usd(m.total) : "—"}</p>
            {m.approxTotal && (
              <p className="mt-2 text-[16px] tabular-nums" style={{ fontFamily: T, color: "rgba(255,255,255,0.85)" }}>{m.approxTotal}</p>
            )}
            {m.approxNote && <p className="mt-1 text-[10px]" style={{ fontFamily: T, color: "rgba(255,255,255,0.65)" }}>{m.approxNote}</p>}
            {m.discount > 0 && (
              <p className="mt-3 text-[12px] tabular-nums" style={{ fontFamily: T, color: "rgba(255,255,255,0.8)" }}>
                {m.discountLabel} −{usd(m.discount)} · included in this price
              </p>
            )}
          </div>
          <div className="col-span-5 flex flex-col justify-end gap-3 p-7" style={{ background: BRAND }}>
            {[["Per person", m.perPerson ? usd(m.perPerson) : "—"], ["Travellers", m.travellers || "—"]].map(([l, v]) => (
              <div key={l} className="flex items-baseline justify-between border-b pb-2" style={{ borderColor: "rgba(255,255,255,0.3)" }}>
                <Label color="rgba(255,255,255,0.8)">{l}</Label>
                <span className="text-[16px] font-bold tabular-nums" style={{ fontFamily: T }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-9 grid grid-cols-2 gap-8">
          {[["Included", m.included, true], ["Not included", m.excluded, false]].map(([title, items, ok]) => (
            <div key={title} className="keep">
              <p className="border-b-2 pb-2 text-[15px] font-bold" style={{ fontFamily: T, color: K.ink, borderColor: K.ink }}>{title}</p>
              {items.map((t) => (
                <p key={t} className="flex gap-2.5 border-b py-2 text-[10.5px] leading-snug" style={{ borderColor: K.line, color: K.text }}>
                  {ok ? <Plus className="mt-[1px] h-3.5 w-3.5 shrink-0" style={{ color: BRAND }} strokeWidth={3} /> : <Minus className="mt-[1px] h-3.5 w-3.5 shrink-0" style={{ color: K.muted }} strokeWidth={3} />}
                  {t}
                </p>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-10">
          <div className="keep mb-4 flex items-center gap-3">
            <Label color={K.ink}>Terms</Label>
            <span className="h-px flex-1" style={{ background: K.line }} />
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-5">
            {m.terms.map((t, i) => (
              <div key={t.title} className="keep grid grid-cols-[9mm_1fr]">
                <span className="text-[15px] font-black tabular-nums" style={{ fontFamily: T, color: BRAND }}>{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <p className="text-[11px] font-bold" style={{ color: K.ink }}>{t.title}</p>
                  <p className="mt-1 text-[10px] leading-[1.6]" style={{ color: K.text }}>{t.text}</p>
                </div>
              </div>
            ))}
          </div>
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
        <SectionHead no={no} name="Options" title="Alternative stays" intro="Prefer another lodge? Tell us and we switch it. The trip total changes by the amount shown." />
        <table className="w-full border-collapse text-left text-[11px]" style={{ color: K.text }}>
          <thead>
            <tr>{["Day", "Instead of", "You could stay at", "Total"].map((h, i) => (
              <th key={h} className={`border-b-2 pb-2 ${i === 3 ? "text-right" : ""}`} style={{ borderColor: K.ink }}><Label color={K.ink}>{h}</Label></th>
            ))}</tr>
          </thead>
          <tbody>
            {m.alternatives.flatMap((d, di) => d.options.map((o, oi) => (
              <tr key={`${d.key}-${o.name}`} className="keep" style={{ background: di % 2 ? K.soft : "transparent" }}>
                <td className="whitespace-nowrap px-1 py-3 align-top font-bold" style={{ color: BRAND }}>{oi === 0 ? d.label : ""}</td>
                <td className="py-3 pr-3 align-top" style={{ color: K.muted }}>{oi === 0 ? d.main : ""}</td>
                <td className="py-3 pr-3 align-top">
                  <span className="font-semibold" style={{ color: K.ink }}>{o.name}</span>
                  {(o.kind || o.rooms) && <span className="block text-[10px]" style={{ color: K.muted }}>{[o.kind, o.rooms].filter(Boolean).join(" · ")}</span>}
                </td>
                <td className="whitespace-nowrap py-3 pr-1 text-right align-top font-bold tabular-nums" style={{ color: K.ink }}>{o.price}</td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Extras({ m, no }) {
  if (!m.extras.length) return null;
  return (
    <section className="sheet">
      <div className="pad">
        <SectionHead no={no} name="Extras" title="Optional extras" intro="Add any of these to your trip. Tell us and we update your booking." />
        <table className="w-full border-collapse text-left text-[11px]" style={{ color: K.text }}>
          <thead>
            <tr>{["Day", "Extra", "Where", "Price"].map((h, i) => (
              <th key={h} className={`border-b-2 pb-2 ${i === 3 ? "text-right" : ""}`} style={{ borderColor: K.ink }}><Label color={K.ink}>{h}</Label></th>
            ))}</tr>
          </thead>
          <tbody>
            {m.extras.map((x, i) => (
              <tr key={x.key} className="keep" style={{ background: i % 2 ? K.soft : "transparent" }}>
                <td className="whitespace-nowrap px-1 py-3 font-bold" style={{ color: BRAND }}>{x.dayLabel}</td>
                <td className="py-3 pr-3 font-semibold" style={{ color: K.ink }}>{x.name}</td>
                <td className="py-3 pr-3" style={{ color: K.muted }}>{x.place}</td>
                <td className="whitespace-nowrap py-3 pr-1 text-right font-bold tabular-nums" style={{ color: K.ink }}>{x.price}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MapAndPlan({ m, no }) {
  return (
    <section className="sheet">
      <div className="pad">
        <SectionHead no={no} name="Route" title="Map and plan" />
        <RouteMap m={m} className="keep overflow-hidden" look={{ bg: K.soft, grid: "#E8EAEE", label: K.ink, font: T, dashed: false, gridStep: 12 }} />
        <table className="mt-8 w-full border-collapse text-left text-[10.5px]" style={{ color: K.text }}>
          <thead>
            <tr>{["Day", "Destination", "Stay", "Rooms", "Meals"].map((h) => (
              <th key={h} className="border-b-2 pb-2 pr-3" style={{ borderColor: K.ink }}><Label color={K.ink}>{h}</Label></th>
            ))}</tr>
          </thead>
          <tbody>
            {m.days.map(({ day, parts, short, nights }, i) => (
              <tr key={day.id} className="keep align-top" style={{ background: i % 2 ? K.soft : "transparent" }}>
                <td className="whitespace-nowrap px-1 py-2.5 pr-3 text-[13px] font-black tabular-nums" style={{ fontFamily: T, color: BRAND }}>{short}</td>
                <td className="py-2.5 pr-3 font-semibold" style={{ color: K.ink }}>{parts.dest.name || "—"}</td>
                <td className="py-2.5 pr-3">{parts.acc ? <>{parts.acc.name}<span className="block text-[9px]" style={{ color: K.muted }}>{nights}</span></> : "—"}</td>
                <td className="py-2.5 pr-3">{parts.rooms || "—"}</td>
                <td className="py-2.5 pr-1">{parts.meals.join(", ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Day({ item, heading }) {
  const { day, parts, short, nights, moments, lodgeText, videos } = item;
  const cols = Math.min(4, Math.max(1, moments.length));
  return (
    <article className="sheet" data-fit="day">
      {heading}
      <div className="keep relative h-[90mm]">
        <Photo src={parts.photos[0]} />
        <div className="absolute -bottom-[14mm] left-[18mm] flex h-[30mm] w-[30mm] flex-col justify-between p-3 text-white" style={{ background: BRAND }}>
          <Label color="rgba(255,255,255,0.85)">Day</Label>
          <p className="leading-none tabular-nums" style={{ ...H, color: "#fff", fontWeight: 900, fontSize: short.length > 2 ? 26 : 40 }}>{short}</p>
        </div>
      </div>
      <div className="pad" data-fit-body="">
        <div className="keep -mt-[15mm] ml-[36mm] min-h-[20mm] pt-4">
          <Label>{[day.date_display, parts.dest.location].filter(Boolean).join("  ·  ")}</Label>
          <h3 className="mt-1 text-[30px] leading-[1.02]" style={H}>{parts.dest.name || "Day at leisure"}</h3>
        </div>
        {moments.length > 0 && (
          <div className="keep mt-7 grid gap-5" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
            {moments.map((g) => (
              <div key={g.key} className="border-t-2 pt-2.5" style={{ borderColor: K.ink }}>
                <Label color={BRAND}>{g.label}</Label>
                {g.items.map((a) => (
                  <p key={a.id} className="mt-1.5 text-[10.5px] leading-snug" style={{ color: K.text }}>
                    <span className="font-semibold" style={{ color: K.ink }}>{a.name}</span>{a.place ? <span className="block text-[9.5px]" style={{ color: K.muted }}>{a.place}</span> : null}<ActivityNote note={a.note} style={{ color: K.muted }} />
                  </p>
                ))}
              </div>
            ))}
          </div>
        )}
        <div className="cols-2 mt-7 text-[11px] leading-[1.7]" style={{ color: K.text }}>
          {parts.story.map((p, i) => <p key={i} className="mb-3">{p}</p>)}
        </div>
        <VideoLinks videos={videos} className="mt-2 font-semibold" style={{ color: BRAND_DARK }} />
        {parts.acc && (
          <div className="keep mt-6 grid grid-cols-[40mm_1fr] gap-5 border-t-2 pt-5" style={{ borderColor: K.ink }}>
            <div className="h-[40mm]"><Photo src={parts.lodgePhotos[0]} /></div>
            <div>
              <Label color={BRAND}>Stay</Label>
              <p className="mt-1 text-[19px] leading-tight" style={{ ...H, fontWeight: 700 }}>{parts.acc.name}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[prettyTag(parts.acc.tag_label), nights, parts.rooms, parts.meals.join(", ")].filter(Boolean).map((t) => (
                  <span key={t} className="border px-2 py-[3px] text-[9px] font-semibold" style={{ borderColor: K.line, color: K.text }}>{t}</span>
                ))}
              </div>
              {lodgeText[0] && <p className="mt-3 line-clamp-4 text-[10.5px] leading-[1.6]" style={{ color: K.muted }}>{lodgeText[0]}</p>}
            </div>
          </div>
        )}
        {(parts.optional.length > 0 || parts.optionalMeals.length > 0) && (
          <div className="keep mt-5 p-4" style={{ background: K.soft }}>
            <Label color={K.ink}>Optional extras this day</Label>
            <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1">
              {parts.optional.map((a) => (
                <p key={a.id} className="flex justify-between gap-3 text-[10.5px]" style={{ color: K.text }}>
                  <span>{parts.whenOf(a) && <span style={{ opacity: 0.7 }}>{parts.whenOf(a)} · </span>}{a.activity_type_name}</span><span className="font-bold tabular-nums" style={{ color: K.ink }}>{Number(a.optional_activity_price) > 0 ? money(a.optional_activity_price) : "On request"}</span>
                </p>
              ))}
              {parts.optionalMeals.map((x) => (
                <p key={x.id} className="flex justify-between gap-3 text-[10.5px]" style={{ color: K.text }}>
                  <span>{parts.whenOf(x) && <span style={{ opacity: 0.7 }}>{parts.whenOf(x)} · </span>}{x.meal_name}</span><span className="font-bold tabular-nums" style={{ color: K.ink }}>{Number(x.price) > 0 ? `${money(x.price)} pp` : "On request"}</span>
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

function Contact({ m, no }) {
  const [main, ...rest] = m.contacts.filter((c) => ["Email", "Phone"].includes(c.label)).concat(m.contacts.filter((c) => !["Email", "Phone"].includes(c.label)));
  return (
    <section className="sheet" data-fit="contact">
      <div className="pad" data-fit-body="">
        <SectionHead no={no} name="Contact" title={`Talk to ${m.company || "us"}`} intro={m.ci.company_about || "Questions, changes, or ready to book? Get in touch."} />
        {main && (
          <div className="keep border-t-[3px] pt-4" style={{ borderColor: BRAND }}>
            <Label>{main.label}</Label>
            <p className="mt-1 text-[30px] leading-tight" style={H}>{main.value}</p>
          </div>
        )}
        <div className="mt-6 grid grid-cols-2 gap-x-8">
          {rest.map((c) => (
            <div key={c.label} className="keep border-t py-3" style={{ borderColor: K.line }}>
              <Label>{c.label}</Label>
              <p className="mt-1 break-words text-[14px] font-semibold" style={{ fontFamily: T, color: K.ink }}>{c.value}</p>
            </div>
          ))}
          {m.socials.map((s) => (
            <div key={s.url} className="keep border-t py-3" style={{ borderColor: K.line }}>
              <Label>{s.name}</Label>
              <p className="mt-1 text-[14px] font-semibold" style={{ fontFamily: T, color: K.ink }}>{s.handle || webHost(s.url)}</p>
            </div>
          ))}
        </div>
        {m.agent && (
          <div className="keep mt-10 flex items-center gap-5 p-6" style={{ background: K.soft }}>
            <span className="flex h-14 w-14 items-center justify-center text-[20px] font-black text-white" style={{ background: BRAND, fontFamily: T }}>
              {m.agent.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
            </span>
            <div>
              <Label>Your planner</Label>
              <p className="mt-0.5 text-[20px]" style={H}>{m.agent}</p>
              {m.agentCompany && <p className="text-[10px]" style={{ color: K.muted }}>{m.agentCompany}</p>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function BackCover({ m }) {
  return (
    <section className="pdf-full text-white" style={{ background: BRAND_DARK }}>
      <div className="absolute left-[16mm] top-[16mm] bg-white p-3"><Logo m={m} className="h-12" /></div>
      <div className="absolute bottom-[22mm] left-[16mm] right-[16mm]">
        <p className="text-[92px] leading-[0.9]" style={{ ...H, color: "#fff", fontWeight: 900 }}>Thank<br />you.</p>
        <p className="mt-6 max-w-[120mm] text-[13px] leading-relaxed text-white/80">We look forward to welcoming you on {m.title}.</p>
        <div className="mt-10 grid grid-cols-3 gap-6 border-t pt-4" style={{ borderColor: "rgba(255,255,255,0.3)" }}>
          {[["Email", m.ci.company_email], ["Phone", m.ci.company_phone], ["Website", webHost(m.ci.company_website)]].filter((x) => x[1]).map(([l, v]) => (
            <div key={l}>
              <Label color="rgba(255,255,255,0.6)">{l}</Label>
              <p className="mt-1 break-words text-[12px] font-semibold">{v}</p>
            </div>
          ))}
        </div>
        <PhotoCredits m={m} className="mt-6 text-white/50" />
      </div>
    </section>
  );
}

export default function CleanPdf({ m }) {
  let n = 0;
  const next = () => ++n;
  const nOverview = next(), nPrice = next();
  const nExtras = m.extras.length ? next() : null;
  const nAlternatives = m.alternatives.length ? next() : null;
  const nRoute = next(), nDays = next(), nContact = next();
  return (
    <div className="pdf-doc" style={{ background: K.paper, color: K.text, fontFamily: I }}>
      <Cover m={m} />
      <Overview m={m} no={nOverview} />
      <Price m={m} no={nPrice} />
      <Extras m={m} no={nExtras} />
      <Alternatives m={m} no={nAlternatives} />
      <MapAndPlan m={m} no={nRoute} />
      {m.days.map((item, i) => (
        <Day key={item.day.id} item={item}
          heading={i === 0 ? (
            <div className="pad keep !pb-5">
              <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.16em]">
                <span style={{ color: BRAND }}>{String(nDays).padStart(2, "0")}</span><span style={{ color: K.line }}>/</span><span style={{ color: K.muted }}>Days</span>
              </div>
              <div className="mt-2 h-[2px]" style={{ background: K.ink }} />
              <h2 className="mt-4 text-[30px] leading-none" style={H}>Day by day</h2>
            </div>
          ) : null} />
      ))}
      <Contact m={m} no={nContact} />
      <TermsDocsPage m={m} heading={<div className="mb-6 border-t-2 pt-3" style={{ borderColor: K.ink }}><Label color={BRAND}>Terms</Label><h2 className="mt-1 text-[30px] leading-tight" style={H}>Terms &amp; conditions</h2></div>}
        titleStyle={{ color: K.ink }} textStyle={{ color: K.text }} linkColor={BRAND_DARK} />
      <BackCover m={m} />
    </div>
  );
}
