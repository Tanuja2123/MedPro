import assert from "node:assert/strict";
import { after, test } from "node:test";
import { readFileSync } from "node:fs";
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
const { default: ComparisonsView } = await vite.ssrLoadModule(
  "/src/components/ComparisonsView/ComparisonsView.jsx"
);
const { default: ChatSidebar } = await vite.ssrLoadModule(
  "/src/components/ChatSidebar/ChatSidebar.jsx"
);
const comparisonsCss = readFileSync(
  new URL("../src/components/ComparisonsView/ComparisonsView.css", import.meta.url),
  "utf8"
);
after(() => vite.close());

const sampleSaved = {
  id: "saved-comparison",
  title: "225-Lens Trial Lens Set Comparison: Unitech vs ECP",
  created_at: "2026-11-27T12:00:00.000Z",
  potential_savings: "Save up to ₹77/unit",
  items: [
    {
      name: "Unitech Vision Golden Silver Metal Ring Trial Lens Set",
      supplier: "Medikabazaar",
      price_inr: 4999,
      mrp_inr: 6799,
      discount_pct: 26,
      subtitle: "225 lenses + 10 prisms, wooden box",
      rating: null,
      reviews: null,
      eta: "Free delivery",
      url: "https://www.medikabazaar.com/example-1",
    },
    {
      name: "ECP Illuminated Trial Lens Set with 225 Lenses & Adjustable Trial Frame",
      supplier: "ECP (Flipkart)",
      price_inr: 4922,
      mrp_inr: 9999,
      discount_pct: 50,
      subtitle: "20mm aperture, illuminated case, 1-year warranty",
      rating: 4.1,
      reviews: 89,
      eta: "Free delivery, COD available",
      url: "https://www.flipkart.com/example-2",
    },
  ],
  matrix: [
    { attribute: "Unit Price (INR)", values: ["₹4,999", "₹4,922"] },
    { attribute: "MRP / Discount", values: ["₹6,799 (26% off)", "₹9,999 (50% off)"] },
    {
      attribute: "Supplier & Delivery",
      values: [
        "Medikabazaar — free delivery, COD available",
        "ECP (Flipkart) — by 17 May, COD available",
      ],
    },
    {
      attribute: "Rating & Reviews",
      values: ["Not rated (no reviews)", "4.1★ (89 reviews)"],
    },
    {
      attribute: "Key Clinical Specs",
      values: [
        "225 lenses + 10 prisms + 7 accessories, 22mm metal-ring trial frame, wooden box",
        "225 lenses, 20mm aperture, illuminated case, adjustable trial frame, 1-year warranty",
      ],
    },
    {
      attribute: "Best Use Case / Caveat",
      values: [
        "Best for clinics needing prism trial stock and accessories; no ratings or stated warranty",
        "Best for standard adult refraction with illuminated lens inspection; lacks prisms and has smaller 20mm aperture",
      ],
    },
    { attribute: "Warranty", values: ["Not specified", "1-year warranty"] },
  ],
  winner_name: "ECP Illuminated Trial Lens Set with 225 Lenses & Adjustable Trial Frame",
  recommendation: "Saved AI summary",
};

test("renders compact side-by-side cards and AI summary banner instead of the full matrix by default", () => {
  const html = renderToStaticMarkup(
    React.createElement(ComparisonsView, {
      comparisons: [sampleSaved],
      queuedItems: [],
      comparing: false,
      compareError: "",
      onDeleteComparison() {},
      onGoToChat() {},
    })
  );

  assert.match(html, /class="comparison-cards-grid"/);
  assert.match(html, /Unitech Vision Golden Silver Metal Ring Trial Lens Set/);
  assert.match(html, /ECP Illuminated Trial Lens Set with 225 Lenses &amp; Adjustable Trial Frame/);
  assert.match(html, /₹4,999/);
  assert.match(html, /₹4,922/);
  assert.match(html, /4\.1/);
  assert.match(html, /89 reviews/);
  assert.match(html, /Free delivery, COD available/);
  assert.match(html, /Buy Now/);
  assert.match(html, /Generate Comparison Summary/);
  assert.match(html, /Saved Nov 27, 2026/);
  assert.match(html, /Save up to ₹77\/unit/);
  assert.match(html, /aria-label="Delete 225-Lens Trial Lens Set Comparison: Unitech vs ECP"/);

  // Full matrix and AI summary body stay hidden until user opens the detail page
  assert.doesNotMatch(html, /class="comparison-table"/);
  assert.doesNotMatch(html, /Saved AI summary/);
  assert.doesNotMatch(html, /Best Use Case \/ Caveat/);
  assert.doesNotMatch(html, /Back to Comparisons/);
});

