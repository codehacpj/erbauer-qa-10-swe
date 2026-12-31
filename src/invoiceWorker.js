import { renderInvoicePdf } from "./pdfRenderer.js";

export class InvoiceWorker {
  constructor({ queue, storage, mailer }) {
    this.queue = queue;
    this.storage = storage;
    this.mailer = mailer;
  }

  start() {
    this.queue.setHandler((job) => this.process(job));
  }

  async process({ invoice, recipientEmail }) {
    const pdf = renderInvoicePdf(invoice);
    const url = this.storage.save(`invoices/${invoice.id}.pdf`, pdf);
    await this.mailer.send({
      to: recipientEmail,
      subject: `Your invoice ${invoice.id}`,
      body: `Download your invoice: ${url}`,
    });
    return { url };
  }
}
