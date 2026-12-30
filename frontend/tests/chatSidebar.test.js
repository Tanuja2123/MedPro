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
const { default: ChatSidebar } = await vite.ssrLoadModule(
  "/src/components/ChatSidebar/ChatSidebar.jsx"
);
const sidebarCss = readFileSync(
  new URL("../src/components/ChatSidebar/ChatSidebar.css", import.meta.url),
  "utf8"
);
after(() => vite.close());

const baseProps = {
  accountName: "Pooja Panchmani",
  accountUsername: "pooja@example.com",
  accountInitials: "PP",
  accountExpanded: false,
  onAccountToggle() {},
  onSignOut() {},
  activeSection: "Explore",
  workspaceSections: [
    { id: "Explore", label: "Product Intelligence" },
    { id: "Comparisons", label: "Product Comparison" },
    { id: "Suppliers", label: "Supplier Discovery" },
    { id: "Favourites", label: "Favourites" },
    { id: "Purchases", label: "Procurement Spend" },
  ],
  onSectionSelect() {},
  chats: [],
  activeChatId: null,
  onChatSelect() {},
  onNewChat() {},
  sidebarOpen: true,
  onSidebarToggle() {},
};

function render(props) {
  return renderToStaticMarkup(
    React.createElement(ChatSidebar, { ...baseProps, ...props })
  );
}

test("keeps the expanded workspace and Chats controls", () => {
  const html = render({});

  assert.match(html, /class="sidebar"/);
  assert.match(html, /class="brand-lockup sidebar-brand"/);
  assert.match(
    html,
    /<span class="brand-name">MedProcure Copilot<\/span><button type="button" class="sidebar-toggle" aria-label="Collapse sidebar" aria-expanded="true"/
  );
  assert.doesNotMatch(html, /class="sidebar-brand-expand-toggle"/);
  assert.match(html, />Workspace<\/h2>/);
  assert.match(html, />Chats<\/span>/);
  assert.match(html, /aria-label="Start a new chat"/);
  assert.match(html, /aria-label="Expand chats"/);
});

test("renders an accessible 64px icon rail when collapsed", () => {
  const html = render({ sidebarOpen: false });

  assert.match(html, /class="sidebar is-collapsed"/);
  assert.doesNotMatch(html, /class="sidebar is-hidden"/);
  assert.match(
    html,
    /<button type="button" class="sidebar-brand-expand-toggle" aria-label="Expand sidebar" aria-expanded="false"/
  );
  assert.match(
    html,
    /class="sidebar-rail-new-chat"[^>]*aria-label="Start a new chat"/
  );
  assert.match(
    html,
    /<footer class="account-footer"><button type="button" class="sidebar-rail-new-chat"[^>]*>[\s\S]*?<\/button><button class="account-trigger"/
  );
  assert.match(html, /aria-label="Product Intelligence"/);
  assert.match(html, /aria-label="Product Comparison"/);
  assert.match(html, /aria-label="Supplier Discovery"/);
  assert.match(html, /aria-label="Favourites"/);
  assert.match(html, /aria-label="Procurement Spend"/);
  assert.match(sidebarCss, /\.sidebar\.is-collapsed\s*\{[^}]*width:\s*64px/s);
  assert.match(
    sidebarCss,
    /\.sidebar\.is-collapsed\s+\.sidebar-navigation\s+\.navigation-item\s+span\s*\{[^}]*display:\s*none/s
  );
  assert.match(
    sidebarCss,
    /\.sidebar\.is-collapsed\s+\.sidebar-brand-expand-toggle:hover\s+\.copilot-mark,\s*\.sidebar\.is-collapsed\s+\.sidebar-brand-expand-toggle:focus-visible\s+\.copilot-mark\s*\{[^}]*display:\s*none/s
  );
  assert.match(
    sidebarCss,
    /\.sidebar\.is-collapsed\s+\.sidebar-brand-expand-toggle:hover\s+\.sidebar-toggle-panel-icon,\s*\.sidebar\.is-collapsed\s+\.sidebar-brand-expand-toggle:focus-visible\s+\.sidebar-toggle-panel-icon\s*\{[^}]*display:\s*block/s
  );
});

test("keeps account details available from the collapsed rail", () => {
  const html = render({ sidebarOpen: false, accountExpanded: true });

  assert.match(html, /class="account-details" id="account-details">/);
  assert.match(
    sidebarCss,
    /\.sidebar\.is-collapsed\s+\.account-details:not\(\[hidden\]\)\s*\{[^}]*position:\s*absolute/s
  );
});
