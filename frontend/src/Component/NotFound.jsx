// 404 page (App.jsx → <Route path="*">), in SafariGen's own look: sage page, charcoal text, olive buttons.
// Shows the address that wasn't found and real next steps: back, the user's dashboard and their
// most used screens when signed in, otherwise "Sign in". No invented links.
import { useContext, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Compass, FileText, Inbox, LayoutDashboard, LogIn, Plus, Users } from "lucide-react";
import { AuthenticationContext } from "../Apis/AuthProvider";
import BrandMark from "./BrandMark";

const HOMES = { MANAGER: "/dashboard/manager", STAFF: "/staff/dashboard" };

const SHORTCUTS = [
  { icon: Users, label: "Clients", path: "/clients/list/" },
  { icon: FileText, label: "Quotes", path: "/quotes/list/" },
  { icon: Plus, label: "Create quote", path: "/quote/create/gate/" },
  { icon: Inbox, label: "Website requests", path: "/website-requests" },
];

/** Faint map contour lines behind the page. */
function Contours() {
  const rings = [60, 105, 150, 200, 255, 315, 380, 450];
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" viewBox="0 0 1200 800">
      <g fill="none" stroke="#C7CEB0" strokeWidth="1.2" opacity="0.55">
        {rings.map((r, i) => (
          <path key={r}
            d={`M ${600 - r * 1.35} 400 C ${600 - r * 1.3} ${400 - r * 0.85}, ${600 + r * 0.9} ${400 - r * 0.95 - i * 4}, ${600 + r * 1.4} ${380 - r * 0.1}
                S ${600 + r * 0.2} ${400 + r * 1.05}, ${600 - r * 1.35} 400 Z`} />
        ))}
      </g>
      <g stroke="#C7CEB0" strokeWidth="1" strokeDasharray="4 8" opacity="0.7">
        <line x1="0" y1="400" x2="1200" y2="400" />
        <line x1="600" y1="0" x2="600" y2="800" />
      </g>
    </svg>
  );
}

export default function NotFoundComponent() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { userRole, isAuthenticated, loading } = useContext(AuthenticationContext);
  const home = isAuthenticated ? HOMES[userRole] : null;

  useEffect(() => {
    document.title = "Page not found | SafariGen";
  }, []);

  const canGoBack = typeof window !== "undefined" && window.history.length > 1;
  const btn = "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]";

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#F4F6EC] text-[#25291E]">
      <Contours />
      <div className="relative mx-auto flex min-h-screen max-w-3xl flex-col px-6 py-8 sm:py-10">
        <Link to={home || "/"} className="inline-flex items-center gap-2.5 self-start rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#50583A]">
          <BrandMark className="h-9 w-9" />
          <span className="text-lg font-bold tracking-tight">Safari<span className="text-[#50583A]">Gen</span></span>
        </Link>

        <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
          {/* Compass "pin" where the trail ran out */}
          <div className="relative mb-8 h-24 w-24">
            <span className="absolute inset-0 rounded-full bg-[#E5EBCF] motion-safe:animate-ping [animation-duration:2.8s] opacity-60" />
            <span className="relative flex h-24 w-24 items-center justify-center rounded-full border border-[#C9D49A] bg-white shadow-[0_10px_30px_-12px_rgba(37,41,30,0.35)]">
              <Compass className="h-10 w-10 text-[#50583A] motion-safe:animate-[spin_14s_linear_infinite]" strokeWidth={1.6} />
            </span>
          </div>

          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#5E6352]">Error 404 · Page not found</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
            This trail went off the map
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#5E6352]">
            The page you opened doesn't exist, or its link is broken. Nothing has been lost. Go back,
            or pick up where you left off below.
          </p>

          <code className="mt-5 max-w-full truncate rounded-lg border border-[#DDE2CC] bg-white/80 px-3 py-1.5 font-mono text-xs text-[#5E6352]" title={pathname}>
            {pathname}
          </code>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {canGoBack && (
              <button onClick={() => navigate(-1)} className={`${btn} border border-[#CDD3B8] bg-white text-[#25291E] hover:bg-[#F1F4E4]`}>
                <ArrowLeft className="h-4 w-4" /> Go back
              </button>
            )}
            {home ? (
              <Link to={home} className={`${btn} bg-[#50583A] text-white hover:bg-[#434A30]`}>
                <LayoutDashboard className="h-4 w-4" /> Go to my dashboard
              </Link>
            ) : !loading && (
              <Link to="/" className={`${btn} bg-[#50583A] text-white hover:bg-[#434A30]`}>
                <LogIn className="h-4 w-4" /> Sign in
              </Link>
            )}
          </div>

          {home && (
            <nav aria-label="Shortcuts" className="mt-12 w-full">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-[#9A9F8C]">Or jump to</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {SHORTCUTS.map(({ icon: Icon, label, path }) => (
                  <Link key={label} to={`${home}${path}`}
                    className="group flex flex-col items-center gap-2 rounded-2xl border border-[#DDE2CC] bg-white/90 px-3 py-4 text-sm font-medium transition hover:-translate-y-0.5 hover:border-[#50583A]/40 hover:shadow-[0_12px_28px_-16px_rgba(37,41,30,0.4)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#50583A]">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5EBCF] text-[#3C4330] transition group-hover:bg-[#50583A] group-hover:text-white">
                      <Icon className="h-5 w-5" />
                    </span>
                    {label}
                  </Link>
                ))}
              </div>
            </nav>
          )}
        </div>

        <p className="text-center text-xs text-[#9A9F8C]">© {new Date().getFullYear()} SafariGen</p>
      </div>
    </main>
  );
}
