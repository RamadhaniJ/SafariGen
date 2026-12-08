import { useEffect, useMemo, useRef } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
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
.sg-pin{display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:4px;
  background:${C.deep};color:#fff;font:700 12px 'Plus Jakarta Sans',sans-serif;border:2px solid #fff;
  opacity:0;transition:opacity .4s ease}
.sg-show .sg-pin{opacity:1}
.sg-tip.leaflet-tooltip{background:#202221;color:#fff;border:0;border-radius:4px;padding:5px 9px;
  font:600 12px 'Plus Jakarta Sans',sans-serif;box-shadow:none;opacity:0!important;transition:opacity .4s ease}
.sg-tip.leaflet-tooltip:before{display:none}
.sg-tip.leaflet-tooltip.sg-show{opacity:1!important}
.sg-tip small{display:block;font-weight:500;color:${C.muted};font-size:11px}
.sg-route{transition:stroke-dashoffset var(--sg-draw,3s) ease-in-out}
`;

/**
 * "Map" section: where the trip starts and ends, a table of days with the main
 * destination and lodge, and a real map with the route drawn stop by stop.
 */
export default function RouteMap({ days, clientInfo }) {
  const { stops, path } = useMemo(() => routeStops(days), [days]);
  const countries = countriesWithFlags(clientInfo?.country_visited);
  const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <section id="route" className="relative px-4 py-20 sm:px-8 sm:py-24 lg:pl-44" style={{ background: C.band }}>
      <style>{MAP_CSS}</style>
      <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start">
        {/* Left: start point, days table, end point */}
        <div>
          <motion.h2 {...reveal(0)} className="text-4xl sm:text-5xl" style={{ ...serif, color: "#fff" }}>
            Map
          </motion.h2>

          {countries.length > 0 && (
            <motion.div {...reveal(0.06)} className="mt-6 flex flex-wrap gap-x-4 gap-y-2">
              {countries.map((c) => (
                <span key={c.name} className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: C.cream }}>
                  {c.flag && <img src={c.flag} alt="" className="h-[14px] w-[21px] rounded object-cover" />}
                  {c.name}
                </span>
              ))}
            </motion.div>
          )}

          {clientInfo?.start_destination && (
            <motion.p {...reveal(0.1)} className="mt-4 text-sm" style={{ color: C.cream }}>
              <strong>Start point:</strong> {clientInfo.start_destination}
            </motion.p>
          )}

          <motion.div {...reveal(0.14)} className="mt-5 overflow-hidden rounded border" style={{ borderColor: C.line }}>
            <div className="grid grid-cols-[96px_1fr] gap-4 px-4 py-2.5 text-[12px] font-bold text-white" style={{ background: C.deep }}>
              <span>Days</span>
              <span>Main destination</span>
            </div>
            {days.map((d) => {
              const pin = stops.find((s) => s.name === d.destination_info?.name);
              return (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => go(dayId(d))}
                  className="grid w-full grid-cols-[96px_1fr] gap-4 border-t px-4 py-3 text-left transition-colors hover:bg-white/[0.04]"
                  style={{ borderColor: C.line }}
                >
                  <span className="flex items-center gap-2 text-sm font-bold" style={{ color: "#fff" }}>
                    {pin && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] text-white" style={{ background: C.deep }}>
                        {pin.number}
                      </span>
                    )}
                    {dayRangeLabel(d)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold" style={{ color: "#fff" }}>{d.destination_info?.name || "—"}</span>
                    <span className="mt-0.5 block text-[13px]" style={{ color: C.muted }}>
                      {d.accommodation_info?.name || "No accommodation"}
                    </span>
                  </span>
                </button>
              );
            })}
          </motion.div>

          {clientInfo?.end_destination && (
            <motion.p {...reveal(0.1)} className="mt-4 text-sm" style={{ color: C.cream }}>
              <strong>End point:</strong> {clientInfo.end_destination}
            </motion.p>
          )}
        </div>

        {/* Right: the real map */}
        {stops.length > 0 && (
          <motion.div {...reveal(0.12)}>
            <LeafletRoute stops={stops} path={path} />
            <p className="mt-2 text-[11px]" style={{ color: C.muted }}>
              Numbers show the order of the stops. Drag or use + / − to look around.
            </p>
          </motion.div>
        )}
      </div>
    </section>
  );
}

function LeafletRoute({ stops, path }) {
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
      line.current = L.polyline(path, {
        color: C.deep, weight: 3, lineCap: "round", lineJoin: "round", className: "sg-route",
      }).addTo(m);
    }

    markers.current = stops.map((s, i) => {
      const mk = L.marker([s.lat, s.lng], {
        icon: L.divIcon({ className: "", html: `<div class="sg-pin">${s.number}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }),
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
    <div ref={holder} className="overflow-hidden rounded border" style={{ borderColor: C.line }}>
      <div ref={box} className="h-[420px] w-full sm:h-[520px]" style={{ background: "#d9dfdb" }} role="img" aria-label="Map of the safari route" />
    </div>
  );
}
