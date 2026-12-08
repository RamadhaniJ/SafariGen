import { useState, useRef, useEffect } from "react";
import {
  FileDown,
  Loader2,
  Globe,
  Phone,
  Mail,
  MapPin,
  MessageCircle,
  ArrowUpRight,
} from "lucide-react";
import { toast } from "react-toastify";
import api from "../../../Apis/api";
import PriceBreakdownSideBarSubSection from "../SubSections/SideBar-Pricing";
import {
  FacebookIcon,
  InstagramIcon,
  TikTokIcon,
  YouTubeIcon,
  TwitterIcon,
  ThreadsIcon,
} from "../SocialIcons/Icons";

const SOCIAL_ICONS = {
  Facebook: FacebookIcon,
  Instagram: InstagramIcon,
  TikTok: TikTokIcon,
  YouTube: YouTubeIcon,
  Twitter: TwitterIcon,
  Threads: ThreadsIcon,
};


/* ------------------------------------------------------------------ */
/*  Config                                                             */
/* ------------------------------------------------------------------ */

const PDF_STEPS = [
  "Connecting to your secure workspace…",
  "Fetching your personalized data…",
  "Generating your custom document…",
  "Applying your branding & preferences…",
  "Rendering high-resolution PDF…",
  "Finalising layout & quality check…",
  "Almost there — preparing your download…",
];



