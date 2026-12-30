const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

function authHeaders(userEmail) {
  return {
    Accept: "application/json",
    ...(userEmail ? { "X-User-Email": userEmail } : {}),
  };
}

export async function fetchFavourites(userEmail) {
  const response = await fetch(`${API_BASE_URL}/api/favourites`, {
    headers: authHeaders(userEmail),
  });
  if (!response.ok) {
    throw new Error(`Failed to load favourites (${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

export async function addFavourite(productKey, product, userEmail) {
  const response = await fetch(`${API_BASE_URL}/api/favourites`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(userEmail),
    },
    body: JSON.stringify({
      product_key: productKey,
      product: {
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
      },
    }),
  });
  if (!response.ok) {
    throw new Error(`Failed to save favourite (${response.status}).`);
  }
  return response.json();
}

export async function removeFavourite(productKey, userEmail) {
  const response = await fetch(
    `${API_BASE_URL}/api/favourites?product_key=${encodeURIComponent(productKey)}`,
    {
      method: "DELETE",
      headers: authHeaders(userEmail),
    }
  );
  if (!response.ok) {
    throw new Error(`Failed to remove favourite (${response.status}).`);
  }
  return response.json();
}
