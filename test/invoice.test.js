import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "../src/storage.js";
import { MemoryMailer } from "../src/mailer.js";
import { InvoiceApi } from "../src/invoiceApi.js";
import { JobQueue } from "../src/jobQueue.js";
import { InvoiceWorker } from "../src/invoiceWorker.js";

const invoice = { id: "inv_1", items: [{ desc: "Seat", amount: 49 }], total: 49 };
const recipientEmail = "finance@acme.example";

function setup(flags) {
  const storage = new MemoryStorage();
  const mailer = new MemoryMailer();
  const queue = new JobQueue();
  new InvoiceWorker({ storage, mailer }).register(queue);
  const api = new InvoiceApi({ storage, mailer, queue, flags });
  return { storage, mailer, queue, api };
}

test("synchronous invoice rendering stores PDF and returns URL", () => {
  const storage = new MemoryStorage();
  const mailer = new MemoryMailer();
  const api = new InvoiceApi({
    storage,
    mailer,
    flags: { syncPdfRendering: true },
  });
  const res = api.requestInvoicePdf({ invoice, recipientEmail });
  assert.equal(res.status, 200);
  assert.equal(res.url, "https://files.acme.example/invoices/inv_1.pdf");
  assert.ok(res.pdfBytes > 0);
  assert.ok(storage.get("invoices/inv_1.pdf"));
  assert.equal(mailer.sent.length, 0);
});

test("async by default returns 202 and defers work until drained", async () => {
  const { storage, mailer, queue, api } = setup(undefined);
  const res = api.requestInvoicePdf({ invoice, recipientEmail });
  assert.equal(res.status, 202);
  assert.ok(res.jobId);
  assert.ok(!storage.get("invoices/inv_1.pdf"));
  assert.equal(mailer.sent.length, 0);

  await queue.drain();
  assert.ok(storage.get("invoices/inv_1.pdf"));
  assert.equal(mailer.sent.length, 1);
  assert.equal(mailer.sent[0].to, recipientEmail);
  assert.ok(
    mailer.sent[0].body.includes("https://files.acme.example/invoices/inv_1.pdf")
  );
  assert.equal(queue.getJob(res.jobId).status, "done");
});

for (const [name, flags] of [
  ["empty flags", {}],
  ["syncPdfRendering false", { syncPdfRendering: false }],
  ['syncPdfRendering "true" string', { syncPdfRendering: "true" }],
]) {
  test(`async mode is used with ${name}`, async () => {
    const { mailer, queue, api } = setup(flags);
    const res = api.requestInvoicePdf({ invoice, recipientEmail });
    assert.equal(res.status, 202);
    await queue.drain();
    assert.equal(mailer.sent.length, 1);
  });
}

test("async mode without a queue throws at construction", () => {
  assert.throws(
    () =>
      new InvoiceApi({
        storage: new MemoryStorage(),
        mailer: new MemoryMailer(),
      }),
    /queue/
  );
});
