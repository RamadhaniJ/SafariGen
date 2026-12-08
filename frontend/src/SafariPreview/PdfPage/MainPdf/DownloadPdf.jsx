import { useEffect, useMemo, useState } from "react";
import { themeFor } from "../../brand";
import { lookFor, LOOKS } from "../../looks";
import { useParams, useSearchParams } from "react-router-dom";

import api from "../../../Apis/api";
import PdfStyled from "../Styles/PdfStyled";
import { buildPdfModel } from "../Styles/pdfModel";
import { FONT_FACES, fitSheets } from "../Styles/common";

/** Wait for the design's web fonts (stylesheet first, then each face it uses). */
async function waitForDesignFonts() {
  const link = document.querySelector("link[data-pdf-fonts]");
  if (link && !link.sheet) {
    await new Promise((res) => { link.addEventListener("load", res, { once: true }); link.addEventListener("error", res, { once: true }); });
  }
  const style = document.querySelector("[data-pdf-style]")?.getAttribute("data-pdf-style");
  if (document.fonts) {
    await Promise.all((FONT_FACES[style] || []).map((f) => document.fonts.load(f).catch(() => null)));
    await document.fonts.ready;
  }
}

// The old one-look PDF sections (../PdfSections/*) are no longer used. Kept until the
// new per-style PDF (../Styles/PdfStyled.jsx) is approved.

export default function ItineraryDownloadToPdf() {
  const { client_id, version_id } = useParams();
  const [params] = useSearchParams();
  const [safariData, setSafariData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const resp = await api.get(
          `itinerary/preview/client/safari/data/${client_id}/${version_id}/`
        );
        if (!cancelled) setSafariData(resp.data);
      } catch (err) {
        if (!cancelled) setError(err.message || "Failed to load");
      }
    }

    if (client_id) load();
    return () => { 
      cancelled = true;
    };
  }, [client_id]);

  // Fungua signal kwa Playwright: data imepakiwa
  useEffect(() => {
    if (safariData) {
      // Subiri picha zote zimalize (tutaongeza hadi 2s buffer)
      const allImgs = Array.from(document.images);
      const promises = allImgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((res) => {
              img.onload = res;
              img.onerror = res;
            })
      );
      // Kisha subiri fonts za design (zinapakiwa kwenye print page pekee), max 10 s
      Promise.all(promises)
        .then(() => Promise.race([waitForDesignFonts(), new Promise((res) => setTimeout(res, 10000))]))
        .then(() => {
          // Sections meant for one page: shrink slightly if a long text would spill over
          const fitted = fitSheets();
          if (fitted.length) console.log("[PrintPdfPage] fitted", JSON.stringify(fitted));
          window.__PDF_READY__ = true;
          console.log("[PrintPdfPage] ✅ Ready for PDF");
        });
    }
  }, [safariData]);

  if (error) {
    return (
      <div className="p-8 text-red-600">
        Error: {error}
      </div>
    );
  }

  if (!safariData) {
    return <div className="p-8">Loading…</div>;
  }

  return <StyledPdf safariData={safariData} params={params} />;
}

function StyledPdf({ safariData, params }) {
  const clientInfo = useMemo(() => {
    // ?style=&primary=&secondary= show another style/colours without saving (like the guest page)
    const ci = { ...(safariData?.itinerary?.client_info || {}) };
    if (LOOKS[params.get("style")]) ci.company_quote_style = params.get("style");
    if (params.get("primary")) ci.company_brand_primary = params.get("primary");
    if (params.get("secondary")) ci.company_brand_secondary = params.get("secondary");
    return ci;
  }, [safariData, params]);
  const model = useMemo(
    () => buildPdfModel({ ...safariData, itinerary: { ...safariData.itinerary, client_info: clientInfo } }),
    [safariData, clientInfo]
  );
  const style = lookFor(clientInfo).key;
  // Company brand colours (or the default gold) for every PDF page.
  const brand = themeFor(clientInfo, "pdf");
  return <PdfStyled style={style} m={model} brandStyle={brand.style} />;
}
