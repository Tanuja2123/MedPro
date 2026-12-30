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
const { default: ExploreView, LiveProductsFilters, ViewModeToggle } = await vite.ssrLoadModule(
  "/src/components/ExploreView/ExploreView.jsx"
);
const { sortLiveProducts } = await vite.ssrLoadModule(
  "/src/services/productHelpers.js"
);
const { default: ChatSidebar } = await vite.ssrLoadModule(
  "/src/components/ChatSidebar/ChatSidebar.jsx"
);
after(() => vite.close());

const sampleExisting = [
  {
    name: "ECP Illuminated Trial Lens Set Golden & Silver, 225 Lenses + Adjustable Trial Frame",
    subtitle: "225 lenses, 20mm aperture, aluminium mounts, PD 180, 1-yr warranty, COD",
    supplier: "ECP (Flipkart)",
    price_inr: 4922,
    mrp_inr: 9999,
    discount_pct: 50,
    rating: 4.1,
    reviews: 89,
    eta: "Free delivery, COD available",
    url: "https://www.flipkart.com/example",
    tag: "Best Convenience",
  },
];

const sampleLive = [
  {
    category: "Ophthalmology",
    products: sampleExisting,
    fetched_at: "2026-12-03T12:00:00+00:00",
  },
];

test("renders the Live Products Filters control", () => {
  assert.equal(typeof LiveProductsFilters, "function");

  const html = renderToStaticMarkup(
    React.createElement(LiveProductsFilters, {
      sortMode: "rating",
      onSortModeChange() {},
    })
  );

  assert.match(html, /aria-label="Sort live products"/);
  assert.match(html, /Filters/);
});

test("sorts live products by rating, then review count, with remaining ties stable", () => {
  const products = [
    { name: "few reviews", rating: 4.5, reviews: 12 },
    { name: "unrated" },
    { name: "more reviews", rating: 4.5, reviews: 40 },
    { name: "highest rating", rating: 4.8, reviews: 3 },
    { name: "same count first", rating: 4.2, reviews: 8 },
    { name: "same count second", rating: 4.2, reviews: 8 },
  ];

  assert.deepEqual(
    sortLiveProducts(products, "rating").map(({ name }) => name),
    [
      "highest rating",
      "more reviews",
      "few reviews",
      "same count first",
      "same count second",
      "unrated",
    ]
  );
});

test("sorts live products by ascending price and places invalid prices last", () => {
  const products = [
    { name: "higher price", price_inr: 100 },
    { name: "missing price" },
    { name: "cheaper", price_inr: 50 },
    { name: "same price first", price_inr: 50 },
    { name: "zero price", price_inr: 0 },
  ];

  assert.deepEqual(
    sortLiveProducts(products, "price").map(({ name }) => name),
    [
      "cheaper",
      "same price first",
      "higher price",
      "missing price",
      "zero price",
    ]
  );
});

test("App does not expose a floating New Chat action", () => {
  const appSource = readFileSync(
    new URL("../src/App.jsx", import.meta.url),
    "utf8"
  );

  assert.doesNotMatch(appSource, /floating-new-chat/);
  assert.doesNotMatch(appSource, /<span>New Chat<\/span>/);
});

test("renders compact Live and Existing Product buttons with their icons and titles only", () => {
  const html = renderToStaticMarkup(
    React.createElement(ExploreView, {
      categories: sampleLive,
      existingProducts: sampleExisting,
      getProductKey: (p) => p.url || p.name,
      onRefresh() {},
      onLiveSearch: async () => [],
      onToggleFavourite() {},
      onToggleCompare() {},
      onOpenInChat() {},
    })
  );
  const productTabClasses =
    html.match(/class="pi-product-tab(?:\s+is-active)?\s*"/g) ?? [];
  const topbarStart = html.indexOf('<header class="pi-topbar">');
  const topbarEnd = html.indexOf("</header>", topbarStart);
  const productTabsStart = html.indexOf('<nav class="pi-product-tabs"');

  assert.equal(productTabClasses.length, 2);
  assert.ok(topbarStart < productTabsStart && productTabsStart < topbarEnd);
  assert.equal(
    productTabClasses.filter((className) => className.includes("is-active")).length,
    1
  );
  assert.doesNotMatch(html, /Real-time supplier prices|saved in your catalog/);
  assert.match(html, /data-testid="OfflineBoltOutlinedIcon"/);
  assert.match(html, /data-testid="ViewInArOutlinedIcon"/);
});

