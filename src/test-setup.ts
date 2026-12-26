import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, vi } from "vitest";

// Tests never touch the real spending record, and don't start failing when the known prices run out.
const ledger = path.join(tmpdir(), `sarvam-test-spend-${process.pid}-${process.env.VITEST_POOL_ID}.json`);
process.env.SARVAM_LEDGER = ledger;
delete process.env.VERCEL;

// Tests run outside a request, so work left for after the answer is done straight away.
vi.mock("next/server", async (load) => ({ ...(await load<typeof import("next/server")>()), after: (work: () => unknown) => void work() }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T06:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  rmSync(ledger, { force: true });
});
