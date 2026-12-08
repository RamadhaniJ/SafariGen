import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X } from "lucide-react";
import { toast } from "react-toastify";
import { C, EASE, serif, dayId, dayRangeLabel, money } from "./cinematic";

/**
 * Bar pinned to the top (company, where you are in the trip, price, menu) and
 * the day menu down the left edge on large screens.
 */
export default function DayNavigator({ clientInfo, days, grandTotal, onOpenPrice, onConfirm, onStaffClose }) {
  const [active, setActive] = useState("overview");
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const sections = [
    { id: "overview", label: "Overview", short: "Overview" },
    { id: "route", label: "Map", short: "Map" },
    ...days.map((d) => ({
      id: dayId(d),
      label: `${dayRangeLabel(d)} · ${d.destination_info?.name || "—"}`,
      short: dayRangeLabel(d).replace(" – ", " & "),
    })),
    { id: "your-quote", label: "Contact & price", short: "Contact" },
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Highlight the section in the middle of the screen.
  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter(Boolean);
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => e.isIntersecting && setActive(e.target.id));
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days.length]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const go = (id) => {
    setOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const copyRef = async () => {
    try {
      await navigator.clipboard.writeText(String(clientInfo?.tour_code || ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Couldn't copy the reference");
    }
  };

  const current = sections.find((s) => s.id === active);

  return (
    <>
      <header
        className="fixed inset-x-0 top-0 z-40 transition-colors duration-500"
        style={{
          background: scrolled ? C.ink : "transparent",
          borderBottom: `1px solid ${scrolled ? C.line : "transparent"}`,
        }}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            {clientInfo?.company_logo ? (
              <img src={clientInfo.company_logo} alt="" className="h-9 w-9 rounded bg-white object-contain p-0.5" />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-sm font-bold" style={{ background: C.deep, color: "#fff" }}>
                {(clientInfo?.company_name || "S").charAt(0)}
              </span>
            )}
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold" style={{ color: C.cream }}>{clientInfo?.company_name}</p>
              <p className="truncate text-xs" style={{ color: C.muted, visibility: scrolled ? "visible" : "hidden" }}>
                {current?.label}
              </p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenPrice}
              className="hidden items-center gap-2 rounded border px-4 py-2 text-sm font-semibold transition-colors hover:bg-white/10 sm:inline-flex"
              style={{ borderColor: "rgba(255,255,255,0.3)", color: "#fff" }}
            >
              Price {money(grandTotal)}
            </button>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex items-center gap-2 rounded px-4 py-2 text-sm font-semibold lg:hidden"
              style={{ background: C.deep, color: "#fff" }}
              aria-label="Open trip menu"
            >
              <Menu className="h-4 w-4" />
              <span className="hidden sm:inline">Menu</span>
            </button>
            {onStaffClose && (
              <button
                type="button"
                onClick={onStaffClose}
                title="Close the preview and go back to the quotes list (staff only)"
                className="inline-flex items-center gap-2 rounded border px-4 py-2 text-sm font-semibold transition-colors hover:bg-white/10"
                style={{ borderColor: "rgba(255,255,255,0.3)", color: "#fff" }}
              >
                <X className="h-4 w-4" />
                <span className="hidden sm:inline">Close</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Always-visible day menu down the left edge (computers and tablets in landscape) */}
      <nav
        aria-label="Jump to a part of the trip"
        className="fixed left-0 top-1/2 z-30 hidden -translate-y-1/2 lg:block"
      >
        <ol className="w-[150px] rounded-r border border-l-0 py-2" style={{ background: C.band, borderColor: C.line }}>
          {sections.map((s) => {
            const isActive = s.id === active;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => go(s.id)}
                  title={s.label}
                  className="block w-full py-[7px] pl-4 pr-4 text-left text-[13px] transition-colors hover:text-white"
                  style={{
                    color: isActive ? "#fff" : "rgba(255,255,255,0.62)",
                    fontWeight: isActive ? 700 : 500,
                    background: isActive ? C.deep : "transparent",
                  }}
                >
                  {s.short}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>


      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
            <motion.nav
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.5, ease: EASE }}
              className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col overflow-y-auto border-l px-6 pb-8 pt-6"
              style={{ background: C.panel, borderColor: C.line }}
              aria-label="Trip sections"
            >
              <div className="mb-8 flex items-center justify-between">
                <div>
                  <p className="text-xs" style={{ color: C.muted }}>Your trip</p>
                  <p className="mt-1 text-xl" style={{ ...serif, color: C.cream }}>{clientInfo?.tour_title}</p>
                </div>
                <button type="button" onClick={() => setOpen(false)} className="rounded p-2 hover:bg-white/10" aria-label="Close menu">
                  <X className="h-5 w-5" style={{ color: C.cream }} />
                </button>
              </div>

              <ol className="space-y-1">
                {sections.map((s) => {
                  const isActive = s.id === active;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => go(s.id)}
                        className="w-full rounded px-3 py-2.5 text-left text-[15px] transition-colors hover:bg-white/10"
                        style={{
                          color: isActive ? "#fff" : C.muted,
                          fontWeight: isActive ? 600 : 400,
                          background: isActive ? C.deep : "transparent",
                        }}
                      >
                        {s.label}
                      </button>
                    </li>
                  );
                })}
              </ol>

              <div className="mt-auto space-y-3 pt-8">
                <button
                  type="button"
                  onClick={() => { setOpen(false); onOpenPrice(); }}
                  className="flex w-full items-center justify-between rounded border px-4 py-3 text-sm font-semibold"
                  style={{ borderColor: "rgba(255,255,255,0.3)", color: C.cream }}
                >
                  <span>Price details</span>
                  {money(grandTotal)}
                </button>
                <button
                  type="button"
                  onClick={() => { setOpen(false); onConfirm(); }}
                  className="w-full rounded px-4 py-3 text-sm font-semibold"
                  style={{ background: C.deep, color: "#fff" }}
                >
                  Confirm safari
                </button>
                <button type="button" onClick={copyRef} className="w-full py-2 text-xs underline-offset-2 hover:underline" style={{ color: C.muted }}>
                  {copied ? "Reference copied" : `Ref ${clientInfo?.tour_code} (copy)`}
                </button>
              </div>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
