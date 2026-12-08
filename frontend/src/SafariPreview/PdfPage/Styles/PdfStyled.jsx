// The guest itinerary PDF, one design per company style (Company.quote_style):
//   dusk  → DuskPdf:  dark luxury travel magazine
//   ivory → IvoryPdf: heritage field journal
//   clean → CleanPdf: modern Swiss grid
// The content is the same in all three (pdfModel.js); the designs don't copy the web page.
// Shared page rules and pieces: common.jsx.
import DuskPdf, { DUSK_PAPER } from "./DuskPdf";
import IvoryPdf, { IVORY_PAPER } from "./IvoryPdf";
import CleanPdf, { CLEAN_PAPER } from "./CleanPdf";
import { FONT_URLS, pageCss } from "./common";

const DESIGNS = {
  dusk: [DuskPdf, DUSK_PAPER],
  ivory: [IvoryPdf, IVORY_PAPER],
  clean: [CleanPdf, CLEAN_PAPER],
};

export default function PdfStyled({ style, m, brandStyle }) {
  const [Design, paper] = DESIGNS[style] || DESIGNS.dusk;
  return (
    <div style={brandStyle} data-pdf-style={DESIGNS[style] ? style : "dusk"}>
      <link rel="stylesheet" href={FONT_URLS[style] || FONT_URLS.dusk} data-pdf-fonts="" />
      <style>{pageCss(paper)}</style>
      <Design m={m} />
    </div>
  );
}
