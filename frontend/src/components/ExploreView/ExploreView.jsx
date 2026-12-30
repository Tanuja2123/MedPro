import { useEffect, useMemo, useState } from "react";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import CloseIcon from "@mui/icons-material/Close";
import FavoriteIcon from "@mui/icons-material/Favorite";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import GridViewIcon from "@mui/icons-material/GridView";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import OfflineBoltOutlinedIcon from "@mui/icons-material/OfflineBoltOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import RefreshIcon from "@mui/icons-material/Refresh";
import SearchIcon from "@mui/icons-material/Search";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import TuneIcon from "@mui/icons-material/Tune";
import ViewInArOutlinedIcon from "@mui/icons-material/ViewInArOutlined";
import amazonIcon from "../../assets/supplier-icons/amazon.png";
import apolloIcon from "../../assets/supplier-icons/apollo.png";
import diagnosticImg from "../../assets/Categories-Images/Diagnostic Instruments.png";
import exportersIndiaIcon from "../../assets/supplier-icons/exportersindia.webp";
import flipkartIcon from "../../assets/supplier-icons/flipkart.png";
import hospitalFurnitureImg from "../../assets/Categories-Images/Hospital Furniture.png";
import indiaMartIcon from "../../assets/supplier-icons/indiamart.png";
import medicalConsumablesImg from "../../assets/Categories-Images/Medical Consumables.png";
import medikaBazaarIcon from "../../assets/supplier-icons/medikaBazaar.png";
import moglixIcon from "../../assets/supplier-icons/moglix.png";
import surgicalInstrumentsImg from "../../assets/Categories-Images/Surgical Instruments.png";
import tata1mgIcon from "../../assets/supplier-icons/tata1mg.png";
import {
  formatPrice,
  getFirstNonEmptyText,
  getSafeProductUrl,
  sortLiveProducts,
} from "../../services/productHelpers";
import ProductCard from "../ProductCard/ProductCard";
import "./ExploreView.css";

const SUPPLIERS = [
  { name: "Medikabazaar", url: "https://www.medikabazaar.com", icon: medikaBazaarIcon },
  { name: "IndiaMART", url: "https://www.indiamart.com", icon: indiaMartIcon },
  { name: "Moglix", url: "https://www.moglix.com", icon: moglixIcon },
  { name: "ExportersIndia", url: "https://www.exportersindia.com", icon: exportersIndiaIcon },
  { name: "Amazon.in", url: "https://www.amazon.in", icon: amazonIcon },
  { name: "Flipkart", url: "https://www.flipkart.com", icon: flipkartIcon },
  { name: "Apollo Pharmacy", url: "https://www.apollopharmacy.in", icon: apolloIcon },
  { name: "Tata 1mg", url: "https://www.1mg.com", icon: tata1mgIcon },
];

const CATEGORIES = [
  {
    name: "Diagnostic Instruments",
    accent: "indigo",
    image: diagnosticImg,
    description: "Clinical monitoring & point-of-care diagnostic devices for OPDs and wards.",
    subItems: [
      "Glucometers",
      "Blood Pressure Monitors",
      "Thermometers",
      "Pulse Oximeters",
      "Stethoscope",
      "Heart Rate Monitors",
    ],
  },
  {
    name: "Medical Consumables",
    accent: "teal",
    image: medicalConsumablesImg,
    description: "Daily hospital disposables, sterile drapes, and diagnostic strips.",
    subItems: [
      "Test Strips & Accessories",
      "Syringe",
      "Surgical Drapes",
      "Suction Tubes",
    ],
  },
  {
    name: "Hospital Furniture",
    accent: "violet",
    image: hospitalFurnitureImg,
    description: "Ergonomic ICU beds, stretchers, examination tables, and ward fixtures.",
    subItems: [
      "Medical Tables",
      "Medical Beds",
      "Medical Chairs",
      "Bed Side Screen",
      "Hospital Mattress",
      "Hospital Stretchers",
      "Foot Step Stool",
    ],
  },
  {
    name: "Surgical Instruments",
    accent: "blue",
    image: surgicalInstrumentsImg,
    description: "Precision stainless-steel OT instruments, staplers, and trolleys.",
    subItems: [
      "Surgical Scissors",
      "Surgical Forceps",
      "Handheld Retractors",
      "Skin Staplers",
      "Instrument Trolleys",
    ],
  },
];

