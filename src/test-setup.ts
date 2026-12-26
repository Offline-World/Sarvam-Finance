import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, vi } from "vitest";

// Tests never touch the real spending record, and don't start failing when the known prices run out.
const ledger = path.join(tmpdir(), `sarvam-test-spend-${process.pid}-${process.env.VITEST_POOL_ID}.json`);
process.env.SARVAM_LEDGER = ledger;
process.env.SARVAM_SPENT_RUPEES = "0";
delete process.env.VERCEL;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T06:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  rmSync(ledger, { force: true });
});
