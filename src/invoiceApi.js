import { renderInvoicePdf } from "./pdfRenderer.js";

export class InvoiceApi {
  constructor({ storage, mailer, queue, flags = {} }) {
    this.storage = storage;
    this.mailer = mailer;
    this.queue = queue;
    this.flags = flags;
    if (flags.syncPdfRendering !== true && !queue) {
      throw new Error(
        "InvoiceApi requires a queue unless flags.syncPdfRendering is true"
      );
    }
  }

  requestInvoicePdf({ invoice, recipientEmail }) {
    if (this.flags.syncPdfRendering === true) {
      const pdf = renderInvoicePdf(invoice);
      const url = this.storage.save(`invoices/${invoice.id}.pdf`, pdf);
      return { status: 200, url, pdfBytes: pdf.length };
    }
    const jobId = this.queue.enqueue("invoice.pdf", { invoice, recipientEmail });
    return { status: 202, jobId };
  }
}
