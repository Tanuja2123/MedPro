import { useState } from "react";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import SendIcon from "@mui/icons-material/Send";
import FavoriteIcon from "@mui/icons-material/Favorite";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import {
  formatPrice,
  getFirstNonEmptyText,
  getSafeProductUrl,
  getSupplierIcon,
} from "../../services/productHelpers";
import "./ProductCard.css";

export default function ProductCard({
  product,
  isFavorite: controlledFavorite,
  onToggleFavorite,
  isCompared: controlledCompared,
  onToggleCompare,
  onOpenInChat,
  onSelectProduct,
  showLiveIndicator = false,
  showSupplierTag = false,
  hideSupplierTag = false,
}) {
  const item = product || {};
  const [localFavorite, setLocalFavorite] = useState(false);
  const [localCompared, setLocalCompared] = useState(false);
  const isFavorite =
    typeof controlledFavorite === "boolean" ? controlledFavorite : localFavorite;
  const isCompared =
    typeof controlledCompared === "boolean" ? controlledCompared : localCompared;

  const tag = getFirstNonEmptyText(item.tag);
  const hasRating =
    typeof item.rating === "number" && Number.isFinite(item.rating);
  const hasReviews =
    typeof item.reviews === "number" && Number.isFinite(item.reviews);
  const specs = Array.isArray(item.specs)
    ? item.specs
      .filter((spec) => typeof spec === "string")
      .map((spec) => spec.trim())
      .filter(Boolean)
      .slice(0, 3)
    : [];
  const etaText = getFirstNonEmptyText(item.eta);
  const price = formatPrice(item.price_inr);
  const mrp = formatPrice(item.mrp_inr);
  const hasDiscount =
    typeof item.discount_pct === "number" && Number.isFinite(item.discount_pct);
  const priceNote = getFirstNonEmptyText(
    item.price_note,
    item.bulk_note,
    item.note
  );
  const productUrl = getSafeProductUrl(item.url);
  const supplierName = getFirstNonEmptyText(item.supplier);
  const supplierIcon =
    showSupplierTag && !hideSupplierTag
      ? getSupplierIcon(item.supplier, productUrl)
      : null;
  const supplierLabel =
    supplierIcon && supplierIcon.match.test(supplierName)
      ? supplierName
      : supplierIcon?.label;

  const handleFavoriteClick = (event) => {
    event.stopPropagation();
    if (onToggleFavorite) {
      onToggleFavorite(item);
    } else {
      setLocalFavorite((favorite) => !favorite);
    }
  };

  const handleCompareClick = (event) => {
    event.stopPropagation();
    if (onToggleCompare) {
      onToggleCompare(item);
    } else {
      setLocalCompared((compared) => !compared);
    }
  };

  const handleCardClick = (event) => {
    if (!onSelectProduct) return;
    if (event.target.closest("button, a")) return;
    onSelectProduct(item);
  };

  const handleBuyClick = (event) => {
    if (!onSelectProduct) return;
    event.preventDefault();
    event.stopPropagation();
    onSelectProduct(item);
  };

  return (
    <article
      className={`product-card${onSelectProduct ? " product-card--clickable" : ""}`}
      onClick={onSelectProduct ? handleCardClick : undefined}
    >
      {/* Slot 1: Badge + favourite on a single row */}
      <div className="product-card-heading">
        <div className="product-labels">
          {showLiveIndicator ? (
            <span
              className="product-live-indicator"
              role="img"
              aria-label="Live product"
            />
          ) : tag ? (
            <span className="product-tag" title={tag}>
              {tag}
            </span>
          ) : null}
          {supplierIcon && (
            <span
              className="product-supplier product-supplier--pill"
              title={supplierLabel}
            >
              <span className="product-supplier-icon-wrap">
                <img
                  className="product-supplier-icon"
                  src={supplierIcon.src}
                  alt=""
                />
              </span>
              <span className="product-supplier-name">
                {supplierLabel}
              </span>
            </span>
          )}
        </div>
        <IconButton
          className="favorite-button"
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

      {/* Slot 2: Title clamped to 2 lines, reserving 2 lines */}
      <h4 className="product-card-title" title={item.name || "Procurement item"}>
        {item.name || "Procurement item"}
      </h4>

      {/* Slot 3: Description clamped to 3 lines, reserving 3 lines */}
      <p className="product-subtitle" title={item.subtitle || ""}>
        {item.subtitle || ""}
      </p>

      {specs.length > 0 && (
        <ul className="product-specs" aria-label="Product specifications">
          {specs.map((spec, index) => (
            <li key={`${spec}-${index}`}>
              <span className="product-spec-check" aria-hidden="true">
                ✓
              </span>
              <span>{spec}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Slot 4: Fixed-height rating row (always rendered) */}
      <div
        className="product-rating-row"
        aria-hidden={!hasRating || undefined}
      >
        {hasRating && (
          <span className="product-rating">
            <span className="product-rating-badge">
              <StarRoundedIcon
                className="product-rating-icon"
                fontSize="inherit"
                aria-hidden="true"
              />
              <span>{item.rating.toFixed(1)}</span>
            </span>
            {hasReviews && (
              <span className="product-rating-reviews">
                ({item.reviews.toLocaleString("en-IN")} ratings)
              </span>
            )}
          </span>
        )}
      </div>

      {/* Slot 5: Single-line delivery row */}
      <div className="product-eta" title={etaText}>
        {etaText}
      </div>

      {/* Slot 6: Pinned bottom price block */}
      <div className="product-price-block">
        <div className="product-pricing-row">
          {price && <strong className="product-price-current">{price}</strong>}
          {mrp && <del className="product-price-mrp">{mrp}</del>}
          {hasDiscount && (
            <span className="product-discount">{item.discount_pct}% off</span>
          )}
        </div>
        <div
          className="product-price-note"
          title={priceNote}
          aria-hidden={!priceNote || undefined}
        >
          {priceNote}
        </div>
      </div>

      {/* Slot 7: Actions row */}
      <div className="product-card-actions">
        {onOpenInChat ? (
          <Button
            className="open-chat-button"
            variant="contained"
            size="small"
            fullWidth
            endIcon={<SendIcon fontSize="inherit" />}
            onClick={() => onOpenInChat(product)}
          >
            Open in Chat
          </Button>
        ) : (
          <>
            <Button
              variant={isCompared ? "contained" : "outlined"}
              size="small"
              onClick={handleCompareClick}
              aria-pressed={isCompared}
            >
              {isCompared ? "Added to Compare" : "Add to Compare"}
            </Button>
            {productUrl ? (
              <Button
                className="buy-button"
                variant="contained"
                size="small"
                component="a"
                href={productUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleBuyClick}
              >
                Buy Now
              </Button>
            ) : (
              <Button
                className="buy-button"
                variant="contained"
                size="small"
                disabled={!onSelectProduct}
                onClick={handleBuyClick}
                title={onSelectProduct ? "Compare prices" : "Product link unavailable"}
              >
                Buy Now
              </Button>
            )}
          </>
        )}
      </div>
    </article>
  );
}
