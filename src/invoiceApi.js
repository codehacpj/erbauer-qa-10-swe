import { renderInvoicePdf } from "./pdfRenderer.js";
import { JobQueue } from "./jobQueue.js";

export class InvoiceApi {
  constructor({ storage, mailer, flags = {}, queue = new JobQueue() }) {
    this.storage = storage;
    this.mailer = mailer;
    this.flags = flags;
    this.queue = queue;
  }

  requestInvoicePdf({ invoice, recipientEmail }) {
    if (this.flags.syncPdfRendering === true) {
      const pdf = renderInvoicePdf(invoice);
      const url = this.storage.save(`invoices/${invoice.id}.pdf`, pdf);
      return { status: 200, url, pdfBytes: pdf.length };
    }
    const jobId = this.queue.enqueue({ invoice, recipientEmail });
    return { status: 202, jobId };
  }
}
