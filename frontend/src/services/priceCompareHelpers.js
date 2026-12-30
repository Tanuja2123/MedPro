import {
  formatPrice,
  getFirstNonEmptyText,
  getSafeProductUrl,
  getSupplierIcon,
} from "./productHelpers";

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "buy",
  "by",
  "for",
  "from",
  "in",
  "india",
  "is",
  "of",
  "on",
  "online",
  "or",
  "price",
  "the",
  "to",
  "with",
]);

const GENERIC_TOKENS = new Set([
  "digital",
  "automatic",
  "manual",
  "portable",
  "clinical",
  "medical",
  "hospital",
  "device",
  "equipment",
  "machine",
  "monitor",
  "pack",
  "set",
  "kit",
  "unit",
  "black",
  "white",
  "grey",
  "gray",
  "blue",
  "accurate",
  "instant",
  "quick",
  "smart",
  "pro",
]);

const TOPIC_PATTERNS = [
  [/\b(?:bp\s*(?:monitor|machine)|blood\s*pressure)\b/i, "BP Machine"],
  [/\bpulse\s*oximeter\b/i, "Pulse Oximeter"],
  [/\bglucometer\b/i, "Glucometer"],
  [/\bthermometer\b/i, "Thermometer"],
  [/\bstethoscope\b/i, "Stethoscope"],
  [/\becg\b/i, "ECG Machine"],
  [/\bpatient\s*monitor\b/i, "Patient Monitor"],
  [/\bslit\s*lamp\b/i, "Slit Lamp"],
  [/\btrial\s*lens\b/i, "Trial Lens Set"],
  [/\bnebulizer\b/i, "Nebulizer"],
  [/\bventilator\b/i, "Ventilator"],
  [/\bwheelchair\b/i, "Wheelchair"],
  [/\bhospital\s*bed|icu\s*bed\b/i, "Hospital Bed"],
  [/\bsurgical\s*gloves\b/i, "Surgical Gloves"],
  [/\bsyringe\b/i, "Syringe"],
  [/\btest\s*strips?\b/i, "Test Strips"],
  [/\bdefibrillator\b/i, "Defibrillator"],
  [/\binfusion\s*set\b/i, "Infusion Set"],
];

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function getModelTokens(text) {
  return tokenize(text).filter((token) => /\d/.test(token) && token.length >= 3);
}

/**
 * Resolve a clean marketplace/website label for a product.
 */
export function getStoreLabel(product) {
  const supplierText = getFirstNonEmptyText(product?.supplier);
  const safeUrl = getSafeProductUrl(product?.url);
  const icon = getSupplierIcon(supplierText, safeUrl);
  return icon?.label || supplierText || "Verified Store";
}

/**
 * Build a clean search query string for fetching cross-store live listings.
 */
