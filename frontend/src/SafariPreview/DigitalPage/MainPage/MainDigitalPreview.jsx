import { useContext, useEffect, useState , useMemo} from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import {
  MapPin, Calendar, Users, Star, Phone, Mail, Building2,
  Utensils, Sparkles, Map, Bed, Clock, CheckCircle2,
  ChevronRight, Award, Compass, Sun, Moon, Sunrise,
  Calculator, X
} from "lucide-react";
import { AuthenticationContext } from "../../../Apis/AuthProvider";
import api from "../../../Apis/api";
import GlobalLoader from "../../../Component/Loader";

import FooterDigitalSection from "../DigitalSections/FooterSection5";
import PriceBreakdownSideBarSubSection from "../SubSections/SideBar-Pricing";

// Cinematic guest page (dark, full-screen photos, scroll animations)
import { C } from "../Cinematic/cinematic";
import CinematicHero from "../Cinematic/CinematicHero";
import DayNavigator from "../Cinematic/DayNavigator";
import RouteMap from "../Cinematic/RouteMap";
import DaySection from "../Cinematic/DaySection";

import PricingBreakdownPage from "../../Pricing/PricingBreakD";
  
export default function PreviewDigitalPageItineraryMain() {
  const { client_id, version_id } = useParams();
  const [safariData, setSafariData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [isPricingOpen, setIsPricingOpen] = useState(false);
  const [isGuestPriceOpen, setIsGuestPriceOpen] = useState(false);
  
  const navigate = useNavigate();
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
  const { client_info, days = [], map_image_url } = itinerary;
  const totalNights = days.reduce((n, d) => n + (d.accommodation_info ? (d.nights_number || 1) : 0), 0);
  const heroPhoto =
    hero_image ||
    days.map((d) => d.destination_info?.featured_image).find(Boolean) ||
    null;

  const isStaff = isAuthenticated && (userRole === "STAFF" || userRole === "MANAGER");

  const handleConfirm = () =>
    toast.info("Booking feature opening soon! Contact host to confirm instantly.");

  return (
    <div className="relative min-h-screen" style={{ background: C.ink }}>

      {/* --- MAIN ITINERARY CONTENT --- */}
      <DayNavigator
        clientInfo={client_info}
        days={days}
        grandTotal={map_image_url?.grand_total}
        onOpenPrice={() => setIsGuestPriceOpen(true)}
        onConfirm={handleConfirm}
        onStaffClose={isStaff ? () => navigate(`${navigateHelper}/quotes/list/`) : null}
      />
      <CinematicHero
        clientInfo={client_info}
        heroImage={heroPhoto}
        nights={totalNights}
        onExplore={() => document.getElementById("route")?.scrollIntoView({ behavior: "smooth" })}
      />
      <RouteMap days={days} clientInfo={client_info} />
      {days.map((day, i) => (
        <DaySection key={day.id} day={day} index={i} total={days.length} />
      ))}
      <div id="your-quote">
        <FooterDigitalSection safariData={safariData} client_id={client_id} version_id={version_id} />
      </div>

      {isGuestPriceOpen && (
        <PriceBreakdownSideBarSubSection safariData={safariData} onClose={() => setIsGuestPriceOpen(false)} />
      )}

      

      {/* --- STAFF ONLY: price breakdown button (bottom right) --- */}
      {isStaff && (
        <button
          type="button"
          onClick={() => setIsPricingOpen(true)}
          aria-label="Open the pricing breakdown (staff only)"
          className="group fixed bottom-5 right-5 z-40 flex items-center gap-3 rounded-md border py-2.5 pl-2.5 pr-4 text-left shadow-[0_14px_40px_-12px_rgba(0,0,0,0.7)] backdrop-blur-xl transition hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          style={{ background: "rgba(31,107,67,0.95)", borderColor: "rgba(255,255,255,0.18)" }}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded bg-white/15">
            <Calculator className="h-[18px] w-[18px] text-white" />
          </span>
          <span className="leading-tight">
            <span className="block text-[13.5px] font-bold text-white">Pricing breakdown</span>
            <span className="block text-[11px] text-white/70">Staff only · hidden from the guest</span>
          </span>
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
                <div className="flex h-10 w-10 items-center justify-center rounded-md" style={{ background: "#1F6B43" }}>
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