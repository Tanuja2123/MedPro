const STORAGE_PREFIX = "medprocure-copilot-chats";

function getStorageKey(userEmail) {
  const normalized = (userEmail || "").trim().toLowerCase();
  return normalized ? `${STORAGE_PREFIX}:${normalized}` : STORAGE_PREFIX;
}

export function loadChats(userEmail) {
  const storedChats = window.localStorage.getItem(getStorageKey(userEmail));
  if (!storedChats) return [];

  const parsedChats = JSON.parse(storedChats);
  if (!Array.isArray(parsedChats)) {
    throw new Error("Saved chat history has an unsupported format.");
  }

  return parsedChats.filter(
    (chat) =>
      chat &&
      typeof chat.id === "string" &&
      typeof chat.title === "string" &&
      Array.isArray(chat.messages)
  );
}

export function saveChats(chats, userEmail) {
  window.localStorage.setItem(getStorageKey(userEmail), JSON.stringify(chats));
}
