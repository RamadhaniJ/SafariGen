import { useContext, useEffect, useState , useMemo} from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import {
  MapPin, Calendar, Users, Star, Phone, Mail, Building2,
  Utensils, Sparkles, Map, Bed, Clock, CheckCircle2,
  ChevronRight, Award, Compass, Sun, Moon, Sunrise,
  Calculator, X, Link2, EyeOff
} from "lucide-react";
import { copyGuestLink, visitorId } from "../../guestLinks";
import { BTN } from "../Cinematic/cinematic";
import { brandTheme } from "../../brand";
import { lookFor } from "../../looks";
import { AuthenticationContext } from "../../../Apis/AuthProvider";
import api from "../../../Apis/api";
import GlobalLoader from "../../../Component/Loader";

import FooterDigitalSection from "../DigitalSections/FooterSection5";
import PriceBreakdownSideBarSubSection from "../SubSections/SideBar-Pricing";
import ConfirmBookingDialog from "../SubSections/ConfirmBookingDialog";

// Cinematic guest page (dark, full-screen photos, scroll animations)
import { C } from "../Cinematic/cinematic";
import CinematicHero from "../Cinematic/CinematicHero";
import DayNavigator from "../Cinematic/DayNavigator";
import RouteMap from "../Cinematic/RouteMap";
import DaySection from "../Cinematic/DaySection";
// Other layouts, chosen by the company's style (looks.js → layout)
import JournalLayout from "../Layouts/JournalLayout";
import TimelineLayout from "../Layouts/TimelineLayout";
import { CoverIntro } from "../Layouts/shared";

import PricingBreakdownPage from "../../Pricing/PricingBreakD";
  
