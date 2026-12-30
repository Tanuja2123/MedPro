import { useEffect, useRef, useState } from "react";
import SendIcon from "@mui/icons-material/Send";
import "./ChatComposer.css";

export default function ChatComposer({ onSend, sending, prefillRequest = null }) {
  const [message, setMessage] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (!prefillRequest?.text) return;
    setMessage(prefillRequest.text);
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        const len = prefillRequest.text.length;
        el.setSelectionRange(len, len);
      }
    });
  }, [prefillRequest]);

  const handleSubmit = (event) => {
    event.preventDefault();
    const value = message.trim();
    if (!value || sending) return;
    setMessage("");
    onSend(value);
  };

  return (
    <div className="composer-dock">
      <form className="composer" onSubmit={handleSubmit}>
        <textarea
          ref={inputRef}
          aria-label="Message MedProcure Copilot"
          placeholder="Ask about medical supplies, specifications, or supplier pricing..."
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form.requestSubmit();
            }
          }}
          rows={1}
          disabled={sending}
        />
        <button
          className="send-button"
          type="submit"
          disabled={!message.trim() || sending}
          aria-label={sending ? "Sending message" : "Send message"}
          title={sending ? "Sending..." : "Send"}
        >
          <SendIcon fontSize="small" />
        </button>
      </form>
      <p className="composer-note">
        MedProcure Copilot can make mistakes. Verify supplier details before
        purchasing.
      </p>
    </div>
  );
}
