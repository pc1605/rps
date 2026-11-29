# Glossary

| Term | Meaning |
|---|---|
| **Batch** | A production order: one car model × quantity. Code `B-YYYY-NNN` (per-year counter; 1000+ → `B-YYYY-1000`). At most 999 mats. |
| **Unit** | One physical mat. Code `B-YYYY-NNN-NNN`. Created with the batch (Hard Rule 18). |
| **Phase** | Where the batch is: `cutting → stitching → packing → completed`. Column `batches.current_phase` (enum `batch_phase`). |
| **Status** | State within the phase: `pending`, `in_progress`, `awaiting_assignment`, `completed`, `cancelled` (enum `batch_status`). |
| **Station** | A worker's role: `cutter`, `stitcher`, `packer` (enum `worker_station`). Maps 1:1 to a phase via `PhaseForStation`. |
| **Claim / Join** | A worker opening a `phase_logs` row on a batch+phase. Cutting = exclusive claim (one worker). Stitching/packing = join (many workers). Same endpoint: `POST /worker/batches/:id/start`. |
| **Assignment** | Admin-designated workers for a phase (`batch_assignments`). Stitching *requires* it (the gate). Optional per-head quota `target_qty`. |
| **Gate / Ready for stitching** | Status `awaiting_assignment`: cutting finished, batch parked with admin until stitchers are assigned. Invisible to all workers. |
| **Quota** | `batch_assignments.target_qty`: max mats a worker may scan in that phase. Must sum to batch quantity. Enforced at scan. |
| **Scan-per-mat** | Stitchers and packers record work by scanning each mat's QR on completion. Sets `stitched_by`/`packed_by`. |
| **Taffeta label** | Fabric unit label stitched into the mat. Printed at assignment. |
| **Packing sticker** | Paper unit label for the polybag. Printed when batch enters packing. |
| **Enrollment code** | One-time 6-digit code the admin makes for one worker (`POST /workers/:id/enrollment`): works once, for 10 minutes. Shown as QR `RPS-ENROLL:<code>` + digits on the admin screen only (D44). |
| **Enrollment** | Setting a phone up in front of the admin: enrollment code (scanned, or typed by the admin) + the worker's 4-digit PIN → 30-day token in SecureStore. One phone per worker. |
| **Rework** | (Slice B, not built) Packer rejects a mat → goes back to its stitcher with photo + reason. |
| **BOM / recipe** | Quantity per mat for each material type, keyed by product line × consumption group, optionally per variant; per-car overrides. See `02-domain/materials.md`. |
| **Material type / variant / lot** | Type = kind of input (Rexine R, Velcro…); variant = spec that changes consumption (roll width); lot = one received roll/box with colour and qty. |
| **Consumption group** | Explicit car grouping for recipes (Small/Medium/Large, admin-editable). |
| **Movement** | Ledger row on a lot: receive, consume, adjust, waste, return. `qty_remaining` = sum of movements. |
| **Hard Rules** | Numbered rules from the original spec doc. Notable: #16 audit in same tx, #18 units created at batch creation. |
