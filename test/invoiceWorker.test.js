import test from "node:test";
import assert from "node:assert/strict";
import { JobQueue } from "../src/jobQueue.js";
import { InvoiceWorker } from "../src/invoiceWorker.js";
import { MemoryStorage } from "../src/storage.js";
import { MemoryMailer } from "../src/mailer.js";

const invoice = { id: "inv_1", items: [{ desc: "Seat", amount: 49 }], total: 49 };

test("worker renders, saves and emails in order", async () => {
  const events = [];
  const storage = new MemoryStorage();
  const mailer = new MemoryMailer();
  const origSave = storage.save.bind(storage);
  storage.save = (key, buf) => {
    events.push("save");
    assert.ok(Buffer.isBuffer(buf));
    return origSave(key, buf);
  };
  const origSend = mailer.send.bind(mailer);
  mailer.send = (msg) => {
    events.push("send");
    assert.ok(storage.get("invoices/inv_1.pdf"));
    return origSend(msg);
  };
  const queue = new JobQueue();
  new InvoiceWorker({ storage, mailer }).register(queue);
  const id = queue.enqueue("invoice.pdf", { invoice, recipientEmail: "finance@acme.example" });
  await queue.drain();

  assert.deepEqual(events, ["save", "send"]);
  assert.equal(queue.getJob(id).status, "done");
  assert.equal(mailer.sent.length, 1);
  assert.equal(mailer.sent[0].to, "finance@acme.example");
  assert.equal(mailer.sent[0].subject, "Your invoice inv_1");
  assert.ok(mailer.sent[0].body.includes("https://files.acme.example/invoices/inv_1.pdf"));
});

test("bad invoice sends no email and the job fails", async () => {
  const storage = new MemoryStorage();
  const mailer = new MemoryMailer();
  const queue = new JobQueue();
  new InvoiceWorker({ storage, mailer }).register(queue);
  const id = queue.enqueue("invoice.pdf", { invoice: {}, recipientEmail: "a@b.example" });
  await queue.drain();

  const job = queue.getJob(id);
  assert.equal(job.status, "failed");
  assert.equal(job.attempts, 3);
  assert.equal(mailer.sent.length, 0);
  assert.equal(storage.files.size, 0);
});

test("mailer failure triggers a retry", async () => {
  const storage = new MemoryStorage();
  const mailer = new MemoryMailer();
  const origSend = mailer.send.bind(mailer);
  let calls = 0;
  mailer.send = (msg) => {
    calls += 1;
    if (calls === 1) throw new Error("smtp down");
    return origSend(msg);
  };
  const queue = new JobQueue();
  new InvoiceWorker({ storage, mailer }).register(queue);
  const id = queue.enqueue("invoice.pdf", { invoice, recipientEmail: "a@b.example" });
  await queue.drain();

  const job = queue.getJob(id);
  assert.equal(job.status, "done");
  assert.equal(job.attempts, 2);
  assert.equal(mailer.sent.length, 1);
  assert.ok(storage.get("invoices/inv_1.pdf"));
});
