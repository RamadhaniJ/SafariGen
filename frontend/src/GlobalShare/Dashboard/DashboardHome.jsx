// Manager and staff dashboard: figures from GET /api/itinerary/dashboard-stats/
// (backend/Itinerary/dashboard_stats.py). Managers see the whole company and the team,
// staff see their own figures first and the company's beside them.
import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight, CalendarDays, CheckCircle2, FileText, MapPin, Plus, RefreshCw,
  Send, Target, TrendingDown, TrendingUp, Trophy, Users, Wallet,
  Inbox,
} from "lucide-react";
import api from "../../Apis/api";
import { teamLink } from "../../SafariPreview/guestLinks";
import { AuthenticationContext } from "../../Apis/AuthProvider";

// Chart colours (validated pair: olive light = quotes, olive dark = booked)
const QUOTES_COLOR = "#9AAE5A";
const BOOKED_COLOR = "#4F6A23";

const STATUS = {
  DRAFT: { label: "Draft", dot: "#9A9F8C" },
  SENT: { label: "Sent to guest", dot: "#1D4E68" },
  CHANGES_REQUESTED: { label: "Changes requested", dot: "#B7791F" },
  ACCEPTED: { label: "Accepted", dot: "#1E5A3B" },
  REJECTED: { label: "Rejected", dot: "#8E2A1F" },
  ARCHIVED: { label: "Archived", dot: "#C7CEB0" },
};

const usd = (n, compact = false) =>
  n == null
    ? "–"
    : new Intl.NumberFormat("en-US", {
        style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: compact && Math.abs(n) >= 1000 ? 1 : 0,
        notation: compact && Math.abs(n) >= 10000 ? "compact" : "standard",
      }).format(n);

const shortDate = (iso) =>
  iso ? new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "–";

const daysUntil = (iso) => Math.round((new Date(iso + "T00:00:00") - new Date(new Date().toDateString())) / 86400000);

const card = "rounded-2xl bg-white border border-[#DDE2CC]/80 shadow-[0_1px_2px_rgba(37,41,30,0.04)]";

function useDashboardStats() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = () => {
    setLoading(true);
    setError(false);
    api.get("itinerary/dashboard-stats/")
      .then((r) => setData(r.data))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);
  return { data, error, loading, reload: load };
}

function SectionTitle({ children, right }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-4">
      <h2 className="text-sm font-semibold text-[#25291E]">{children}</h2>
      {right}
    </div>
  );
}

function Delta({ now, before }) {
  if (before == null || (now === 0 && before === 0)) return null;
  if (before === 0) return <span className="text-[#1E5A3B] font-semibold">new</span>;
  const pct = Math.round(((now - before) / before) * 100);
  const up = pct >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={`inline-flex items-center gap-1 font-semibold ${up ? "text-[#1E5A3B]" : "text-[#8E2A1F]"}`}>
      <Icon className="w-3.5 h-3.5" aria-hidden />
      {up ? "+" : ""}{pct}%
    </span>
  );
}

