const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

function authHeaders(userEmail) {
  return {
    Accept: "application/json",
    ...(userEmail ? { "X-User-Email": userEmail } : {}),
  };
}

export async function fetchPurchases(userEmail) {
  const response = await fetch(`${API_BASE_URL}/api/purchases`, {
    headers: authHeaders(userEmail),
  });
  if (!response.ok) {
    throw new Error(`Failed to load purchases (${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

export async function fetchSimilarPurchases(productName, userEmail, limit = 6) {
  const params = new URLSearchParams({
    product_name: productName,
    limit: String(limit),
  });
  const response = await fetch(`${API_BASE_URL}/api/purchases/similar?${params.toString()}`, {
    headers: authHeaders(userEmail),
  });
  if (!response.ok) {
    throw new Error(`Failed to load similar purchases (${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

export async function uploadInvoicePdf(file, userEmail) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/api/purchases/upload-invoice`, {
    method: "POST",
    headers: authHeaders(userEmail),
    body: formData,
  });

  if (!response.ok) {
    let detail = `Invoice upload failed (${response.status}).`;
    try {
      const errData = await response.json();
      if (errData?.detail) detail = errData.detail;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(detail);
  }
  return response.json();
}

export async function fetchPurchasePdfBlobUrl(purchaseId, userEmail) {
  const response = await fetch(
    `${API_BASE_URL}/api/purchases/${encodeURIComponent(purchaseId)}/pdf`,
    {
      headers: {
        ...(userEmail ? { "X-User-Email": userEmail } : {}),
      },
    }
  );
  if (!response.ok) {
    throw new Error(`Could not load bill PDF (${response.status}).`);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export async function deletePurchase(purchaseId, userEmail) {
  const response = await fetch(
    `${API_BASE_URL}/api/purchases/${encodeURIComponent(purchaseId)}`,
    {
      method: "DELETE",
      headers: authHeaders(userEmail),
    }
  );
  if (!response.ok) {
    throw new Error(`Failed to delete purchase (${response.status}).`);
  }
  return response.json();
}

export async function fetchDraftOrders(userEmail) {
  const response = await fetch(`${API_BASE_URL}/api/purchases/drafts`, {
    headers: authHeaders(userEmail),
  });
  if (!response.ok) {
    throw new Error(`Failed to load draft orders (${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

export async function saveDraftOrder(payload, userEmail) {
  const response = await fetch(`${API_BASE_URL}/api/purchases/drafts`, {
    method: "POST",
    headers: {
      ...authHeaders(userEmail),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`Failed to save draft order (${response.status}).`);
  }
  return response.json();
}
