import { PDFDocument } from "pdf-lib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isHeld, sampleOrders, syncHeldPayments } from "../../lib/money/orders";
import { forecast } from "../../lib/money/forecast";
import { SAMPLE_TODAY } from "../../lib/money/sample";
import { businessSampleState } from "../../lib/money/samples";
import {
  DELIVERY_PROOF_SCHEMA,
  INVOICE_SCHEMA,
  PURCHASE_ORDER_SCHEMA,
  attachConfirmedPaperToOrders,
  findMatchingOrder,
  mapDeliveryProofExtract,
  mapInvoiceExtract,
  mapPurchaseOrderExtract,
  normalizeOrderRef,
  readDeliveryProof,
  sampleDeliveryProof,
  sampleInvoice,
  samplePurchaseOrder,
} from "./index";

vi.mock("server-only", () => ({}));

const sarvam = vi.fn<typeof fetch>();

async function makePdf(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage();
  return doc.save();
}

beforeEach(() => {
  vi.stubEnv("SARVAM_DEMO_LIVE", "1");
  vi.stubEnv("SARVAM_API_KEY", "test-key");
  vi.stubGlobal("fetch", sarvam);
  sarvam.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("business paper schemas", () => {
  it("use single JSON Schema types and omit PAN/Aadhaar/account fields", () => {
    for (const schema of [DELIVERY_PROOF_SCHEMA, INVOICE_SCHEMA, PURCHASE_ORDER_SCHEMA]) {
      const props = schema.properties as Record<string, { type?: unknown }>;
      for (const [key, def] of Object.entries(props)) {
        expect(typeof def.type).toBe("string");
        expect(key).not.toMatch(/pan|aadhaar|account|card|uan/i);
      }
    }
  });
});

describe("business paper mappers", () => {
  it("maps delivery proof and flags low-confidence fields", () => {
    const mapped = mapDeliveryProofExtract({
      result: {
        orderNumber: "PO-204",
        invoiceNumber: "INV-204",
        receivedOn: "06/01/2027",
        signed: true,
      },
      annotations: {
        orderNumber: { confidence: 0.96 },
        invoiceNumber: { confidence: 0.94 },
        receivedOn: { confidence: 0.6 },
        signed: { confidence: 0.91 },
      },
    });
    expect(mapped).toEqual({
      kind: "delivery_proof",
      orderNumber: "PO-204",
      invoiceNumber: "INV-204",
      receivedOn: "2027-01-06",
      signed: true,
      unsure: ["receivedOn"],
    });
  });

  it("maps invoice and purchase order cleanly with redaction and INR parsing", () => {
    const invoice = mapInvoiceExtract({
      result: {
        invoiceNumber: "INV-204",
        orderNumber: "Order #204",
        buyer: "Sample Stores PAN: ABCDE1234F",
        date: "26-Dec-2026",
        dueDate: "11/01/2027",
        total: "₹1,20,000.00",
      },
      annotations: {
        invoiceNumber: { confidence: 0.98 },
        orderNumber: { confidence: 0.95 },
        buyer: { confidence: 0.95 },
        date: { confidence: 0.99 },
        dueDate: { confidence: 0.98 },
        total: { confidence: 0.99 },
      },
    });
    expect(invoice.buyer).not.toContain("ABCDE1234F");
    expect(invoice.date).toBe("2026-12-26");
    expect(invoice.dueDate).toBe("2027-01-11");
    expect(invoice.total).toBe(1_20_000);
    expect(invoice.unsure).toEqual([]);

    const po = mapPurchaseOrderExtract({
      result: {
        orderNumber: "204",
        buyer: "Sample Stores",
        date: "2026-12-20",
        total: "Rs. 1,20,000/-",
        daysToPay: "22",
      },
      annotations: {
        orderNumber: { confidence: 0.97 },
        buyer: { confidence: 0.96 },
        date: { confidence: 0.98 },
        total: { confidence: 0.99 },
        daysToPay: { confidence: 0.92 },
      },
    });
    expect(po).toMatchObject({ orderNumber: "204", total: 1_20_000, daysToPay: 22, unsure: [] });
  });
});

describe("readDeliveryProof guardrails", () => {
  it("refuses >3-page PDFs without calling Sarvam", async () => {
    const pdf4 = await makePdf(4);
    await expect(readDeliveryProof(pdf4, "application/pdf")).rejects.toMatchObject({
      code: "too_many_pages",
    });
    expect(sarvam).not.toHaveBeenCalled();
  });

  it("reads a 1-page PDF without sending the real filename", async () => {
    sarvam.mockImplementation(async (url) => {
      if (String(url).endsWith("/results")) {
        return Response.json({
          usage: { pages_succeeded: 1 },
          result: { orderNumber: "204", invoiceNumber: "INV-204", receivedOn: "2027-01-06", signed: true },
          annotations: {
            orderNumber: { confidence: 0.98 },
            invoiceNumber: { confidence: 0.96 },
            receivedOn: { confidence: 0.97 },
            signed: { confidence: 0.95 },
          },
        });
      }
      return Response.json({ job_id: "job-pod-1", status: "completed" });
    });

    const reading = await readDeliveryProof(await makePdf(1), "application/pdf");
    expect(reading).toEqual({
      kind: "delivery_proof",
      orderNumber: "204",
      invoiceNumber: "INV-204",
      receivedOn: "2027-01-06",
      signed: true,
      unsure: [],
    });
    const body = sarvam.mock.calls[0][1]?.body as FormData;
    expect((body.get("file") as File).name).toBe("paper.pdf");
  });
});

describe("order matching and Order 204 release", () => {
  it("normalizes order/invoice refs and matches by order number or invoice paperId", () => {
    expect(normalizeOrderRef("PO-204")).toBe("204");
    expect(normalizeOrderRef("Order #204")).toBe("204");
    expect(normalizeOrderRef("  204 ")).toBe("204");

    const orders = sampleOrders();
    expect(findMatchingOrder(samplePurchaseOrder(), orders)?.id).toBe("204");
    expect(findMatchingOrder(sampleInvoice(), orders)?.id).toBe("204");

    const withInvId = [
      {
        ...orders[0],
        papers: orders[0].papers.map((p) =>
          p.kind === "invoice" ? { ...p, paperId: "INV-204" } : p,
        ),
      },
    ];
    expect(findMatchingOrder({ ...sampleDeliveryProof(), orderNumber: null }, withInvId)?.id).toBe("204");

    const withAppPaperId = [
      {
        ...orders[0],
        papers: orders[0].papers.map((p) =>
          p.kind === "invoice" ? { ...p, paperId: "paper-uuid-123" } : p,
        ),
      },
    ];
    const invoiceOnlyProof = { ...sampleDeliveryProof(), orderNumber: null, invoiceNumber: "INV-204" };
    expect(findMatchingOrder(invoiceOnlyProof, withAppPaperId)).toBeNull();
    expect(
      findMatchingOrder(invoiceOnlyProof, withAppPaperId, { "paper-uuid-123": "INV-204" })?.id,
    ).toBe("204");

    const attached = attachConfirmedPaperToOrders(
      invoiceOnlyProof,
      "pod-204",
      withAppPaperId,
      { "paper-uuid-123": "INV-204" },
    );
    expect(attached.matchedOrderId).toBe("204");
    expect(attached.releasedOrder).toBe(true);
    expect(isHeld(attached.orders[0])).toBe(false);

    // Ambiguous match across two orders returns null
    const duplicate = [
      withAppPaperId[0],
      {
        ...withAppPaperId[0],
        id: "205",
        paymentId: "order-205",
        papers: withAppPaperId[0].papers.map((p) =>
          p.kind === "invoice" ? { ...p, paperId: "paper-uuid-456" } : p,
        ),
      },
    ];
    expect(
      findMatchingOrder(invoiceOnlyProof, duplicate, {
        "paper-uuid-123": "INV-204",
        "paper-uuid-456": "INV-204",
      }),
    ).toBeNull();
  });

  it("keeps the order on hold when the proof names another invoice", () => {
    const orders = sampleOrders();
    const wrong = { ...sampleDeliveryProof(), invoiceNumber: "INV-999" };
    expect(findMatchingOrder(wrong, orders)).toBeNull();
    const attached = attachConfirmedPaperToOrders(wrong, "pod-999", orders);
    expect([attached.matchedOrderId, attached.releasedOrder, isHeld(attached.orders[0])]).toEqual([null, false, true]);
    // The invoice someone confirmed in Papers counts before the sample's.
    const theirs = attachConfirmedPaperToOrders({ ...sampleInvoice(), invoiceNumber: "INV-77" }, "inv-77", orders).orders;
    expect(findMatchingOrder(sampleDeliveryProof(), theirs, { "inv-77": "INV-77" })).toBeNull();
    expect(findMatchingOrder({ ...sampleDeliveryProof(), invoiceNumber: "INV-77" }, theirs, { "inv-77": "INV-77" })?.id).toBe("204");
    // A proof without an invoice number contradicts nothing.
    expect(findMatchingOrder({ ...sampleDeliveryProof(), invoiceNumber: null }, orders)?.id).toBe("204");
  });

  it("releases Order 204 only when signed === true (false or null stays held)", () => {
    const orders = sampleOrders();
    expect(isHeld(orders[0])).toBe(true);

    const unsigned = attachConfirmedPaperToOrders(
      { ...sampleDeliveryProof(), signed: false },
      "pod-unsigned",
      orders,
    );
    expect(unsigned.releasedOrder).toBe(false);
    expect(isHeld(unsigned.orders[0])).toBe(true);

    const unreadable = attachConfirmedPaperToOrders(
      { ...sampleDeliveryProof(), signed: null },
      "pod-unreadable",
      orders,
    );
    expect(unreadable.releasedOrder).toBe(false);
    expect(isHeld(unreadable.orders[0])).toBe(true);

    const released = attachConfirmedPaperToOrders(sampleDeliveryProof(), "pod-204", orders);
    expect(released.matchedOrderId).toBe("204");
    expect(released.releasedOrder).toBe(true);
    expect(isHeld(released.orders[0])).toBe(false);
    expect(released.orders[0].papers.find((p) => p.kind === "delivery_proof")?.paperId).toBe("pod-204");

    const shop = syncHeldPayments(businessSampleState(SAMPLE_TODAY), released.orders);
    expect(forecast(shop, { through: "2027-01-11" }).at(-1)?.balance).toBe(1_30_000);
  });
});
