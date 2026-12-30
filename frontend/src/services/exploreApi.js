const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

function authHeaders(userEmail) {
  return {
    Accept: "application/json",
    ...(userEmail ? { "X-User-Email": userEmail } : {}),
  };
}

export async function fetchExploreCatalog(userEmail, { refresh = false, category = "" } = {}) {
  const params = new URLSearchParams();
  if (refresh) params.set("refresh", "true");
  if (category) params.set("category", category);
  const qs = params.toString();
  const response = await fetch(`${API_BASE_URL}/api/explore${qs ? `?${qs}` : ""}`, {
    headers: authHeaders(userEmail),
  });
  if (!response.ok) {
    throw new Error(`Failed to load explore catalog (${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data?.categories) ? data.categories : [];
}

export async function searchExploreLive(query, userEmail) {
  const response = await fetch(`${API_BASE_URL}/api/explore/search`, {
    method: "POST",
    headers: {
      ...authHeaders(userEmail),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || `Live search failed (${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data?.items) ? data.items : [];
}

export async function fetchExistingProducts(userEmail) {
  const response = await fetch(`${API_BASE_URL}/api/explore/static`, {
    headers: authHeaders(userEmail),
  });
  if (!response.ok) {
    throw new Error(`Failed to load existing products (${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data?.items) ? data.items : [];
}

export async function fetchPriceCompareSummary(
  { selectedProduct, similarOptions = [] },
  userEmail
) {
  const response = await fetch(`${API_BASE_URL}/api/explore/price-summary`, {
    method: "POST",
    headers: {
      ...authHeaders(userEmail),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      selected_product: selectedProduct,
      similar_options: similarOptions,
    }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || `Price summary failed (${response.status}).`);
  }
  return response.json();
}
