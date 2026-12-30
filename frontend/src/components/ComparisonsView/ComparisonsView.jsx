import { useEffect, useRef, useState } from "react";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import Button from "@mui/material/Button";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CircularProgress from "@mui/material/CircularProgress";
import DeleteIcon from "@mui/icons-material/Delete";
import FavoriteIcon from "@mui/icons-material/Favorite";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import IconButton from "@mui/material/IconButton";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import {
  formatPrice,
  getFirstNonEmptyText,
  getSafeProductUrl,
} from "../../services/productHelpers";
import "./ComparisonsView.css";

const PRODUCT_COLUMN_MIN_WIDTH = 280;
const CATEGORY_COLUMN_MIN_WIDTH = 220;

function defaultGetProductKey(product) {
  return `${product?.name || "item"}::${product?.supplier || ""}`;
}

function formatSavedDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function getMatrixFallback(matrix, productIndex, pattern) {
  const row = matrix.find((entry) => pattern.test(entry?.attribute || ""));
  const value = row?.values?.[productIndex];
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function ComparisonProductCard({
  item,
  productIndex,
  matrix,
  isWinner,
  isFavorite: controlledFavorite,
  onToggleFavourite,
}) {
  const [localFavorite, setLocalFavorite] = useState(false);
  const isFavorite =
    typeof controlledFavorite === "boolean" ? controlledFavorite : localFavorite;

  const productUrl = getSafeProductUrl(item.url);

  const formattedPrice =
    formatPrice(item.price_inr) ||
    getMatrixFallback(matrix, productIndex, /price/i) ||
    "—";

  const mrpFormatted = formatPrice(item.mrp_inr);
  const hasDiscount =
    typeof item.discount_pct === "number" &&
    Number.isFinite(item.discount_pct) &&
    item.discount_pct > 0;
  const fallbackMrpDiscount =
    !mrpFormatted && !hasDiscount
      ? getMatrixFallback(matrix, productIndex, /mrp|discount/i)
      : "";

  const hasRating =
    typeof item.rating === "number" && Number.isFinite(item.rating);
  const hasReviews =
    typeof item.reviews === "number" && Number.isFinite(item.reviews);
  const ratingFallback = hasRating
    ? ""
    : getMatrixFallback(matrix, productIndex, /rating/i);

  const etaText = getFirstNonEmptyText(item.eta);
  const subtitleText = getFirstNonEmptyText(item.subtitle);
  const highlightLabel = etaText ? "Delivery" : subtitleText ? "Specs" : "Details";
  const highlightText =
    etaText ||
    subtitleText ||
    getMatrixFallback(matrix, productIndex, /delivery|eta|spec/i) ||
    "Standard procurement listing";

  const handleFavoriteClick = () => {
    if (onToggleFavourite) {
      onToggleFavourite(item);
    } else {
      setLocalFavorite((prev) => !prev);
    }
  };

  return (
    <article
      className={`comparison-product-card${isWinner ? " is-winner" : ""}`}
    >
      <div className="comparison-card-top">
        <IconButton
          className="comparison-card-favorite-btn"
          size="small"
          title={isFavorite ? "Remove from favourites" : "Add to favourites"}
          aria-label={isFavorite ? "Remove from favourites" : "Add to favourites"}
          aria-pressed={isFavorite}
          onClick={handleFavoriteClick}
        >
          {isFavorite ? (
            <FavoriteIcon fontSize="small" />
          ) : (
            <FavoriteBorderIcon fontSize="small" />
          )}
        </IconButton>
      </div>

      <h4
        className="comparison-card-title"
        title={item.name || "Unspecified supply"}
      >
        {item.name || "Unspecified supply"}
      </h4>

      <div className="comparison-card-badge-row">
        {isWinner && (
          <span className="winner-pill">
            <CheckCircleIcon
              className="winner-pill-icon"
              fontSize="inherit"
              aria-hidden="true"
            />
            Recommended
          </span>
        )}
      </div>

      <div className="comparison-card-metrics">
        <div className="comparison-card-metric comparison-card-metric--price">
          <span className="comparison-card-metric-label">Price</span>
          <strong className="comparison-card-metric-value comparison-card-price">
            {formattedPrice}
          </strong>
          {(mrpFormatted || hasDiscount || fallbackMrpDiscount) && (
            <span className="comparison-card-price-sub">
              {mrpFormatted && (
                <del className="comparison-card-mrp">MRP {mrpFormatted}</del>
              )}
              {mrpFormatted && hasDiscount && (
                <span className="comparison-card-sub-sep"> · </span>
              )}
              {hasDiscount && (
                <span className="comparison-card-discount">
                  {item.discount_pct}% off
                </span>
              )}
              {!mrpFormatted && !hasDiscount && fallbackMrpDiscount}
            </span>
          )}
        </div>

        <div className="comparison-card-metric comparison-card-metric--rating">
          <span className="comparison-card-metric-label">Rating</span>
          {hasRating ? (
            <>
              <strong className="comparison-card-metric-value comparison-card-rating">
                <StarRoundedIcon
                  className="comparison-card-rating-icon"
                  fontSize="inherit"
                  aria-hidden="true"
                />
                <span>{item.rating.toFixed(1)}</span>
              </strong>
              {hasReviews && (
                <span className="comparison-card-reviews">
                  {item.reviews} reviews
                </span>
              )}
            </>
          ) : (
            <strong className="comparison-card-metric-value comparison-card-rating comparison-card-metric-muted">
              <StarRoundedIcon
                className="comparison-card-rating-icon"
                fontSize="inherit"
                aria-hidden="true"
              />
              <span>{ratingFallback || "Not available"}</span>
            </strong>
          )}
        </div>
      </div>

      <div className="comparison-card-delivery" title={highlightText}>
        <LocalShippingOutlinedIcon
          className="comparison-card-delivery-icon"
          fontSize="inherit"
          aria-hidden="true"
        />
        <span className="comparison-card-delivery-text">
          <span className="comparison-card-detail-label">{highlightLabel}:</span>{" "}
          <span className="comparison-card-detail-value">{highlightText}</span>
        </span>
      </div>

      {productUrl ? (
        <Button
          className="comparison-card-buy-btn"
          variant="contained"
          size="small"
          fullWidth
          component="a"
          href={productUrl}
          target="_blank"
          rel="noopener noreferrer"
          startIcon={<ShoppingCartOutlinedIcon fontSize="inherit" />}
          endIcon={<ChevronRightIcon fontSize="inherit" />}
        >
          Buy Now
        </Button>
      ) : (
        <Button
          className="comparison-card-buy-btn"
          variant="contained"
          size="small"
          fullWidth
          disabled
          startIcon={<ShoppingCartOutlinedIcon fontSize="inherit" />}
        >
          Link Unavailable
        </Button>
      )}
    </article>
  );
}

function ComparisonCardsGrid({
  items,
  matrix,
  winnerName,
  favouriteKeys,
  getProductKey,
  onToggleFavourite,
}) {
  return (
    <div className="comparison-cards-grid">
      {items.map((item, productIndex) => {
        const key = getProductKey(item);
        return (
          <ComparisonProductCard
            key={`${item.name || "item"}-${productIndex}`}
            item={item}
            productIndex={productIndex}
            matrix={matrix}
            isWinner={Boolean(winnerName && item.name === winnerName)}
            isFavorite={onToggleFavourite ? favouriteKeys.has(key) : undefined}
            onToggleFavourite={onToggleFavourite}
          />
        );
      })}
    </div>
  );
}

function ComparisonAiSummarySection({
  recommendation,
  summaryStatus,
  onGenerateSummary,
}) {
  if (!recommendation) return null;

  return (
    <div className="comparison-ai-area">
      {summaryStatus === "idle" && (
        <div className="comparison-ai-banner">
          <div className="comparison-ai-banner-copy">
            <AutoAwesomeIcon
              className="comparison-ai-banner-icon"
              aria-hidden="true"
            />
            <span>
              Get a quick AI-powered summary for these compared products
            </span>
          </div>
          <Button
            className="comparison-summary-button"
            variant="contained"
            size="small"
            onClick={onGenerateSummary}
          >
            Generate Comparison Summary
          </Button>
        </div>
      )}

      {summaryStatus === "thinking" && (
        <div className="comparison-thinking" role="status" aria-label="Thinking">
          <span>Thinking</span>
          <span className="comparison-thinking-dots" aria-hidden="true">
            <span>.</span>
            <span>.</span>
            <span>.</span>
          </span>
        </div>
      )}

      {summaryStatus === "shown" && (
        <div className="comparison-recommendation">
          <div className="comparison-recommendation-label">
            <AutoAwesomeIcon fontSize="inherit" aria-hidden="true" />
            <strong>AI Generated Summary</strong>
          </div>
          <p>{recommendation}</p>
        </div>
      )}
    </div>
  );
}

function ComparisonPanel({
  comparison: cmp,
  summaryStatus,
  onGenerateSummary,
  onDeleteComparison,
  onOpenDetail,
  favouriteKeys,
  getProductKey,
  onToggleFavourite,
}) {
  const savedDate = formatSavedDate(cmp.created_at);
  const comparisonItems = cmp.items || [];
  const comparisonMatrix = cmp.matrix || [];

  return (
    <article className="comparison-panel" key={cmp.id}>
      <div className="comparison-panel-head">
        <div>
          <h3>{cmp.title}</h3>
          <div className="comparison-meta">
            <span>{comparisonItems.length} products compared</span>
            {savedDate && <span>Saved {savedDate}</span>}
            {cmp.potential_savings && (
              <span className="comparison-savings">{cmp.potential_savings}</span>
            )}
          </div>
        </div>
        <div className="comparison-panel-actions">
          <button
            type="button"
            className="comparison-panel-detail-btn"
            onClick={() => onOpenDetail(cmp.id)}
          >
            <span>Detailed Comparison</span>
            <ChevronRightIcon fontSize="inherit" aria-hidden="true" />
          </button>
          <IconButton
            size="small"
            aria-label={`Delete ${cmp.title}`}
            onClick={() => onDeleteComparison(cmp.id)}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </div>
      </div>

      <ComparisonCardsGrid
        items={comparisonItems}
        matrix={comparisonMatrix}
        winnerName={cmp.winner_name}
        favouriteKeys={favouriteKeys}
        getProductKey={getProductKey}
        onToggleFavourite={onToggleFavourite}
      />

      <ComparisonAiSummarySection
        recommendation={cmp.recommendation}
        summaryStatus={summaryStatus}
        onGenerateSummary={onGenerateSummary}
      />
    </article>
  );
}

function ComparisonDetailPage({
  comparison: cmp,
  summaryStatus,
  onGenerateSummary,
  onBack,
  onDeleteComparison,
  favouriteKeys,
  getProductKey,
  onToggleFavourite,
}) {
  const tableRef = useRef(null);
  const theadRef = useRef(null);
  const savedDate = formatSavedDate(cmp.created_at);
  const comparisonItems = cmp.items || [];
  const comparisonMatrix = cmp.matrix || [];
  const comparisonTableMinWidth =
    CATEGORY_COLUMN_MIN_WIDTH + comparisonItems.length * PRODUCT_COLUMN_MIN_WIDTH;

  useEffect(() => {
    const tableEl = tableRef.current;
    const theadEl = theadRef.current;
    const scrollParent = tableEl?.closest(".comparisons-view");
    if (!tableEl || !theadEl || !scrollParent) return;

    let rafId = null;
    const updateStickyHeader = () => {
      rafId = null;
      const viewTop = scrollParent.getBoundingClientRect().top;
      const tableRect = tableEl.getBoundingClientRect();
      const headerHeight = theadEl.getBoundingClientRect().height;
      const maxOffset = Math.max(0, tableRect.height - headerHeight);
      const offset = Math.max(0, Math.min(viewTop - tableRect.top, maxOffset));
      theadEl.style.transform = offset > 0 ? `translate3d(0, ${offset}px, 0)` : "";
      theadEl.classList.toggle("is-stuck", offset > 0);
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateStickyHeader);
    };

    updateStickyHeader();
    scrollParent.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      scrollParent.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [comparisonItems.length, comparisonMatrix.length]);

  return (
    <article className="comparison-detail-page" aria-label={cmp.title}>
      <div className="comparison-detail-topbar">
        <Button
          className="comparison-back-button"
          variant="text"
          size="small"
          startIcon={<ArrowBackIcon />}
          onClick={onBack}
        >
          Back to Comparisons
        </Button>
        <IconButton
          size="small"
          aria-label={`Delete ${cmp.title}`}
          onClick={() => onDeleteComparison(cmp.id)}
        >
          <DeleteIcon fontSize="small" />
        </IconButton>
      </div>

      <div className="comparison-detail-head">
        <h2>{cmp.title}</h2>
        <div className="comparison-meta">
          <span>{comparisonItems.length} products compared</span>
          {savedDate && <span>Saved {savedDate}</span>}
          {cmp.potential_savings && (
            <span className="comparison-savings">{cmp.potential_savings}</span>
          )}
        </div>
      </div>

      <ComparisonCardsGrid
        items={comparisonItems}
        matrix={comparisonMatrix}
        winnerName={cmp.winner_name}
        favouriteKeys={favouriteKeys}
        getProductKey={getProductKey}
        onToggleFavourite={onToggleFavourite}
      />

      <ComparisonAiSummarySection
        recommendation={cmp.recommendation}
        summaryStatus={summaryStatus}
        onGenerateSummary={onGenerateSummary}
      />

      <div className="comparison-table-wrap">
        <table
          ref={tableRef}
          className="comparison-table"
          style={{
            "--comparison-product-column-min-width": `${PRODUCT_COLUMN_MIN_WIDTH}px`,
            "--comparison-category-column-min-width": `${CATEGORY_COLUMN_MIN_WIDTH}px`,
            minWidth: `${comparisonTableMinWidth}px`,
          }}
        >
          <thead ref={theadRef}>
            <tr>
              <th aria-hidden="true" />
              {comparisonItems.map((item, productIndex) => {
                const isWinner = item.name === cmp.winner_name;
                return (
                  <th
                    scope="col"
                    key={`${item.name}-${productIndex}`}
                    className={isWinner ? "is-winner" : ""}
                  >
                    {isWinner && <span className="winner-pill">Recommended</span>}
                    {item.name || "Unspecified supply"}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {comparisonMatrix.map((row, categoryIndex) => (
              <tr key={`${row.attribute}-${categoryIndex}`}>
                <th scope="row">{row.attribute}</th>
                {comparisonItems.map((item, productIndex) => (
                  <td
                    key={`${categoryIndex}-${productIndex}`}
                    className={item.name === cmp.winner_name ? "is-winner" : ""}
                  >
                    {row.values?.[productIndex] ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

export default function ComparisonsView({
  comparisons,
  loading = false,
  queuedItems,
  comparing,
  compareError,
  onDeleteComparison,
  onGoToChat,
  favouriteKeys = new Set(),
  getProductKey = defaultGetProductKey,
  onToggleFavourite = null,
  initialDetailId = null,
  initialSummaryId = null,
}) {
  const [selectedComparisonId, setSelectedComparisonId] = useState(initialDetailId);
  const [summaryStates, setSummaryStates] = useState(() =>
    initialSummaryId ? { [initialSummaryId]: "shown" } : {}
  );
  const summaryTimers = useRef({});
  const selectedComparison =
    comparisons.find((cmp) => cmp.id === selectedComparisonId) || null;

  useEffect(() => {
    if (comparing) {
      setSelectedComparisonId(null);
    }
  }, [comparing]);

  useEffect(
    () => () => {
      Object.values(summaryTimers.current).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
    },
    []
  );

  const handleGenerateSummary = (comparisonId) => {
    setSummaryStates((prev) => {
      if (prev[comparisonId] && prev[comparisonId] !== "idle") return prev;
      return { ...prev, [comparisonId]: "thinking" };
    });
    if (summaryTimers.current[comparisonId]) return;
    summaryTimers.current[comparisonId] = window.setTimeout(() => {
      delete summaryTimers.current[comparisonId];
      setSummaryStates((prev) => ({ ...prev, [comparisonId]: "shown" }));
    }, 600);
  };

  return (
    <section className="comparisons-view" aria-label="Saved Comparisons">
      <div className="comparisons-container">
        {compareError && (
          <div className="comparisons-error" role="alert">
            {compareError}
          </div>
        )}

        {comparing && (
          <div className="comparisons-queue-banner" role="status">
            <div className="comparisons-queue-summary">
              <strong>{queuedItems.length} item(s) queued for comparison:</strong>{" "}
              <span>{queuedItems.map((item) => item.name).join(" • ")}</span>
            </div>
            <Button variant="contained" size="small" disabled>
              Comparing...
            </Button>
          </div>
        )}

        {loading ? (
          <div className="comparisons-loading" role="status" aria-live="polite">
            <CircularProgress size={22} />
            <span>Loading saved comparisons...</span>
          </div>
        ) : comparisons.length === 0 ? (
          <div className="comparisons-empty">
            <h3>No saved comparisons yet</h3>
            <p>
              Click <strong>Add to Compare</strong> on 2 to 4 product cards in Chat or Favourites,
              then click <strong>Compare Now</strong> to generate an AI comparison matrix and
              recommendation.
            </p>
            <Button variant="contained" size="small" onClick={onGoToChat}>
              Go to Chat
            </Button>
          </div>
        ) : selectedComparison ? (
          <ComparisonDetailPage
            comparison={selectedComparison}
            summaryStatus={summaryStates[selectedComparison.id] || "idle"}
            onGenerateSummary={() => handleGenerateSummary(selectedComparison.id)}
            onBack={() => setSelectedComparisonId(null)}
            onDeleteComparison={onDeleteComparison}
            favouriteKeys={favouriteKeys}
            getProductKey={getProductKey}
            onToggleFavourite={onToggleFavourite}
          />
        ) : (
          <div className="comparisons-list">
            {comparisons.map((comparison) => (
              <ComparisonPanel
                key={comparison.id}
                comparison={comparison}
                summaryStatus={summaryStates[comparison.id] || "idle"}
                onGenerateSummary={() => handleGenerateSummary(comparison.id)}
                onDeleteComparison={onDeleteComparison}
                onOpenDetail={(id) => setSelectedComparisonId(id)}
                favouriteKeys={favouriteKeys}
                getProductKey={getProductKey}
                onToggleFavourite={onToggleFavourite}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
