import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "../src/storage.js";
import { MemoryMailer } from "../src/mailer.js";
import { InvoiceApi } from "../src/invoiceApi.js";
import { InvoiceWorker } from "../src/invoiceWorker.js";
import { JobQueue } from "../src/jobQueue.js";

const invoice = { id: "inv_1", items: [{ desc: "Seat", amount: 49 }], total: 49 };
const recipientEmail = "finance@acme.example";

function setup({ flags, queue = new JobQueue(), mailer = new MemoryMailer() } = {}) {
  const storage = new MemoryStorage();
  const api = new InvoiceApi({ storage, mailer, flags, queue });
  new InvoiceWorker({ queue, storage, mailer }).start();
  return { storage, mailer, queue, api };
}

test("synchronous invoice rendering stores PDF and returns URL", () => {
  const storage = new MemoryStorage();
  const mailer = new MemoryMailer();
  const api = new InvoiceApi({ storage, mailer, flags: { syncPdfRendering: true } });
  const res = api.requestInvoicePdf({ invoice, recipientEmail });
  assert.equal(res.status, 200);
  assert.equal(res.url, "https://files.acme.example/invoices/inv_1.pdf");
  assert.ok(storage.get("invoices/inv_1.pdf"));
});

test("synchronous mode returns pdfBytes and sends no email", () => {
  const storage = new MemoryStorage();
  const mailer = new MemoryMailer();
  const api = new InvoiceApi({ storage, mailer, flags: { syncPdfRendering: true } });
  const res = api.requestInvoicePdf({ invoice, recipientEmail });
  assert.equal(res.pdfBytes, storage.get("invoices/inv_1.pdf").length);
  assert.equal(mailer.sent.length, 0);
});

test("default mode enqueues a job and returns 202 with a jobId", async () => {
  const { api, queue } = setup();
  const res = api.requestInvoicePdf({ invoice, recipientEmail });
  assert.equal(res.status, 202);
  assert.ok(res.jobId);
  assert.equal(queue.getJob(res.jobId).payload.invoice.id, "inv_1");
  await queue.drain();
});

test("nothing is stored before drain; after drain PDF is stored and one email is sent", async () => {
  const { api, queue, storage, mailer } = setup();
  const res = api.requestInvoicePdf({ invoice, recipientEmail });
  assert.equal(storage.get("invoices/inv_1.pdf"), null);
  assert.equal(mailer.sent.length, 0);
  await queue.drain();
  assert.ok(storage.get("invoices/inv_1.pdf"));
  assert.equal(queue.getJob(res.jobId).status, "done");
  assert.equal(mailer.sent.length, 1);
  assert.equal(mailer.sent[0].to, recipientEmail);
  assert.equal(mailer.sent[0].subject, "Your invoice inv_1");
  assert.ok(mailer.sent[0].body.includes("https://files.acme.example/invoices/inv_1.pdf"));
});

test("empty flags, syncPdfRendering false and non-true values use async mode", async () => {
  for (const flags of [{}, { syncPdfRendering: false }, { syncPdfRendering: "true" }, { syncPdfRendering: 1 }]) {
    const { api, queue } = setup({ flags });
    const res = api.requestInvoicePdf({ invoice, recipientEmail });
    assert.equal(res.status, 202);
    await queue.drain();
  }
});

test("invalid invoice fails the job and sends no email", async () => {
  const { api, queue, mailer, storage } = setup();
  const res = api.requestInvoicePdf({ invoice: { items: [] }, recipientEmail });
  assert.equal(res.status, 202);
  await queue.drain();
  const job = queue.getJob(res.jobId);
  assert.equal(job.status, "failed");
  assert.equal(job.attempts, 3);
  assert.equal(mailer.sent.length, 0);
  assert.equal(storage.files.size, 0);
});

test("mailer failure retries the job and then succeeds", async () => {
  const mailer = new MemoryMailer();
  const realSend = mailer.send.bind(mailer);
  let calls = 0;
  mailer.send = (msg) => {
    calls += 1;
    if (calls === 1) throw new Error("smtp down");
    return realSend(msg);
  };
  const { api, queue, storage } = setup({ mailer });
  const res = api.requestInvoicePdf({ invoice, recipientEmail });
  await queue.drain();
  const job = queue.getJob(res.jobId);
  assert.equal(job.status, "done");
  assert.equal(job.attempts, 2);
  assert.ok(storage.get("invoices/inv_1.pdf"));
  assert.equal(mailer.sent.length, 1);
});

test("persistent mailer failure marks the job failed", async () => {
  const mailer = new MemoryMailer();
  mailer.send = () => {
    throw new Error("smtp down");
  };
  const { api, queue } = setup({ mailer });
  const res = api.requestInvoicePdf({ invoice, recipientEmail });
  await queue.drain();
  const job = queue.getJob(res.jobId);
  assert.equal(job.status, "failed");
  assert.equal(job.error.message, "smtp down");
});
