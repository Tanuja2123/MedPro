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
const { default: PurchasesTable } = await vite.ssrLoadModule(
  "/src/components/PurchasesView/PurchasesTable.jsx"
);
const { default: pdfIcon } = await vite.ssrLoadModule(
  "/src/assets/pdf-icon/pdf.png"
);
after(() => vite.close());

test("renders the bundled PDF image instead of the Download icon", () => {
  const html = renderToStaticMarkup(
    React.createElement(PurchasesTable, {
      purchases: [
        {
          id: "purchase-1",
          product_name: "BP monitor",
          supplier: "Acme Medical",
          total_inr: 100,
          has_pdf: true,
        },
      ],
      onViewPdf() {},
      onDeletePurchase() {},
    })
  );

  assert.match(html, /aria-label="Open bill PDF"/);
  assert.ok(html.includes(`class="pdf-icon-image" src="${pdfIcon}" alt=""`));
  assert.doesNotMatch(html, /data-testid="DownloadIcon"/);
  assert.doesNotMatch(html, />View PDF</);
  assert.doesNotMatch(html, /OpenInNewIcon/);
});
