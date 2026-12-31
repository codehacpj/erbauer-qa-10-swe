import { renderInvoicePdf } from "./pdfRenderer.js";

export class InvoiceApi {
  constructor({ storage, mailer, flags = {} }) {
    this.storage = storage;
    this.mailer = mailer;
    this.flags = flags;
  }

  // Currently renders synchronously — times out for large accounts
  requestInvoicePdf({ invoice, recipientEmail }) {
    const pdf = renderInvoicePdf(invoice);
    const url = this.storage.save(`invoices/${invoice.id}.pdf`, pdf);
    return { status: 200, url, pdfBytes: pdf.length };
  }
}
