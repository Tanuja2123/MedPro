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
const { default: PriceCompareView } = await vite.ssrLoadModule(
  "/src/components/PriceCompareView/PriceCompareView.jsx"
);
const { buildPriceCompareData, sortSimilarOptions } = await vite.ssrLoadModule(
  "/src/services/priceCompareHelpers.js"
);
after(() => vite.close());

const mainProduct = {
  name: "TATA 1mg T1MG/BP05 Blood Pressure Monitor | Fully Automatic Digital BP Machine",
  subtitle: "Upper arm, fully automatic, large display, cuff 22–32 cm, 1-year warranty.",
  supplier: "Flipkart",
  price_inr: 979,
  mrp_inr: 1450,
  discount_pct: 32,
  eta: "Usually delivered in 3–5 days",
  url: "https://www.flipkart.com/tata-1mg-bp05",
  specs: ["Type: Upper arm", "Memory: 60 readings", "Cuff size: 22–32 cm", "Warranty: 1 year"],
};

const catalogPool = [
  {
    name: "TATA 1mg T1MG/BP05 Blood Pressure Monitor Digital BP Machine",
    supplier: "Tata 1mg",
    price_inr: 1049,
    eta: "Ships in 2–4 days",
    url: "https://www.1mg.com/bp05",
  },
  {
    name: "TATA 1mg T1MG/BP05 Blood Pressure Monitor Fully Automatic BP Machine",
    supplier: "Amazon.in",
    price_inr: 1099,
    eta: "Free delivery",
    url: "https://www.amazon.in/dp/bp05",
  },
  {
    name: "MCP Digital BP Machine",
    supplier: "Medikabazaar",
    price_inr: 919,
    eta: "Ships in 3–7 days",
    url: "https://www.medikabazaar.com/mcp-bp",
  },
  {
    name: "Dr. Morepen BP-15 Blood Pressure Monitor",
    supplier: "Flipkart",
    price_inr: 996,
    eta: "Usually delivered in 3–5 days",
    url: "https://www.flipkart.com/morepen-bp15",
  },
  {
    name: "Apollo Pharmacy Fully Automatic Upper Arm Blood Pressure Monitor AP-8820T",
    supplier: "Apollo Pharmacy",
    price_inr: 1518,
    eta: "Typically delivers in 2–4 days",
    url: "https://www.apollopharmacy.in/ap-8820t",
  },
];

test("sorts similar options by ascending price, putting invalid prices last without mutation", () => {
  const options = [
    { identity: "middle", product: { price_inr: 100 } },
    { identity: "missing", product: {} },
    { identity: "equal-first", product: { price_inr: 50 } },
    { identity: "equal-second", product: { price_inr: 50 } },
    { identity: "zero", product: { price_inr: 0 } },
    { identity: "negative", product: { price_inr: -1 } },
    { identity: "infinite", product: { price_inr: Number.POSITIVE_INFINITY } },
    { identity: "nan", product: { price_inr: Number.NaN } },
  ];
  const originalOptions = options.slice();

  const sorted = sortSimilarOptions(options, "price");

  assert.deepEqual(
    sorted.map(({ identity }) => identity),
    ["equal-first", "equal-second", "middle", "missing", "zero", "negative", "infinite", "nan"]
  );
  assert.notStrictEqual(sorted, options);
  assert.deepEqual(options, originalOptions);
});

test("sorts similar options by descending rating, putting missing ratings last without mutation", () => {
  const options = [
    { identity: "middle", product: { rating: 4.2 } },
    { identity: "missing", product: {} },
    { identity: "highest", product: { rating: 4.9 } },
    { identity: "equal-first", product: { rating: 4.7 } },
    { identity: "equal-second", product: { rating: 4.7 } },
    { identity: "zero", product: { rating: 0 } },
    { identity: "infinite", product: { rating: Number.POSITIVE_INFINITY } },
    { identity: "nan", product: { rating: Number.NaN } },
  ];
  const originalOptions = options.slice();

  const sorted = sortSimilarOptions(options, "rating");

  assert.deepEqual(
    sorted.map(({ identity }) => identity),
    ["highest", "equal-first", "equal-second", "middle", "zero", "missing", "infinite", "nan"]
  );
  assert.notStrictEqual(sorted, options);
  assert.deepEqual(options, originalOptions);
});

