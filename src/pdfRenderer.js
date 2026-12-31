export function renderInvoicePdf(invoice) {
  if (!invoice || !invoice.id) throw new Error("Invalid invoice");
  const lines = (invoice.items || []).map((i) => `${i.desc}: $${i.amount}`).join("\n");
  return Buffer.from(`PDF-INVOICE:${invoice.id}\n${lines}\nTOTAL:${invoice.total}`, "utf8");
}
