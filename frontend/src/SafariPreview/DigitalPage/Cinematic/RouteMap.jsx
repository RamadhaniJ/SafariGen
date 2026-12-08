import { useEffect, useMemo, useRef } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { Flag, BedDouble } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { themeFor } from "../../brand";
import { C, serif, reveal, dayId, dayRangeLabel, routeStops, countriesWithFlags } from "./cinematic";

// Map tiles. With a public Mapbox key (VITE_MAPBOX_PUBLIC_TOKEN, starts with "pk.") the map uses
// Mapbox's outdoor style; without one it uses the free OpenStreetMap tiles.
const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN;
const TILES = MAPBOX_TOKEN
  ? {
      url: `https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/tiles/512/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`,
      options: {
        tileSize: 512,
        zoomOffset: -1,
        attribution: '© <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    }
  : {
      url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      options: { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' },
    };

// Pin and route styles (Leaflet draws these itself, outside React).
const MAP_CSS = `
.sg-pin{display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;
  background:${C.deep};color:#fff;font:700 13px 'Plus Jakarta Sans',sans-serif;border:3px solid #fff;
  box-shadow:0 4px 14px rgba(0,0,0,.35);opacity:0;transform:scale(.4);transition:opacity .45s ease,transform .45s cubic-bezier(.22,1,.36,1)}
.sg-show .sg-pin{opacity:1;transform:scale(1)}
.sg-tip.leaflet-tooltip{background:rgba(32,34,33,.92);color:#fff;border:0;border-radius:8px;padding:5px 9px;
  font:600 12px 'Plus Jakarta Sans',sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.3);opacity:0!important;transition:opacity .4s ease}
.sg-tip.leaflet-tooltip:before{display:none}
.sg-tip.leaflet-tooltip.sg-show{opacity:1!important}
.sg-tip small{display:block;font-weight:500;color:${C.goldSoft};font-size:10px;letter-spacing:.08em;text-transform:uppercase}
.sg-route{transition:stroke-dashoffset var(--sg-draw,3s) ease-in-out}
`;

/**
 * "Map" section: where the trip starts and ends, a table of days with the main
 * destination and lodge, and a real map with the route drawn stop by stop.
 */
/*
 * stacked:   map on top, table under it, one column (Journal and Timeline layouts)
 * hideTitle: leave out the big "Map" heading (the layout shows its own label)
 * plain:     no background band or outer padding (the Timeline layout places it)
 */
export default function RouteMap({ days, clientInfo, stacked = false, hideTitle = false, plain = false }) {
  const { stops, path } = useMemo(() => routeStops(days), [days]);
  const countries = countriesWithFlags(clientInfo?.country_visited);
  const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <section
      id="route"
      className={`relative scroll-mt-16 ${plain ? "" : stacked ? "px-4 py-8 sm:px-8 lg:pl-44" : "px-4 py-20 sm:px-8 sm:py-24 lg:pl-44"}`}
      style={{ background: stacked ? "transparent" : C.band }}
    >
      <style>{MAP_CSS}</style>
      <div
        className={
          stacked
            ? `flex flex-col-reverse gap-8 ${plain ? "max-w-4xl" : "mx-auto max-w-3xl"}`
            : "mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start"
        }
      >
        {/* Left: start point, days table, end point */}
        <div>
          {!hideTitle && (
            <motion.h2 {...reveal(0)} className="text-4xl sm:text-5xl" style={{ ...serif, color: C.strong }}>
              Map
            </motion.h2>
          )}

          {countries.length > 0 && (
            <motion.div {...reveal(0.06)} className="mt-6 flex flex-wrap gap-x-4 gap-y-2">
              {countries.map((c) => (
                <span key={c.name} className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: C.cream }}>
                  {c.flag && <img src={c.flag} alt="" className="h-[14px] w-[21px] rounded-[2px] object-cover" />}
                  {c.name}
                </span>
              ))}
            </motion.div>
          )}

          {clientInfo?.start_destination && (
            <motion.p {...reveal(0.1)} className="mt-4 flex items-center gap-2 text-sm" style={{ color: C.cream }}>
              <Flag className="h-4 w-4" style={{ color: C.gold }} />
              <strong>Start point:</strong> {clientInfo.start_destination}
            </motion.p>
          )}

          <motion.div {...reveal(0.14, 24)} className="mt-5 overflow-hidden rounded-md border" style={{ borderColor: C.line }}>
            <div className="grid grid-cols-[96px_1fr] gap-4 px-4 py-2.5 text-[12px] font-bold text-white" style={{ background: C.deep }}>
              <span>Days</span>
              <span>Main destination</span>
            </div>
            {days.map((d, i) => {
              const pin = stops.find((s) => s.name === d.destination_info?.name);
              return (
                <motion.button
                  type="button"
                  key={d.id}
                  onClick={() => go(dayId(d))}
                  initial={{ opacity: 0, x: -12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.6 }}
                  transition={{ duration: 0.45, delay: i * 0.05 }}
                  className="grid w-full grid-cols-[96px_1fr] gap-4 border-t px-4 py-3 text-left transition hover:bg-fg-strong/[0.04]"
                  style={{ borderColor: C.line }}
                >
                  <span className="flex items-center gap-2 text-sm font-bold" style={{ color: C.strong }}>
                    {pin && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] text-white" style={{ background: C.deep }}>
                        {pin.number}
                      </span>
                    )}
                    {dayRangeLabel(d)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold" style={{ color: C.strong }}>{d.destination_info?.name || "—"}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[13px]" style={{ color: C.muted }}>
                      <BedDouble className="h-3.5 w-3.5 shrink-0" />
                      {d.accommodation_info?.name || "No accommodation"}
                    </span>
                  </span>
                </motion.button>
              );
            })}
          </motion.div>

          {clientInfo?.end_destination && (
            <motion.p {...reveal(0.1)} className="mt-4 flex items-center gap-2 text-sm" style={{ color: C.cream }}>
              <Flag className="h-4 w-4" style={{ color: C.gold }} />
              <strong>End point:</strong> {clientInfo.end_destination}
            </motion.p>
          )}
        </div>

        {/* Right: the real map */}
        {stops.length > 0 && (
          <motion.div {...reveal(0.12, 30)}>
            <LeafletRoute stops={stops} path={path} routeColor={themeFor(clientInfo, "digital").hex.brand} />
            <p className="mt-2 text-[11px]" style={{ color: C.muted }}>
              Numbers show the order of the stops. Drag or use + / − to look around.
            </p>
          </motion.div>
        )}
      </div>
    </section>
  );
}