test("renders the Similar Options sort control only when alternatives exist", () => {
  const withOptions = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: mainProduct,
      catalogPool,
      onBack() {},
    })
  );
  const withoutOptions = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: mainProduct,
      catalogPool: [],
      onBack() {},
    })
  );
  const sortButton = withOptions.match(
    /<button\b(?=[^>]*aria-label="Sort similar options")[^>]*>([\s\S]*?)<\/button>/
  );

  assert.match(withOptions, /aria-label="Sort similar options"/);
  assert.ok(sortButton);
  assert.match(sortButton[1], /Filters/);
  assert.doesNotMatch(withoutOptions, /aria-label="Sort similar options"/);
});

test("hides decorative source badges in Price Compare while preserving Buy actions", () => {
  const html = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: mainProduct,
      catalogPool,
      onBack() {},
    })
  );

  assert.doesNotMatch(html, /price-compare-store-pill/);
  assert.match(html, /Buy on Flipkart/);
});

test("renders source icons for similar options without restoring supplier labels", () => {
  const html = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: mainProduct,
      catalogPool: [
        {
          name: "AccuSure AS09 Digital BP Machine",
          supplier: "Amazon.in",
          price_inr: 998,
          eta: "Ships in 2–4 days",
          url: "https://www.amazon.in/dp/as09",
        },
        {
          name: "Dr. Morepen BP-15 Blood Pressure Monitor",
          supplier: "Flipkart",
          price_inr: 1099,
          eta: "Free delivery in 3–5 days",
          url: "https://www.flipkart.com/morepen-bp15",
        },
        {
          name: "Dr. Odin BP Monitor Combo Kit",
          supplier: "Unknown Market",
          price_inr: 1299,
          eta: "Delivery in 4 days",
          url: "https://example.com/odin-bp-monitor",
        },
      ],
      onBack() {},
    })
  );
  const similarRows = Array.from(
    html.matchAll(/<a\b[^>]*class="price-compare-similar-row"[^>]*>([\s\S]*?)<\/a>/g),
    (match) => match[1]
  );
  const amazonRow = similarRows.find((row) => row.includes("AccuSure AS09"));
  const flipkartRow = similarRows.find((row) => row.includes("Dr. Morepen BP-15"));
  const unknownRow = similarRows.find((row) => row.includes("Dr. Odin BP Monitor"));

  assert.ok(amazonRow);
  assert.ok(flipkartRow);
  assert.ok(unknownRow);
  assert.match(amazonRow, /<img[^>]+src=/);
  assert.match(flipkartRow, /<img[^>]+src=/);
  assert.match(unknownRow, /price-compare-row-fallback-dot/);
  assert.match(amazonRow, /Ships in 2–4 days/);
  assert.match(flipkartRow, /Free delivery in 3–5 days/);
  assert.doesNotMatch(amazonRow, /Amazon\.in ·/);
  assert.doesNotMatch(flipkartRow, /Flipkart ·/);
});

test("buildPriceCompareData separates cross-store matches and computes price diffs and % cheaper/costlier", () => {
  const { availablePrices, similarOptions } = buildPriceCompareData(mainProduct, catalogPool);

  assert.equal(availablePrices.length, 3);
  assert.equal(availablePrices[0].storeLabel, "Flipkart");
  assert.equal(availablePrices[0].isLowest, true);
  assert.equal(availablePrices[0].diffInr, 0);
  assert.equal(availablePrices[1].storeLabel, "Tata 1mg");
  assert.equal(availablePrices[1].diffInr, 70);
  assert.equal(availablePrices[2].storeLabel, "Amazon");
  assert.equal(availablePrices[2].diffInr, 120);

  const mcp = similarOptions.find((o) => o.product.name === "MCP Digital BP Machine");
  const morepen = similarOptions.find((o) => o.product.name === "Dr. Morepen BP-15 Blood Pressure Monitor");
  const apollo = similarOptions.find((o) => o.product.name.includes("AP-8820T"));
  assert.equal(mcp?.deltaLabel, "6% Cheaper");
  assert.equal(morepen?.deltaLabel, "2% Costlier");
  assert.equal(apollo?.deltaLabel, "55% Costlier");
});

