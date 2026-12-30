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
const { default: ChatConversation } = await vite.ssrLoadModule(
  "/src/components/ChatConversation/ChatConversation.jsx"
);
const chatCss = readFileSync(
  new URL("../src/components/ChatConversation/ChatConversation.css", import.meta.url),
  "utf8"
);
after(() => vite.close());

const baseProps = {
  chat: {
    messages: [{ id: "user-message", role: "user", content: "Find gloves" }],
  },
  firstName: "Pooja",
  onFollowup() {},
  requestError: "",
  storageError: "",
  favouriteKeys: new Set(),
  onToggleFavorite() {},
  compareKeys: new Set(),
  getProductKey: (product) => product.name,
  onToggleCompare() {},
};

function render(element) {
  return renderToStaticMarkup(element);
}

test("shows the accessible Thinking status and three dots while sending", () => {
  const html = render(
    React.createElement(ChatConversation, { ...baseProps, sending: true })
  );

  assert.match(html, /class="assistant-message typing-indicator" role="status"/);
  assert.match(html, /Thinking/);
  assert.match(html, /class="typing-indicator-dots" aria-hidden="true"/);
  assert.equal((html.match(/<span>\.<\/span>/g) || []).length, 3);
});

test("hides the Thinking status when not sending", () => {
  const html = render(
    React.createElement(ChatConversation, { ...baseProps, sending: false })
  );

  assert.doesNotMatch(html, /typing-indicator|Thinking/);
});

test("animates the dots and disables animation for reduced motion", () => {
  assert.match(
    chatCss,
    /\.typing-indicator-dots span\s*\{[^}]*animation:\s*chat-thinking-pulse 1\.2s ease-in-out infinite/s
  );
  assert.match(chatCss, /\.typing-indicator-dots span:nth-child\(2\)\s*\{[^}]*animation-delay:\s*0\.18s/s);
  assert.match(chatCss, /\.typing-indicator-dots span:nth-child\(3\)\s*\{[^}]*animation-delay:\s*0\.36s/s);
  assert.match(
    chatCss,
    /@media \(prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\.typing-indicator-dots span\s*\{[^}]*animation:\s*none/s
  );
});
