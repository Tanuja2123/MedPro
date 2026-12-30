import ReactMarkdown from "react-markdown";
import ProductCard from "../ProductCard/ProductCard";
import "./ChatMessage.css";

export default function ChatMessage({
  message,
  onFollowup,
  favouriteKeys,
  onToggleFavorite,
  compareKeys,
  getProductKey,
  onToggleCompare,
  onSelectProduct,
}) {
  if (message.role === "user") {
    return (
      <article className="message-row user-message">
        <div className="user-message-bubble">{message.content}</div>
      </article>
    );
  }

  const cards = Array.isArray(message.cards) ? message.cards : [];
  const sources = Array.isArray(message.sources) ? message.sources : [];
  const followups = Array.isArray(message.followups) ? message.followups : [];

  return (
    <article className="message-row assistant-message">
      <div className="assistant-mark" aria-hidden="true">
        <span />
      </div>
      <div className="assistant-message-body">
        <div className="assistant-reply markdown-content">
          <ReactMarkdown>{message.content}</ReactMarkdown>
        </div>

        {cards.length > 0 && (
          <section className="results-section" aria-label="Recommended products">
            <h3>Recommended products</h3>
            <div className="product-card-grid">
              {cards.map((card, index) => {
                const key = getProductKey ? getProductKey(card) : `${card.name || "product"}-${index}`;
                return (
                  <ProductCard
                    key={`${key}-${index}`}
                    product={card}
                    isFavorite={favouriteKeys ? favouriteKeys.has(key) : undefined}
                    onToggleFavorite={onToggleFavorite}
                    isCompared={compareKeys ? compareKeys.has(key) : undefined}
                    onToggleCompare={onToggleCompare}
                    onSelectProduct={onSelectProduct}
                  />
                );
              })}
            </div>
          </section>
        )}

        {followups.length > 0 && (
          <section className="followups-section" aria-label="Suggested follow-ups">
            <h3>Continue exploring</h3>
            <div className="followup-list">
              {followups.map((followup, index) => (
                <button
                  className="followup-button"
                  key={`${followup}-${index}`}
                  onClick={() => onFollowup(followup)}
                >
                  {followup}
                </button>
              ))}
            </div>
          </section>
        )}

        {sources.length > 0 && (
          <section className="sources-section" aria-label="Sources">
            <h3>Sources</h3>
            <ul>
              {sources.map((source, index) => (
                <li key={`${source}-${index}`}>{source}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}