export default function PreviewDigitalPageItineraryMain() {
  const { client_id, version_id } = useParams();
  const [safariData, setSafariData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [isPricingOpen, setIsPricingOpen] = useState(false);
  const [isGuestPriceOpen, setIsGuestPriceOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookedNow, setBookedNow] = useState(false);
  
  const navigate = useNavigate();
  // Style design page previews: ?style=ivory&primary=C46C08&secondary=96BB5D&embed=1
  // shows this quote in another style or colours without saving anything.
  const [search] = useSearchParams();
  const embedded = search.get("embed") === "1";
  // Team link (?team=1, opened from the app): the guest-open count isn't touched.
  const teamView = search.get("team") === "1";
  const { userRole, isAuthenticated } = useContext(AuthenticationContext);

  const fetchSafariData = async () => {
    setLoading(true);
    try {
      const resp = await api.get(`itinerary/preview/client/safari/data/${client_id}/${version_id}/`);
      setSafariData(resp.data);
    } catch (error) {
      const errorMsg = error.response?.data?.detail || "Something went wrong";
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };


  const navigateHelper = useMemo(()=>{
            if (userRole === "MANAGER") return '/dashboard/manager';
            if (userRole === "STAFF") return '/staff/dashboard';
            return null;
        }, [userRole])
    

  useEffect(() => {
    if (client_id) fetchSafariData();
  }, [client_id, version_id]);

  // Count this as a guest open (backend skips signed-in team members and repeats within 30 min).
  useEffect(() => {
    if (!safariData || embedded || teamView) return;
    api.post(`itinerary/guest-open/${client_id}/${version_id}/`, { visitor: visitorId() }, { _skipInterceptor: true })
      .catch(() => {});
  }, [safariData, embedded, teamView, client_id, version_id]);

  // Helper Functions
  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", {
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  };




  if (loading) return <GlobalLoader />;
  if (!safariData) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
      <p className="text-gray-500 text-lg">No itinerary data available</p>
      <button onClick={() => navigate(-1)} className="mt-4 text-blue-600 hover:underline">Go Back</button>
    </div>
  );

  const { hero_image, itinerary } = safariData;
  const { days = [], map_image_url } = itinerary;
  const hexParam = (v) => (v && /^[0-9A-Fa-f]{6}$/.test(v) ? `#${v.toUpperCase()}` : null);
  const client_info = {
    ...itinerary.client_info,
    ...(search.get("style") ? { company_quote_style: search.get("style") } : {}),
    ...(hexParam(search.get("primary")) ? { company_brand_primary: hexParam(search.get("primary")) } : {}),
    ...(hexParam(search.get("secondary")) ? { company_brand_secondary: hexParam(search.get("secondary")) } : {}),
  };
  const totalNights = days.reduce((n, d) => n + (d.accommodation_info ? (d.nights_number || 1) : 0), 0);
  const heroPhoto =
    hero_image ||
    days.map((d) => d.destination_info?.featured_image).find(Boolean) ||
    null;

  const isStaff = !embedded && isAuthenticated && (userRole === "STAFF" || userRole === "MANAGER");

  // Confirm booking: quote becomes Accepted, the company and the guest get an email.
  const booked = bookedNow || safariData?.version_info?.status === "ACCEPTED";
  const handleConfirm = () => {
    if (embedded) return toast.info("This is a preview: booking is turned off here.");
    setIsGuestPriceOpen(false);
    setBookingOpen(true);
  };

  // Company style (Dusk / Ivory / Clean) and brand colours (or the default green) for this page.
  const look = lookFor(client_info);
  const brand = brandTheme(client_info?.company_brand_primary, client_info?.company_brand_secondary, look.light ? "digitalLight" : "digital");

  return (
    <div className="relative min-h-screen" style={{ background: C.ink, ...look.style, ...brand.style }}>

      {/* --- MAIN ITINERARY CONTENT --- */}
      <DayNavigator
        clientInfo={client_info}
        days={days}
        grandTotal={map_image_url?.grand_total}
        onOpenPrice={() => setIsGuestPriceOpen(true)}
        onConfirm={handleConfirm}
        booked={booked}
        onStaffClose={isStaff ? () => navigate(`${navigateHelper}/quotes/list/`) : null}
        solid={look.layout === "journal"}
        sideMenu={look.layout !== "timeline"}
      />
      {look.layout === "journal" ? (
        <JournalLayout clientInfo={client_info} days={days} heroImage={heroPhoto} nights={totalNights} />
      ) : look.layout === "timeline" ? (
        <TimelineLayout clientInfo={client_info} days={days} heroImage={heroPhoto} nights={totalNights} />
      ) : (
        <>
          <CinematicHero
            clientInfo={client_info}
            heroImage={heroPhoto}
            nights={totalNights}
            onExplore={() => document.getElementById("route")?.scrollIntoView({ behavior: "smooth" })}
          />
          <CoverIntro clientInfo={client_info} />
          <RouteMap days={days} clientInfo={client_info} />
          {days.map((day, i) => (
            <DaySection key={day.id} day={day} index={i} total={days.length} />
          ))}
        </>
      )}
      <div id="your-quote">
        <FooterDigitalSection safariData={{ ...safariData, itinerary: { ...itinerary, client_info } }} client_id={client_id} version_id={version_id} onConfirmBooking={handleConfirm} booked={booked} />
      </div>

      {isGuestPriceOpen && (
        <PriceBreakdownSideBarSubSection safariData={safariData} onClose={() => setIsGuestPriceOpen(false)} onConfirm={handleConfirm} booked={booked} />
      )}

      {bookingOpen && (
        <ConfirmBookingDialog
          clientInfo={client_info}
          total={map_image_url?.grand_total}
          clientId={client_id}
          versionId={version_id}
          isStaff={isStaff}
          onClose={() => setBookingOpen(false)}
          onConfirmed={() => setBookedNow(true)}
        />
      )}

      

      {/* --- TEAM ONLY: this visit isn't counted; copy the link for the guest (bottom left) --- */}
      {!embedded && (teamView || isStaff) && (
        <div className="fixed bottom-5 left-5 z-40 flex items-center gap-2 rounded-md border border-white/15 bg-[#25291E]/90 px-3 py-2 text-xs text-white shadow-lg backdrop-blur">
          <EyeOff className="h-3.5 w-3.5 text-[#C9D49A]" />
          <span>Team view · not counted as a guest open</span>
          <button
            type="button"
            onClick={() => copyGuestLink(client_id, version_id, toast)}
            className="ml-1 inline-flex items-center gap-1 rounded-sm bg-white/10 px-2 py-1 font-semibold hover:bg-white/20"
          >
            <Link2 className="h-3.5 w-3.5" /> Copy guest link
          </button>
        </div>
      )}

      {/* --- STAFF ONLY: price breakdown button (bottom right) --- */}
      {isStaff && (
        <button
          type="button"
          onClick={() => setIsPricingOpen(true)}
          aria-label="Open the pricing breakdown (staff only)"
          title="Only you can see this button; guests don't"
          className={`${BTN.base} ${BTN.primary} fixed bottom-5 right-5 z-40 border border-white/20 shadow-lg`}
        >
          <Calculator className="h-4 w-4" />
          Pricing breakdown
          <span className="font-normal text-white/70">· staff only</span>
        </button>
      )}


      {/* --- SLIDE-OVER PRICING PANEL (MODAL) --- */}
      {isPricingOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          
          {/* 1. Backdrop (Darkens the background, closes on click) */}
          <div 
            className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300"
            onClick={() => setIsPricingOpen(false)}
          ></div>

          {/* 2. Slide-over Panel */}
          <div className="relative w-full max-w-5xl bg-[#F4F5F3] h-full shadow-2xl overflow-y-auto animate-in slide-in-from-right duration-300 ease-out">
            
            {/* Panel Header (Sticky) */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b px-6 py-4" style={{ background: "#262827", borderColor: "rgba(255,255,255,0.09)" }}>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-md" style={{ background: "rgb(var(--brand-rgb))" }}>
                  <Calculator className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Pricing breakdown</h2>
                  <p className="text-xs" style={{ color: "#AEB2AF" }}>
                    Internal use only · <span className="font-semibold text-white">hidden from the guest</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsPricingOpen(false)}
                className="rounded-md p-2 text-white/70 transition hover:bg-white/10 hover:text-white"
                aria-label="Close pricing panel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Panel Content (Our Component) */}
            <div className="p-4 md:p-6">
              <PricingBreakdownPage 
                client_id={client_id} 
                version_id={version_id}
                safariData={safariData} 
              />
            </div>

          </div>
        </div>
      )}

    </div>
  );
}