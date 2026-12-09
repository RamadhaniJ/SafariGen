// Website requests: trip requests guests sent from the card on the company's website
// (backend Clients/request_card.py). Managers and staff see their companies' requests,
// open the client to build the quote, and mark each one In progress / Done / Spam.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { AlertTriangle, CalendarDays, Inbox, Loader2, Mail, MessageSquare, Phone, RefreshCw, Users } from "lucide-react";
import api from "../../Apis/api";

const TABS = [
  ["NEW", "New"],
  ["IN_PROGRESS", "In progress"],
  ["DONE", "Done"],
  ["SPAM", "Spam"],
];
const NEXT = { NEW: ["IN_PROGRESS", "Start"], IN_PROGRESS: ["DONE", "Mark done"] };

const day = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const ago = (d) => {
  const h = Math.round((Date.now() - new Date(d)) / 36e5);
  if (h < 1) return "just now";
  if (h < 24) return `${h} h ago`;
  return day(d);
};

export default function WebsiteRequestsPage({ base }) {
  const [tab, setTab] = useState("NEW");
  const [rows, setRows] = useState(null);
  const [counts, setCounts] = useState({});
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => {
    setRows(null);
    api.get(`clients/website-requests/?status=${tab}`)
      .then((r) => { setRows(r.data.results); setCounts(r.data.counts); })
      .catch(() => { setRows([]); toast.error("Couldn't load website requests."); });
  }, [tab]);

  useEffect(() => { document.title = "Website requests | SafariGen"; load(); }, [load]);

  const move = async (row, status) => {
    setBusy(row.id);
    try {
      await api.patch(`clients/website-requests/${row.id}/`, { status });
      setRows((list) => list.filter((r) => r.id !== row.id));
      setCounts((c) => ({ ...c, [row.status]: (c[row.status] || 1) - 1, [status]: (c[status] || 0) + 1 }));
    } catch {
      toast.error("Couldn't update. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6EC] px-5 pb-10 pt-20 sm:px-6 md:pt-6 lg:p-10 text-[#25291E]">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight">Website requests</h1>
            <p className="mt-1 text-sm text-[#5E6352]">Trip requests guests sent from the card on your website.</p>
          </div>
          <button onClick={load} className="inline-flex items-center gap-2 rounded-lg border border-[#DDE2CC] bg-white px-3 py-2 text-sm hover:bg-[#F1F4E4]">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </header>

        <nav className="flex flex-wrap gap-2" aria-label="Request status">
          {TABS.map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)} aria-current={tab === k}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === k ? "bg-[#50583A] text-white" : "bg-white border border-[#DDE2CC] text-[#3A3F31] hover:border-[#50583A]/40"}`}>
              {label}{counts[k] ? <span className="ml-1.5 opacity-80">{counts[k]}</span> : null}
            </button>
          ))}
        </nav>

        {rows === null ? (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[#9A9F8C]" /></div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#DDE2CC]/80 p-10 text-center">
            <Inbox className="mx-auto w-8 h-8 text-[#9A9F8C]" />
            <p className="mt-3 font-semibold">Nothing here</p>
            {tab === "NEW" && (
              <p className="mt-1 text-sm text-[#5E6352]">
                New requests from your website card show up here.
                {base.includes("manager") && <> Set up the card in <Link className="underline" to={`${base}/website-card`}>Website card</Link>.</>}
              </p>
            )}
          </div>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.id} className="rounded-2xl bg-white border border-[#DDE2CC]/80 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">{[r.salutation, r.first_name, r.last_name].filter(Boolean).join(" ")}</div>
                    <div className="text-xs text-[#5E6352]">{r.country || "–"} · {r.company_name} · {ago(r.created_at)}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {r.client_request_id && (
                      // The preview page takes the tour request's id (not the client's).
                      <Link to={`${base}/clients/preview/${r.client_request_id}`}
                        className="rounded-lg bg-[#50583A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#434A30]">
                        Open request
                      </Link>
                    )}
                    {NEXT[r.status] && (
                      <button disabled={busy === r.id} onClick={() => move(r, NEXT[r.status][0])}
                        className="rounded-lg border border-[#DDE2CC] px-3 py-1.5 text-xs font-medium hover:bg-[#F1F4E4]">
                        {NEXT[r.status][1]}
                      </button>
                    )}
                    {r.status !== "SPAM" ? (
                      <button disabled={busy === r.id} onClick={() => move(r, "SPAM")}
                        className="rounded-lg px-3 py-1.5 text-xs text-[#8E2A1F] hover:bg-[#FBE5E2]">Spam</button>
                    ) : (
                      <button disabled={busy === r.id} onClick={() => move(r, "NEW")}
                        className="rounded-lg border border-[#DDE2CC] px-3 py-1.5 text-xs hover:bg-[#F1F4E4]">Not spam</button>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <div className="flex items-center gap-2"><CalendarDays className="w-4 h-4 text-[#5E6352]" />
                    {day(r.start_date)}{r.flexible_dates && <span className="text-[#5E6352]"> (flexible)</span>} · {r.days} days</div>
                  <div className="flex items-center gap-2"><Users className="w-4 h-4 text-[#5E6352]" />
                    {r.adults} adult{r.adults !== 1 && "s"}{r.children ? `, ${r.children} child${r.children !== 1 ? "ren" : ""}` : ""}</div>
                  <div className="flex items-center gap-2 min-w-0"><Mail className="w-4 h-4 shrink-0 text-[#5E6352]" />
                    <a href={`mailto:${r.email}`} className="truncate underline decoration-[#C7CEB0]">{r.email}</a></div>
                  {r.phone && <div className="flex items-center gap-2"><Phone className="w-4 h-4 text-[#5E6352]" />{r.phone}</div>}
                </div>
                {(r.interests || r.budget) && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {r.interests && r.interests.split(", ").map((t) => (
                      <span key={t} className="rounded-full bg-[#E5EBCF] px-2.5 py-0.5 text-xs text-[#3C4330]">{t}</span>))}
                    {r.budget && <span className="rounded-full bg-[#F1F4E4] border border-[#DDE2CC] px-2.5 py-0.5 text-xs">Budget {r.budget}</span>}
                  </div>
                )}
                {r.message && (
                  <p className="mt-3 flex gap-2 rounded-xl bg-[#F4F6EC] p-3 text-sm text-[#3A3F31]">
                    <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-[#5E6352]" />{r.message}
                  </p>
                )}
                {r.note && (
                  <p className="mt-3 flex gap-2 rounded-xl bg-[#FDF4DD] p-3 text-xs text-[#4A5230]">
                    <AlertTriangle className="w-4 h-4 shrink-0" />{r.note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
