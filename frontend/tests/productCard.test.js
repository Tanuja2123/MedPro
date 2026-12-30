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
const { default: ProductCard } = await vite.ssrLoadModule(
  "/src/components/ProductCard/ProductCard.jsx"
);
const { default: ChatMessage } = await vite.ssrLoadModule(
  "/src/components/ChatMessage/ChatMessage.jsx"
);
const { default: FavouritesView } = await vite.ssrLoadModule(
  "/src/components/FavouritesView/FavouritesView.jsx"
);
const productCardCss = readFileSync(
  new URL("../src/components/ProductCard/ProductCard.css", import.meta.url),
  "utf8"
);
after(() => vite.close());

const product = {
  name: "Portable X-Ray Machine",
  tag: "Best Value",
  supplier: "Medical Supplier",
  subtitle: "Portable radiography unit · 4-year warranty",
  price_inr: 70000,
  mrp_inr: 85000,
  discount_pct: 18,
  rating: 4.2,
  reviews: 81,
  specs: ["Portable digital X-ray system", "4-year manufacturer warranty"],
  eta: "FREE delivery",
  url: "https://example.com/product",
};

function render(element) {
  return renderToStaticMarkup(element);
}

test("keeps dynamic product text and existing controls with the reference card layout", () => {
  const html = render(
    React.createElement(ProductCard, {
      product,
      isFavorite: false,
      isCompared: false,
      onToggleFavorite() { },
      onToggleCompare() { },
    })
  );

  assert.doesNotMatch(html, /product-card-image-placeholder/);
  assert.match(html, /Portable X-Ray Machine/);
  assert.match(html, /Best Value/);
  assert.doesNotMatch(html, /Medical Supplier/);
  assert.match(html, /Portable radiography unit · 4-year warranty/);
  assert.match(html, /₹70,000/);
  assert.match(html, /₹85,000/);
  assert.match(html, /18% off/);
  assert.match(html, /4\.2/);
  assert.match(html, /class="product-rating-badge"/);
  assert.match(html, /class="product-rating-reviews">\(81 ratings\)<\/span>/);
  assert.match(html, /Portable digital X-ray system/);
  assert.match(html, /4-year manufacturer warranty/);
  assert.match(html, /FREE delivery/);
  assert.match(html, /Add to Compare/);
  assert.match(html, /Buy Now/);
  assert.doesNotMatch(html, />(?:Fav|Sup|Purchase)</);
  assert.match(html, /class="[^"]*favorite-button[^"]*"[^>]*aria-label="Add to favourites"[^>]*aria-pressed="false"/);
  assert.match(html, /href="https:\/\/example\.com\/product"/);
});

