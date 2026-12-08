import { useState, useRef, useEffect } from "react";
import { Loader2 } from "lucide-react";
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
      finishToast("success", "Quote downloaded.");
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
  const guestName = [client_info?.salutation, client_info?.first_name, client_info?.last_name].filter(Boolean).join(" ");
  const contacts = [
    { label: "Address", value: client_info?.company_address },
    { label: "Country", value: client_info?.company_country },
    { label: "WhatsApp", value: client_info?.company_whatsapp, href: whatsappDigits ? `https://wa.me/${whatsappDigits}` : undefined },
    { label: "Phone", value: client_info?.company_phone, href: client_info?.company_phone ? `tel:${client_info.company_phone.replace(/\s+/g, "")}` : undefined },
    { label: "Email", value: client_info?.company_email, href: client_info?.company_email ? `mailto:${client_info.company_email}` : undefined },
  ].filter((c) => c.value);

  return (
    <footer className="w-full border-t border-white/10 bg-[#202221]">
      <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20 lg:pl-44 lg:pr-10">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left: the proposal and its price */}
          <div className="lg:col-span-5">
            <h2 className="text-3xl font-bold leading-tight text-white sm:text-4xl">
              {client_info?.tour_title}
              {guestName ? <span className="block text-xl font-normal text-white/70 sm:text-2xl">for {guestName}</span> : null}
            </h2>

            <p className="mt-8 text-sm text-white/60">Total price</p>
            <p className="text-4xl font-bold text-white">USD {total}</p>

            <button
              type="button"
              onClick={handlePricingBreakDown}
              className="mt-3 text-sm font-medium text-white/70 underline underline-offset-4 hover:text-white"
            >
              See the price details
            </button>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadPdf}
                className={`inline-flex items-center gap-2 rounded px-5 py-2.5 text-sm font-semibold text-white transition-colors ${
                  downloading ? "cursor-not-allowed bg-[#1F6B43]/60" : "bg-[#1F6B43] hover:bg-[#257D4F]"
                }`}
              >
                {downloading && <Loader2 className="h-4 w-4 animate-spin" />}
                {downloading ? "Preparing the PDF…" : "Download quote (PDF)"}
              </button>

              <button
                type="button"
                onClick={handleBookingConfirmation}
                className="rounded border border-white/30 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                Confirm booking
              </button>
            </div>
          </div>

          {/* Middle: who to contact */}
          <div className="lg:col-span-4">
            <h3 className="text-lg font-bold text-white">Contact us</h3>

            <div className="mt-4 flex items-center gap-3">
              {client_info?.company_logo ? (
                <img
                  src={client_info.company_logo}
                  alt={client_info?.company_name || "Company logo"}
                  className="h-12 w-12 shrink-0 rounded bg-white object-contain p-1"
                />
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-[#1F6B43] text-lg font-bold text-white">
                  {(client_info?.company_name || "?").charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-white">
                  {client_info?.creator_full_name || client_info?.company_name}
                </p>
                {client_info?.creator_full_name && (
                  <p className="truncate text-sm text-white/60">{client_info?.company_name}</p>
                )}
              </div>
            </div>

            <dl className="mt-6 space-y-3 text-sm">
              {contacts.map((c) => (
                <div key={c.label} className="grid grid-cols-[84px_1fr] gap-3">
                  <dt className="text-white/50">{c.label}</dt>
                  <dd className="min-w-0 break-words text-white/90">
                    {c.href ? (
                      <a href={c.href} target={c.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer noopener" className="hover:underline">
                        {c.value}
                      </a>
                    ) : (
                      c.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Right: social accounts and website */}
          {(SOCIALS.length > 0 || websiteUrl) && (
            <div className="lg:col-span-3">
              {SOCIALS.length > 0 && (
                <>
                  <h3 className="text-lg font-bold text-white">Follow us</h3>
                  <ul className="mt-4 space-y-2">
                    {SOCIALS.map(({ label, Icon, href }) => (
                      <li key={label}>
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="flex items-center gap-3 text-sm text-white/80 hover:text-white hover:underline"
                        >
                          <Icon size={22} className="shrink-0" />
                          {label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={`${SOCIALS.length ? "mt-6" : "mt-0"} inline-block text-sm font-semibold text-white underline underline-offset-4`}
                >
                  Visit our website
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
