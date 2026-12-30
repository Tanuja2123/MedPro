const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

function authHeaders(userEmail) {
  return {
    Accept: "application/json",
    ...(userEmail ? { "X-User-Email": userEmail } : {}),
  };
}

function normalizeProductPayload(product) {
  return {
    name: product.name || "Procurement item",
    subtitle: product.subtitle || "",
    supplier: product.supplier || "",
    price_inr: typeof product.price_inr === "number" ? product.price_inr : null,
    mrp_inr: typeof product.mrp_inr === "number" ? product.mrp_inr : null,
    discount_pct: typeof product.discount_pct === "number" ? product.discount_pct : null,
    rating: typeof product.rating === "number" ? product.rating : null,
    reviews: typeof product.reviews === "number" ? product.reviews : null,
    eta: product.eta || "",
    url: product.url || "",
    tag: product.tag || "",
  };
}

export async function compareProducts(items, title = null, userEmail = "") {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/compare`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(userEmail),
      },
      body: JSON.stringify({
        title,
        items: items.map(normalizeProductPayload),
      }),
    });
  } catch {
    throw new Error(`Could not connect to comparison service at ${API_BASE_URL}.`);
  }

  if (!response.ok) {
    throw new Error(`Comparison service returned ${response.status} ${response.statusText}.`);
  }

  return response.json();
}

export async function fetchComparisons(userEmail = "") {
  const response = await fetch(`${API_BASE_URL}/api/comparisons`, {
    headers: authHeaders(userEmail),
  });
  if (!response.ok) {
    throw new Error(`Failed to load comparisons (${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

export async function deleteComparison(comparisonId, userEmail = "") {
  const response = await fetch(`${API_BASE_URL}/api/comparisons/${encodeURIComponent(comparisonId)}`, {
    method: "DELETE",
    headers: authHeaders(userEmail),
  });
  if (!response.ok) {
    throw new Error(`Failed to delete comparison (${response.status}).`);
  }
  return response.json();
}