/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function FooterDigitalSection({
  safariData,
  client_id,
  version_id,
  onConfirmBooking,
}) {
  const { itinerary } = safariData || {};
  const { client_info = {}, map_image_url = {} } = itinerary || {};

  const [downloading, setDownloading] = useState(false);
  const [showPricingBreakdown, setShowPricingBreakdown] = useState(false);

  const intervalRef = useRef(null);

  useEffect(() => () => clearInterval(intervalRef.current), []);

    const handlePricingBreakDown = () =>
    setShowPricingBreakdown((prev) => !prev);


  // The company's own social accounts (set in Companies → Edit company).
  const SOCIALS = (client_info?.company_socials || [])
    .filter((sm) => SOCIAL_ICONS[sm.name])
    .map((sm) => ({ label: sm.name === "Twitter" ? "X (Twitter)" : sm.name, Icon: SOCIAL_ICONS[sm.name], href: sm.url }));
  const whatsappDigits = (client_info?.company_whatsapp || "").replace(/[^\d]/g, "");

  const rawWebsite = (client_info?.company_website || "").trim();
  const websiteUrl = rawWebsite ? (/^https?:\/\//i.test(rawWebsite) ? rawWebsite : `https://${rawWebsite}`) : null;

  /* ----------------------------- price ----------------------------- */
  const rawTotal = Number(map_image_url?.grand_total ?? 0);
  const total = Number.isFinite(rawTotal)
    ? rawTotal.toLocaleString("en-US")
    : map_image_url?.grand_total;

  /* --------------------------- download ---------------------------- */
  const handleDownloadPdf = async () => {
    if (!client_id || client_id === "undefined") {
      toast.error("Client not found! Try again later.");
      return;
    }

    setDownloading(true);

    // The PDF is usually already prepared and arrives almost instantly, so only
    // show the progress message if the download takes noticeably long.
    let step = 0;
    let toastId = null;
    const showProgressTimer = setTimeout(() => {
      toastId = toast.loading(PDF_STEPS[0]);
      intervalRef.current = setInterval(() => {
        step = Math.min(step + 1, PDF_STEPS.length - 1);
        toast.update(toastId, { render: PDF_STEPS[step] });
      }, 2500);
    }, 600);

    // react-toastify: turn the loading message into the final one (or show a new one).
    const finishToast = (type, message) => {
      if (toastId !== null) {
        toast.update(toastId, { render: message, type, isLoading: false, autoClose: 4000 });
      } else {
        toast[type](message);
      }
    };

    try {
      const response = await api.get(`itinerary/view/pdf/${client_id}/${version_id}`, {
        responseType: "blob",
        timeout: 300000,
      });

      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = client_info?.tour_title
        ? `${client_info.tour_title}.pdf`
        : `Safari Proposal-${client_info?.tour_code || "Quote"}.pdf`;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      clearTimeout(showProgressTimer);
      clearInterval(intervalRef.current);
      finishToast("success", "Download success! 🔥");
    } catch (error) {
      clearTimeout(showProgressTimer);
      clearInterval(intervalRef.current);
      // With responseType "blob", error bodies arrive as a Blob: read the JSON inside.
      let errorMsg = error?.response?.data;
      if (errorMsg instanceof Blob) {
        try { errorMsg = JSON.parse(await errorMsg.text()); } catch { errorMsg = null; }
      }
      if (errorMsg?.detail || errorMsg?.error) {
        finishToast("error", errorMsg.detail || errorMsg.error);
      } else {
        finishToast("error", "Failed to generate PDF. Try again later.");
      }
    } finally {
      clearTimeout(showProgressTimer);
      clearInterval(intervalRef.current);
      setDownloading(false);
    }
  };

  /* --------------------------- booking ----------------------------- */
  const handleBookingConfirmation = () => {
    if (typeof onConfirmBooking === "function") return onConfirmBooking();
    toast.success("Booking request sent — our team will contact you shortly.");
  };

  /* ---------------------------- render ----------------------------- */
  return (
    <footer className="w-full bg-[#202221] border-t border-[#4FAE74]/20">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,400;0,500;0,600;1,500&family=Inter:wght@400;500;600&display=swap');
        .ddw-serif { font-family: 'Fraunces', serif; }
        .ddw-sans { font-family: 'Inter', sans-serif; }
      `}</style>

      <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20 lg:pl-44 lg:pr-10 ddw-sans">
        <div className="grid grid-cols-1 gap-14 lg:grid-cols-12 lg:gap-10">
          {/* ================= Left — Proposal ================= */}
          <div className="lg:col-span-5">
            {/* <p className="text-sm text-[#4FAE74]">Your safari proposal</p> */}

            <h1 className="mt-4 text-3xl sm:text-4xl leading-tight text-[#FBF8F1]">
              Special {client_info?.tour_title} for{" "}
             <span className="font-extrabold ddw-sans"> {client_info?.salutation} {client_info?.first_name}{" "}{client_info?.last_name}</span>  
            </h1>

            <div className="mt-8 flex items-baseline gap-2">
              <span className="text-sm text-[#FBF8F1]/45">USD</span>
              <span className="ddw-serif text-4xl text-[#FBF8F1]">
                ${total}
              </span>
              <span className="text-sm text-[#FBF8F1]/45">total</span>
            </div>

            <button
              type="button"
              onClick={handlePricingBreakDown}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#FBF8F1]/60 underline decoration-[#FBF8F1]/25 decoration-1 underline-offset-4 transition-colors hover:text-[#FBF8F1] hover:decoration-[#4FAE74]"
            >
              See detailed price breakdown
            </button>

            <div className="mt-8 h-px w-full bg-[#4FAE74]/15" />

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadPdf}
                className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-[#202221] transition-all duration-300 ${
                  downloading
                    ? "cursor-not-allowed bg-[#4FAE74]/50"
                    : "cursor-pointer bg-[#4FAE74] hover:bg-[#7CC79A] hover:shadow-lg hover:shadow-[#4FAE74]/20"
                }`}
              >
                {downloading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Wait a bit…</span>
                  </>
                ) : (
                  <>
                    <FileDown className="h-4 w-4" />
                    <span>Download quote</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleBookingConfirmation}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#FBF8F1]/25 bg-transparent px-6 py-3 text-sm font-semibold text-[#FBF8F1] transition-all duration-300 hover:border-[#FBF8F1] hover:bg-[#FBF8F1] hover:text-[#202221]"
              >
                Confirm booking
              </button>
            </div>
          </div>

          {/* ================= Middle — Contact ================= */}
          <div className="lg:col-span-4">
            <p className="text-sm text-[#FBF8F1]/45">Contact us</p>

            
      {/* ---------- Identity / Logo ---------- */}
          <div className="mt-6 flex items-center gap-4">
            <div className="relative shrink-0">
              <div
                aria-hidden
                className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#FBF8F1]/25 to-transparent blur-md"
              />
              <div className="relative grid h-16 w-16 place-items-center rounded-2xl border border-white/15 bg-[#FBF8F1]/[0.06] p-2 shadow-[0_10px_30px_-14px_rgba(0,0,0,0.9)] transition-transform duration-500 hover:scale-105">
                {client_info?.company_logo ? (
                  <img
                    src={client_info.company_logo}
                    alt={client_info?.company_name || "Company logo"}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="text-2xl font-bold text-[#4FAE74]">
                    {(client_info?.company_name || "?").charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
            </div>

            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold tracking-tight text-[#FBF8F1]">
                {client_info?.creator_full_name || client_info?.company_name}
              </p>
              <p className="mt-0.5 truncate text-xs text-[#FBF8F1]/45">
                {client_info?.company_name}
              </p>
              <span className="mt-2 block h-px w-10 bg-gradient-to-r from-[#FBF8F1]/60 to-transparent" />
            </div>
          </div>

            <ul className="mt-7 space-y-5">
              <ContactRow Icon={MapPin} label="Address" value={client_info?.company_address} />
              <ContactRow Icon={Globe} label="Country" value={client_info?.company_country} />
              <ContactRow
                Icon={MessageCircle}
                label="WhatsApp"
                value={client_info?.company_whatsapp}
                href={whatsappDigits ? `https://wa.me/${whatsappDigits}` : undefined}
              />
              <ContactRow
                Icon={Phone}
                label="Phone"
                value={client_info?.company_phone}
                href={client_info?.company_phone ? `tel:${client_info.company_phone.replace(/\s+/g, "")}` : undefined}
              />
              <ContactRow
                Icon={Mail}
                label="Email"
                value={client_info?.company_email}
                href={client_info?.company_email ? `mailto:${client_info.company_email}` : undefined}
              />
            </ul>
          </div>

          {/* ================= Right — Socials ================= */}
          {(SOCIALS.length > 0 || websiteUrl) && (
          <div className="lg:col-span-3">
            {SOCIALS.length > 0 && (
            <>
            <p className="text-sm text-[#FBF8F1]/45">Follow us</p>

            <ul className="mt-4 -ml-3 space-y-0.5">
              {SOCIALS.map(({ label, Icon, href }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="group flex items-center gap-3 rounded-xl px-3 py-2 transition-colors duration-200 hover:bg-[#FBF8F1]/[0.05]"
                  >
                    <Icon
                      size={26}
                      className="shrink-0 opacity-90 transition-transform duration-300 ease-out group-hover:scale-110 group-hover:opacity-100"
                    />
                    <span className="text-sm font-medium text-[#FBF8F1]/70 transition-colors group-hover:text-[#FBF8F1]">
                      {label}
                    </span>
                    <ArrowUpRight className="ml-auto h-3.5 w-3.5 text-[#FBF8F1]/25 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                  </a>
                </li>
              ))}
            </ul>

            <div className="mt-8 h-px w-full bg-[#4FAE74]/15" />
            </>
            )}

            {websiteUrl && (
            <a
              href={websiteUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#FBF8F1]"
            >
              Visit our website
              <ArrowUpRight className="h-4 w-4 text-[#4FAE74] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
            )}
          </div>
          )}
        </div>
      </div>

        {showPricingBreakdown && (
              <PriceBreakdownSideBarSubSection
                safariData={safariData}
                onClose={() => setShowPricingBreakdown(false)}
              />
            )}

    </footer>
  );
}

/* ------------------------------------------------------------------ */
/*  Small presentational helper                                        */
/* ------------------------------------------------------------------ */

function ContactRow({ Icon, label, value, href }) {
  if (!value) return null;
  const content = (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#4FAE74]/10 text-[#4FAE74] transition-colors group-hover:bg-[#4FAE74] group-hover:text-[#202221]">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <span className="block text-xs text-[#FBF8F1]/40">{label}</span>
        <p className="truncate text-sm font-medium text-[#FBF8F1]/90">
          {value}
        </p>
      </div>
    </div>
  );

  return (
    <li className="group">
      {href ? (
        <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer noopener" className="block transition-opacity hover:opacity-80">
          {content}
        </a>
      ) : (
        content
      )}
    </li>
  );
}