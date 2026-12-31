import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "../src/storage.js";
import { MemoryMailer } from "../src/mailer.js";
import { InvoiceApi } from "../src/invoiceApi.js";

test("synchronous invoice rendering stores PDF and returns URL", () => {
  const storage = new MemoryStorage();
  const mailer = new MemoryMailer();
  const api = new InvoiceApi({ storage, mailer });
  const res = api.requestInvoicePdf({
    invoice: { id: "inv_1", items: [{ desc: "Seat", amount: 49 }], total: 49 },
    recipientEmail: "finance@acme.example",
  });
  assert.equal(res.status, 200);
  assert.equal(res.url, "https://files.acme.example/invoices/inv_1.pdf");
  assert.ok(storage.get("invoices/inv_1.pdf"));
});
