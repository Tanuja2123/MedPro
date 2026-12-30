import { useEffect, useMemo, useRef, useState } from "react";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import Button from "@mui/material/Button";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CheckIcon from "@mui/icons-material/Check";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import StarIcon from "@mui/icons-material/Star";
import TuneIcon from "@mui/icons-material/Tune";
import {
  buildPriceCompareData,
  buildSearchQueryForProduct,
  extractProductTopic,
  extractSpecRows,
  findMatchingPastPurchases,
  generateClientPriceSummary,
  getStoreLabel,
  sortSimilarOptions,
} from "../../services/priceCompareHelpers";
import {
  formatPrice,
  getFirstNonEmptyText,
  getSafeProductUrl,
  getStoreBuyUrl,
  getSupplierIcon,
} from "../../services/productHelpers";
import "./PriceCompareView.css";

export default function PriceCompareView({
  product,
  catalogPool = [],
  purchases = [],
  loadingPurchases = false,
  onFetchSimilarPurchases,
  onViewPdf,
  onBack,
  onFetchLive,
  onFetchPriceSummary,
  onTrackBuyClick,
}) {
  const [selectedProduct, setSelectedProduct] = useState(product);
  const [similarSortMode, setSimilarSortMode] = useState("price");
  const [sortMenuAnchorEl, setSortMenuAnchorEl] = useState(null);
  const [liveCandidates, setLiveCandidates] = useState([]);
  const [loadingLive, setLoadingLive] = useState(false);
  const [remoteSimilarPurchases, setRemoteSimilarPurchases] = useState([]);
  const [loadingSimilarPurchases, setLoadingSimilarPurchases] = useState(false);
  const [loadingPdfId, setLoadingPdfId] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const fetchSimilarRef = useRef(onFetchSimilarPurchases);
  const fetchLiveRef = useRef(onFetchLive);
  const fetchPriceSummaryRef = useRef(onFetchPriceSummary);
  fetchSimilarRef.current = onFetchSimilarPurchases;
  fetchLiveRef.current = onFetchLive;
  fetchPriceSummaryRef.current = onFetchPriceSummary;

  const productKey = `${product?.url || ""}::${product?.name || ""}::${product?.supplier || ""}`;

  useEffect(() => {
    setSelectedProduct(product);
    setLiveCandidates([]);
    setRemoteSimilarPurchases([]);
  }, [productKey]);

  useEffect(() => {
    const fetchFn = fetchSimilarRef.current;
    if (!product?.name || typeof fetchFn !== "function") return;
    let cancelled = false;
    setLoadingSimilarPurchases(true);
    fetchFn(product.name)
      .then((rows) => {
        if (!cancelled) {
          setRemoteSimilarPurchases(Array.isArray(rows) ? rows : []);
        }
      })
      .catch((err) => {
        console.warn("Could not load similar past purchases:", err);
      })
      .finally(() => {
        if (!cancelled) setLoadingSimilarPurchases(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productKey]);

  useEffect(() => {
    const fetchFn = fetchLiveRef.current;
    if (!product || typeof fetchFn !== "function") return;
    let cancelled = false;
    const exactQuery = buildSearchQueryForProduct(product);
    const topicLabel = extractProductTopic(product);
    const queries = [exactQuery];
    if (
      topicLabel &&
      topicLabel.toLowerCase() !== "product" &&
      topicLabel.toLowerCase() !== exactQuery.toLowerCase()
    ) {
      queries.push(`${topicLabel} price India`);
    }

    setLoadingLive(true);
    Promise.allSettled(queries.map((q) => fetchFn(q)))
      .then((results) => {
        if (cancelled) return;
        const merged = [];
        for (const res of results) {
          if (res.status === "fulfilled" && Array.isArray(res.value)) {
            merged.push(...res.value);
          }
        }
        setLiveCandidates(merged);
      })
      .finally(() => {
        if (!cancelled) setLoadingLive(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productKey]);

  const activeProduct = selectedProduct || product;

  const candidatePool = useMemo(
    () => (typeof onFetchLive === "function" ? liveCandidates : catalogPool),
    [onFetchLive, liveCandidates, catalogPool]
  );

  const { availablePrices, similarOptions } = useMemo(
    () => buildPriceCompareData(product, candidatePool),
    [product, candidatePool]
  );
  const sortedSimilarOptions = useMemo(
    () => sortSimilarOptions(similarOptions, similarSortMode),
    [similarOptions, similarSortMode]
  );

  const topic = useMemo(() => extractProductTopic(activeProduct), [activeProduct]);
  const specRows = useMemo(() => extractSpecRows(activeProduct), [activeProduct]);
  const specHighlights = specRows.filter(
    ({ label }) => !["supplier", "delivery", "rating"].includes(label.toLowerCase())
  );
  const fallbackSummary = useMemo(
    () => generateClientPriceSummary(activeProduct, availablePrices, similarOptions),
    [activeProduct, availablePrices, similarOptions]
  );

  const activeProductKey = `${activeProduct?.url || ""}::${activeProduct?.name || ""}::${activeProduct?.supplier || ""}::${activeProduct?.price_inr ?? ""}`;
  const similarOptionsKey = useMemo(
    () => similarOptions.map((o) => o.identity).join("|"),
    [similarOptions]
  );

  useEffect(() => {
    if (!activeProduct || loadingLive) {
      return;
    }
    const fetchSummaryFn = fetchPriceSummaryRef.current;
    const similarProducts = similarOptions.map((o) => o.product).filter(Boolean);

    if (typeof fetchSummaryFn !== "function") {
      setAiSummary(fallbackSummary);
      setLoadingSummary(false);
      return;
    }

    let cancelled = false;
    setLoadingSummary(true);
    fetchSummaryFn({
      selectedProduct: activeProduct,
      similarOptions: similarProducts,
    })
      .then((res) => {
        if (!cancelled && res && res.headline) {
          setAiSummary(res);
        } else if (!cancelled) {
          setAiSummary(fallbackSummary);
        }
      })
      .catch((err) => {
        console.warn("Falling back to local price summary:", err);
        if (!cancelled) {
          setAiSummary(fallbackSummary);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSummary(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeProductKey, loadingLive, similarOptionsKey]);

  const resolvedSummary = aiSummary || fallbackSummary;
  const matchingPurchases = useMemo(() => {
    const sourceList =
      typeof onFetchSimilarPurchases === "function"
        ? remoteSimilarPurchases
        : purchases;
    return findMatchingPastPurchases(activeProduct, sourceList);
  }, [activeProduct, onFetchSimilarPurchases, remoteSimilarPurchases, purchases]);
  const isHistoryLoading =
    typeof onFetchSimilarPurchases === "function"
      ? loadingSimilarPurchases
      : loadingPurchases;

  const handleOpenPastPdf = async (purchaseId) => {
    if (!onViewPdf) return;
    setLoadingPdfId(purchaseId);
    try {
      await onViewPdf(purchaseId);
    } finally {
      setLoadingPdfId(null);
    }
  };

  if (!activeProduct) return null;

  const storeLabel = getStoreLabel(activeProduct);
  const safeBuyUrl = getStoreBuyUrl(activeProduct);
  const formattedPrice = formatPrice(activeProduct.price_inr);
  const formattedMrp = formatPrice(activeProduct.mrp_inr);
  const hasDiscount =
    typeof activeProduct.discount_pct === "number" &&
    Number.isFinite(activeProduct.discount_pct) &&
    activeProduct.discount_pct > 0;
  const hasRating =
    typeof activeProduct.rating === "number" && Number.isFinite(activeProduct.rating);
  const ratingCount =
    typeof activeProduct.reviews === "number" && Number.isFinite(activeProduct.reviews)
      ? activeProduct.reviews.toLocaleString("en-IN")
      : null;

  return (
    <section className="price-compare-view" aria-label="Price Compare">
      <header className="topbar">
        <div className="topbar-brand">
          <h1>Price Compare</h1>
        </div>
      </header>

      <div className="price-compare-shell">
        <button
          type="button"
          className="price-compare-back-link"
          onClick={onBack}
        >
          <ArrowBackIcon fontSize="inherit" aria-hidden="true" />
          <span>Back to results</span>
        </button>

        <div className="price-compare-grid">
          <div className="price-compare-left-column">
            {/* Left Panel: Selected product details & Buy CTA */}
            <article className="price-compare-card price-compare-detail-card">
            <p className="price-compare-title">
              {activeProduct.name || "Procurement Item"}
            </p>

            <div className="price-compare-pricing">
              <strong className="price-compare-price">
                {formattedPrice || "Check price on store"}
              </strong>
              {formattedMrp && <del className="price-compare-mrp">{formattedMrp}</del>}
            </div>

            {(hasDiscount || activeProduct.eta) && (
              <div className="price-compare-meta-stack">
                {hasDiscount && (
                  <span className="price-compare-discount">
                    {activeProduct.discount_pct}% OFF
                  </span>
                )}
                {activeProduct.eta && (
                  <span className="price-compare-eta">{activeProduct.eta}</span>
                )}
              </div>
            )}

            {safeBuyUrl ? (
              <Button
                className="price-compare-buy-btn"
                variant="contained"
                fullWidth
                component="a"
                href={safeBuyUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (typeof onTrackBuyClick === "function") {
                    onTrackBuyClick({
                      ...activeProduct,
                      supplier: activeProduct.supplier || storeLabel,
                      url: safeBuyUrl,
                    });
                  }
                }}
              >
                Buy on {storeLabel}
              </Button>
            ) : (
              <Button
                className="price-compare-buy-btn"
                variant="contained"
                fullWidth
                disabled
              >
                Link unavailable on {storeLabel}
              </Button>
            )}

            {activeProduct.subtitle && (
              <p className="price-compare-subtitle">{activeProduct.subtitle}</p>
            )}

            {specHighlights.length > 0 && (
              <ul className="price-compare-highlights">
                {specHighlights.map((row) => (
                  <li
                    className="price-compare-highlight"
                    key={`${row.label}-${row.value}`}
                  >
                    <CheckIcon
                      className="price-compare-highlight-icon"
                      fontSize="small"
                      aria-hidden="true"
                    />
                    <span>{row.value}</span>
                  </li>
                ))}
              </ul>
            )}

            {hasRating && (
              <div className="price-compare-rating-row">
                <span
                  className="price-compare-rating-badge"
                  aria-label={`Rated ${activeProduct.rating.toFixed(1)} out of 5`}
                >
                  <StarIcon fontSize="inherit" aria-hidden="true" />
                  <span>{activeProduct.rating.toFixed(1)}</span>
                </span>
                {ratingCount !== null && (
                  <span className="price-compare-rating-count">
                    ({ratingCount} ratings)
                  </span>
                )}
              </div>
            )}

            <div className="price-compare-ai-area">
              <div className="price-compare-summary-box">
                <div className="price-compare-summary-label">
                  <AutoAwesomeIcon fontSize="inherit" aria-hidden="true" />
                  <strong>AI Generated Summary</strong>
                </div>

                {loadingLive || loadingSummary ? (
                  <div className="price-compare-summary-loading" role="status" aria-live="polite">
                    <CircularProgress size={14} />
                    <span>
                      {loadingLive
                        ? "Analyzing live similar options..."
                        : "Generating buy recommendation..."}
                    </span>
                  </div>
                ) : resolvedSummary ? (
                  <div className="price-compare-summary-content">
                    <div className="price-compare-summary-rec">
                      <span className="price-compare-summary-badge">Recommended to Buy</span>
                      <p className="price-compare-summary-headline">
                        {resolvedSummary.headline}
                      </p>
                      {(resolvedSummary.recommended_store ||
                        resolvedSummary.recommended_price_inr != null) && (
                        <div className="price-compare-summary-meta">
                          <span>
                            {resolvedSummary.recommended_product_name}
                            {resolvedSummary.recommended_store
                              ? ` · ${resolvedSummary.recommended_store}`
                              : ""}
                            {resolvedSummary.recommended_price_inr != null
                              ? ` · ${formatPrice(resolvedSummary.recommended_price_inr)}`
                              : ""}
                          </span>
                          {!resolvedSummary.is_selected_product &&
                            getSafeProductUrl(resolvedSummary.recommended_url) && (
                              <a
                                href={getSafeProductUrl(resolvedSummary.recommended_url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="price-compare-summary-link"
                              >
                                View option
                                <OpenInNewIcon fontSize="inherit" aria-hidden="true" />
                              </a>
                            )}
                        </div>
                      )}
                    </div>
                    {Array.isArray(resolvedSummary.reasons) &&
                      resolvedSummary.reasons.length > 0 && (
                        <ul className="price-compare-summary-reasons">
                          {resolvedSummary.reasons.map((reason, idx) => (
                            <li key={`${idx}-${reason.slice(0, 24)}`}>{reason}</li>
                          ))}
                        </ul>
                      )}
                  </div>
                ) : null}
              </div>
            </div>
          </article>

          {/* Previously Purchased Section */}
          <section
            className="price-compare-card price-compare-history-card"
            aria-label="Previously Purchased"
          >
            <div className="price-compare-history-head">
              <div>
                <h3>Previously Purchased</h3>
                <p>Past hospital orders matching this product or category</p>
              </div>
              {isHistoryLoading ? (
                <span className="price-compare-live-sync" role="status">
                  <CircularProgress size={12} />
                  <span>Loading...</span>
                </span>
              ) : matchingPurchases.length > 0 ? (
                <span className="price-compare-history-count">
                  {matchingPurchases.length}{" "}
                  {matchingPurchases.length === 1 ? "order" : "orders"}
                </span>
              ) : null}
            </div>

            {isHistoryLoading && matchingPurchases.length === 0 ? (
              <div className="price-compare-similar-loading" role="status" aria-live="polite">
                <CircularProgress size={18} />
                <span>Checking your purchase history...</span>
              </div>
            ) : matchingPurchases.length === 0 ? (
              <p className="price-compare-similar-empty">
                No previous purchases recorded for this product.
              </p>
            ) : (
              <div className="price-compare-history-list">
                {matchingPurchases.map(({ purchase, deltaLabel, deltaType }) => {
                  const paidStr = formatPrice(purchase.total_inr) || "—";
                  const supplierIcon = getSupplierIcon(
                    getFirstNonEmptyText(purchase.supplier),
                    getSafeProductUrl(purchase.product_url)
                  );
                  const metaParts = [
                    purchase.supplier,
                    purchase.purchase_date,
                    purchase.invoice_number || purchase.order_number,
                  ].filter(Boolean);
                  return (
                    <div key={purchase.id} className="price-compare-history-row">
                      <div className="price-compare-row-left">
                        <span className="price-compare-row-icon-wrap" aria-hidden="true">
                          {supplierIcon ? (
                            <img src={supplierIcon.src} alt="" />
                          ) : (
                            <span className="price-compare-row-fallback-dot" />
                          )}
                        </span>
                        <div className="price-compare-row-text">
                          <strong>{purchase.product_name}</strong>
                          <span>{metaParts.join(" · ") || "Uploaded invoice"}</span>
                        </div>
                      </div>
                      <div className="price-compare-row-right">
                        <div className="price-compare-row-price-col">
                          <strong>{paidStr}</strong>
                          {deltaLabel && (
                            <span
                              className={`price-compare-delta price-compare-delta--${deltaType}`}
                            >
                              {deltaLabel}
                            </span>
                          )}
                        </div>
                        {purchase.has_pdf && onViewPdf && (
                          <Button
                            size="small"
                            variant="outlined"
                            className="price-compare-pdf-btn"
                            disabled={loadingPdfId === purchase.id}
                            endIcon={<OpenInNewIcon fontSize="inherit" />}
                            onClick={() => handleOpenPastPdf(purchase.id)}
                          >
                            {loadingPdfId === purchase.id ? "Opening..." : "PDF"}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          </div>

          {/* Right Panel: Similar alternatives */}
          <aside className="price-compare-card price-compare-right-card">
            <section
              className="price-compare-similar-section"
              aria-label={`Similar ${topic} options`}
            >
              <div className="price-compare-similar-head">
                <div className="price-compare-similar-title-row">
                  <h3>Similar {topic} options</h3>
                  {loadingLive && similarOptions.length > 0 && (
                    <span className="price-compare-live-sync" role="status">
                      <CircularProgress size={12} />
                      <span>Updating live...</span>
                    </span>
                  )}
                  {similarOptions.length > 0 && (
                    <>
                      <IconButton
                        className="price-compare-sort-button"
                        aria-label="Sort similar options"
                        aria-haspopup="menu"
                        aria-expanded={Boolean(sortMenuAnchorEl)}
                        size="small"
                        onClick={(event) => setSortMenuAnchorEl(event.currentTarget)}
                      >
                        <TuneIcon fontSize="small" aria-hidden="true" />
                        <span className="price-compare-sort-label">Filters</span>
                      </IconButton>
                      <Menu
                        anchorEl={sortMenuAnchorEl}
                        open={Boolean(sortMenuAnchorEl)}
                        onClose={() => setSortMenuAnchorEl(null)}
                        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                        transformOrigin={{ vertical: "top", horizontal: "right" }}
                      >
                        <MenuItem
                          selected={similarSortMode === "price"}
                          onClick={() => {
                            setSimilarSortMode("price");
                            setSortMenuAnchorEl(null);
                          }}
                        >
                          Price: Low to High
                        </MenuItem>
                        <MenuItem
                          selected={similarSortMode === "rating"}
                          onClick={() => {
                            setSimilarSortMode("rating");
                            setSortMenuAnchorEl(null);
                          }}
                        >
                          Rating: High to Low
                        </MenuItem>
                      </Menu>
                    </>
                  )}
                </div>
                <p>
                  Compared with the price of this product. Click to open on the store.
                </p>
              </div>

              {loadingLive && similarOptions.length === 0 ? (
                <div className="price-compare-similar-loading" role="status" aria-live="polite">
                  <CircularProgress size={18} />
                  <span>Fetching live {topic} options...</span>
                </div>
              ) : similarOptions.length === 0 ? (
                <p className="price-compare-similar-empty">
                  No similar {topic} alternatives found across stores.
                </p>
              ) : (
                <div className="price-compare-list">
                  {sortedSimilarOptions.map((option, idx) => {
                    const item = option.product;
                    const safeUrl = getStoreBuyUrl(item);
                    const supplierIcon = getSupplierIcon(
                      getFirstNonEmptyText(item.supplier),
                      safeUrl
                    );
                    const priceStr = formatPrice(item.price_inr) || "Check store";
                    const subMeta = item.eta || "";

                    const rowContent = (
                      <>
                        <div className="price-compare-row-left">
                          <span className="price-compare-row-icon-wrap" aria-hidden="true">
                            {supplierIcon ? (
                              <img src={supplierIcon.src} alt="" />
                            ) : (
                              <span className="price-compare-row-fallback-dot" />
                            )}
                          </span>
                          <div className="price-compare-row-text">
                            <strong>{item.name}</strong>
                            <span>{subMeta}</span>
                          </div>
                        </div>
                        <div className="price-compare-row-right">
                          <div className="price-compare-row-price-col">
                            <strong>{priceStr}</strong>
                            {option.deltaLabel && (
                              <span
                                className={`price-compare-delta price-compare-delta--${option.deltaType}`}
                              >
                                {option.deltaLabel}
                              </span>
                            )}
                          </div>
                          <ChevronRightIcon
                            className="price-compare-chevron"
                            fontSize="small"
                            aria-hidden="true"
                          />
                        </div>
                      </>
                    );

                    return safeUrl ? (
                      <a
                        key={`${option.identity}-${idx}`}
                        className="price-compare-similar-row"
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {rowContent}
                      </a>
                    ) : (
                      <button
                        type="button"
                        key={`${option.identity}-${idx}`}
                        className="price-compare-similar-row"
                        onClick={() => setSelectedProduct(item)}
                      >
                        {rowContent}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </aside>
        </div>
      </div>
    </section>
  );
}