test("Live Products tab renders Refresh Live, Search Live, and Open in Chat", () => {
  const html = renderToStaticMarkup(
    React.createElement(ExploreView, {
      categories: sampleLive,
      existingProducts: sampleExisting,
      initialTab: "live",
      getProductKey: (p) => p.url || p.name,
      onRefresh() {},
      onLiveSearch: async () => [],
      onToggleFavourite() {},
      onToggleCompare() {},
      onOpenInChat() {},
    })
  );

  assert.match(html, /Live Products/);
  assert.match(html, /Existing Products/);
  assert.match(html, /Refresh Live/);
  assert.match(html, /Search Live/);
  assert.match(html, /Open in Chat/);
  assert.match(html, /Ophthalmology/);
});

test("Existing Products tab defaults to Cards and respects an explicit List view", () => {
  const defaultHtml = renderToStaticMarkup(
    React.createElement(ExploreView, {
      categoryDataMap: {},
      existingProducts: sampleExisting,
      initialTab: "existing",
      getProductKey: (p) => p.url || p.name,
      onExploreCategory() {},
      onLiveSearch: async () => [],
      onToggleFavourite() {},
      onToggleCompare() {},
    })
  );

  assert.match(defaultHtml, /Existing Products/);
  assert.match(defaultHtml, /ECP Illuminated Trial Lens Set/);
  assert.match(defaultHtml, /class="pi-cards-grid"/);
  assert.match(defaultHtml, /class="pi-view-toggle"/);
  assert.match(defaultHtml, /aria-pressed="false"[^>]*>.*<span>List<\/span>/);
  assert.match(defaultHtml, /aria-pressed="true"[^>]*>.*<span>Cards<\/span>/);
  assert.match(defaultHtml, /Add to Compare/);
  assert.match(defaultHtml, /Buy Now/);
  assert.doesNotMatch(defaultHtml, /class="pi-products-table"/);

  const listHtml = renderToStaticMarkup(
    React.createElement(ExploreView, {
      categoryDataMap: {},
      existingProducts: sampleExisting,
      initialTab: "existing",
      initialViewMode: "list",
      getProductKey: (p) => p.url || p.name,
      onExploreCategory() {},
      onLiveSearch: async () => [],
      onToggleFavourite() {},
      onToggleCompare() {},
    })
  );

  assert.match(listHtml, /class="pi-products-table"/);
  assert.match(listHtml, /aria-pressed="true"[^>]*>.*<span>List<\/span>/);
  assert.match(listHtml, /aria-pressed="false"[^>]*>.*<span>Cards<\/span>/);
  assert.match(listHtml, />Compare</);
  assert.match(listHtml, />MRP \/ Off</);
  assert.match(listHtml, />Delivery</);
  assert.match(listHtml, /₹4,922/);
  assert.match(listHtml, /50% off/);
  assert.match(listHtml, /Buy Now/);
  assert.doesNotMatch(listHtml, /class="pi-cards-grid"/);
});

