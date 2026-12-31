# AGENTS.md

## Commands
- `npm test` runs `node --test`.
- `npm run lint` runs `node --check` once per file. Every new file in `src/` must be added to the `lint` script in `package.json`.

## Project
- ESM (`"type": "module"`) with no dependencies.

## Invoice PDF rendering
- `InvoiceApi.requestInvoicePdf` is async by default: it enqueues a job and returns `{ status: 202, jobId }`.
- The legacy synchronous path (`{ status: 200, url, pdfBytes }`) only runs with `flags: { syncPdfRendering: true }`. Tests of the legacy path must pass that flag.