function Kpi({ icon: Icon, label, value, note, highlight }) {
  return (
    <div className={`${card} p-5 flex flex-col gap-4 ${highlight ? "!bg-[#25291E] !border-[#25291E] text-white" : ""}`}>
      <div className="flex items-center justify-between">
        <span className={`text-xs font-medium ${highlight ? "text-[#C9D49A]" : "text-[#5E6352]"}`}>{label}</span>
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${highlight ? "bg-white/10 text-[#C9D49A]" : "bg-[#E5EBCF] text-[#3C4330]"}`}>
          <Icon className="w-[18px] h-[18px]" aria-hidden />
        </span>
      </div>
      <div>
        <div className={`text-[28px] leading-none font-extrabold tracking-tight tabular-nums ${highlight ? "text-white" : "text-[#25291E]"}`}>{value}</div>
        <div className={`mt-2 text-xs flex flex-wrap items-center gap-1.5 ${highlight ? "text-white/70" : "text-[#5E6352]"}`}>{note}</div>
      </div>
    </div>
  );
}

function MonthlyChart({ months }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...months.map((m) => m.quotes));
  const totalQuotes = months.reduce((s, m) => s + m.quotes, 0);
  const totalBooked = months.reduce((s, m) => s + m.booked, 0);
  return (
    <div className={`${card} p-5 sm:p-6`}>
      <SectionTitle
        right={
          <div className="flex items-center gap-4 text-xs text-[#5E6352]">
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: QUOTES_COLOR }} />Quotes</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: BOOKED_COLOR }} />Booked</span>
          </div>
        }
      >
        Quotes and bookings, last 6 months
      </SectionTitle>
      <p className="-mt-2 mb-5 text-xs text-[#5E6352]">
        {totalQuotes} quote{totalQuotes === 1 ? "" : "s"} made, {totalBooked} booked. Counted by the month the request was made.
      </p>
      <div className="relative">
        {/* grid lines */}
        <div className="absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between pointer-events-none" aria-hidden>
          {[0, 1, 2, 3].map((i) => <div key={i} className="border-t border-dashed border-[#DDE2CC]" />)}
        </div>
        <div className="relative grid grid-cols-6 gap-2 sm:gap-4 h-52" role="list">
          {months.map((m, i) => (
            <div
              key={m.month}
              role="listitem"
              aria-label={`${m.label}: ${m.quotes} quotes, ${m.booked} booked`}
              className="relative flex flex-col items-center justify-end h-full cursor-default"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <div className={`flex items-end justify-center gap-[2px] w-full flex-1 pb-1 rounded-lg transition-colors ${hover === i ? "bg-[#F1F4E4]" : ""}`}>
                {["quotes", "booked"].map((k) => (
                  <div key={k} className="relative flex flex-col items-center justify-end h-full w-[34%] max-w-[22px]">
                    {k === "quotes" && m.quotes > 0 && (
                      <span className="text-[10px] font-semibold text-[#5E6352] tabular-nums mb-1">{m.quotes}</span>
                    )}
                    <div
                      className="w-full rounded-t"
                      style={{
                        height: `${(m[k] / max) * 82}%`,
                        minHeight: m[k] > 0 ? 3 : 0,
                        background: k === "quotes" ? QUOTES_COLOR : BOOKED_COLOR,
                      }}
                    />
                  </div>
                ))}
              </div>
              <span className={`mt-2 h-5 text-xs ${i === months.length - 1 ? "font-semibold text-[#25291E]" : "text-[#5E6352]"}`}>{m.label}</span>
              {hover === i && (
                <div className="absolute z-10 bottom-full mb-1 left-1/2 -translate-x-1/2 w-44 rounded-xl bg-[#25291E] text-white text-xs p-3 shadow-lg pointer-events-none">
                  <div className="font-semibold mb-1.5">{new Date(m.month + "-01T00:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</div>
                  <div className="flex justify-between"><span className="text-white/70">Quotes</span><span className="tabular-nums">{m.quotes} · {usd(m.value, true)}</span></div>
                  <div className="flex justify-between"><span className="text-white/70">Booked</span><span className="tabular-nums">{m.booked} · {usd(m.booked_value, true)}</span></div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatusBreakdown({ status, quotesPath }) {
  const total = status.reduce((s, x) => s + x.count, 0);
  return (
    <div className={`${card} p-5 sm:p-6`}>
      <SectionTitle right={<Link to={quotesPath} className="text-xs font-medium text-[#3C4330] hover:underline">All quotes</Link>}>
        Where quotes stand
      </SectionTitle>
      {total === 0 ? (
        <p className="text-sm text-[#5E6352]">No quotes yet.</p>
      ) : (
        <>
          <div className="flex h-2.5 rounded-full overflow-hidden gap-[2px] mb-5" aria-hidden>
            {status.filter((s) => s.count).map((s) => (
              <div key={s.status} style={{ flex: s.count, background: STATUS[s.status].dot }} />
            ))}
          </div>
          <ul className="space-y-2.5">
            {status.map((s) => (
              <li key={s.status} className="flex items-center gap-3 text-sm">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: STATUS[s.status].dot }} aria-hidden />
                <span className="flex-1 text-[#3A3F31]">{STATUS[s.status].label}</span>
                <span className="tabular-nums font-semibold text-[#25291E]">{s.count}</span>
                <span className="w-10 text-right tabular-nums text-xs text-[#5E6352]">{Math.round((s.count / total) * 100)}%</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 pt-4 border-t border-[#DDE2CC]/70 text-xs text-[#5E6352]">
            {total} quote{total === 1 ? "" : "s"} in total (latest version of each).
          </p>
        </>
      )}
    </div>
  );
}

function StatusPill({ value }) {
  const s = STATUS[value] || STATUS.DRAFT;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F6EC] border border-[#DDE2CC] px-2 py-0.5 text-[11px] font-medium text-[#3A3F31] whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: s.dot }} aria-hidden />
      {s.label}
    </span>
  );
}

function TripList({ title, rows, empty, kind }) {
  return (
    <div className={`${card} p-5 sm:p-6`}>
      <SectionTitle>{title}</SectionTitle>
      {rows.length === 0 ? (
        <p className="text-sm text-[#5E6352]">{empty}</p>
      ) : (
        <ul className="divide-y divide-[#DDE2CC]/70 -my-2">
          {rows.map((r) => {
            const d = kind === "upcoming" ? daysUntil(r.start) : null;
            return (
              <li key={r.version_id}>
                <Link
                  to={teamLink(r.client_request_id, r.version_id)}
                  className="group flex items-center gap-3 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#50583A] rounded"
                >
                  {kind === "upcoming" ? (
                    <div className="w-12 shrink-0 rounded-xl bg-[#E5EBCF] text-center py-1.5">
                      <div className="text-[10px] font-semibold uppercase text-[#4A5230]">
                        {new Date(r.start + "T00:00:00").toLocaleDateString("en-GB", { month: "short" })}
                      </div>
                      <div className="text-lg leading-none font-extrabold text-[#25291E]">{new Date(r.start + "T00:00:00").getDate()}</div>
                    </div>
                  ) : (
                    <div className="w-10 h-10 shrink-0 rounded-xl bg-[#F1F4E4] text-[#3C4330] flex items-center justify-center">
                      <FileText className="w-[18px] h-[18px]" aria-hidden />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#25291E] truncate group-hover:underline">{r.title}</div>
                    <div className="text-xs text-[#5E6352] truncate">
                      {r.client}
                      {kind === "upcoming"
                        ? ` · ${r.days} days · ${d === 0 ? "starts today" : `in ${d} day${d === 1 ? "" : "s"}`}`
                        : ` · ${shortDate(r.created.slice(0, 10))}${r.by ? ` · by ${r.by}` : ""}`}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <div className="text-sm font-semibold tabular-nums text-[#25291E]">{usd(r.total)}</div>
                    <StatusPill value={r.status} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function RankedBars({ title, rows, empty, valueLabel }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className={`${card} p-5 sm:p-6`}>
      <SectionTitle>{title}</SectionTitle>
      {rows.length === 0 ? (
        <p className="text-sm text-[#5E6352]">{empty}</p>
      ) : (
        <ul className="space-y-3.5">
          {rows.map((r) => (
            <li key={r.name}>
              <div className="flex items-baseline justify-between gap-3 text-sm mb-1.5">
                <span className="text-[#3A3F31] truncate">{r.name}</span>
                <span className="tabular-nums font-semibold text-[#25291E] whitespace-nowrap">{r.display}</span>
              </div>
              <div className="h-2 rounded-full bg-[#F1F4E4]" title={`${r.name}: ${r.display} ${valueLabel}`}>
                <div className="h-2 rounded-full bg-[#50583A]" style={{ width: `${Math.max(4, (r.value / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Team({ team }) {
  return (
    <div className={`${card} p-5 sm:p-6`}>
      <SectionTitle right={<span className="text-xs text-[#5E6352]">last 90 days</span>}>Team performance</SectionTitle>
      {team.length === 0 ? (
        <p className="text-sm text-[#5E6352]">No quotes made by the team in the last 90 days.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-[#5E6352]">
              <th className="font-semibold pb-2">Person</th>
              <th className="font-semibold pb-2 text-right">Quotes</th>
              <th className="font-semibold pb-2 text-right">Booked</th>
              <th className="font-semibold pb-2 text-right">Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DDE2CC]/70">
            {team.map((t, i) => (
              <tr key={t.name + i}>
                <td className="py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center ${i === 0 ? "bg-[#50583A] text-white" : "bg-[#E5EBCF] text-[#3C4330]"}`}>
                      {(t.name || "?").charAt(0).toUpperCase()}
                    </span>
                    <span className="text-[#25291E] font-medium truncate">{t.name}{t.is_me ? " (you)" : ""}</span>
                  </div>
                </td>
                <td className="py-2.5 text-right tabular-nums">{t.quotes}</td>
                <td className="py-2.5 text-right tabular-nums">{t.booked}</td>
                <td className="py-2.5 text-right tabular-nums font-semibold">{usd(t.booked_value, true)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading figures">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className={`${card} h-[138px]`} />)}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className={`${card} h-80 xl:col-span-2`} />
        <div className={`${card} h-80`} />
      </div>
    </div>
  );
}

export default function DashboardHome({ role, base }) {
  const { email, fullName } = useContext(AuthenticationContext);
  const { data, error, loading, reload } = useDashboardStats();
  const isManager = role === "MANAGER";
  const quotesPath = `${base}/quotes/list/`;
  const createPath = `${base}/quote/create/gate/`;

  useEffect(() => {
    document.title = `${isManager ? "Manager" : "Staff"} | SafariGen`;
    return () => { document.title = "SafariGen | Automated Safari Itinerary & Tour Pricing"; };
  }, [isManager]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (fullName || "").split(" ")[0];

  // Staff see their own figures first; managers the whole company.
  const k = data ? (isManager ? data.company : data.me) : null;
  const mine = !isManager;

  const quickLinks = isManager
    ? [
        { label: "Clients", to: `${base}/clients/list/` },
        { label: "Staff", to: `${base}/staff` },
        { label: "Company", to: `${base}/companies` },
        { label: "Style design", to: `${base}/style-design` },
      ]
    : [
        { label: "Clients", to: `${base}/clients/list/` },
        { label: "Profile", to: `${base}/profile/` },
        { label: "Settings", to: `${base}/settings` },
      ];

  return (
    <div className="min-h-screen bg-[#F4F6EC] text-[#25291E] px-5 pb-5 pt-20 sm:px-6 sm:pb-6 md:pt-6 lg:p-10 font-sans antialiased">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Header */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#5E6352]">
              {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
              {data?.companies?.length ? ` · ${data.companies.join(", ")}` : ""}
            </p>
            <h1 className="mt-1.5 text-2xl lg:text-3xl font-bold tracking-tight">
              {greeting}{firstName ? `, ${firstName}` : ""}
            </h1>
            <p className="mt-1 text-sm text-[#5E6352]">
              {isManager ? "Here's how your company's quotes are doing." : "Here's how your quotes are doing."}
              {email ? <span className="hidden sm:inline"> Signed in as {email}.</span> : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={reload}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DDE2CC] bg-white px-3 py-2.5 text-sm text-[#3C4330] hover:bg-[#F1F4E4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#50583A]"
              title="Refresh figures"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} aria-hidden />
              <span className="sr-only">Refresh</span>
            </button>
            <Link
              to={quotesPath}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DDE2CC] bg-white px-4 py-2.5 text-sm font-medium text-[#25291E] hover:bg-[#F1F4E4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#50583A]"
            >
              All quotes
            </Link>
            <Link
              to={createPath}
              className="inline-flex items-center gap-2 rounded-lg bg-[#50583A] px-4 py-2.5 text-sm font-medium text-white shadow-sm shadow-[#50583A]/20 hover:bg-[#434A30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
            >
              <Plus className="w-4 h-4" aria-hidden /> New quote
            </Link>
          </div>
        </header>

        {data?.website_requests_new > 0 && (
          <Link to={`${base}/website-requests`}
            className={`${card} p-4 flex items-center justify-between gap-4 !bg-[#E5EBCF] !border-[#C9D49A] hover:!border-[#50583A]/50`}>
            <span className="flex items-center gap-3 text-sm">
              <span className="w-9 h-9 rounded-xl bg-[#50583A] text-white flex items-center justify-center"><Inbox className="w-4 h-4" /></span>
              <span><strong>{data.website_requests_new} new website request{data.website_requests_new !== 1 && "s"}</strong>
                <span className="text-[#5E6352]"> from guests waiting for a reply</span></span>
            </span>
            <span className="text-sm font-semibold text-[#3C4330]">Open →</span>
          </Link>
        )}

        {error && (
          <div className={`${card} p-5 flex items-center justify-between gap-4 !border-[#8E2A1F]/30 !bg-[#FBE5E2]`}>
            <p className="text-sm text-[#8E2A1F]">The figures couldn't be loaded. Check your connection and try again.</p>
            <button onClick={reload} className="text-sm font-semibold text-[#8E2A1F] underline">Try again</button>
          </div>
        )}

        {loading && !data ? (
          <Skeleton />
        ) : data ? (
          <>
            {/* Headline figures */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Headline figures">
              <Kpi
                highlight
                icon={Wallet}
                label={mine ? "My bookings · last 12 months" : "Booked · last 12 months"}
                value={usd(k.booked_value, true)}
                note={<>{k.booked_count} confirmed booking{k.booked_count === 1 ? "" : "s"}</>}
              />
              <Kpi
                icon={Send}
                label={mine ? "My open quotes" : "Open quotes"}
                value={usd(k.open_value, true)}
                note={<>{k.open_count} quote{k.open_count === 1 ? "" : "s"} waiting (draft, sent, changes)</>}
              />
              <Kpi
                icon={FileText}
                label={mine ? "My quotes this month" : "Quotes this month"}
                value={k.quotes_this_month}
                note={<><Delta now={k.quotes_this_month} before={k.quotes_last_month} /><span>{k.quotes_last_month} last month</span></>}
              />
              <Kpi
                icon={Target}
                label={mine ? "My win rate" : "Win rate"}
                value={k.win_rate == null ? "–" : `${k.win_rate}%`}
                note={<>Accepted out of quotes sent to guests · avg quote {usd(k.avg_quote_value, true)}</>}
              />
            </section>

            {/* Trend + status */}
            <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <div className="xl:col-span-2"><MonthlyChart months={data.monthly} /></div>
              <StatusBreakdown status={data.status} quotesPath={quotesPath} />
            </section>

            {/* Departures + recent */}
            <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <TripList kind="upcoming" title="Upcoming departures · next 90 days" rows={data.upcoming} empty="No tours starting in the next 90 days." />
              <TripList kind="recent" title="Latest quotes" rows={data.recent} empty="No quotes yet. Create your first one." />
            </section>

            {/* Team / company + destinations + clients */}
            <section className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
              {isManager ? (
                <div className="xl:col-span-2"><Team team={data.team || []} /></div>
              ) : (
                <div className={`${card} p-5 sm:p-6 xl:col-span-2`}>
                  <SectionTitle right={<span className="text-xs text-[#5E6352]">you vs whole company</span>}>
                    Your share of the company
                  </SectionTitle>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                      { icon: FileText, label: "Quotes", me: data.me.quotes_total, all: data.company.quotes_total, fmt: (v) => v },
                      { icon: CheckCircle2, label: "Booked value", me: data.me.booked_value, all: data.company.booked_value, fmt: (v) => usd(v, true) },
                      { icon: Trophy, label: "Open value", me: data.me.open_value, all: data.company.open_value, fmt: (v) => usd(v, true) },
                    ].map((x) => {
                      const pct = x.all ? Math.round((x.me / x.all) * 100) : 0;
                      return (
                        <div key={x.label} className="rounded-xl bg-[#F4F6EC] border border-[#DDE2CC]/70 p-4">
                          <div className="flex items-center gap-2 text-xs text-[#5E6352]"><x.icon className="w-4 h-4" aria-hidden />{x.label}</div>
                          <div className="mt-2 text-xl font-extrabold tabular-nums">{x.fmt(x.me)}</div>
                          <div className="text-xs text-[#5E6352]">of {x.fmt(x.all)} · {pct}%</div>
                          <div className="mt-2.5 h-1.5 rounded-full bg-[#E5EBCF]">
                            <div className="h-1.5 rounded-full bg-[#50583A]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="space-y-4">
                <div className={`${card} p-5 flex items-center gap-4`}>
                  <span className="w-11 h-11 rounded-xl bg-[#E5EBCF] text-[#3C4330] flex items-center justify-center">
                    <Users className="w-5 h-5" aria-hidden />
                  </span>
                  <div className="flex-1">
                    <div className="text-xs text-[#5E6352]">{mine ? "My clients" : "Clients"}</div>
                    <div className="text-xl font-extrabold tabular-nums">{mine ? data.clients.mine : data.clients.total}</div>
                  </div>
                  <div className="text-right text-xs text-[#5E6352]">
                    <div><span className="font-semibold text-[#25291E]">{data.clients.new_30d}</span> new in 30 days</div>
                    {isManager
                      ? <div><span className="font-semibold text-[#25291E]">{data.staff_count ?? 0}</span> staff</div>
                      : <div>{data.clients.total} in the company</div>}
                  </div>
                </div>
                <RankedBars
                  title="Most quoted destinations"
                  valueLabel="quotes"
                  empty="No destinations in quotes yet."
                  rows={(data.top_destinations || []).map((d) => ({ name: d.name, value: d.quotes, display: `${d.quotes} quote${d.quotes === 1 ? "" : "s"}` }))}
                />
              </div>
            </section>
          </>
        ) : null}

        {/* Shortcuts */}
        <nav className="flex flex-wrap items-center gap-2 pt-2" aria-label="Shortcuts">
          <span className="text-xs font-semibold uppercase tracking-widest text-[#5E6352] mr-1">Go to</span>
          {quickLinks.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="group inline-flex items-center gap-1 rounded-full border border-[#DDE2CC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#3C4330] hover:border-[#50583A]/40 hover:bg-[#F1F4E4]"
            >
              {l.label}
              <ArrowUpRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100" aria-hidden />
            </Link>
          ))}
          <span className="hidden sm:inline-flex items-center gap-1.5 ml-auto text-xs text-[#5E6352]">
            <CalendarDays className="w-3.5 h-3.5" aria-hidden /><MapPin className="w-3.5 h-3.5" aria-hidden />
            Figures use the latest version of each quote.
          </span>
        </nav>

        <footer className="pt-6 border-t border-[#DDE2CC]/70 text-xs text-[#5E6352]">
          © {new Date().getFullYear()} SafariGen Ltd. All rights reserved.
        </footer>
      </div>
    </div>
  );
}