test("renders Detailed Comparison button (not clickable card area), heart favourite button, and preserves AI summary state", () => {
  const overviewHtml = renderToStaticMarkup(
    React.createElement(ComparisonsView, {
      comparisons: [sampleSaved],
      queuedItems: [],
      comparing: false,
      compareError: "",
      favouriteKeys: new Set(["ECP Illuminated Trial Lens Set with 225 Lenses & Adjustable Trial Frame::ECP (Flipkart)"]),
      onToggleFavourite() {},
      onDeleteComparison() {},
      onGoToChat() {},
    })
  );

  assert.doesNotMatch(overviewHtml, /comparison-panel--interactive/);
  assert.match(overviewHtml, /<button[^>]*class="comparison-panel-detail-btn"[^>]*><span>Detailed Comparison<\/span>/);
  assert.match(overviewHtml, /class="[^"]*comparison-card-favorite-btn[^"]*"[^>]*aria-label="Add to favourites"[^>]*aria-pressed="false"/);
  assert.match(overviewHtml, /class="[^"]*comparison-card-favorite-btn[^"]*"[^>]*aria-label="Remove from favourites"[^>]*aria-pressed="true"/);
  assert.match(overviewHtml, /class="comparison-cards-grid"/);
  assert.match(overviewHtml, /Generate Comparison Summary/);
  assert.doesNotMatch(overviewHtml, /class="comparison-table"/);
  assert.doesNotMatch(overviewHtml, /Saved AI summary/);

  // Clicking Generate Comparison Summary shows the summary inline on the same page
  const inlineSummaryHtml = renderToStaticMarkup(
    React.createElement(ComparisonsView, {
      comparisons: [sampleSaved],
      queuedItems: [],
      comparing: false,
      compareError: "",
      onDeleteComparison() {},
      onGoToChat() {},
      initialSummaryId: "saved-comparison",
    })
  );
  assert.match(inlineSummaryHtml, /class="comparison-cards-grid"/);
  assert.match(inlineSummaryHtml, /AI Generated Summary/);
  assert.match(inlineSummaryHtml, /Saved AI summary/);
  assert.doesNotMatch(inlineSummaryHtml, /class="comparison-table"/);
  assert.doesNotMatch(inlineSummaryHtml, /Back to Comparisons/);

  // Clicking the comparison card opens the detailed comparison table on the whole page with a back button,
  // preserving the closed/opened Generate Comparison Summary state
  const detailClosedHtml = renderToStaticMarkup(
    React.createElement(ComparisonsView, {
      comparisons: [sampleSaved],
      queuedItems: [],
      comparing: false,
      compareError: "",
      onDeleteComparison() {},
      onGoToChat() {},
      initialDetailId: "saved-comparison",
    })
  );

  assert.match(detailClosedHtml, /class="comparison-detail-page"/);
  assert.match(detailClosedHtml, /Back to Comparisons/);
  assert.match(detailClosedHtml, /Generate Comparison Summary/);
  assert.doesNotMatch(detailClosedHtml, /Saved AI summary/);
  assert.match(detailClosedHtml, /min-width:780px/);
  assert.match(
    detailClosedHtml,
    /<th scope="col"[^>]*>Unitech Vision Golden Silver Metal Ring Trial Lens Set<\/th><th scope="col" class="is-winner"><span class="winner-pill">Recommended<\/span>ECP Illuminated Trial Lens Set with 225 Lenses &amp; Adjustable Trial Frame<\/th>/
  );
  assert.match(
    detailClosedHtml,
    /<th scope="row">Unit Price \(INR\)<\/th><td[^>]*>₹4,999<\/td><td[^>]*>₹4,922<\/td>/
  );
  assert.match(detailClosedHtml, /Best Use Case \/ Caveat/);
  assert.match(detailClosedHtml, /Warranty/);
  assert.match(detailClosedHtml, /class="comparison-cards-grid"/);
  assert.ok(
    detailClosedHtml.indexOf('class="comparison-cards-grid"') <
      detailClosedHtml.indexOf('class="comparison-ai-area"')
  );
  assert.ok(
    detailClosedHtml.indexOf('class="comparison-ai-area"') <
      detailClosedHtml.indexOf('class="comparison-table-wrap"')
  );

  // When summary is already opened, the detail page also displays it opened
  const detailOpenedHtml = renderToStaticMarkup(
    React.createElement(ComparisonsView, {
      comparisons: [sampleSaved],
      queuedItems: [],
      comparing: false,
      compareError: "",
      onDeleteComparison() {},
      onGoToChat() {},
      initialDetailId: "saved-comparison",
      initialSummaryId: "saved-comparison",
    })
  );
  assert.match(detailOpenedHtml, /AI Generated Summary/);
  assert.match(detailOpenedHtml, /Saved AI summary/);
  assert.doesNotMatch(detailOpenedHtml, /Generate Comparison Summary/);
});

