import { useEffect, useState } from "react";
import { motion, AnimatePresence, useScroll, useSpring } from "framer-motion";
import { Menu, X, Receipt, CheckCircle2, Copy, Check } from "lucide-react";
import { toast } from "react-toastify";
import { C, EASE, serif, dayId, dayRangeLabel, money } from "./cinematic";

/**
 * Slim bar pinned to the top: company, where you are in the trip, a reading
 * progress line, and a menu to jump to any day or to the price.
 */
export default function DayNavigator({ clientInfo, days, grandTotal, onOpenPrice, onConfirm, onStaffClose }) {
  const [active, setActive] = useState("overview");
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });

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
          background: scrolled ? "rgba(38,40,39,0.82)" : "transparent",
          backdropFilter: scrolled ? "blur(14px)" : "none",
          borderBottom: `1px solid ${scrolled ? C.line : "transparent"}`,
        }}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            {clientInfo?.company_logo ? (
              <img src={clientInfo.company_logo} alt="" className="h-9 w-9 rounded-full object-cover ring-1 ring-white/15" />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold" style={{ background: C.deep, color: "#fff" }}>
                {(clientInfo?.company_name || "S").charAt(0)}
              </span>
            )}
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold" style={{ color: C.cream }}>{clientInfo?.company_name}</p>
              <AnimatePresence mode="wait">
                <motion.p
                  key={current?.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: scrolled ? 1 : 0, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.3 }}
                  className="truncate text-[11px] uppercase tracking-[0.18em]"
                  style={{ color: C.gold }}
                >
                  {current?.label}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenPrice}
              className="hidden items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition hover:bg-white/5 sm:inline-flex"
              style={{ borderColor: "rgba(93,187,130,0.45)", color: C.cream }}
            >
              <Receipt className="h-4 w-4" style={{ color: C.gold }} />
              {money(grandTotal)}
            </button>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex items-center lg:hidden gap-2 rounded-full px-4 py-2 text-sm font-semibold"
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
                className="inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-sm font-semibold transition hover:bg-white/10"
                style={{ borderColor: "rgba(255,255,255,0.28)", color: "#fff", background: "rgba(38,40,39,0.55)" }}
              >
                <X className="h-4 w-4" />
                <span className="hidden sm:inline">Close</span>
              </button>
            )}
          </div>
        </div>
        {/* reading progress */}
        <motion.div className="h-[2px] origin-left" style={{ scaleX: progress, background: `linear-gradient(90deg, ${C.gold}, ${C.goldSoft})` }} />
      </header>

      {/* Always-visible day menu down the left edge (computers and tablets in landscape) */}
      <nav
        aria-label="Jump to a part of the trip"
        className="fixed left-0 top-1/2 z-30 hidden -translate-y-1/2 lg:block"
      >
        <ol className="relative w-[150px] rounded-r-md py-3 backdrop-blur-md" style={{ background: "rgba(32,34,33,0.55)" }}>
          <span aria-hidden className="absolute bottom-0 right-0 top-0 w-px" style={{ background: "rgba(255,255,255,0.22)" }} />
          {sections.map((s) => {
            const isActive = s.id === active;
            return (
              <li key={s.id} className="relative">
                {isActive && (
                  <motion.span
                    layoutId="sg-side-active"
                    className="absolute inset-y-0 left-0 right-[-10px] rounded-r-md"
                    style={{ background: C.deep, boxShadow: "0 6px 18px -6px rgba(0,0,0,0.5)" }}
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  />
                )}
                <button
                  type="button"
                  onClick={() => go(s.id)}
                  title={s.label}
                  className="relative block w-full py-[7px] pr-5 text-right text-[12.5px] transition-colors hover:text-white"
                  style={{
                    color: isActive ? "#fff" : "rgba(255,255,255,0.62)",
                    fontWeight: isActive ? 700 : 500,
                    textShadow: isActive ? "none" : "0 1px 6px rgba(0,0,0,0.6)",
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
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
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
                  <p className="text-[11px] uppercase tracking-[0.25em]" style={{ color: C.gold }}>Your journey</p>
                  <p className="mt-1 text-xl" style={{ ...serif, color: C.cream }}>{clientInfo?.tour_title}</p>
                </div>
                <button type="button" onClick={() => setOpen(false)} className="rounded-full p-2 hover:bg-white/5" aria-label="Close menu">
                  <X className="h-5 w-5" style={{ color: C.cream }} />
                </button>
              </div>

              <ol className="relative space-y-1 border-l pl-5" style={{ borderColor: C.line }}>
                {sections.map((s, i) => {
                  const isActive = s.id === active;
                  return (
                    <motion.li
                      key={s.id}
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.1 + i * 0.035, duration: 0.4, ease: EASE }}
                      className="relative"
                    >
                      <span
                        className="absolute -left-[26px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 transition"
                        style={{ borderColor: isActive ? C.gold : "rgba(255,255,255,0.25)", background: isActive ? C.gold : C.panel }}
                      />
                      <button
                        type="button"
                        onClick={() => go(s.id)}
                        className="w-full rounded-lg px-3 py-2.5 text-left text-[15px] transition hover:bg-white/5"
                        style={{ color: isActive ? C.cream : C.muted, fontWeight: isActive ? 600 : 400 }}
                      >
                        {s.label}
                      </button>
                    </motion.li>
                  );
                })}
              </ol>

              <div className="mt-auto space-y-3 pt-8">
                <button
                  type="button"
                  onClick={() => { setOpen(false); onOpenPrice(); }}
                  className="flex w-full items-center justify-between rounded-md border px-4 py-3 text-sm font-semibold"
                  style={{ borderColor: C.line, color: C.cream }}
                >
                  <span className="flex items-center gap-2"><Receipt className="h-4 w-4" style={{ color: C.gold }} /> Price details</span>
                  {money(grandTotal)}
                </button>
                <button
                  type="button"
                  onClick={() => { setOpen(false); onConfirm(); }}
                  className="flex w-full items-center justify-center gap-2 rounded-md px-4 py-3 text-sm font-bold"
                  style={{ background: C.deep, color: "#fff" }}
                >
                  <CheckCircle2 className="h-4 w-4" /> Confirm safari
                </button>
                <button type="button" onClick={copyRef} className="flex w-full items-center justify-center gap-2 py-2 text-xs" style={{ color: C.muted }}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  Ref {clientInfo?.tour_code}
                </button>
              </div>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