function matchesQuery(product, q) {
  if (!q) return true;
  const hay = [
    product.name,
    product.subtitle,
    product.supplier,
    product.tag,
    ...(Array.isArray(product.specs) ? product.specs : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

export function LiveProductsFilters({ sortMode, onSortModeChange }) {
  const [sortMenuAnchorEl, setSortMenuAnchorEl] = useState(null);

  return (
    <>
      <IconButton
        className="pi-sort-button"
        aria-label="Sort live products"
        aria-haspopup="menu"
        aria-expanded={Boolean(sortMenuAnchorEl)}
        size="small"
        onClick={(event) => setSortMenuAnchorEl(event.currentTarget)}
      >
        <TuneIcon fontSize="small" aria-hidden="true" />
        <span className="pi-sort-label">Filters</span>
      </IconButton>
      <Menu
        anchorEl={sortMenuAnchorEl}
        open={Boolean(sortMenuAnchorEl)}
        onClose={() => setSortMenuAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <MenuItem
          selected={sortMode === "rating"}
          onClick={() => {
            onSortModeChange("rating");
            setSortMenuAnchorEl(null);
          }}
        >
          Rating: High to Low
        </MenuItem>
        <MenuItem
          selected={sortMode === "price"}
          onClick={() => {
            onSortModeChange("price");
            setSortMenuAnchorEl(null);
          }}
        >
          Price: Low to High
        </MenuItem>
      </Menu>
    </>
  );
}

function sortProductsByColumn(products, sortField, sortDir) {
  if (!Array.isArray(products) || !sortField) return products || [];

  if (sortField === "rating") {
    const sorted = sortLiveProducts(products, "rating");
    if (sortDir === "asc") {
      const rated = sorted.filter(
        (p) => typeof p?.rating === "number" && Number.isFinite(p.rating)
      );
      const unrated = sorted.filter(
        (p) => !(typeof p?.rating === "number" && Number.isFinite(p.rating))
      );
      return [...rated.reverse(), ...unrated];
    }
    return sorted;
  }

  if (sortField === "price") {
    const sorted = sortLiveProducts(products, "price");
    if (sortDir === "desc") {
      const priced = sorted.filter(
        (p) =>
          typeof p?.price_inr === "number" &&
          Number.isFinite(p.price_inr) &&
          p.price_inr > 0
      );
      const missing = sorted.filter(
        (p) =>
          !(
            typeof p?.price_inr === "number" &&
            Number.isFinite(p.price_inr) &&
            p.price_inr > 0
          )
      );
      return [...priced.reverse(), ...missing];
    }
    return sorted;
  }

  if (sortField === "name") {
    return products
      .map((product, index) => ({ product, index }))
      .sort((a, b) => {
        const nameA = (a.product?.name || "").trim();
        const nameB = (b.product?.name || "").trim();
        const cmp = nameA.localeCompare(nameB, "en", { sensitivity: "base" });
        if (cmp !== 0) return sortDir === "desc" ? -cmp : cmp;
        return a.index - b.index;
      })
      .map(({ product }) => product);
  }

  return products;
}

export function ViewModeToggle({ viewMode, onChange }) {
  return (
    <div
      className="pi-view-toggle"
      role="group"
      aria-label="Product display view"
    >
      <button
        type="button"
        className={`pi-view-toggle-btn${viewMode === "cards" ? " is-active" : ""}`}
        aria-pressed={viewMode === "cards"}
        onClick={() => onChange("cards")}
      >
        <GridViewIcon fontSize="inherit" aria-hidden="true" />
        <span>Cards</span>
      </button>
      <button
        type="button"
        className={`pi-view-toggle-btn${viewMode === "list" ? " is-active" : ""}`}
        aria-pressed={viewMode === "list"}
        onClick={() => onChange("list")}
      >
        <FormatListBulletedIcon fontSize="inherit" aria-hidden="true" />
        <span>List</span>
      </button>
    </div>
  );
}

function SortColumnHeader({ label, field, sortField, sortDir, onSortChange }) {
  const isActive = sortField === field;
  return (
    <button
      type="button"
      className={`pi-table-sort-btn${isActive ? " is-active" : ""}`}
      onClick={() => onSortChange(field)}
      aria-label={`Sort by ${label}`}
    >
      <span>{label}</span>
      <span className="pi-table-sort-arrows" aria-hidden="true">
        <span className={isActive && sortDir === "asc" ? "is-lit" : ""}>▲</span>
        <span className={isActive && sortDir === "desc" ? "is-lit" : ""}>▼</span>
      </span>
    </button>
  );
}

function ProductListTable({
  items,
  favouriteKeys,
  compareKeys,
  getProductKey,
  sortField,
  sortDir,
  onSortChange,
  onToggleFavourite,
  onToggleCompare,
  onSelectProduct,
}) {
  return (
    <div className="pi-table-wrap">
      <table className="pi-products-table">
        <thead>
          <tr>
            <th className="pi-col-compare">Compare</th>
            <th className="pi-col-product">
              <SortColumnHeader
                label="Product"
                field="name"
                sortField={sortField}
                sortDir={sortDir}
                onSortChange={onSortChange}
              />
            </th>
            <th className="pi-col-rating">
              <SortColumnHeader
                label="Rating"
                field="rating"
                sortField={sortField}
                sortDir={sortDir}
                onSortChange={onSortChange}
              />
            </th>
            <th className="pi-col-price">
              <SortColumnHeader
                label="Price"
                field="price"
                sortField={sortField}
                sortDir={sortDir}
                onSortChange={onSortChange}
              />
            </th>
            <th className="pi-col-mrp">MRP / Off</th>
            <th className="pi-col-delivery">Delivery</th>
            <th className="pi-col-actions" aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {items.map((product, idx) => {
            const key = getProductKey(product);
            const isFavorite = favouriteKeys.has(key);
            const isCompared = compareKeys.has(key);
            const hasRating =
              typeof product.rating === "number" && Number.isFinite(product.rating);
            const hasReviews =
              typeof product.reviews === "number" && Number.isFinite(product.reviews);
            const price = formatPrice(product.price_inr);
            const mrp = formatPrice(product.mrp_inr);
            const hasDiscount =
              typeof product.discount_pct === "number" &&
              Number.isFinite(product.discount_pct) &&
              product.discount_pct > 0;
            const etaText = getFirstNonEmptyText(product.eta);
            const productUrl = getSafeProductUrl(product.url);
            const subtitle =
              getFirstNonEmptyText(product.subtitle) ||
              (Array.isArray(product.specs)
                ? product.specs
                    .filter((s) => typeof s === "string" && s.trim())
                    .slice(0, 2)
                    .join(" · ")
                : "");

            const handleRowClick = (event) => {
              if (!onSelectProduct) return;
              if (event.target.closest("button, a, input, label")) return;
              onSelectProduct(product);
            };

            const handleBuyClick = (event) => {
              if (!onSelectProduct) return;
              event.preventDefault();
              event.stopPropagation();
              onSelectProduct(product);
            };

            return (
              <tr
                key={`list-${key}-${idx}`}
                className={onSelectProduct ? "pi-table-row is-clickable" : "pi-table-row"}
                onClick={onSelectProduct ? handleRowClick : undefined}
              >
                <td className="pi-col-compare">
                  <input
                    type="checkbox"
                    className="pi-table-checkbox"
                    checked={isCompared}
                    aria-label={
                      isCompared
                        ? `Remove ${product.name || "product"} from compare`
                        : `Add ${product.name || "product"} to compare`
                    }
                    onChange={(event) => {
                      event.stopPropagation();
                      onToggleCompare?.(product);
                    }}
                  />
                </td>
                <td className="pi-col-product">
                  <div className="pi-table-product-cell">
                    {onSelectProduct ? (
                      <button
                        type="button"
                        className="pi-table-product-title"
                        onClick={() => onSelectProduct(product)}
                        title={product.name || "Procurement item"}
                      >
                        {product.name || "Procurement item"}
                      </button>
                    ) : (
                      <div
                        className="pi-table-product-title"
                        title={product.name || "Procurement item"}
                      >
                        {product.name || "Procurement item"}
                      </div>
                    )}
                    {subtitle && (
                      <div className="pi-table-product-sub" title={subtitle}>
                        {subtitle}
                      </div>
                    )}
                  </div>
                </td>
                <td className="pi-col-rating">
                  {hasRating ? (
                    <div className="pi-table-rating">
                      <span className="product-rating-badge">
                        <StarRoundedIcon
                          className="product-rating-icon"
                          fontSize="inherit"
                          aria-hidden="true"
                        />
                        <span>{product.rating.toFixed(1)}</span>
                      </span>
                      {hasReviews && (
                        <span className="pi-table-reviews">
                          ({product.reviews.toLocaleString("en-IN")})
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="pi-table-muted">No ratings</span>
                  )}
                </td>
                <td className="pi-col-price">
                  <strong className="pi-table-price">{price || "—"}</strong>
                </td>
                <td className="pi-col-mrp">
                  {mrp || hasDiscount ? (
                    <div className="pi-table-mrp-wrap">
                      {mrp && <del className="pi-table-mrp">{mrp}</del>}
                      {hasDiscount && (
                        <span className="pi-table-discount">
                          {product.discount_pct}% off
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="pi-table-muted">—</span>
                  )}
                </td>
                <td className="pi-col-delivery">
                  {etaText ? (
                    <span className="pi-table-delivery-pill" title={etaText}>
                      {etaText}
                    </span>
                  ) : (
                    <span className="pi-table-muted">—</span>
                  )}
                </td>
                <td className="pi-col-actions">
                  <div className="pi-table-actions">
                    <IconButton
                      size="small"
                      className={`pi-table-fav-btn${isFavorite ? " is-active" : ""}`}
                      title={isFavorite ? "Remove from favourites" : "Add to favourites"}
                      aria-label={isFavorite ? "Remove from favourites" : "Add to favourites"}
                      aria-pressed={isFavorite}
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggleFavourite?.(product);
                      }}
                    >
                      {isFavorite ? (
                        <FavoriteIcon fontSize="small" />
                      ) : (
                        <FavoriteBorderIcon fontSize="small" />
                      )}
                    </IconButton>
                    {productUrl ? (
                      <Button
                        className="buy-button pi-table-buy-btn"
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
                        className="buy-button pi-table-buy-btn"
                        variant="contained"
                        size="small"
                        disabled={!onSelectProduct}
                        onClick={handleBuyClick}
                      >
                        Buy Now
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ProductResultsDisplay({
  items,
  keyPrefix,
  viewMode,
  showLiveIndicator = false,
  favouriteKeys,
  compareKeys,
  getProductKey,
  sortField,
  sortDir,
  onSortChange,
  onToggleFavourite,
  onToggleCompare,
  onSelectProduct,
}) {
  if (viewMode === "cards") {
    return (
      <div className="pi-cards-grid">
        {items.map((product, idx) => {
          const key = getProductKey(product);
          return (
            <ProductCard
              key={`${keyPrefix}-${key}-${idx}`}
              product={product}
              showLiveIndicator={showLiveIndicator}
              isFavorite={favouriteKeys.has(key)}
              onToggleFavorite={onToggleFavourite}
              isCompared={compareKeys.has(key)}
              onToggleCompare={onToggleCompare}
              onSelectProduct={onSelectProduct}
            />
          );
        })}
      </div>
    );
  }

  return (
    <ProductListTable
      items={items}
      favouriteKeys={favouriteKeys}
      compareKeys={compareKeys}
      getProductKey={getProductKey}
      sortField={sortField}
      sortDir={sortDir}
      onSortChange={onSortChange}
      onToggleFavourite={onToggleFavourite}
      onToggleCompare={onToggleCompare}
      onSelectProduct={onSelectProduct}
    />
  );
}

function DismissibleError({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div className="pi-error" role="alert">
      <span className="pi-error-text">{message}</span>
      {typeof onDismiss === "function" && (
        <IconButton
          size="small"
          className="pi-error-close"
          aria-label="Dismiss error message"
          onClick={onDismiss}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </div>
  );
}

export default function ExploreView({
  categoryDataMap = {},
  loadingCategory = "",
  exploreError = "",
  existingProducts = [],
  loadingExisting = false,
  existingError = "",
  favouriteKeys = new Set(),
  compareKeys = new Set(),
  getProductKey,
  initialTab = "live",
  initialViewMode = "cards",
  onExploreCategory,
  onLiveSearch,
  onSelectExistingTab,
  onToggleFavourite,
  onToggleCompare,
  onSelectProduct,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [viewMode, setViewMode] = useState(initialViewMode);
  const [activeCategory, setActiveCategory] = useState(null);
  const [activeSubFilter, setActiveSubFilter] = useState("All");
  const [subCategoryCache, setSubCategoryCache] = useState({});
  const [loadingSubFilter, setLoadingSubFilter] = useState("");
  const [subFilterError, setSubFilterError] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [liveResults, setLiveResults] = useState(null);
  const [liveSearching, setLiveSearching] = useState(false);
  const [liveError, setLiveError] = useState("");
  const [liveSortMode, setLiveSortMode] = useState("rating");
  const [sortField, setSortField] = useState("rating");
  const [sortDir, setSortDir] = useState("desc");

  const handleSortModeChange = (mode) => {
    setLiveSortMode(mode);
    setSortField(mode);
    setSortDir(mode === "price" ? "asc" : "desc");
  };

  const handleTableSortChange = (field) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      const nextDir = field === "rating" ? "desc" : "asc";
      setSortField(field);
      setSortDir(nextDir);
      if (field === "rating" || field === "price") {
        setLiveSortMode(field);
      }
    }
  };

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim().toLowerCase());
    }, 250);
    return () => window.clearTimeout(timerId);
  }, [searchInput]);

  const handleSwitchTab = (tab) => {
    setActiveTab(tab);
    if (tab === "existing") {
      onSelectExistingTab?.();
    }
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) return;
    if (activeTab !== "live") {
      setActiveTab("live");
    }
    if (liveSearching) return;
    setLiveSearching(true);
    setLiveError("");
    setLiveResults(null);
    setActiveCategory(null);
    try {
      const items = await onLiveSearch(q);
      setLiveResults({ query: q, items });
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : "Live search failed.");
    } finally {
      setLiveSearching(false);
    }
  };

  const handleCategoryExplore = async (categoryName, { refresh = false } = {}) => {
    setActiveTab("live");
    setLiveResults(null);
    setLiveError("");
    setSubFilterError("");
    setActiveCategory(categoryName);
    setActiveSubFilter("All");
    await onExploreCategory(categoryName, { refresh });
  };

  const handleSubFilterSelect = async (sub, { refresh = false } = {}) => {
    setActiveSubFilter(sub);
    setSubFilterError("");
    if (sub === "All" || !activeCategory) return;

    const cacheKey = `${activeCategory}::${sub}`;
    if (!refresh && Array.isArray(subCategoryCache[cacheKey])) {
      return;
    }
    setLoadingSubFilter(sub);
    try {
      const items = await onLiveSearch(sub);
      setSubCategoryCache((prev) => ({
        ...prev,
        [cacheKey]: Array.isArray(items) ? items : [],
      }));
    } catch (err) {
      setSubFilterError(
        err instanceof Error ? err.message : `Could not fetch ${sub} products.`
      );
    } finally {
      setLoadingSubFilter("");
    }
  };

  const activeCategoryMeta = useMemo(
    () => CATEGORIES.find((c) => c.name === activeCategory) || null,
    [activeCategory]
  );

  const categoryProducts = useMemo(() => {
    if (!activeCategory) return [];
    const list =
      activeSubFilter === "All"
        ? categoryDataMap[activeCategory]?.products || []
        : subCategoryCache[`${activeCategory}::${activeSubFilter}`] || [];
    if (!debouncedQuery) return list;
    return list.filter((p) => matchesQuery(p, debouncedQuery));
  }, [activeCategory, categoryDataMap, subCategoryCache, activeSubFilter, debouncedQuery]);

  const sortedLiveItems = useMemo(
    () => sortProductsByColumn(liveResults?.items || [], sortField, sortDir),
    [liveResults, sortField, sortDir]
  );
  const sortedCategoryProducts = useMemo(
    () => sortProductsByColumn(categoryProducts, sortField, sortDir),
    [categoryProducts, sortField, sortDir]
  );

  const visibleExistingProducts = useMemo(() => {
    const filtered = existingProducts.filter((p) => matchesQuery(p, debouncedQuery));
    return sortProductsByColumn(filtered, sortField, sortDir);
  }, [existingProducts, debouncedQuery, sortField, sortDir]);

  return (
    <section className="pi-view" aria-label="Product Intelligence">
      <div className="pi-backdrop">
        <div className="pi-shell">
          {/* Top Navigation Bar */}
          <header className="pi-topbar">
            <div className="pi-brand">
              <span className="copilot-mark" aria-hidden="true">
                <span />
              </span>
              <div className="pi-brand-copy">
                <h1 className="pi-brand-name">Welcome to Product Intelligence</h1>
                <p className="pi-brand-description">
                  Discover hospital equipment, compare live prices across Indian B2B &amp; retail medical portals, and jump straight into AI-assisted procurement.
                </p>
              </div>
            </div>
            <nav className="pi-product-tabs" aria-label="Product Intelligence sections">
              <button
                type="button"
                className={
                  activeTab === "live" ? "pi-product-tab is-active" : "pi-product-tab"
                }
                onClick={() => handleSwitchTab("live")}
              >
                <span className="pi-product-tab-icon">
                  <OfflineBoltOutlinedIcon aria-hidden="true" />
                </span>
                <span className="pi-product-tab-copy">
                  <span className="pi-product-tab-title">Live Products</span>
                </span>
              </button>
              <button
                type="button"
                className={
                  activeTab === "existing"
                    ? "pi-product-tab is-active"
                    : "pi-product-tab"
                }
                onClick={() => handleSwitchTab("existing")}
              >
                <span className="pi-product-tab-icon">
                  <ViewInArOutlinedIcon aria-hidden="true" />
                </span>
                <span className="pi-product-tab-copy">
                  <span className="pi-product-tab-title">Existing Products</span>
                </span>
              </button>
            </nav>
          </header>

          {/* Wide Search Bar with Supported Supplier Icons */}
          <form className="pi-search-bar" onSubmit={handleSearchSubmit}>
            <SearchIcon className="pi-search-icon" fontSize="small" />
            <input
              type="text"
              className="pi-search-input"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search for any medical instrument, equipment, or paste a product name..."
              aria-label="Search medical products across live suppliers"
            />
            {searchInput && (
              <button
                type="button"
                className="pi-search-clear"
                aria-label="Clear search"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedQuery("");
                }}
              >
                <CloseIcon fontSize="inherit" />
              </button>
            )}
            <div className="pi-supports-strip" aria-hidden="true">
              <span className="pi-supports-label">supports</span>
              <div className="pi-supports-icons">
                {SUPPLIERS.slice(0, 5).map((sup) => (
                  <img
                    key={sup.name}
                    src={sup.icon}
                    alt={sup.name}
                    className="pi-mini-icon"
                  />
                ))}
              </div>
            </div>
            <Button
              type="submit"
              variant="contained"
              size="small"
              className="pi-search-submit"
              disabled={!searchInput.trim() || liveSearching}
            >
              {liveSearching ? "Searching..." : "Search Live"}
            </Button>
          </form>

          {activeTab === "existing" ? (
            <div className="pi-results-panel">
              <div className="pi-results-header">
                <div>
                  <h2>Existing Products Catalog</h2>
                  <p>Products previously discovered and saved across your hospital workspace.</p>
                </div>
                <div className="pi-results-actions">
                  <span className="pi-count-pill">
                    {visibleExistingProducts.length} item(s)
                  </span>
                  {visibleExistingProducts.length > 0 && (
                    <>
                      <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
                      <LiveProductsFilters
                        sortMode={liveSortMode}
                        onSortModeChange={handleSortModeChange}
                      />
                    </>
                  )}
                </div>
              </div>

              <DismissibleError message={existingError} />

              {loadingExisting ? (
                <div className="pi-loading-box" role="status" aria-live="polite">
                  <CircularProgress size={22} />
                  <span>Loading existing products...</span>
                </div>
              ) : visibleExistingProducts.length === 0 ? (
                <div className="pi-empty-box">
                  <h3>No existing products found</h3>
                  <p>
                    Switch to <strong>Live Products</strong> to search across verified Indian medical suppliers.
                  </p>
                </div>
              ) : (
                <ProductResultsDisplay
                  items={visibleExistingProducts}
                  keyPrefix="existing"
                  viewMode={viewMode}
                  favouriteKeys={favouriteKeys}
                  compareKeys={compareKeys}
                  getProductKey={getProductKey}
                  sortField={sortField}
                  sortDir={sortDir}
                  onSortChange={handleTableSortChange}
                  onToggleFavourite={onToggleFavourite}
                  onToggleCompare={onToggleCompare}
                  onSelectProduct={onSelectProduct}
                />
              )}
            </div>
          ) : liveSearching ? (
            <div className="pi-loading-box" role="status" aria-live="polite">
              <CircularProgress size={24} />
              <span>Searching live Indian medical portals for &ldquo;{searchInput.trim()}&rdquo;...</span>
            </div>
          ) : liveResults ? (
            <div className="pi-results-panel">
              <div className="pi-results-header">
                <div className="pi-results-title-group">
                  <button
                    type="button"
                    className="pi-back-btn"
                    onClick={() => {
                      setLiveResults(null);
                      setSearchInput("");
                      setDebouncedQuery("");
                    }}
                  >
                    <ArrowBackIcon fontSize="small" />
                    <span>Back to Product Intelligence</span>
                  </button>
                  <h2>Live Results for &ldquo;{liveResults.query}&rdquo;</h2>
                </div>
                <div className="pi-results-actions">
                  <span className="pi-count-pill">
                    {liveResults.items.length} item(s)
                  </span>
                  {liveResults.items.length > 0 && (
                    <>
                      <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
                      <LiveProductsFilters
                        sortMode={liveSortMode}
                        onSortModeChange={handleSortModeChange}
                      />
                    </>
                  )}
                </div>
              </div>

              <DismissibleError
                message={liveError}
                onDismiss={() => setLiveError("")}
              />

              {liveResults.items.length === 0 ? (
                <div className="pi-empty-box">
                  <h3>No purchasable products found</h3>
                  <p>Try searching with a broader instrument or brand name.</p>
                </div>
              ) : (
                <ProductResultsDisplay
                  items={sortedLiveItems}
                  keyPrefix="live"
                  viewMode={viewMode}
                  showLiveIndicator
                  favouriteKeys={favouriteKeys}
                  compareKeys={compareKeys}
                  getProductKey={getProductKey}
                  sortField={sortField}
                  sortDir={sortDir}
                  onSortChange={handleTableSortChange}
                  onToggleFavourite={onToggleFavourite}
                  onToggleCompare={onToggleCompare}
                  onSelectProduct={onSelectProduct}
                />
              )}
            </div>
          ) : activeCategory && activeCategoryMeta ? (
            <div className="pi-results-panel">
              <div className="pi-results-header">
                <div className="pi-results-title-group">
                  <button
                    type="button"
                    className="pi-back-btn"
                    onClick={() => {
                      setActiveCategory(null);
                      setActiveSubFilter("All");
                    }}
                  >
                    <ArrowBackIcon fontSize="small" />
                    <span>Back to Categories</span>
                  </button>
                  <h2>{activeCategoryMeta.name}</h2>
                  <p>{activeCategoryMeta.description}</p>
                </div>
                <div className="pi-results-actions">
                  <Button
                    variant="outlined"
                    size="small"
                    className="pi-refresh-cat-btn"
                    disabled={
                      loadingCategory === activeCategoryMeta.name ||
                      Boolean(loadingSubFilter)
                    }
                    startIcon={
                      loadingCategory === activeCategoryMeta.name ||
                      Boolean(loadingSubFilter) ? (
                        <CircularProgress size={14} />
                      ) : (
                        <RefreshIcon fontSize="small" />
                      )
                    }
                    onClick={() => {
                      if (activeSubFilter === "All") {
                        handleCategoryExplore(activeCategoryMeta.name, { refresh: true });
                      } else {
                        handleSubFilterSelect(activeSubFilter, { refresh: true });
                      }
                    }}
                  >
                    {loadingCategory === activeCategoryMeta.name ||
                    Boolean(loadingSubFilter)
                      ? "Fetching Live..."
                      : "Refresh Live"}
                  </Button>
                  {categoryProducts.length > 0 && (
                    <>
                      <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
                      <LiveProductsFilters
                        sortMode={liveSortMode}
                        onSortModeChange={handleSortModeChange}
                      />
                    </>
                  )}
                </div>
              </div>

              <div className="pi-subfilter-row" role="tablist" aria-label="Category sub-items">
                {["All", ...activeCategoryMeta.subItems].map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    role="tab"
                    aria-selected={activeSubFilter === sub}
                    className={`pi-subfilter-chip ${activeSubFilter === sub ? "is-active" : ""}`}
                    onClick={() => handleSubFilterSelect(sub)}
                  >
                    {sub}
                  </button>
                ))}
              </div>

              <DismissibleError
                message={subFilterError || exploreError}
                onDismiss={subFilterError ? () => setSubFilterError("") : undefined}
              />

              {loadingCategory === activeCategoryMeta.name ||
              loadingSubFilter === activeSubFilter ? (
                <div className="pi-loading-box" role="status" aria-live="polite">
                  <CircularProgress size={24} />
                  <span>
                    Fetching live{" "}
                    {activeSubFilter !== "All"
                      ? activeSubFilter
                      : activeCategoryMeta.name}{" "}
                    products...
                  </span>
                </div>
              ) : categoryProducts.length === 0 ? (
                <div className="pi-empty-box">
                  <h3>No products found</h3>
                  <p>
                    {debouncedQuery
                      ? `No ${activeSubFilter !== "All" ? activeSubFilter : activeCategoryMeta.name} items match "${searchInput.trim()}".`
                      : `No live listings were returned for ${activeSubFilter !== "All" ? activeSubFilter : activeCategoryMeta.name}.`}
                  </p>
                  <Button
                    variant="contained"
                    size="small"
                    className="pi-explore-btn"
                    onClick={() => {
                      if (debouncedQuery) {
                        setSearchInput("");
                        setDebouncedQuery("");
                      } else if (activeSubFilter === "All") {
                        handleCategoryExplore(activeCategoryMeta.name, { refresh: true });
                      } else {
                        handleSubFilterSelect(activeSubFilter, { refresh: true });
                      }
                    }}
                  >
                    {debouncedQuery ? "Clear Search Filter" : "Retry Live Search"}
                  </Button>
                </div>
              ) : (
                <ProductResultsDisplay
                  items={sortedCategoryProducts}
                  keyPrefix={activeCategoryMeta.name}
                  viewMode={viewMode}
                  showLiveIndicator
                  favouriteKeys={favouriteKeys}
                  compareKeys={compareKeys}
                  getProductKey={getProductKey}
                  sortField={sortField}
                  sortDir={sortDir}
                  onSortChange={handleTableSortChange}
                  onToggleFavourite={onToggleFavourite}
                  onToggleCompare={onToggleCompare}
                  onSelectProduct={onSelectProduct}
                />
              )}
            </div>
          ) : (
            <>
              <div className="pi-suppliers-section">
                <p className="pi-suppliers-intro">
                  Browse live products and current pricing from our trusted supplier portals.
                </p>
                <div className="pi-suppliers-row">
                  <div className="pi-suppliers-list">
                    {SUPPLIERS.map((sup) => (
                      <a
                        key={sup.name}
                        href={sup.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pi-supplier-pill"
                      >
                        <img
                          src={sup.icon}
                          alt=""
                          className="pi-supplier-icon"
                        />
                        <span>{sup.name}</span>
                        <OpenInNewIcon className="pi-supplier-ext" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>

              <DismissibleError
                message={liveError}
                onDismiss={() => setLiveError("")}
              />

              {/* 4-Category Showcase (Reference Screenshot 4 & 5) */}
              <section id="pi-categories" className="pi-categories-section">
                <div className="pi-section-heading">
                  <h2>Discover medical categories to explore</h2>
                  <p>Select a hospital equipment category to fetch live supplier listings on demand</p>
                </div>

                <div className="pi-category-grid">
                  {CATEGORIES.map((cat) => (
                    <article key={cat.name} className="pi-category-card">
                      <div className={`pi-cat-visual pi-cat-${cat.accent}`}>
                        <img
                          src={cat.image}
                          alt={cat.name}
                          className="pi-cat-img"
                        />
                      </div>
                      <div className="pi-cat-body">
                        <h3>{cat.name}</h3>
                        <p>{cat.description}</p>
                        <ul className="pi-cat-sublist">
                          {cat.subItems.slice(0, 4).map((sub) => (
                            <li key={sub}>{sub}</li>
                          ))}
                          {cat.subItems.length > 4 && (
                            <li className="pi-cat-more">
                              +{cat.subItems.length - 4} more
                            </li>
                          )}
                        </ul>
                      </div>
                      <div className="pi-cat-footer">
                        <Button
                          variant="contained"
                          size="small"
                          fullWidth
                          className="pi-explore-btn"
                          onClick={() => handleCategoryExplore(cat.name)}
                        >
                          Explore
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
