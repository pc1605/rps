# Admin Screens — behaviour reference

## Dashboard
Stat cards: In cutting · **Ready for stitching** (amber; the admin's to-do) · In stitching · In packing · Completed today · total active.
Attention cards include **N batches stuck** (R1, from `/reports/stuck`) → Reports overview.

## Batches (list) — `/batches[?phase=…]`
(U3: a **Cancelled** tab under the sidebar views; cancelled batches are only there.)
Sidebar sub-nav: **Needs a cutter** (D48) · Cutting · Ready to stitch · Stitching · Packing · Completed, each with a live
count pill (from `/batches/stats`). The dashboard pipeline has the same stages; the two assigning ones (Needs a cutter,
Ready to stitch) turn amber when something waits.
No `phase` param → all batches. Table columns: Code (link) · Model/size · Qty · Phase badge (amber **ready** for parked) ·
Packed n/m · Created. **Packing view only**: extra column **Print stickers** → downloads sticker PDF and POSTs
`stickers-printed` → label flips to **Reprint**.
**U2 — URL is the state** (`features/batches/use-list-params.ts`): `phase`, `q` (debounced), `car`, `line`, `from`, `to`,
`rework=1`, `short=1`, `sort`, `order`, `page` → server-side `GET /batches` (50 per page, "x–y of N", Prev/Next).
Sortable headers (Code, Model, Qty, Phase, Created). Whole row opens the batch (ctrl/⌘/middle-click → new tab).
**Ready to stitch view (U3)** — `?phase=ready` is the assigning screen: Car (large) + code · Mats · Waiting (`ready_since`)
· **Assign** (opens the assign panel in place; the row drops out when assigned). Short-cut batches show **Resolve short
cut** (→ batch page) instead. Opens longest-waiting first (`sort=waiting`).
**Needs a cutter view (D48)** — `?phase=to_cut`, the same layout: Car + code · Mats (still to cut) · Waiting (since it
came to cutting) · **Assign** → `CutterAssignSheet`. Longest waiting first.

## Cutter panel — `CutterAssignSheet` (D48, Needs a cutter list and batch page)
Right-side sheet: `Assign a cutter · <code>` · car · N to cut · waiting. Active cutters from `GET /cutters/load`, least
open mats first; one radio row each: ● Cutting now / Not seen today / Not on a batch · `N batches · M mats open · K cut
today`; the current one says "assigned now". Footer: **Remove cutter** (when one is assigned → back to Needs a cutter)
and **Assign to <name>**. A batch being cut shows "<name> is cutting it now — release the claim" instead (no changes
while cutting). Batch page: **Cutter** card while the batch is in cutting — "Nobody is assigned yet" + **Assign a
cutter**, or "<name> has it in their queue" + **Change cutter**, or "<name> is cutting it now". Under it, when a claim
ended without a cut: "↶ <cutter> gave it back · 22 Nov, 15:40 — Machine problem: <note>" (or "<cutter>'s claim was
released by the admin · <time>"), from `given_back`. The short-cut box shows only in Ready to stitch, never in cutting.

## Assign panel — `AssignSheet` (U3, shared by Ready list and batch page)
Right-side sheet: `Assign <code>` · car · mats · waiting. Stitchers from `GET /stitchers/load` in load order, each with
● On floor / Not seen today · `N open · M today`. **Fixed share each** (default) / **Shared pile** toggle.
- Tick one → whole batch (number locked). Tick several → even split, remainder to the least busy (`assign-split.ts` `fill`).
- Editing a number rebalances the others not edited by hand (`rebalance`); total always = quantity; floor = max(done, 1).
- Split bar + `Mahesh 6 · Surya 6   12 / 12 ✓`; "Split evenly again".
- Footer: **Print labels after** (first assignment only; remembered in localStorage `rps.assign.printLabels`) and one
  button: **Assign N mats** · **Save changes** · **Unassign — back to Ready**.
- Mid-stitching rows show `done /` + target and a ⇄ menu **Move N remaining from X to…** (`POST /stitching/hand-over`;
  disabled while the draft has unsaved edits). Unticking someone with stitched mats is refused (toast).

## Batch detail — `/batches/[id]`
- Header: code, model · qty · size, notes; **Labels PDF** (taffeta reprint); badge shows `ready for stitching` when parked
  (`Needs a cutter` in cutting, D48).
  **U3**: **Edit** (`EditBatchDialog`, only while in cutting and not started (D48: with or without a cutter): item — fixed once some are cut —, quantity,
  roll, notes) and **Cancel batch** (`CancelBatchDialog`, until the first pack: AlertDialog loads
  `/cancel-preview` and shows the outcome, e.g. "4 mats → spare stock (2 stitched) · 2 never cut → removed", reason +
  note). A cancelled batch shows a "spare" stat.
- **U3 Release**: the open cutting entry on the timeline has **Release** (AlertDialog) while the batch is cutting/in_progress.
  D48: the batch goes back to Needs a cutter and the cutter is cleared.
- **U3 Undo last scan**: on stitched / packed unit cards (quiet ghost button) and on the unit page header; AlertDialog
  with a required reason; the API refuses what can't be undone. Unit cards of reused spares say "↩ spare from B-…".
- **Short-cut panel** (`ShortCutPanel`): renders when `cut_qty < quantity` and `current_phase === "stitching"`. Displays amber warning banner with short piece count, and three resolution actions (`Split`, `Reduce`, `Recut`) triggering `POST /batches/:id/resolve-short`.
- **Stitching assignment card** (`StitchingAssignmentCard`, U3; only while `current_phase === "stitching"` and no
  unresolved short cut): who has what (`done / target` + bar, or shared pile) and one button — **Assign stitchers**
  while parked, **Change or move work** once assigned — both open the assign panel.
- **Production timeline**: one card per phase_log (icon/color per phase, worker, times, duration, pcs, notes; dashed/pulsing when open).
- **Units grid**: `unit_code` · badge `pending | stitched (pink) | packed (lime) | defective | dispatched` · `🧵 stitched_by_name` · `📦 packed_by_name`.

## Cars (Catalog) — `/cars`
Catalog management of flat car items.
- Table: Brand · Car model · Size (`S` / `M` / `L`) · Product line (`Rexine (R)`, `PVC 1.8 mm`) · Barcode (mono 12-digit sequence or custom) · Status (`Active` / `Inactive`) · Edit button.
- **Add / Edit Item dialog** (`ItemDialog`): Brand select or inline new brand creation, car model name, size class, pieces per set (default 4), product line select, barcode input with "Generate on save" wand helper. Programmatic `<Label htmlFor="…">` and `<form onSubmit>` handling.

## Workers
Table: name · station badge · active · last login · **QR icon** → "Set up phone" dialog (`EnrollmentQrDialog` →
`EnrollmentCode`): every opening calls `POST /workers/:id/enrollment` and shows the one-time code as QR + 6 digits, the
time left (10 min), and "New code". Nothing to copy — the code works once. Create dialog → second step is the same block.
The block reads `GET /workers/:id/enrollment` (live note + every 5 s while waiting — wrong PINs send no note) and
replaces the QR with what became of it: **signed in** (used up — a signed-out phone needs a new code), **blocked** (5
wrong PINs), **replaced** (a newer code from another screen) or **expired**; while waiting it shows wrong PINs left.
Code requests run one at a time, so the code shown is always the one the server holds.
**Salaries paid (owner only, D49)** in the header: "Mark <last ended month> salaries paid" → confirm → every worker's app
stops showing that month and earlier; "Paid through November 2026 · Undo" (one month back). Admin screens keep everything.

## Stock — `/stock`
Finished goods (packed mats by item), with a pointer to Materials. The old Raw-material/Rolls tab was removed in C2.
**U3**: a "N spare mats from cancelled batches → View" line when there are any.

## Spare mats — `/stock/spares` (U3)
DataTable per car item: stitched · cut-not-stitched · source batches (×count) · since · **Write off** (AlertDialog
with stitched / unstitched counts, default all, oldest first, note). **New batch** dialog: after picking the item, an
amber "N spare mats (k stitched) — use them" switch; it uses stitched first, never more than the quantity, says what
the cutter still cuts (or "no cutting needed" / "straight to packing"), and the materials preview counts only the mats
still to cut.

## Reports (R1) — `/reports`, `/reports/workers`, `/reports/quality`
Tabs are routes; the date range is URL state (`?from&to`, default last 30 days) and travels between tabs. Every table
has a CSV button (built in the browser). **Thresholds** dialog edits the stuck hours per stage.
- **Overview:** packed / stitched / cut with change vs the previous period, first-pass yield, stuck now · throughput
  per day as three small-multiple bar charts (one series each, phase colours, hover = day value, screen-reader table) ·
  work in progress right now per stage with ageing buckets (<4 h, 4–24 h, 1–3 d, >3 d) → `/batches?view=…` · stuck
  batches list · FPY by week · item mix (packed per car).
- **Workers:** per station table — pieces/mats, days, active time, per hour (≥ 15 min), stitchers: rework rate and
  quota delivered.
- **Quality:** rework rounds, average fix time, short cuts / cuts, write-offs, re-cuts · rework and losses by reason
  (ranked bars) · rework by stitcher · short cuts by action × reason · write-offs & re-cuts by item.
(No ₹ / earnings — the owner pays from these counts himself, D40.)

## Entity pages & links (U1)
Every worker / batch / unit / car / lot name is a link (`components/rps/entity-link.tsx`: `WorkerLink`, `BatchLink`,
`UnitLink`, `CarLink`, `LotLink` — neutral style, never amber). Pages use `PageHeader crumbs` (breadcrumbs); batch
detail crumbs go back to the batch's own phase view.
- **Worker — `/workers/[id]`**: Now (open claims with my_done/target, assigned-not-joined, open rework) · Output
  (range picker; today / 7 days / range / per active hour; stitchers rework caused (rate, reasons) + fixed (median
  turnaround); packers sent-to-rework; per-day bars in the station colour) · Work history (load more). Actions:
  Set up phone, **Hand over open work** (U3, stitchers with open work: one person takes all by default, per-batch
  override, one `POST /stitching/hand-over`), Reset PIN (shown once), Edit (name, phone, station), Deactivate/Reactivate (AlertDialog; refused
  while the worker has open work).
- **Unit — `/units/[code]`**: journey — batch created → cut (who, pieces, roll) → stitched → rework rounds (reasons,
  note, photos/lightbox, decision, re-cut batch link, fixed by) → packed.
- **Car item — `/cars/[id]`**: size, line, pieces, consumption group, barcode; range stats (stitched, packed, rework
  rate, first-pass yield, in production, in stock); active + recently completed batches.
- **Lot — `/materials/lots/[id]`** (old `/stock/lots/[id]` redirects): type, width, colour, supplier, cost; remaining/received, used, wasted, adjusted,
  returned; batches that used it; ledger (load more).
- `components/ui/card.tsx` is a plain surface (no default flex-col) — callers own padding and layout.

## Lists & search (U2)
- **Whole-row links** on every table: `DataTable rowHref` (+ `rowLabel`). Clicks on inner links, buttons, inputs,
  switches, checkboxes and portal content (dialogs opened from a row) never trigger the row. Workers → worker,
  cars → car, reports → worker, stock rolls → lot, rework "With stitchers" → mat, worker history / car / lot batch
  tables → batch. The lot ledger isn't clickable (most movements have no batch).
- **Header search** (`components/layout/global-search.tsx`): batches, mats, cars (incl. barcode), workers, lots; arrow
  keys + Enter; exact match first. A USB scanner's "code + Enter" (before results arrive) fetches and opens the exact
  match. No ⌘K / shortcuts yet (deferred in NEXT-STEPS).
- The dashboard no longer loads the full batch list: recent = `?limit=6`, short cuts = `?view=ready&short=true`,
  pipeline names = `stats.working`.

## Materials (C2) — `/materials`
Tabs are routes: **Stock** `/materials` · **Ledger** `/materials/ledger` · **Types** `/materials/types` · **Recipes**
`/materials/recipes`.
- **Stock:** per-type totals (low flagged; click filters), lots table (remaining bar, cost, last movement), filters in the
  URL (`type`, `low=1`, `all=1` incl. finished lots), **Receive lot** dialog (variant required iff the type has
  variants; qty ≤ 3 dp, cost ≤ 2 dp). Row → lot page.
- **Lot page:** Adjust (new remaining + reason) · Waste · Return · Edit (colour, supplier, cost, note, in use; material /
  width locked once the lot has consumption, waste or returns). Totals, batches, ledger.
- **Ledger:** every movement newest first, material + date filters, shortfalls marked, lots/batches/workers linked.
- **Types:** card per material (unit, stock, low level, active) + edit dialog (Delete only when unused — else it says
  why and points to Active; turning Active off warns about recipe lines / overrides that will be skipped); variants as chips with add/edit (name +
  width in inches → `specs.width_in`, other spec keys kept).
- **Recipes:** owner only — supervisors don't see the tab or the car page's Materials section, and the page shows
  "Only the owner can see recipes" (28 Nov 2026). Product line select (`?line=`), grid material(+width) × consumption group, per-group edit dialog
  (`LinesEditor`: material, any width / specific width, qty > 0) → full replace; PLACEHOLDER warning; consumption groups
  table + new/edit dialog (Delete only with no cars, recipe lines or size default).
- **Car:** item dialog has the consumption group; the car page has **Materials** (engine dry run for N mats: source,
  width, qty/mat, lots it would draw, available, shortfall) + **Edit overrides** (qty ≥ 0, 0 = not used) + Edit. Materials is **owner only** and confidential: supervisors don't see
  the section; for the owner it starts closed on every visit (heading + **Show**) and loads nothing until opened (29 Nov 2026).
- **Batch:** no materials section (removed at the owner's request, 28 Nov 2026; consumption is still recorded and
  shows on the lot pages and dashboard). **New batch:** the
  roll picker lists active lots of the car's sheet material (type code = product line code); no materials preview
  (removed at the owner's request, 28 Nov 2026 — the car page's Materials dry run still shows it).
- **Dashboard:** low-stock types and 30-day shortfalls (from `/batches/stats`) replace the old per-roll low cards.
