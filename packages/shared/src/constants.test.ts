/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { batchCodeOf, UNIT_CODE_RE } from "./constants.ts";

test("mat codes: batch numbers past 999 scan, mat numbers stay 3 digits", () => {
  for (const ok of ["B-2026-005-003", "B-2026-999-999", "B-2026-1000-001", "B-2027-12345-010"]) {
    assert.ok(UNIT_CODE_RE.test(ok), ok);
  }
  for (const bad of [
    "B-2026-05-003",
    "B-2026-005-03",
    "B-2026-005-1000",
    "B-26-005-003",
    "B-2026-005",
    "x B-2026-005-003",
  ]) {
    assert.ok(!UNIT_CODE_RE.test(bad), bad);
  }
});

test("batchCodeOf keeps a 4-digit batch number", () => {
  assert.equal(batchCodeOf("B-2026-1000-001"), "B-2026-1000");
  assert.equal(batchCodeOf("B-2026-005-003"), "B-2026-005");
});
