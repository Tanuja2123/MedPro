import { useEffect, useRef } from "react";
import ChatMessage from "../ChatMessage/ChatMessage";
import "./ChatConversation.css";

export default function ChatConversation({
  chat,
  firstName,
  onFollowup,
  sending,
  requestError,
  storageError,
  favouriteKeys,
  onToggleFavorite,
  compareKeys,
  getProductKey,
  onToggleCompare,
  onSelectProduct,
}) {
  const bottomRef = useRef(null);
  const messages = chat?.messages || [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, requestError]);

  return (
    <div className="conversation-scroll">
      {messages.length === 0 ? (
        <div className="chat-welcome">
          <span className="welcome-mark" aria-hidden="true">
            <span />
          </span>
          <h2>Good afternoon, {firstName} — what are we sourcing today?</h2>
          <p>
            Compare medical instruments, benchmark supplier pricing, and save
            products or vendors directly from chat.
          </p>
        </div>
      ) : (
        <div className="conversation-content" aria-live="polite">
          {messages.map((message) => (
            <ChatMessage
              key={message.id}
              message={message}
              onFollowup={onFollowup}
              favouriteKeys={favouriteKeys}
              onToggleFavorite={onToggleFavorite}
              compareKeys={compareKeys}
              getProductKey={getProductKey}
              onToggleCompare={onToggleCompare}
              onSelectProduct={onSelectProduct}
            />
          ))}
          {sending && (
            <div
              className="assistant-message typing-indicator"
              role="status"
              aria-label="Thinking"
            >
              <span>Thinking</span>
              <span className="typing-indicator-dots" aria-hidden="true">
                <span>.</span>
                <span>.</span>
                <span>.</span>
              </span>
            </div>
          )}
        </div>
      )}
      {requestError && (
        <div className="chat-error" role="alert">
          <strong>We couldn&apos;t get a response.</strong>
          <span>{requestError}</span>
        </div>
      )}
      {storageError && (
        <div className="storage-warning" role="status">
          {storageError}
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
