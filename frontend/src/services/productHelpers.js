import amazonIcon from "../assets/supplier-icons/amazon.png";
import apolloIcon from "../assets/supplier-icons/apollo.png";
import exportersindiaIcon from "../assets/supplier-icons/exportersindia.webp";
import flipkartIcon from "../assets/supplier-icons/flipkart.png";
import indiamartIcon from "../assets/supplier-icons/indiamart.png";
import medikabazaarIcon from "../assets/supplier-icons/medikaBazaar.png";
import moglixIcon from "../assets/supplier-icons/moglix.png";
import tata1mgIcon from "../assets/supplier-icons/tata1mg.png";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 0,
});

export const SUPPLIER_ICONS = [
  {
    match: /\bamazon(?:\.in|\.com)?\b/i,
    host: "amazon.",
    src: amazonIcon,
    label: "Amazon",
    baseUrl: "https://www.amazon.in",
  },
  {
    match: /\bapollo(?:\s*pharmacy)?\b/i,
    host: "apollopharmacy.",
    src: apolloIcon,
    label: "Apollo Pharmacy",
    baseUrl: "https://www.apollopharmacy.in",
  },
  {
    match: /\bflipkart\b/i,
    host: "flipkart.",
    src: flipkartIcon,
    label: "Flipkart",
    baseUrl: "https://www.flipkart.com",
  },
  {
    match: /\bindiamart\b/i,
    host: "indiamart.",
    src: indiamartIcon,
    label: "IndiaMART",
    baseUrl: "https://www.indiamart.com",
  },
  {
    match: /\bmedika\s*bazaar\b/i,
    host: "medikabazaar.",
    src: medikabazaarIcon,
    label: "Medikabazaar",
    baseUrl: "https://www.medikabazaar.com",
  },
  {
    match: /\bmoglix\b/i,
    host: "moglix.",
    src: moglixIcon,
    label: "Moglix",
    baseUrl: "https://www.moglix.com",
  },
  {
    match: /(?:\btata\s*)?1mg\b/i,
    host: "1mg.",
    src: tata1mgIcon,
    label: "Tata 1mg",
    baseUrl: "https://www.1mg.com",
  },
  {
    match: /\bexporters\s*india\b/i,
    host: "exportersindia.",
    src: exportersindiaIcon,
    label: "ExportersIndia",
    baseUrl: "https://www.exportersindia.com",
  },
];

/**
 * Validate a product URL and allow only http/https schemes.
 */
export function getSafeProductUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();
  const normalized = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;
  try {
    const parsed = new URL(normalized);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

/**
 * Resolve the direct website URL for a product's store (e.g. https://www.amazon.in),
 * falling back to the product's own safe URL for unrecognized stores.
 */
export function getStoreWebsiteUrl(product) {
  const supplier = getFirstNonEmptyText(product?.supplier);
  const safeUrl = getSafeProductUrl(product?.url);
  const icon = getSupplierIcon(supplier, safeUrl);
  return icon?.baseUrl || safeUrl || null;
}

/**
 * Resolve the direct external URL to buy a product on its store website,
 * falling back to the known marketplace homepage if the listing URL is missing.
 */
export function getStoreBuyUrl(product) {
  const direct = getSafeProductUrl(product?.url);
  if (direct) return direct;
  const supplier = getFirstNonEmptyText(product?.supplier);
  const icon = getSupplierIcon(supplier, null);
  return icon?.baseUrl || null;
}

/**
 * Format an INR numeric price for display.
 */
export function formatPrice(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return `₹${inrFormatter.format(value)}`;
}

/**
 * Return the first trimmed non-empty string argument.
 */
export function getFirstNonEmptyText(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return "";
}

export function sortLiveProducts(products, sortMode) {
  const sortByPrice = sortMode === "price";
  return products
    .map((product, index) => {
      const value = product?.[sortByPrice ? "price_inr" : "rating"];
      const isValid =
        typeof value === "number" &&
        Number.isFinite(value) &&
        (!sortByPrice || value > 0);
      const reviewCount =
        typeof product?.reviews === "number" &&
        Number.isFinite(product.reviews) &&
        product.reviews >= 0
          ? product.reviews
          : 0;
      return { product, index, value, isValid, reviewCount };
    })
    .sort((a, b) => {
      if (a.isValid !== b.isValid) return a.isValid ? -1 : 1;
      if (a.isValid && a.value !== b.value) {
        return sortByPrice ? a.value - b.value : b.value - a.value;
      }
      if (!sortByPrice && a.isValid && a.reviewCount !== b.reviewCount) {
        return b.reviewCount - a.reviewCount;
      }
      return a.index - b.index;
    })
    .map(({ product }) => product);
}

/**
 * Resolve a known Indian marketplace icon from supplier text or product URL.
 */
export function getSupplierIcon(supplierText, productUrl) {
  if (supplierText) {
    const byName = SUPPLIER_ICONS.find((entry) => entry.match.test(supplierText));
    if (byName) return byName;
  }
  if (productUrl) {
    try {
      const host = new URL(productUrl).hostname.toLowerCase();
      const byHost = SUPPLIER_ICONS.find((entry) => host.includes(entry.host));
      if (byHost) return byHost;
    } catch {
      return null;
    }
  }
  return null;
}