test("keeps product columns dynamic and provides overflow sizing for wide comparisons", () => {
  const wideComparison = {
    id: "wide-comparison",
    title: "Wide comparison",
    items: [{ name: "Product A" }, { name: "Product B" }, { name: "Product C" }],
    matrix: Array.from({ length: 7 }, (_, index) => ({
      attribute: `Category ${index + 1}`,
      values: ["A", "B", "C"],
    })),
    recommendation: "Pick Product B",
  };
  const html = renderToStaticMarkup(
    React.createElement(ComparisonsView, {
      comparisons: [wideComparison],
      queuedItems: [],
      comparing: false,
      compareError: "",
      onDeleteComparison() {},
      onGoToChat() {},
      initialDetailId: "wide-comparison",
    })
  );

  assert.match(html, /<th scope="col"[^>]*>Product A<\/th><th scope="col"[^>]*>Product B<\/th><th scope="col"[^>]*>Product C<\/th>/);
  assert.match(html, /<th scope="row">Category 1<\/th>/);
  assert.match(html, /<th scope="row">Category 7<\/th>/);
  assert.match(html, /min-width:1060px/);
  assert.match(comparisonsCss, /\.comparison-table-wrap\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(comparisonsCss, /\.comparison-table\s*\{[^}]*width:\s*100%/s);
  assert.match(comparisonsCss, /\.comparison-table\s*\{[^}]*min-width:\s*100%/s);
  assert.match(comparisonsCss, /\.comparison-table\s*\{[^}]*table-layout:\s*fixed/s);
  assert.match(
    comparisonsCss,
    /\.comparison-table th,\s*\.comparison-table td\s*\{[^}]*overflow-wrap:\s*anywhere/s
  );
  assert.match(
    comparisonsCss,
    /\.comparison-table th:not\(:first-child\)\s*,\s*\.comparison-table td:not\(:first-child\)\s*\{[^}]*min-width:\s*var\(--comparison-product-column-min-width\)/s
  );
  assert.match(
    comparisonsCss,
    /\.comparison-table th:first-child\s*\{[^}]*min-width:\s*var\(--comparison-category-column-min-width\)/s
  );
  assert.match(comparisonsCss, /\.comparison-table thead\s*\{[^}]*z-index:\s*2/s);
  assert.match(comparisonsCss, /\.comparison-table thead\.is-stuck th\s*\{[^}]*box-shadow:/s);
});

test("uses green only for the comparison savings text", () => {
  const savingsRule = comparisonsCss.match(/\.comparison-savings\s*\{([^}]*)\}/);
  assert.ok(savingsRule);
  assert.match(savingsRule[1], /color:\s*#059669/i);
  assert.doesNotMatch(comparisonsCss.replace(savingsRule[0], ""), /green|#059669/i);
});

test("uses neutral fallbacks for missing product details and does not offer Generate Comparison Summary without a recommendation", () => {
  const saved = {
    id: "missing-product-details",
    title: "Unspecified supply",
    items: [{ name: "Unspecified supply" }],
    matrix: [
      { attribute: "Warranty", values: [] },
      { attribute: "Supplier", values: ["Not listed"] },
    ],
    recommendation: "",
  };

  const overviewHtml = renderToStaticMarkup(
    React.createElement(ComparisonsView, {
      comparisons: [saved],
      queuedItems: [],
      comparing: false,
      compareError: "",
      onDeleteComparison() {},
      onGoToChat() {},
    })
  );
  assert.match(overviewHtml, /Link Unavailable/);
  assert.match(overviewHtml, /Detailed Comparison/);
  assert.doesNotMatch(overviewHtml, /Generate Comparison Summary/);

  const detailHtml = renderToStaticMarkup(
    React.createElement(ComparisonsView, {
      comparisons: [saved],
      queuedItems: [],
      comparing: false,
      compareError: "",
      onDeleteComparison() {},
      onGoToChat() {},
      initialDetailId: "missing-product-details",
    })
  );
  assert.match(detailHtml, /<th scope="row">Warranty<\/th><td[^>]*>—<\/td>/);
  assert.match(detailHtml, /<th scope="row">Supplier<\/th><td[^>]*>Not listed<\/td>/);
});

test("renders a separate sidebar collapse control beside the brand lockup", () => {
  const html = renderToStaticMarkup(
    React.createElement(ChatSidebar, {
      accountName: "Test User",
      accountUsername: "test@example.com",
      accountInitials: "TU",
      accountExpanded: false,
      onAccountToggle() {},
      onSignOut() {},
      activeSection: "Chat",
      workspaceSections: [],
      onSectionSelect() {},
      chats: [],
      activeChatId: null,
      onChatSelect() {},
      onNewChat() {},
      sidebarOpen: true,
      onSidebarToggle() {},
    })
  );

  assert.match(
    html,
    /<div class="brand-lockup sidebar-brand">/
  );
  assert.match(
    html,
    /<span class="brand-name">MedProcure Copilot<\/span><button type="button" class="sidebar-toggle" aria-label="Collapse sidebar" aria-expanded="true"/
  );
  assert.match(html, /class="copilot-mark" aria-hidden="true"/);
});

test("shows only loading state while fetching comparisons and renders empty page once loaded with no records", () => {
  const loadingHtml = renderToStaticMarkup(
    React.createElement(ComparisonsView, {
      comparisons: [sampleSaved],
      loading: true,
      queuedItems: [],
      comparing: false,
      compareError: "",
      onDeleteComparison() {},
      onGoToChat() {},
    })
  );

  assert.match(loadingHtml, /class="comparisons-loading"/);
  assert.match(loadingHtml, /Loading saved comparisons\.\.\./);
  assert.doesNotMatch(loadingHtml, /No saved comparisons yet/);
  assert.doesNotMatch(loadingHtml, /class="comparisons-list"/);

  const emptyHtml = renderToStaticMarkup(
    React.createElement(ComparisonsView, {
      comparisons: [],
      loading: false,
      queuedItems: [],
      comparing: false,
      compareError: "",
      onDeleteComparison() {},
      onGoToChat() {},
    })
  );

  assert.match(emptyHtml, /No saved comparisons yet/);
  assert.doesNotMatch(emptyHtml, /class="comparisons-loading"/);
});
