// Accommodations: every lodge in SafariGen, with search and filters. Managers and staff heart the ones they use
// most; their favourites come first when picking a lodge in the quote builder (and show before typing).
// Team favourites: a manager picks lodges for the whole company; everyone in it sees them first too.
// Backend: GET accommodation/library/, POST/DELETE accommodation/favourites/<id>/ and
// team-favourites/<company>/<id>/ (Accommodation/favourites.py).
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { BedDouble, Building2, Heart, Loader2, MapPin, Plus, ReceiptText, Search, SlidersHorizontal, TreePine, Users, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import api from "../../Apis/api";

const SORTS = [
  ["default", "Favourites first"],
  ["name", "Name A–Z"],
  ["place", "Location"],
];

function countBy(rows, key) {
  const m = new Map();
  rows.forEach((r) => {
    const k = key(r);
    if (k) m.set(k, (m.get(k) || 0) + 1);
  });
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

function CheckList({ title, items, selected, onToggle, limit = 6 }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, limit);
  return (
    <section className="border-t border-[#DDE2CC] pt-4 first:border-0 first:pt-0">
      <h3 className="mb-2 text-sm font-semibold text-[#25291E]">{title}</h3>
      <ul className="space-y-1">
        {shown.map(([label, n]) => (
          <li key={label}>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-1 py-1 text-sm text-[#3A3F31] hover:bg-[#F4F6EC]">
              <input type="checkbox" checked={selected.has(label)} onChange={() => onToggle(label)}
                className="h-4 w-4 rounded border-[#C9CFB6] accent-[#50583A]" />
              <span className="flex-1 truncate">{label}</span>
              <span className="text-xs text-[#9A9F8C]">{n}</span>
            </label>
          </li>
        ))}
      </ul>
      {items.length > limit && (
        <button onClick={() => setAll(!all)} className="mt-1 px-1 text-xs font-semibold text-[#50583A] hover:underline">
          {all ? "Show less" : `Show ${items.length - limit} more`}
        </button>
      )}
    </section>
  );
}

function LodgeCard({ lodge, onToggle, team, onToggleTeam, onRates }) {
  const isTeam = !!team && lodge.team_companies.includes(team.id);
  const isOwn = !!team && lodge.owner_company === team.id;
  const hasRates = !!team && (lodge.rate_companies || []).includes(team.id);
  return (
    <article className={`flex flex-col overflow-hidden rounded-xl border bg-white transition-colors sm:flex-row ${
      lodge.is_favourite || isTeam ? "border-[#50583A]/40 ring-1 ring-[#50583A]/15" : "border-[#DDE2CC]"}`}>
      <div className="relative h-40 shrink-0 bg-[#F4F6EC] sm:h-auto sm:w-48">
        {lodge.featured_image ? (
          <img src={lodge.featured_image} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center"><Building2 className="h-8 w-8 text-[#9A9F8C]" /></div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold leading-snug text-[#25291E]">{lodge.name}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#5E6352]">
              {lodge.destination_name && (
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{lodge.destination_name}</span>
              )}
              {lodge.type && <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5" />{lodge.type}</span>}
              {lodge.park_status === "InsidePark" && (
                <span className="inline-flex items-center gap-1 font-medium text-[#1E5A3B]"><TreePine className="h-3.5 w-3.5" />Inside the park</span>
              )}
            </p>
            {(isOwn || hasRates) && (
              <p className="mt-1.5 flex flex-wrap gap-1.5">
                {isOwn && <span className="rounded bg-[#E5EBCF] px-1.5 py-0.5 text-[11px] font-semibold text-[#3C4330]">Your company&apos;s lodge</span>}
                {hasRates && !isOwn && <span className="rounded bg-[#FFF1D6] px-1.5 py-0.5 text-[11px] font-semibold text-[#7A5A12]">Your own rates</span>}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
          <button
            onClick={() => onToggle(lodge)}
            aria-pressed={lodge.is_favourite}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              lodge.is_favourite
                ? "border-[#50583A] bg-[#50583A] text-white hover:bg-[#434A30]"
                : "border-[#DDE2CC] bg-white text-[#3A3F31] hover:border-[#50583A]/50 hover:bg-[#F4F6EC]"}`}
          >
            <Heart className={`h-3.5 w-3.5 ${lodge.is_favourite ? "fill-white" : ""}`} />
            {lodge.is_favourite ? "Favourite" : "Add to favourites"}
          </button>
          {team && (team.can_edit ? (
            <button
              onClick={() => onToggleTeam(lodge)}
              aria-pressed={isTeam}
              title={`Team favourites are shown first to everyone at ${team.name}`}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isTeam
                  ? "border-[#1D4E68] bg-[#1D4E68] text-white hover:bg-[#173F55]"
                  : "border-[#DDE2CC] bg-white text-[#3A3F31] hover:border-[#1D4E68]/50 hover:bg-[#E2EEF4]"}`}
            >
              <Users className="h-3.5 w-3.5" />
              {isTeam ? "Team favourite" : "Add for the team"}
            </button>
          ) : isTeam && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E2EEF4] px-3 py-1 text-xs font-semibold text-[#1D4E68]">
              <Users className="h-3.5 w-3.5" /> Team favourite
            </span>
          ))}
          </div>
        </div>
        {lodge.description && <p className="line-clamp-2 text-sm text-[#5E6352]">{lodge.description}</p>}
        {team && (
          <div>
            <button onClick={() => onRates(lodge)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE2CC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3A3F31] hover:border-[#50583A]/50 hover:bg-[#F4F6EC]">
              <ReceiptText className="h-3.5 w-3.5" /> {isOwn ? "Rates & details" : hasRates ? "Your rates" : "Add your own rates"}
            </button>
          </div>
        )}
        {lodge.room_types.length > 0 && (
          <p className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 text-xs text-[#5E6352]">
            <BedDouble className="h-3.5 w-3.5" />
            {lodge.room_types.slice(0, 4).map((r) => (
              <span key={r} className="rounded bg-[#F4F6EC] px-1.5 py-0.5">{r}</span>
            ))}
            {lodge.room_types.length > 4 && <span>+{lodge.room_types.length - 4}</span>}
          </p>
        )}
      </div>
    </article>
  );
}

export default function AccommodationsPage() {
  const [rows, setRows] = useState(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get("tab") || "all");
  const [sort, setSort] = useState("default");
  const [types, setTypes] = useState(new Set());
  const [places, setPlaces] = useState(new Set());
  const [insideOnly, setInsideOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [companies, setCompanies] = useState([]);
  const navigate = useNavigate();
  const [teamId, setTeamId] = useState(null);

  useEffect(() => {
    api.get("accommodation/library/")
      .then((r) => {
        setRows(r.data?.lodges || []);
        const list = r.data?.companies || [];
        setCompanies(list);
        setTeamId((list.find((c) => c.can_edit) || list[0])?.id || null);
      })
      .catch(() => { setRows([]); toast.error("Couldn't load the accommodations."); });
  }, []);
  const team = companies.find((c) => c.id === teamId) || null;
  const openRates = (lodge) => navigate(`${lodge.id}/rates?company=${team.id}`);
  const inTeam = (r) => !!team && r.team_companies.includes(team.id);

  const toggleTeam = async (lodge) => {
    if (!team?.can_edit) return;
    const next = !inTeam(lodge);
    const flip = (on) => setRows((list) => list.map((x) => (x.id !== lodge.id ? x : {
      ...x, team_companies: on ? [...x.team_companies, team.id] : x.team_companies.filter((c) => c !== team.id) })));
    flip(next);
    try {
      if (next) await api.post(`accommodation/team-favourites/${team.id}/${lodge.id}/`);
      else await api.delete(`accommodation/team-favourites/${team.id}/${lodge.id}/`);
    } catch {
      flip(!next);
      toast.error("Couldn't update the team favourites. Please try again.");
    }
  };

  const toggleIn = (setter) => (value) =>
    setter((s) => { const n = new Set(s); n.has(value) ? n.delete(value) : n.add(value); return n; });

  const toggleFavourite = async (lodge) => {
    const next = !lodge.is_favourite;
    setRows((list) => list.map((x) => (x.id === lodge.id ? { ...x, is_favourite: next } : x)));
    try {
      if (next) await api.post(`accommodation/favourites/${lodge.id}/`);
      else await api.delete(`accommodation/favourites/${lodge.id}/`);
    } catch {
      setRows((list) => list.map((x) => (x.id === lodge.id ? { ...x, is_favourite: !next } : x)));
      toast.error("Couldn't update your favourites. Please try again.");
    }
  };

  const all = rows || [];
  const favCount = all.filter((r) => r.is_favourite).length;
  const teamCount = all.filter(inTeam).length;
  // The company's own lodges (added with "Add your own lodge", Accommodation/company_rates.py)
  const isCompanyLodge = (r) => !!team && r.owner_company === team.id;
  const ownCount = all.filter(isCompanyLodge).length;
  const typeItems = useMemo(() => countBy(all, (r) => r.type), [rows]);
  const placeItems = useMemo(() => countBy(all, (r) => r.destination_name), [rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = all.filter((r) =>
      (tab === "all" || (tab === "fav" && r.is_favourite) || (tab === "team" && inTeam(r)) || (tab === "own" && isCompanyLodge(r)))
      && (!q || r.name.toLowerCase().includes(q) || (r.destination_name || "").toLowerCase().includes(q))
      && (!types.size || types.has(r.type))
      && (!places.size || places.has(r.destination_name))
      && (!insideOnly || r.park_status === "InsidePark"));
    const byName = (a, b) => a.name.localeCompare(b.name);
    if (sort === "name") list = [...list].sort(byName);
    else if (sort === "place") list = [...list].sort((a, b) => (a.destination_name || "~").localeCompare(b.destination_name || "~") || byName(a, b));
    else list = [...list].sort((a, b) => ((b.is_favourite || inTeam(b)) - (a.is_favourite || inTeam(a))) || byName(a, b));
    return list;
  }, [rows, query, tab, sort, types, places, insideOnly, teamId]);

  const chips = [
    ...[...types].map((t) => ["type", t]),
    ...[...places].map((p) => ["place", p]),
    ...(insideOnly ? [["inside", "Inside the park"]] : []),
  ];
  const clearChip = ([kind, v]) => {
    if (kind === "type") toggleIn(setTypes)(v);
    else if (kind === "place") toggleIn(setPlaces)(v);
    else setInsideOnly(false);
  };
  const clearAll = () => { setTypes(new Set()); setPlaces(new Set()); setInsideOnly(false); };

  const filters = (
    <div className="space-y-4">
      <CheckList title="Type" items={typeItems} selected={types} onToggle={toggleIn(setTypes)} />
      <CheckList title="Location" items={placeItems} selected={places} onToggle={toggleIn(setPlaces)} />
      <section className="border-t border-[#DDE2CC] pt-4">
        <label className="flex cursor-pointer items-center gap-2.5 px-1 text-sm text-[#3A3F31]">
          <input type="checkbox" checked={insideOnly} onChange={(e) => setInsideOnly(e.target.checked)}
            className="h-4 w-4 rounded border-[#C9CFB6] accent-[#50583A]" />
          Inside the park only
        </label>
      </section>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6EC] px-5 pb-10 pt-20 text-[#25291E] sm:px-6 md:pt-6 lg:p-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Accommodations</h1>
          {team && (
            <button onClick={() => navigate(`new?company=${team.id}`)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#50583A] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#434A30]">
              <Plus className="h-4 w-4" /> Add your own lodge
            </button>
          )}
          </div>
          <p className="mt-1 max-w-2xl text-sm text-[#5E6352]">
            Heart the lodges and hotels you use most. Your favourites come first when you pick a lodge for a quote,
            and show as soon as you click the lodge box.
            {team?.can_edit
              ? " As a manager you can also add lodges for the team: everyone at your company sees those first."
              : team ? " Team favourites are picked by your manager for everyone at your company." : ""}
          </p>
          {companies.length > 1 && (
            <label className="mt-3 inline-flex items-center gap-2 text-sm text-[#5E6352]">
              Team list for
              <select value={teamId || ""} onChange={(e) => setTeamId(e.target.value)}
                className="rounded-lg border border-[#DDE2CC] bg-white px-2.5 py-1.5 text-sm text-[#25291E] focus:border-[#50583A] focus:outline-none">
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
        </header>

        <div className="grid gap-6 lg:grid-cols-[15rem_1fr]">
          <aside className="hidden h-fit rounded-xl border border-[#DDE2CC] bg-white p-4 lg:block">{filters}</aside>

          <main className="min-w-0 space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A9F8C]" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by lodge or place"
                className="w-full rounded-xl border border-[#DDE2CC] bg-white py-3 pl-10 pr-10 text-sm focus:border-[#50583A] focus:outline-none focus:ring-2 focus:ring-[#50583A]/15" />
              {query && (
                <button onClick={() => setQuery("")} aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#9A9F8C] hover:text-[#25291E]"><X className="h-4 w-4" /></button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE2CC]">
              <nav className="-mb-px flex max-w-full gap-1 overflow-x-auto" aria-label="Show">
                {[["all", "All", "All", all.length], ["fav", "Mine", "My favourites", favCount],
                  ...(team ? [["team", "Team", "Team favourites", teamCount], ["own", "Ours", "Company lodges", ownCount]] : [])].map(([k, short, label, n]) => (
                  <button key={k} onClick={() => setTab(k)} aria-current={tab === k}
                    className={`-mb-px inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold ${
                      tab === k ? "border-[#50583A] text-[#25291E]" : "border-transparent text-[#5E6352] hover:text-[#25291E]"}`}>
                    {k === "fav" && <Heart className={`h-4 w-4 ${tab === k ? "fill-[#50583A] text-[#50583A]" : ""}`} />}
                    {k === "team" && <Users className={`h-4 w-4 ${tab === k ? "text-[#1D4E68]" : ""}`} />}
                    {k === "own" && <Building2 className={`h-4 w-4 ${tab === k ? "text-[#50583A]" : ""}`} />}
                    <span className="sm:hidden">{short}</span><span className="hidden sm:inline">{label}</span>
                    <span className="rounded-full bg-white px-1.5 text-[11px] font-medium text-[#5E6352] ring-1 ring-[#DDE2CC]">{n}</span>
                  </button>
                ))}
              </nav>
              <div className="flex items-center gap-2 pb-2">
                <button onClick={() => setFiltersOpen(!filtersOpen)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE2CC] bg-white px-3 py-1.5 text-sm lg:hidden">
                  <SlidersHorizontal className="h-4 w-4" /> Filters{chips.length ? ` (${chips.length})` : ""}
                </button>
                <label className="flex items-center gap-2 text-sm text-[#5E6352]">
                  Sort
                  <select value={sort} onChange={(e) => setSort(e.target.value)}
                    className="rounded-lg border border-[#DDE2CC] bg-white px-2.5 py-1.5 text-sm text-[#25291E] focus:border-[#50583A] focus:outline-none">
                    {SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </label>
              </div>
            </div>

            {filtersOpen && <div className="rounded-xl border border-[#DDE2CC] bg-white p-4 lg:hidden">{filters}</div>}

            {chips.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                {chips.map((c) => (
                  <button key={c.join(":")} onClick={() => clearChip(c)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#50583A]/30 bg-[#E5EBCF] px-2.5 py-1 text-xs font-medium text-[#3C4330]">
                    {c[1]} <X className="h-3 w-3" />
                  </button>
                ))}
                <button onClick={clearAll} className="text-xs font-semibold text-[#50583A] hover:underline">Clear filters</button>
              </div>
            )}

            {rows === null ? (
              <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-[#9A9F8C]" /></div>
            ) : (
              <>
                <p className="text-sm text-[#5E6352]">
                  {shown.length} {shown.length === 1 ? "accommodation" : "accommodations"}
                </p>
                {shown.length === 0 ? (
                  <div className="rounded-xl border border-[#DDE2CC] bg-white p-10 text-center text-sm text-[#5E6352]">
                    <Heart className="mx-auto mb-2 h-7 w-7 text-[#9A9F8C]" />
                    {tab === "fav" && favCount === 0
                      ? "No favourites yet. Open the All tab and tap \u201cAdd to favourites\u201d on the lodges you use most."
                      : tab === "team" && teamCount === 0
                        ? (team?.can_edit
                          ? "No team favourites yet. Open the All tab and tap \u201cAdd for the team\u201d."
                          : "Your manager hasn't picked team favourites yet.")
                        : tab === "own" && ownCount === 0
                          ? `${team?.name || "Your company"} hasn't added its own lodges yet. Use \u201cAdd your own lodge\u201d for one SafariGen doesn't have.`
                          : "Nothing matches. Try another search or clear the filters."}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {shown.map((l) => <LodgeCard key={l.id} lodge={l} onToggle={toggleFavourite} team={team} onToggleTeam={toggleTeam} onRates={openRates} />)}
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
