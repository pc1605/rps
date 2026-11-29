import JsBarcode from "jsbarcode";
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import type { BatchDetail } from "./types";

// One label per PDF page, sized for the TSC TE244 roll: 100 mm wide × 50 mm tall.
// Print the PDF at "Actual size" with the driver's stock set to 100 × 50 mm.
// Everything is pure black vector shapes — a thermal printer has no grey, and
// vector bars stay sharp at the printer's 203 dpi.
const PAGE_W = 100;
const PAGE_H = 50;
const PAD = 4; // safe zone inside the die-cut edge
const DOTS_PER_MM = 8; // 203 dpi
const PT = 0.3528; // mm per point
const COMPANY = "RIDDHI Car Floor Laminates";

// Left: unit QR with its code underneath.
const QR_SIZE = 34;
const QR_X = PAD - 1;
// Right: company, item type, product barcode, car model.
const COL_X = QR_X + QR_SIZE + 4;
const COL_W = PAGE_W - PAD - COL_X;
const COL_CX = COL_X + COL_W / 2;
const BAR_H = 13;

export type LabelMedia = "taffeta" | "sticker";

const SUFFIX = { taffeta: "labels", sticker: "stickers" } as const;

export async function generateLabelPdf(batch: BatchDetail, media: LabelMedia = "taffeta"): Promise<void> {
  buildLabelPdf(batch).save(`${batch.batch_code}-${SUFFIX[media]}.pdf`);
}

// Taffeta labels and packing stickers are identical (owner: "full details, same as inner"); only the file name differs.
export function buildLabelPdf(batch: BatchDetail): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: [PAGE_W, PAGE_H], orientation: "landscape" });
  doc.setTextColor("#000000");
  doc.setDrawColor("#000000");
  doc.setFillColor("#000000");

  const bars = batch.barcode ? code128(batch.barcode) : null; // no barcode on the item → QR + text only
  const model = `${batch.brand_name} ${batch.model_name}`;

  batch.units.forEach((unit, i) => {
    if (i > 0) doc.addPage([PAGE_W, PAGE_H], "landscape");

    // ---- QR (payload = bare unit code) + unit code ----
    const codeH = 10 * PT;
    const qrY = (PAGE_H - (QR_SIZE + 1.5 + codeH)) / 2;
    drawQr(doc, unit.unit_code, QR_X, qrY, QR_SIZE);
    doc.setFont("courier", "bold");
    doc.setFontSize(10);
    doc.text(unit.unit_code, QR_X + QR_SIZE / 2, qrY + QR_SIZE + 1.5, { align: "center", baseline: "top" });

    // ---- Right column, top to bottom ----
    let y = PAD;

    doc.setFont("helvetica", "bold");
    const companyPt = fitSize(doc, COMPANY, COL_W, 12, 7);
    doc.setFontSize(companyPt);
    doc.text(COMPANY, COL_CX, y, { align: "center", baseline: "top" });
    const companyW = doc.getTextWidth(COMPANY);
    y += companyPt * PT + 0.5;
    doc.setLineWidth(0.3);
    doc.line(COL_CX - companyW / 2, y, COL_CX + companyW / 2, y);
    y += 1.8;

    if (batch.line_name) {
      doc.setFont("helvetica", "normal");
      const linePt = fitSize(doc, batch.line_name, COL_W, 10, 7);
      doc.setFontSize(linePt);
      doc.text(batch.line_name, COL_CX, y, { align: "center", baseline: "top" });
      y += linePt * PT + 1.5;
    }

    if (bars && batch.barcode) {
      drawBars(doc, bars, COL_CX, y, COL_W, BAR_H);
      y += BAR_H + 0.6;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.text(batch.barcode, COL_CX, y, { align: "center", baseline: "top" });
      y += 9 * PT + 1.5;
    }

    // Car model: largest bold size (up to 2 lines) that fits what's left.
    doc.setFont("helvetica", "bold");
    const boxH = PAGE_H - PAD - y;
    let pt = 20;
    let lines: string[] = doc.splitTextToSize(model, COL_W);
    for (; pt > 9; pt -= 0.5) {
      doc.setFontSize(pt);
      lines = doc.splitTextToSize(model, COL_W);
      if (lines.length <= 2 && lines.length * pt * PT * 1.1 <= boxH) break;
    }
    doc.setFontSize(pt);
    lines = lines.slice(0, 2);
    const blockH = lines.length * pt * PT * 1.1;
    doc.text(lines, COL_CX, y + (boxH - blockH) / 2, {
      align: "center",
      baseline: "top",
      lineHeightFactor: 1.1,
    });
  });

  return doc;
}

/** Largest font size (pt) in [min, max] at which `text` fits `width` mm with the current font. */
function fitSize(doc: jsPDF, text: string, width: number, max: number, min: number): number {
  let pt = max;
  for (; pt > min; pt -= 0.5) {
    doc.setFontSize(pt);
    if (doc.getTextWidth(text) <= width) break;
  }
  return pt;
}

function drawQr(doc: jsPDF, text: string, x: number, y: number, size: number) {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const m = size / n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) doc.rect(x + c * m, y + r * m, m, m, "F");
    }
  }
}

/** Code128 module pattern ("1" = bar), or null if the value can't be encoded. */
function code128(value: string): string | null {
  try {
    const out: { encodings?: { data: string }[] } = {};
    JsBarcode(out, value, { format: "CODE128" });
    return out.encodings?.map((e) => e.data).join("") || null;
  } catch {
    return null;
  }
}

/** Bars centred on cx; each module is a whole number of printer dots so every bar prints the same width. */
function drawBars(doc: jsPDF, pattern: string, cx: number, y: number, maxW: number, h: number) {
  const quiet = 10; // modules of white each side
  const dots = Math.max(1, Math.min(4, Math.floor((maxW * DOTS_PER_MM) / (pattern.length + quiet * 2))));
  const m = dots / DOTS_PER_MM;
  const x0 = cx - (pattern.length * m) / 2;
  let i = 0;
  while (i < pattern.length) {
    if (pattern[i] !== "1") {
      i++;
      continue;
    }
    let j = i;
    while (j < pattern.length && pattern[j] === "1") j++;
    doc.rect(x0 + i * m, y, (j - i) * m, h, "F");
    i = j;
  }
}
