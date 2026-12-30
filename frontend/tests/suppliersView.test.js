import assert from "node:assert/strict";
import { after, test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const vite = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
  appType: "custom",
  server: { middlewareMode: true, hmr: false },
});
const { default: SuppliersView } = await vite.ssrLoadModule(
  "/src/components/SuppliersView/SuppliersView.jsx"
);
after(() => vite.close());

test("does not render a Payment Mode column in the Suppliers table", () => {
  const html = renderToStaticMarkup(
    React.createElement(SuppliersView, {
      purchases: [
        {
          id: "invoice-1",
          supplier: "Acme Medical",
          payment_mode: "Invoice",
          total_inr: 120,
          tax_amount_inr: 20,
          invoice_number: "INV-1",
          purchase_date: "2026-01-01",
        },
      ],
    })
  );

  assert.doesNotMatch(html, /Payment Mode/);
  assert.match(html, /Acme Medical/);
  assert.match(html, /Last Purchase/);
});
