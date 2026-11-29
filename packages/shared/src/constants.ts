import type {
  BatchStatus,
  CancelReason,
  GiveBackReason,
  MaterialUnit,
  MovementKind,
  Phase,
  PlanSource,
  ReportStage,
  ReworkReason,
  ShortReason,
  SizeClass,
  Station,
} from "./domain";

/** Unit QR payload, e.g. B-2026-005-003. Labels, scanner and backend must agree. The batch number has at least 3
 * digits and grows past 999 (B-2026-1000-001); the mat number is always 3 (a batch holds at most MAX_BATCH_QTY). */
export const UNIT_CODE_RE = /^B-\d{4}-\d{3,}-\d{3}$/;
/** Most mats in one batch — mat codes end in 3 digits. Backend: batch.MaxQuantity. */
export const MAX_BATCH_QTY = 999;
/** Batch code prefix of a unit code: "B-2026-005-003" → "B-2026-005". */
export const batchCodeOf = (unitCode: string) => unitCode.split("-").slice(0, 3).join("-");

/** Factory calendar timezone. Must match backend FACTORY_TZ. All "days" (reports, today) are factory days. */
export const FACTORY_TZ = "Asia/Kolkata";

/** YYYY-MM-DD of `d` in the factory timezone (never UTC — `toISOString()` is wrong before 05:30 IST). */
export function factoryDay(d: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: FACTORY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Enrollment QR payload prefix: RPS-ENROLL:<one-time 6-digit code>. */
export const ENROLL_PREFIX = "RPS-ENROLL:";
/** How long a fresh enrollment code works (backend worker.EnrollCodeTTL). */
export const ENROLL_CODE_TTL_MS = 10 * 60 * 1000;

export const PHASE_FOR_STATION: Record<Station, Phase> = {
  cutter: "cutting",
  stitcher: "stitching",
  packer: "packing",
};

export const SIZE_LABEL: Record<SizeClass, string> = { small: "S", medium: "M", large: "L" };
export const STATION_LABEL: Record<Station, string> = {
  cutter: "Cutter",
  stitcher: "Stitcher",
  packer: "Packer",
};
export const PHASE_LABEL: Record<Phase, string> = {
  cutting: "Cutting",
  stitching: "Stitching",
  packing: "Packing",
  completed: "Completed",
};
export const STATUS_LABEL: Partial<Record<BatchStatus, string>> = {
  awaiting_assignment: "Ready for stitching",
  cancelled: "Cancelled",
};
/** A batch in cutting that is awaiting_assignment waits for the admin to assign a cutter (D48). */
export const NEEDS_CUTTER_LABEL = "Needs a cutter";

export const REWORK_REASON_LABEL: Record<ReworkReason, string> = {
  stitching_fault: "Stitching fault",
  stain: "Stain / dirt",
  cutting_fault: "Cutting fault",
  material_defect: "Material defect",
  other: "Other",
};

export const REPORT_STAGE_LABEL: Record<ReportStage, string> = {
  cutting: "Cutting",
  awaiting_assignment: "Ready for stitching",
  stitching: "Stitching",
  packing: "Packing",
};

/** Order = picker order. Mirrors ShortReasonLabel in the backend (batch/service.go). */
export const SHORT_REASON_LABEL: Record<ShortReason, string> = {
  roll_ran_out: "Roll ran out",
  material_defect: "Material defect",
  machine_issue: "Machine issue",
  cutter_error: "Cutter error",
  order_changed: "Order changed",
  other: "Other",
};

/** Order = picker order on the phone. Mirrors GiveBackReasonLabel in the backend (batch/release.go). */
export const GIVE_BACK_REASON_LABEL: Record<GiveBackReason, string> = {
  machine_issue: "Machine problem",
  material_issue: "Material problem",
  too_much_work: "Too much work",
  shift_over: "Shift over",
  other: "Other",
};

/** Order = picker order. Mirrors CancelReasonLabel in the backend (batch/cancel.go). */
export const CANCEL_REASON_LABEL: Record<CancelReason, string> = {
  order_cancelled: "Order cancelled",
  order_changed: "Order changed",
  created_by_mistake: "Created by mistake",
  material_problem: "Material problem",
  other: "Other",
};

export const MATERIAL_UNIT_LABEL: Record<MaterialUnit, string> = {
  m: "m",
  sqm: "m²",
  pcs: "pcs",
  spool: "spool",
  kg: "kg",
};

export const MOVEMENT_KIND_LABEL: Record<MovementKind, string> = {
  receive: "Received",
  consume: "Used",
  adjust: "Adjusted",
  waste: "Waste",
  return: "Returned",
};

/** Plain-language source of a planned quantity, most specific first. */
export const PLAN_SOURCE_LABEL: Record<PlanSource, string> = {
  car_variant: "Car override for this width",
  car_any: "Car override",
  recipe_variant: "Recipe for this width",
  recipe_any: "Recipe",
  none: "No recipe",
};

/** API error codes (the `code` field of error responses). */
export type ApiErrorCode =
  | "not_found"
  | "unit_not_found"
  | "wrong_phase"
  | "already_started"
  | "not_started"
  | "not_assigned"
  | "quota_reached"
  | "duplicate_barcode"
  | "duplicate_code"
  | "in_rework"
  | "already_in_rework"
  | "rework_pending_decision"
  | "not_your_rework"
  | "rework_not_open"
  | "written_off"
  | "spare"
  | "not_editable"
  | "not_cancellable"
  | "no_claim"
  | "cannot_undo"
  | "unauthorized"
  | "signed_in_elsewhere"
  | "too_many_attempts"
  | "internal";