export function buildSearchQueryForProduct(product) {
  const cleaned = String(product?.name || "")
    .replace(/[|()[\],]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.split(" ").slice(0, 7).join(" ");
}

export function hasKnownProductTopic(product) {
  const text = `${product?.name || ""} ${product?.subtitle || ""}`;
  return TOPIC_PATTERNS.some(([pattern]) => pattern.test(text));
}

/**
 * Derive a short product-type heading for the "Similar ... options" section.
 */
export function extractProductTopic(product) {
  const text = `${product?.name || ""} ${product?.subtitle || ""}`;
  for (const [pattern, label] of TOPIC_PATTERNS) {
    if (pattern.test(text)) {
      return label;
    }
  }
  const words = String(product?.name || "")
    .replace(/[|()[\],]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return words.slice(-2).join(" ");
  }
  return words[0] || "Product";
}

/**
 * Extract structured specification rows for the product detail card.
 */
export function extractSpecRows(product) {
  const rows = [];
  const seenLabels = new Set();

  const pushRow = (label, value) => {
    const cleanLabel = String(label || "").trim();
    const cleanValue = String(value || "").trim();
    if (!cleanLabel || !cleanValue) return;
    const key = cleanLabel.toLowerCase();
    if (seenLabels.has(key)) return;
    seenLabels.add(key);
    rows.push({ label: cleanLabel, value: cleanValue });
  };

  if (Array.isArray(product?.specs)) {
    for (const rawSpec of product.specs) {
      const text = String(rawSpec || "").trim();
      if (!text) continue;
      const colonIdx = text.indexOf(":");
      if (colonIdx > 0 && colonIdx < 24) {
        pushRow(text.slice(0, colonIdx), text.slice(colonIdx + 1));
      } else if (/warranty/i.test(text)) {
        pushRow("Warranty", text);
      } else if (/cuff|cm|mm|aperture/i.test(text)) {
        pushRow("Size / Cuff", text);
      } else if (/display|lcd|led|screen/i.test(text)) {
        pushRow("Display", text);
      } else if (/memory|readings/i.test(text)) {
        pushRow("Memory", text);
      } else if (/automatic|manual|portable|upper arm/i.test(text)) {
        pushRow("Type", text);
      } else {
        pushRow(`Spec ${rows.length + 1}`, text);
      }
      if (rows.length >= 5) break;
    }
  }

  if (rows.length < 4 && product?.subtitle) {
    const parts = String(product.subtitle)
      .split(/[·|,]/)
      .map((part) => part.trim())
      .filter(Boolean);
    for (const part of parts) {
      if (rows.length >= 5) break;
      if (/warranty/i.test(part)) {
        pushRow("Warranty", part);
      } else if (/cuff|cm|mm|aperture/i.test(part)) {
        pushRow("Size / Cuff", part);
      } else if (/display|lcd|led|screen/i.test(part)) {
        pushRow("Display", part);
      } else if (/memory|readings/i.test(part)) {
        pushRow("Memory", part);
      } else if (/automatic|manual|portable|upper arm/i.test(part)) {
        pushRow("Type", part);
      } else if (!/delivery|cod|rating/i.test(part)) {
        pushRow(`Feature ${rows.length + 1}`, part);
      }
    }
  }

  pushRow("Supplier", getFirstNonEmptyText(product?.supplier) || getStoreLabel(product));
  if (typeof product?.rating === "number" && Number.isFinite(product.rating)) {
    const reviewPart =
      typeof product?.reviews === "number" && Number.isFinite(product.reviews)
        ? ` (${product.reviews} reviews)`
        : "";
    pushRow("Rating", `${product.rating.toFixed(1)}★${reviewPart}`);
  }
  if (getFirstNonEmptyText(product?.eta)) {
    pushRow("Delivery", product.eta.trim());
  }

  return rows.slice(0, 6);
}

function getCandidateIdentity(product) {
  const url = getSafeProductUrl(product?.url);
  if (url) return url.toLowerCase();
  return `${String(product?.name || "").trim().toLowerCase()}::${getStoreLabel(product).toLowerCase()}`;
}

export function sortSimilarOptions(options, sortMode) {
  const sortByRating = sortMode === "rating";
  return options
    .map((option, index) => {
      const value = option?.product?.[sortByRating ? "rating" : "price_inr"];
      const isValid =
        typeof value === "number" &&
        Number.isFinite(value) &&
        (sortByRating || value > 0);
      return { option, index, value, isValid };
    })
    .sort((a, b) => {
      if (a.isValid !== b.isValid) return a.isValid ? -1 : 1;
      if (a.isValid && a.value !== b.value) {
        return sortByRating ? b.value - a.value : a.value - b.value;
      }
      return a.index - b.index;
    })
    .map(({ option }) => option);
}

/**
 * Partition candidate listings into:
 * - `availablePrices`: same/matching product across stores, ordered by price with `diffInr`
 * - `similarOptions`: alternative products in the same topic/category with `% Cheaper` / `% Costlier`
 */
export function buildPriceCompareData(activeProduct, candidateProducts = []) {
  if (!activeProduct) {
    return { availablePrices: [], similarOptions: [] };
  }

  const activeTokens = new Set(tokenize(activeProduct.name));
  const activeModels = getModelTokens(activeProduct.name);
  const activeTopic = extractProductTopic(activeProduct).toLowerCase();
  const activeTopicKnown = hasKnownProductTopic(activeProduct);
  const activeIdentity = getCandidateIdentity(activeProduct);
  const activeStore = getStoreLabel(activeProduct).toLowerCase();

  const deduped = [activeProduct];
  const seen = new Set([activeIdentity]);
  for (const cand of candidateProducts) {
    if (!cand || !cand.name) continue;
    const id = getCandidateIdentity(cand);
    if (seen.has(id)) continue;
    seen.add(id);
    deduped.push(cand);
  }

  const matchedStores = new Map();
  matchedStores.set(activeStore, activeProduct);
  const similarPool = [];

  for (const cand of deduped.slice(1)) {
    const candTokens = tokenize(cand.name);
    const candSet = new Set(candTokens);
    const candModels = getModelTokens(cand.name);
    const candStore = getStoreLabel(cand).toLowerCase();

    let sharedCount = 0;
    let specificSharedCount = 0;
    for (const token of activeTokens) {
      if (candSet.has(token)) {
        sharedCount += 1;
        if (!GENERIC_TOKENS.has(token)) {
          specificSharedCount += 1;
        }
      }
    }
    const unionCount = new Set([...activeTokens, ...candTokens]).size || 1;
    const jaccard = sharedCount / unionCount;
    const containment = activeTokens.size ? sharedCount / activeTokens.size : 0;
    const sharesModel =
      activeModels.length > 0 &&
      candModels.some((model) => activeModels.includes(model));

    const candTopic = extractProductTopic(cand).toLowerCase();
    const topicMatch = candTopic === activeTopic;

    const isSameProduct =
      (!activeTopicKnown || topicMatch) &&
      (sharesModel || jaccard >= 0.45 || (containment >= 0.65 && sharedCount >= 3));

    if (isSameProduct && !matchedStores.has(candStore)) {
      matchedStores.set(candStore, cand);
      continue;
    }

    const score = (topicMatch ? 10 : 0) + specificSharedCount * 3 + sharedCount + jaccard * 5;
    similarPool.push({ product: cand, score, sharedCount, specificSharedCount, topicMatch });
  }

  const rawAvailable = Array.from(matchedStores.values()).sort((a, b) => {
    const pa = typeof a.price_inr === "number" && a.price_inr > 0 ? a.price_inr : Number.POSITIVE_INFINITY;
    const pb = typeof b.price_inr === "number" && b.price_inr > 0 ? b.price_inr : Number.POSITIVE_INFINITY;
    return pa - pb;
  });

  const pricedAvailable = rawAvailable
    .map((item) => item.price_inr)
    .filter((price) => typeof price === "number" && Number.isFinite(price) && price > 0);
  const lowestAvailable = pricedAvailable.length ? Math.min(...pricedAvailable) : null;

  const availablePrices = rawAvailable.map((item) => {
    const hasPrice =
      typeof item.price_inr === "number" && Number.isFinite(item.price_inr) && item.price_inr > 0;
    const diffInr =
      hasPrice && lowestAvailable !== null ? Math.round(item.price_inr - lowestAvailable) : null;
    const isLowest = hasPrice && lowestAvailable !== null && item.price_inr === lowestAvailable;
    return {
      product: item,
      storeLabel: getStoreLabel(item),
      isLowest,
      diffInr,
      identity: getCandidateIdentity(item),
    };
  });

  const basePrice =
    typeof activeProduct.price_inr === "number" &&
    Number.isFinite(activeProduct.price_inr) &&
    activeProduct.price_inr > 0
      ? activeProduct.price_inr
      : lowestAvailable;

  const rankedSimilar = similarPool
    .filter((entry) =>
      activeTopicKnown ? entry.topicMatch : entry.specificSharedCount >= 1
    )
    .sort((a, b) => b.score - a.score);

  const similarOptions = rankedSimilar.slice(0, 8).map(({ product }) => {
    const hasPrice =
      typeof product.price_inr === "number" &&
      Number.isFinite(product.price_inr) &&
      product.price_inr > 0;
    let deltaLabel = "";
    let deltaType = "neutral";
    if (hasPrice && basePrice) {
      const pct = Math.round(((product.price_inr - basePrice) / basePrice) * 100);
      if (pct < 0) {
        deltaLabel = `${Math.abs(pct)}% Cheaper`;
        deltaType = "cheaper";
      } else if (pct > 0) {
        deltaLabel = `${pct}% Costlier`;
        deltaType = "costlier";
      } else {
        deltaLabel = "Same price";
        deltaType = "same";
      }
    }
    return {
      product,
      storeLabel: getStoreLabel(product),
      deltaLabel,
      deltaType,
      identity: getCandidateIdentity(product),
    };
  });

  return { availablePrices, similarOptions };
}

function scoreBuyCandidate(candidate, minPrice, maxPrice) {
  let score = 0;
  const price = candidate?.price_inr;
  if (typeof price === "number" && Number.isFinite(price) && price > 0) {
    if (minPrice && maxPrice && maxPrice > minPrice) {
      score += ((maxPrice - price) / (maxPrice - minPrice)) * 55;
    } else {
      score += 40;
    }
  } else {
    score -= 20;
  }

  if (typeof candidate?.rating === "number" && candidate.rating > 0) {
    score += (candidate.rating / 5) * 25;
  }
  if (typeof candidate?.reviews === "number" && candidate.reviews > 0) {
    score += (Math.min(candidate.reviews, 5000) / 5000) * 10;
  }

  const etaLower = String(candidate?.eta || "").toLowerCase();
  if (
    etaLower.includes("free") ||
    etaLower.includes("1") ||
    etaLower.includes("2") ||
    etaLower.includes("same")
  ) {
    score += 6;
  } else if (candidate?.eta) {
    score += 3;
  }

  if (typeof candidate?.discount_pct === "number" && candidate.discount_pct > 0) {
    score += (Math.min(candidate.discount_pct, 50) / 50) * 4;
  }

  return score;
}

/**
 * Build a structured buy recommendation comparing the active product against all similar options.
 */
export function generateClientPriceSummary(activeProduct, availablePrices = [], similarOptions = []) {
  if (!activeProduct) return null;

  const candidates = [
    activeProduct,
    ...availablePrices.map((e) => e?.product).filter(Boolean),
    ...similarOptions.map((o) => o?.product).filter(Boolean),
  ];

  const priced = candidates.filter(
    (c) => typeof c?.price_inr === "number" && Number.isFinite(c.price_inr) && c.price_inr > 0
  );
  const minPrice = priced.length ? Math.min(...priced.map((c) => c.price_inr)) : null;
  const maxPrice = priced.length ? Math.max(...priced.map((c) => c.price_inr)) : null;

  let best = activeProduct;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const cand of candidates) {
    const s = scoreBuyCandidate(cand, minPrice, maxPrice);
    if (s > bestScore) {
      bestScore = s;
      best = cand;
    }
  }

  const isSelected =
    best.name === activeProduct.name &&
    getStoreLabel(best) === getStoreLabel(activeProduct) &&
    best.price_inr === activeProduct.price_inr;

  const store = getStoreLabel(best);
  const priceStr = formatPrice(best.price_inr) || "Check price";
  const headline = isSelected
    ? `Buy this listing on ${store} at ${priceStr}`
    : `Best value: ${best.name} on ${store} at ${priceStr}`;

  const reasons = [];
  if (typeof best.price_inr === "number" && best.price_inr > 0) {
    if (
      !isSelected &&
      typeof activeProduct.price_inr === "number" &&
      activeProduct.price_inr > best.price_inr
    ) {
      const diff = Math.round(activeProduct.price_inr - best.price_inr);
      const pct = Math.round((diff / activeProduct.price_inr) * 100);
      reasons.push(
        `Saves ${formatPrice(diff)} (${pct}% cheaper) compared to the selected listing (${formatPrice(activeProduct.price_inr)}).`
      );
    } else if (maxPrice !== null && maxPrice > best.price_inr && priced.length > 1) {
      const diff = Math.round(maxPrice - best.price_inr);
      reasons.push(
        `Offers the strongest price at ${priceStr}, saving up to ${formatPrice(diff)} vs. higher-priced similar options.`
      );
    } else {
      reasons.push(
        `Competitively priced at ${priceStr} across ${priced.length || 1} evaluated store option(s).`
      );
    }
  } else {
    reasons.push(`Available on ${store}; verify live quote before issuing a PO.`);
  }

  if (typeof best.rating === "number" && best.rating > 0) {
    const reviewNote =
      typeof best.reviews === "number" && best.reviews > 0
        ? ` from ${best.reviews.toLocaleString("en-IN")} ratings`
        : "";
    reasons.push(`Strong buyer confidence with a ${best.rating.toFixed(1)}★ rating${reviewNote}.`);
  } else if (best.subtitle) {
    reasons.push(`Key specification match: ${best.subtitle}.`);
  }

  if (best.eta) {
    reasons.push(`Delivery: ${best.eta}.`);
  } else if (typeof best.discount_pct === "number" && best.discount_pct > 0) {
    reasons.push(`Includes ${best.discount_pct}% listed discount.`);
  }

  return {
    recommended_product_name: best.name || "Selected Product",
    recommended_store: store,
    recommended_price_inr: best.price_inr ?? null,
    recommended_url: best.url || "",
    is_selected_product: isSelected,
    headline,
    reasons: reasons.slice(0, 3),
  };
}