test("styles specs as check points and rating as a badge", () => {
  const specsRule = productCardCss.match(/\.product-specs\s*\{([^}]*)\}/)?.[1];
  const checkRule = productCardCss.match(/\.product-spec-check\s*\{([^}]*)\}/)?.[1];
  const badgeRule = productCardCss.match(/\.product-rating-badge\s*\{([^}]*)\}/)?.[1];
  const reviewsRule = productCardCss.match(/\.product-rating-reviews\s*\{([^}]*)\}/)?.[1];

  assert.ok(specsRule);
  assert.ok(checkRule);
  assert.ok(badgeRule);
  assert.ok(reviewsRule);
  assert.match(specsRule, /list-style:\s*none/);
  assert.match(specsRule, /padding:\s*0/);
  assert.match(checkRule, /color:\s*#0d9488/);
  assert.match(badgeRule, /background:\s*#16a34a/);
  assert.match(badgeRule, /color:\s*#fff(?:fff)?/);
  assert.match(reviewsRule, /color:\s*#667085/);
});

test("preserves controlled favourite and compare states", () => {
  const html = render(
    React.createElement(ProductCard, {
      product,
      isFavorite: true,
      isCompared: true,
      onToggleFavorite() { },
      onToggleCompare() { },
    })
  );

  assert.match(html, /aria-label="Remove from favourites"[^>]*aria-pressed="true"/);
  assert.match(html, /Added to Compare/);
  assert.match(html, /Buy Now/);
});

test("shows the shared card layout in Chat and Favourites", () => {
  const chatHtml = render(
    React.createElement(ChatMessage, {
      message: { role: "assistant", content: "", cards: [product] },
      favouriteKeys: new Set(),
      compareKeys: new Set(),
      getProductKey: (value) => value.name,
      onToggleFavorite() { },
      onToggleCompare() { },
      onFollowup() { },
    })
  );
  const favouritesHtml = render(
    React.createElement(FavouritesView, {
      favourites: [{ id: "favourite-1", product_key: product.name, product }],
      favouriteError: "",
      compareKeys: new Set(),
      getProductKey: (value) => value.name,
      onToggleFavourite() { },
      onToggleCompare() { },
      onGoToChat() { },
    })
  );

  assert.doesNotMatch(chatHtml, /product-card-image-placeholder/);
  assert.doesNotMatch(favouritesHtml, /product-card-image-placeholder/);
  assert.match(chatHtml, /Add to Compare/);
  assert.match(favouritesHtml, /Add to Compare/);
});

test("shows marketplace source tags in Favourites only", () => {
  const marketplaceProduct = {
    ...product,
    supplier: "Amazon.in",
    url: "https://www.amazon.in/dp/example",
  };
  const chatHtml = render(
    React.createElement(ChatMessage, {
      message: { role: "assistant", content: "", cards: [marketplaceProduct] },
      favouriteKeys: new Set(),
      compareKeys: new Set(),
      getProductKey: (value) => value.name,
      onToggleFavorite() { },
      onToggleCompare() { },
      onFollowup() { },
    })
  );
  const favouritesHtml = render(
    React.createElement(FavouritesView, {
      favourites: [{
        id: "favourite-marketplace-1",
        product_key: marketplaceProduct.name,
        product: marketplaceProduct,
      }],
      favouriteError: "",
      compareKeys: new Set(),
      getProductKey: (value) => value.name,
      onToggleFavourite() { },
      onToggleCompare() { },
      onGoToChat() { },
    })
  );

  assert.match(favouritesHtml, /class="product-supplier product-supplier--pill"/);
  assert.match(favouritesHtml, /class="product-supplier-icon"/);
  assert.match(favouritesHtml, />Amazon\.in<\/span>/);
  assert.doesNotMatch(chatHtml, /product-supplier/);
});

test("keeps sparse product fallbacks and omits unavailable details", () => {
  const html = render(
    React.createElement(ProductCard, {
      product: {},
      onToggleFavorite() { },
      onToggleCompare() { },
    })
  );

  assert.doesNotMatch(html, /product-card-image-placeholder/);
  assert.match(html, /Procurement item/);
  assert.match(html, /Add to Compare/);
  assert.match(html, /Buy Now/);
  assert.doesNotMatch(html, /undefined|null|₹0|% off/);
});

test("keeps cards at their existing minimum height with flexible space above actions", () => {
  const cardRule = productCardCss.match(/\.product-card\s*\{([^}]*)\}/);
  const actionsRule = productCardCss.match(/\.product-card-actions\s*\{([^}]*)\}/);

  assert.ok(cardRule);
  assert.ok(actionsRule);
  assert.match(cardRule[1], /min-height:\s*360px/);
  assert.match(actionsRule[1], /margin-top:\s*auto/);
});

test("can hide the marketplace source pill for Live Products cards", () => {
  const html = render(
    React.createElement(ProductCard, {
      product: {
        ...product,
        supplier: "Amazon.in",
        url: "https://www.amazon.in/dp/1",
      },
      hideSupplierTag: true,
      onToggleFavorite() {},
      onToggleCompare() {},
    })
  );

  assert.doesNotMatch(html, /product-supplier/);
  assert.doesNotMatch(html, /Amazon/);
});

test("hides supplier pill with icon and website name for supported marketplaces", () => {
  const cases = [
    { supplier: "Flipkart", url: "https://www.flipkart.com/p/1" },
    { supplier: "Amazon.in", url: "https://www.amazon.in/dp/1" },
    { supplier: "IndiaMART", url: "https://www.indiamart.com/p/1" },
    { supplier: "Medikabazaar", url: "https://www.medikabazaar.com/p/1" },
    { supplier: "Moglix", url: "https://www.moglix.com/p/1" },
    { supplier: "ExportersIndia", url: "https://www.exportersindia.com/p/1" },
    { supplier: "Tata 1mg", url: "https://www.1mg.com/otc/1" },
    { supplier: "Apollo Pharmacy", url: "https://www.apollopharmacy.in/otc/1" },
    { supplier: "Verified Seller", url: "https://www.flipkart.com/p/2" },
  ];

  for (const entry of cases) {
    const html = render(
      React.createElement(ProductCard, {
        product: { ...product, supplier: entry.supplier, url: entry.url },
        onToggleFavorite() { },
        onToggleCompare() { },
      })
    );
    assert.doesNotMatch(html, /product-supplier/);
    assert.doesNotMatch(html, /product-supplier-icon/);
    assert.doesNotMatch(html, /product-supplier-name/);
    assert.doesNotMatch(html, new RegExp(entry.supplier.replace(".", "\\.")));
  }
});
