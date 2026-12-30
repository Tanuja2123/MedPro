const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

function authHeaders(userEmail) {
  return {
    Accept: "application/json",
    ...(userEmail ? { "X-User-Email": userEmail } : {}),
  };
}

export async function postChatMessage(sessionId, message, userEmail) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(userEmail),
      },
      body: JSON.stringify({
        session_id: sessionId || null,
        message,
      }),
    });
  } catch {
    throw new Error(
      `Could not connect to the chat service at ${API_BASE_URL}.`
    );
  }

  if (!response.ok) {
    throw new Error(
      `Chat service returned ${response.status} ${response.statusText}.`
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("Chat service returned an invalid JSON response.");
  }

  if (
    !data ||
    typeof data.session_id !== "string" ||
    !data.session_id.trim() ||
    typeof data.reply !== "string"
  ) {
    throw new Error("Chat service response is missing session_id or reply.");
  }

  return {
    ...data,
    cards: Array.isArray(data.cards)
      ? data.cards.filter((card) => card && typeof card === "object")
      : [],
    sources: Array.isArray(data.sources)
      ? data.sources.filter((source) => typeof source === "string")
      : [],
    followups: Array.isArray(data.followups)
      ? data.followups.filter((followup) => typeof followup === "string")
      : [],
  };
}

export async function fetchChats(userEmail) {
  const response = await fetch(`${API_BASE_URL}/api/chats`, {
    headers: authHeaders(userEmail),
  });
  if (!response.ok) {
    throw new Error(`Failed to load chat sessions (${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

export async function fetchChatDetail(sessionId, userEmail) {
  const response = await fetch(
    `${API_BASE_URL}/api/chats/${encodeURIComponent(sessionId)}`,
    { headers: authHeaders(userEmail) }
  );
  if (!response.ok) {
    throw new Error(`Failed to load chat messages (${response.status}).`);
  }
  return response.json();
}