/**
 * Find past purchases matching the active product (by model, topic, or non-generic tokens)
 * and compute price delta vs. the current listing.
 */
export function findMatchingPastPurchases(activeProduct, purchases = []) {
  if (!activeProduct || !Array.isArray(purchases) || purchases.length === 0) {
    return [];
  }

  const activeTokens = new Set(tokenize(activeProduct.name));
  const activeModels = getModelTokens(activeProduct.name);
  const activeTopic = extractProductTopic(activeProduct).toLowerCase();
  const activeTopicKnown = hasKnownProductTopic(activeProduct);
  const currentPrice =
    typeof activeProduct.price_inr === "number" &&
    Number.isFinite(activeProduct.price_inr) &&
    activeProduct.price_inr > 0
      ? activeProduct.price_inr
      : null;

  const matches = [];
  for (const purchase of purchases) {
    if (!purchase || !purchase.product_name) continue;
    const candLike = { name: purchase.product_name, subtitle: "" };
    const candTokens = new Set(tokenize(purchase.product_name));
    const candModels = getModelTokens(purchase.product_name);
    const candTopic = extractProductTopic(candLike).toLowerCase();
    const topicMatch = activeTopicKnown && candTopic === activeTopic;
    const sharesModel =
      activeModels.length > 0 &&
      candModels.some((m) => activeModels.includes(m));

    let specificShared = 0;
    for (const token of activeTokens) {
      if (candTokens.has(token) && !GENERIC_TOKENS.has(token)) {
        specificShared += 1;
      }
    }

    const isMatch = activeTopicKnown
      ? topicMatch || sharesModel
      : sharesModel || specificShared >= 1;
    if (!isMatch) continue;

    const unitOrTotal =
      typeof purchase.total_inr === "number" && purchase.total_inr > 0
        ? purchase.total_inr / Math.max(1, Number(purchase.quantity) || 1)
        : Number(purchase.unit_price_inr) || 0;

    let deltaLabel = "";
    let deltaType = "neutral";
    if (currentPrice && unitOrTotal > 0) {
      const pct = Math.round(((unitOrTotal - currentPrice) / currentPrice) * 100);
      if (pct < 0) {
        deltaLabel = `${Math.abs(pct)}% Cheaper`;
        deltaType = "cheaper";
      } else if (pct > 0) {
        deltaLabel = `${pct}% Costlier`;
        deltaType = "costlier";
      } else {
        deltaLabel = "Same price";
        deltaType = "same";
      }
    }

    matches.push({
      purchase,
      score: (sharesModel ? 20 : 0) + (topicMatch ? 10 : 0) + specificShared * 3,
      deltaLabel,
      deltaType,
    });
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, 6);
}