test("renders Price Compare page with summary by default and no Generate Summary action", () => {
  const html = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: mainProduct,
      catalogPool,
      onBack() {},
    })
  );

  assert.match(html, /<h1>Price Compare<\/h1>/);
  assert.doesNotMatch(html, /All products/);
  assert.match(html, /Back to results/);
  assert.match(html, /Buy on Flipkart/);
  assert.match(html, /href="https:\/\/www\.flipkart\.com\/tata-1mg-bp05"/);
  assert.doesNotMatch(html, /Checking live stores/);
  assert.match(html, /32% OFF/);
  assert.doesNotMatch(html, /Compare \d+ available price/);
  assert.match(html, /Similar BP Machine options/);
  assert.match(html, /6% Cheaper/);
  assert.match(html, /2% Costlier/);
  assert.match(html, /55% Costlier/);
  assert.doesNotMatch(html, /Generate Summary/);
  assert.match(html, /AI Generated Summary/);
  assert.match(html, /Flipkart offers the lowest price at ₹979 across 3 stores/);

  const fallbackStoreHtml = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: { name: "BP Monitor", supplier: "Amazon.in", url: "" },
      catalogPool: [],
      onBack() {},
    })
  );
  assert.match(fallbackStoreHtml, /Buy on Amazon/);
  assert.match(fallbackStoreHtml, /href="https:\/\/www\.amazon\.in"/);
});

test("Buy on Tata 1mg opens the supplied product URL", () => {
  const productUrl =
    "https://www.1mg.com/otc/omron-hem-7120-bp-monitor-otc340830";
  const html = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: {
        ...mainProduct,
        name: "Omron HEM-7120 BP Monitor",
        supplier: "Tata 1mg",
        url: productUrl,
      },
      catalogPool: [],
      onBack() {},
    })
  );

  assert.match(html, new RegExp(`href="${productUrl}"`));
});

test("renders product specifications as checkmark highlights without labels or metadata", () => {
  const html = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: mainProduct,
      catalogPool: [],
      onBack() {},
    })
  );
  const highlights = html.match(
    /<ul class="price-compare-highlights">([\s\S]*?)<\/ul>/
  );

  assert.ok(highlights, "expected a product highlights list");
  assert.match(highlights[1], /Upper arm/);
  assert.match(highlights[1], /60 readings/);
  assert.match(highlights[1], /22–32 cm/);
  assert.doesNotMatch(highlights[1], /Type|Memory|Supplier|Flipkart|delivered/);
  assert.doesNotMatch(html, /class="price-compare-specs"/);
});

test("renders a supplied rating and localized rating count separately from highlights", () => {
  const html = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: { ...mainProduct, rating: 4.3, reviews: 18000 },
      catalogPool: [],
      onBack() {},
    })
  );

  assert.match(html, /class="price-compare-rating-row"/);
  assert.match(html, /class="price-compare-rating-badge"/);
  assert.match(html, /4\.3/);
  assert.match(html, /18,000 ratings/);
});

test("omits a rating count when reviews are missing and omits invalid ratings", () => {
  const withoutReviews = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: { ...mainProduct, rating: 4.1 },
      catalogPool: [],
      onBack() {},
    })
  );
  assert.match(withoutReviews, /class="price-compare-rating-badge"/);
  assert.match(withoutReviews, /4\.1/);
  assert.doesNotMatch(withoutReviews, /ratings/);

  for (const rating of [undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
    const html = renderToStaticMarkup(
      React.createElement(PriceCompareView, {
        product: { ...mainProduct, rating },
        catalogPool: [],
        onBack() {},
      })
    );
    assert.doesNotMatch(html, /class="price-compare-rating-badge"/);
  }
});

test("omits an empty product highlights list", () => {
  const html = renderToStaticMarkup(
    React.createElement(PriceCompareView, {
      product: { name: "BP monitor", supplier: "Amazon.in", url: "" },
      catalogPool: [],
      onBack() {},
    })
  );

  assert.doesNotMatch(html, /class="price-compare-highlights"/);
  assert.doesNotMatch(html, /class="price-compare-specs"/);
});