test("defines a compact product table layout from 1000px through 1500px", () => {
  const exploreCss = readFileSync(
    fileURLToPath(
      new URL("../src/components/ExploreView/ExploreView.css", import.meta.url)
    ),
    "utf8"
  );
  const responsiveStyles = exploreCss.match(
    /@media \(min-width: 1000px\) and \(max-width: 1500px\)\s*\{([\s\S]*)$/
  );

  assert.ok(responsiveStyles, "expected a responsive rule for 1000px–1500px");
  assert.match(responsiveStyles[1], /\.pi-products-table\s*\{[^}]*table-layout:\s*fixed;/s);
  assert.match(responsiveStyles[1], /\.pi-products-table\s*\{[^}]*min-width:\s*0;/s);
});

test("ViewModeToggle puts Cards first and keeps the selected view active", () => {
  const html = renderToStaticMarkup(
    React.createElement(ViewModeToggle, {
      viewMode: "list",
      onChange() {},
    })
  );

  assert.ok(html.indexOf("Cards") < html.indexOf("List"));
  assert.match(html, /aria-pressed="false"[^>]*>.*<span>Cards<\/span>/);
  assert.match(html, /aria-pressed="true"[^>]*>.*<span>List<\/span>/);
});

test("ChatSidebar renders chat history above the Chats controls and account footer", () => {
  const html = renderToStaticMarkup(
    React.createElement(ChatSidebar, {
      accountName: "Tanuja Sharma",
      accountUsername: "tanuja@hospital.org",
      accountInitials: "TS",
      accountExpanded: false,
      onAccountToggle() {},
      onSignOut() {},
      activeSection: "Explore",
      workspaceSections: [
        { id: "Explore", label: "Product Intelligence" },
        { id: "Comparisons", label: "Product Comparison" },
        { id: "Suppliers", label: "Supplier Discovery" },
        { id: "Favourites", label: "Favourites" },
        { id: "Purchases", label: "Procurement Spend" },
      ],
      onSectionSelect() {},
      chats: [{ id: "chat-1", title: "Recent conversation" }],
      activeChatId: null,
      onChatSelect() {},
      onNewChat() {},
      sidebarOpen: true,
      onSidebarToggle() {},
    })
  );

  assert.match(html, /Product Intelligence/);
  assert.match(html, /Product Comparison/);
  assert.match(html, /Supplier Discovery/);
  assert.match(html, /Favourites/);
  assert.match(html, /Procurement Spend/);
  assert.match(html, /Recent conversation/);
  assert.match(html, /aria-label="Start a new chat"/);
  assert.match(html, /class="navigation-item is-active"[^>]*aria-current="page"/);
  assert.match(html, /data-testid="Inventory2OutlinedIcon"/);
  assert.match(html, /data-testid="CompareArrowsOutlinedIcon"/);
  assert.match(html, /data-testid="StorefrontOutlinedIcon"/);
  assert.match(html, /data-testid="FavoriteBorderOutlinedIcon"/);
  assert.match(html, /data-testid="ReceiptLongOutlinedIcon"/);
  assert.ok(
    html.indexOf("Recent conversation") <
      html.indexOf('class="sidebar-label chat-history-heading"')
  );
  assert.ok(
    html.indexOf('class="sidebar-label chat-history-heading"') <
      html.indexOf('class="account-footer"')
  );

  const chatSidebarCss = readFileSync(
    fileURLToPath(
      new URL("../src/components/ChatSidebar/ChatSidebar.css", import.meta.url)
    ),
    "utf8"
  );
  const historyStyles =
    chatSidebarCss.match(/\.chat-history\s*\{([^}]*)\}/)?.[1] ?? "";
  const historyContentStyles =
    chatSidebarCss.match(/#chat-history-content\s*\{([^}]*)\}/)?.[1] ?? "";
  const headingStyles =
    chatSidebarCss.match(/\.chat-history-heading\s*\{([^}]*)\}/)?.[1] ?? "";
  const accountFooterStyles =
    chatSidebarCss.match(/\.account-footer\s*\{([^}]*)\}/)?.[1] ?? "";

  assert.match(historyStyles, /display:\s*flex/);
  assert.match(historyStyles, /flex-direction:\s*column/);
  assert.match(historyStyles, /overflow:\s*hidden/);
  assert.match(historyContentStyles, /flex:\s*1 1 auto/);
  assert.match(historyContentStyles, /min-height:\s*0/);
  assert.match(historyContentStyles, /max-height:\s*45vh/);
  assert.match(historyContentStyles, /overflow-y:\s*auto/);
  assert.match(headingStyles, /flex:\s*0 0 auto/);
  assert.match(accountFooterStyles, /flex-shrink:\s*0/);
});
