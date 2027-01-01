import { renderInvoicePdf } from "./pdfRenderer.js";

export class InvoiceWorker {
  constructor({ storage, mailer }) {
    this.storage = storage;
    this.mailer = mailer;
  }

  register(queue) {
    queue.register("invoice.pdf", (payload) => this.handle(payload));
  }

  async handle({ invoice, recipientEmail }) {
    const pdf = renderInvoicePdf(invoice);
    const url = this.storage.save(`invoices/${invoice.id}.pdf`, pdf);
    await this.mailer.send({
      to: recipientEmail,
      subject: `Your invoice ${invoice.id}`,
      body: `Your invoice ${invoice.id} is ready. Download it here: ${url}`,
    });
    return url;
  }
}
