# Labels & Printing

## Generator
`apps/admin-web/features/batches/label-pdf.ts` → `generateLabelPdf(batch: BatchDetail, media: "taffeta" | "sticker" = "taffeta")`.
jsPDF + `qrcode` + `jsbarcode`. **One label per page, 100 mm wide × 50 mm tall** — the TSC TE244 roll (203 dpi).
Layout (copied from the owner's existing product tags): left = unit QR (34 mm, payload = bare `unit_code`, e.g.
`B-2026-005-003`) with the unit code under it; right = "RIDDHI Car Floor Laminates" (bold, underlined), product line
(`line_name`), the item's Code128 `barcode` with its digits (on taffeta and stickers alike; left out only when the item has no barcode), then brand + model in the largest bold
size that fits (≤ 2 lines). QR and bars are drawn as pure-black vector shapes (no grey, no cut guide); bar width is a
whole number of printer dots so every bar prints evenly.
Saves `<batch_code>-labels.pdf` / `<batch_code>-stickers.pdf`.

The QR payload is the bare unit code; the mobile scanner validates `UNIT_CODE_RE` = `^B-\d{4}-\d{3,}-\d{3}$`. Change one → change the
other. Batch numbers grow past 999 (`B-2026-1000`, migration 023); a batch holds at most 999 mats (`MAX_BATCH_QTY`), so the
mat number is always 3 digits.

## When things print
| Label | Trigger | UI |
|---|---|---|
| Taffeta (unit, fabric, stitched into mat) | Admin clicks **Assign & print labels** (batch entering stitching) | `assign-stitchers-card.tsx` → `save(true)` |
| Taffeta reprint | Any time | Batch detail → "Labels PDF" |
| Packing sticker (unit, paper, on polybag) | Batch enters packing → Batches → Packing view → **Print stickers** (→ "Reprint" once `stickers_printed_at` set via `POST /batches/:id/stickers-printed`) | `batch-list.tsx` `stickerColumn` |
| Enrollment QR | Create-worker success screen; Workers list → QR icon | `qrcode.react`, payload `RPS-ENROLL:<one-time 6-digit code>` |

Owner-friendly rule: **each stage's labels print when work arrives at that stage.**

## Sticker + rework (settled)
Stickers are unique per mat (owner: "full details, same as inner"). The strip prints at packing entry and **stays at the
packing table** — a station artifact, not a mat artifact. A reworked mat leaves its sticker on the strip; when it returns
and passes, the packer peels it. Fallbacks: per-unit **reprint** (with Slice B); a kiosk print station (PC + Chrome
`--kiosk-printing` + a Packing Station page auto-printing per pack event) if a printer is ever placed *at* packing.

## Printer: TSC TE244, 100 × 50 mm labels
- Driver: stock size 100 × 50 mm, media "labels with gaps"; run the printer's calibration once after loading a roll.
- Print the PDF at **Actual size / 100 %**, never "Fit to page".
- Taffeta and paper stickers are different media; the TE244 is thermal transfer, so taffeta needs a resin ribbon — confirm with vendor.