function LeafletRoute({ stops, path, routeColor }) {
  const box = useRef(null);
  const holder = useRef(null);
  const inView = useInView(holder, { once: true, amount: 0.35 });
  const still = useReducedMotion();
  const map = useRef(null);
  const line = useRef(null);
  const markers = useRef([]);

  // Build the map once.
  useEffect(() => {
    if (!box.current || map.current) return undefined;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const m = L.map(box.current, {
      scrollWheelZoom: false,      // page scrolling must not zoom the map
      dragging: !touch,            // on phones, one finger scrolls the page
      tap: false,
      zoomSnap: 0.25,
      attributionControl: true,
    });
    L.tileLayer(TILES.url, TILES.options).addTo(m);

    const bounds = L.latLngBounds(path.length ? path : stops.map((s) => [s.lat, s.lng]));
    m.fitBounds(bounds.pad(0.18), { maxZoom: 9 });

    if (path.length > 1) {
      L.polyline(path, { color: "#fff", weight: 7, opacity: 0.75, lineCap: "round", lineJoin: "round" }).addTo(m);
      line.current = L.polyline(path, {
        color: routeColor, weight: 4, // SVG lines need a real colour, not a CSS variable lineCap: "round", lineJoin: "round", className: "sg-route",
      }).addTo(m);
    }

    markers.current = stops.map((s, i) => {
      const mk = L.marker([s.lat, s.lng], {
        icon: L.divIcon({ className: "", html: `<div class="sg-pin">${s.number}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }),
        keyboard: false,
      })
        .bindTooltip(`<small>Day ${s.dayLabels.join(" & ")}</small>${s.name}`, {
          permanent: true,
          direction: i % 2 ? "left" : "right",
          offset: [i % 2 ? -14 : 14, 0],
          className: "sg-tip",
        })
        .addTo(m);
      return mk;
    });

    // Hide the route until it is drawn.
    const el = line.current?.getElement();
    if (el && !still) {
      const len = el.getTotalLength();
      el.style.strokeDasharray = `${len}`;
      el.style.strokeDashoffset = `${len}`;
    }
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When the map scrolls into view: draw the route, then pop the pins in order.
  useEffect(() => {
    if (!inView || !map.current) return undefined;
    const drawSeconds = still ? 0 : Math.min(1 * Math.max(stops.length - 1, 1), 4);
    const el = line.current?.getElement();
    if (el) {
      el.style.setProperty("--sg-draw", `${drawSeconds}s`);
      requestAnimationFrame(() => { el.style.strokeDashoffset = "0"; });
    }
    const timers = markers.current.map((mk, i) =>
      setTimeout(() => {
        mk.getElement()?.classList.add("sg-show");
        mk.getTooltip()?.getElement()?.classList.add("sg-show");
      }, (stops.length > 1 ? (drawSeconds * 1000 * i) / (stops.length - 1) : 0) + 150)
    );
    return () => timers.forEach(clearTimeout);
  }, [inView, still, stops.length]);

  return (
    <div ref={holder} className="overflow-hidden rounded-md border" style={{ borderColor: C.line }}>
      <div ref={box} className="h-[420px] w-full sm:h-[520px]" style={{ background: "#d9dfdb" }} role="img" aria-label="Map of the safari route" />
    </div>
  );
}
