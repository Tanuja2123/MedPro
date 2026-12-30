import { useState } from "react";
import AddIcon from "@mui/icons-material/Add";
import BorderColorOutlinedIcon from "@mui/icons-material/BorderColorOutlined";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import CompareArrowsIcon from "@mui/icons-material/CompareArrowsOutlined";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorderOutlined";
import Inventory2Icon from "@mui/icons-material/Inventory2Outlined";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLongOutlined";
import StorefrontIcon from "@mui/icons-material/StorefrontOutlined";
import SidebarToggleIcon from "../SidebarToggleIcon";
import "./ChatSidebar.css";

const WORKSPACE_SECTION_ICONS = {
  Explore: Inventory2Icon,
  Comparisons: CompareArrowsIcon,
  Suppliers: StorefrontIcon,
  Favourites: FavoriteBorderIcon,
  Purchases: ReceiptLongIcon,
};

export default function ChatSidebar({
  accountName,
  accountUsername,
  accountInitials,
  accountExpanded,
  onAccountToggle,
  onSignOut,
  activeSection,
  workspaceSections,
  onSectionSelect,
  chats,
  activeChatId,
  onChatSelect,
  onNewChat,
  sidebarOpen,
  onSidebarToggle,
}) {
  const [chatsExpanded, setChatsExpanded] = useState(false);

  return (
    <aside
      className={`sidebar${sidebarOpen ? "" : " is-collapsed"}`}
      id="main-sidebar"
      aria-label="Main navigation"
    >
      <div className="brand-lockup sidebar-brand">
        {sidebarOpen ? (
          <span className="copilot-mark" aria-hidden="true">
            <span />
          </span>
        ) : (
          <button
            type="button"
            className="sidebar-brand-expand-toggle"
            onClick={onSidebarToggle}
            aria-label="Expand sidebar"
            aria-expanded={false}
            aria-controls="main-sidebar"
            title="Expand sidebar"
          >
            <span className="copilot-mark" aria-hidden="true">
              <span />
            </span>
            <SidebarToggleIcon className="sidebar-toggle-panel-icon" />
          </button>
        )}
        <span className="brand-name">MedProcure Copilot</span>
        {sidebarOpen && (
          <button
            type="button"
            className="sidebar-toggle"
            onClick={onSidebarToggle}
            aria-label="Collapse sidebar"
            aria-expanded
            aria-controls="main-sidebar"
            title="Collapse sidebar"
          >
            <SidebarToggleIcon />
          </button>
        )}
      </div>

      <nav className="sidebar-navigation" aria-label="Workspace">
        <h2 className="sidebar-label">Workspace</h2>
        {workspaceSections.map((section) => {
          const id = typeof section === "string" ? section : section.id;
          const label = typeof section === "string" ? section : section.label;
          const SectionIcon = WORKSPACE_SECTION_ICONS[id];
          return (
            <button
              className={`navigation-item${activeSection === id ? " is-active" : ""}`}
              key={id}
              onClick={() => onSectionSelect(id)}
              aria-label={sidebarOpen ? undefined : label}
              aria-current={activeSection === id ? "page" : undefined}
              title={sidebarOpen ? undefined : label}
            >
              {SectionIcon && <SectionIcon fontSize="small" aria-hidden="true" />}
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <section className="chat-history" aria-label="Chat history">
        <div id="chat-history-content" hidden={!chatsExpanded}>
          {chats.length === 0 ? (
            <p className="chat-history-empty">Your conversations will appear here.</p>
          ) : (
            <div className="chat-history-list">
              {chats.map((chat) => (
                <button
                  className={`chat-history-item${activeChatId === chat.id && activeSection === "Chat" ? " is-active" : ""}`}
                  key={chat.id}
                  title={chat.title}
                  onClick={() => onChatSelect(chat.id)}
                  aria-current={
                    activeChatId === chat.id && activeSection === "Chat"
                      ? "page"
                      : undefined
                  }
                >
                  <ChatBubbleOutlineIcon fontSize="small" aria-hidden="true" />
                  <span>{chat.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <h2 className="sidebar-label chat-history-heading">
          <span>Chats</span>
          <button
            type="button"
            className="chat-history-new-chat"
            aria-label="Start a new chat"
            title="New chat"
            onClick={onNewChat}
          >
            <AddIcon fontSize="small" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="chat-history-toggle"
            aria-expanded={chatsExpanded}
            aria-controls="chat-history-content"
            aria-label={chatsExpanded ? "Collapse chats" : "Expand chats"}
            onClick={() => setChatsExpanded((expanded) => !expanded)}
          >
            <ChevronRightIcon
              className={`chat-history-chevron${chatsExpanded ? " is-expanded" : ""}`}
              fontSize="small"
              aria-hidden="true"
            />
          </button>
        </h2>
      </section>

      <footer className="account-footer">
        <button
          type="button"
          className="sidebar-rail-new-chat"
          aria-label="Start a new chat"
          title="New chat"
          onClick={onNewChat}
        >
          <BorderColorOutlinedIcon aria-hidden="true" />
        </button>
        <button
          className="account-trigger"
          onClick={onAccountToggle}
          aria-label={sidebarOpen ? undefined : accountName}
          aria-expanded={accountExpanded}
          aria-controls="account-details"
          title={sidebarOpen ? undefined : accountName}
        >
          <span className="account-avatar" aria-hidden="true">
            {accountInitials}
          </span>
          <span className="account-name">{accountName}</span>
        </button>
        <div
          className="account-details"
          id="account-details"
          hidden={!accountExpanded}
        >
          <span className="account-id">{accountUsername}</span>
          <button className="sign-out-button" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </footer>
    </aside>
  );
}
