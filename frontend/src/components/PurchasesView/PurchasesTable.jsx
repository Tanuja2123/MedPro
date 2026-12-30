import { Fragment, useEffect, useMemo, useState } from "react";
import Button from "@mui/material/Button";
import CloseIcon from "@mui/icons-material/Close";
import DeleteIcon from "@mui/icons-material/Delete";
import IconButton from "@mui/material/IconButton";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import SearchIcon from "@mui/icons-material/Search";
import Tooltip from "@mui/material/Tooltip";
import pdfIcon from "../../assets/pdf-icon/pdf.png";
import { getSafeProductUrl } from "../../services/productHelpers";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatInr(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "₹0";
  return `₹${inrFormatter.format(value)}`;
}

export default function PurchasesTable({
  purchases,
  draftOrders = [],
  activeTab = "purchased",
  onTabChange,
  title = "Purchased Products",
  onViewPdf,
  onDeletePurchase,
  onGoToChat,
}) {
  const [expandedId, setExpandedId] = useState(null);
  const [loadingPdfId, setLoadingPdfId] = useState(null);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim().toLowerCase());
    }, 250);
    return () => window.clearTimeout(timerId);
  }, [searchInput]);

  const filteredPurchases = useMemo(() => {
    if (!debouncedQuery) return purchases;
    return purchases.filter((item) =>
      String(item.product_name || "").toLowerCase().includes(debouncedQuery)
    );
  }, [purchases, debouncedQuery]);

  const filteredDraftOrders = useMemo(() => {
    if (!debouncedQuery) return draftOrders;
    return draftOrders.filter((item) =>
      String(item.product_name || "").toLowerCase().includes(debouncedQuery)
    );
  }, [draftOrders, debouncedQuery]);

  const handleOpenPdf = async (purchaseId) => {
    setLoadingPdfId(purchaseId);
    try {
      await onViewPdf(purchaseId);
    } finally {
      setLoadingPdfId(null);
    }
  };

  const showTabs = typeof onTabChange === "function";

  return (
    <div className="purchases-table-panel">
      <div className="purchases-table-header">
        {showTabs ? (
          <div className="purchases-tabs" role="tablist" aria-label="Procurement Spend tabs">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "purchased"}
              className={`purchases-tab-btn ${activeTab === "purchased" ? "is-active" : ""}`}
              onClick={() => onTabChange("purchased")}
            >
              <span>Purchased Products</span>
              <span className="purchases-tab-count">{purchases.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "drafts"}
              className={`purchases-tab-btn ${activeTab === "drafts" ? "is-active" : ""}`}
              onClick={() => onTabChange("drafts")}
            >
              <span>Draft Orders</span>
              <span className="purchases-tab-count">{draftOrders.length}</span>
            </button>
          </div>
        ) : (
          <div className="purchases-table-title">{title}</div>
        )}
        <div className="purchases-search-box">
          <SearchIcon className="purchases-search-icon" fontSize="small" />
          <input
            type="text"
            className="purchases-search-input"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by product name..."
            aria-label={
              activeTab === "drafts"
                ? "Search draft orders by product name"
                : "Search purchased products by product name"
            }
          />
          {searchInput && (
            <button
              type="button"
              className="purchases-search-clear"
              aria-label="Clear product search"
              onClick={() => {
                setSearchInput("");
                setDebouncedQuery("");
              }}
            >
              <CloseIcon fontSize="inherit" />
            </button>
          )}
        </div>
      </div>

      {activeTab === "drafts" ? (
        draftOrders.length === 0 ? (
          <div className="purchases-empty purchases-empty--inline">
            <h3>No draft orders yet</h3>
            <p>
              When you click <strong>Buy on Store</strong> in Price Compare, the item is saved here so you can revisit or track pending orders before uploading the final invoice.
            </p>
          </div>
        ) : filteredDraftOrders.length === 0 ? (
          <div className="purchases-search-empty">
            <span>No draft orders match &ldquo;{searchInput.trim()}&rdquo;.</span>
            <button
              type="button"
              className="purchases-search-reset"
              onClick={() => {
                setSearchInput("");
                setDebouncedQuery("");
              }}
            >
              Clear search
            </button>
          </div>
        ) : (
          <table className="purchases-table purchases-drafts-table">
            <colgroup>
              <col className="col-draft-product" />
              <col className="col-draft-supplier" />
              <col className="col-draft-price" />
              <col className="col-draft-date" />
              <col className="col-draft-buy" />
              <col className="col-actions" />
            </colgroup>
            <thead>
              <tr>
                <th>Product</th>
                <th>Supplier</th>
                <th>Listed Price</th>
                <th>Clicked Date</th>
                <th>Action</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filteredDraftOrders.map((item) => {
                const safeUrl = getSafeProductUrl(item.product_url);
                const supplierName = item.supplier || "—";
                const clickedDate =
                  item.purchase_date ||
                  (item.created_at ? String(item.created_at).slice(0, 10) : "—");
                return (
                  <tr key={item.id} className="purchases-row">
                    <td>
                      <Tooltip title={item.product_name} arrow placement="top">
                        <span className="truncate-text">{item.product_name}</span>
                      </Tooltip>
                    </td>
                    <td className="supplier-cell">
                      <Tooltip title={supplierName} arrow placement="top">
                        <span className="truncate-text">{supplierName}</span>
                      </Tooltip>
                    </td>
                    <td className="paid-cell">
                      {item.total_inr > 0 ? formatInr(item.total_inr) : "Check store"}
                    </td>
                    <td className="date-cell">{clickedDate}</td>
                    <td>
                      {safeUrl ? (
                        <Button
                          size="small"
                          variant="outlined"
                          component="a"
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          endIcon={<OpenInNewIcon fontSize="inherit" />}
                          className="view-pdf-btn"
                        >
                          Buy Now
                        </Button>
                      ) : (
                        <span className="sub-cell">—</span>
                      )}
                    </td>
                    <td className="action-cell">
                      <Tooltip title="Remove draft order">
                        <IconButton
                          size="small"
                          className="delete-purchase-btn"
                          aria-label={`Delete draft ${item.product_name}`}
                          onClick={() => onDeletePurchase(item.id)}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )
      ) : purchases.length === 0 ? (
        <div className="purchases-empty purchases-empty--inline">
          <h3>No purchases recorded yet</h3>
          <p>
            Upload a digital GST invoice PDF (from Amazon, Medikabazaar, Apollo, 1mg, or your distributor) to automatically extract line items and store the bill.
          </p>
          {typeof onGoToChat === "function" && (
            <Button variant="outlined" size="small" onClick={onGoToChat}>
              Search Products in Chat
            </Button>
          )}
        </div>
      ) : filteredPurchases.length === 0 ? (
        <div className="purchases-search-empty">
          <span>No products match &ldquo;{searchInput.trim()}&rdquo;.</span>
          <button
            type="button"
            className="purchases-search-reset"
            onClick={() => {
              setSearchInput("");
              setDebouncedQuery("");
            }}
          >
            Clear search
          </button>
        </div>
      ) : (
        <table className="purchases-table">
          <colgroup>
            <col className="col-invoice" />
            <col className="col-product" />
            <col className="col-supplier" />
            <col className="col-paid" />
            <col className="col-tax" />
            <col className="col-pdf" />
            <col className="col-actions" />
          </colgroup>
          <thead>
            <tr>
              <th>Invoice / Order #</th>
              <th>Product</th>
              <th>Supplier</th>
              <th>Paid</th>
              <th>GST / Tax</th>
              <th>Bill PDF</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filteredPurchases.map((item) => {
              const isExpanded = expandedId === item.id;
              const invoiceId = item.invoice_number || item.order_number || "—";
              const supplierName = item.supplier || "—";
              const taxLabel =
                item.tax_amount_inr > 0
                  ? `${item.tax_rate_pct ? `${item.tax_rate_pct}% ` : ""}${item.tax_type || "GST"} · ${formatInr(item.tax_amount_inr)}`
                  : "Included / N/A";
              return (
                <Fragment key={item.id}>
                  <tr className="purchases-row">
                    <td className="invoice-id-cell">
                      <Tooltip title={invoiceId} arrow placement="top">
                        <span className="truncate-text">{invoiceId}</span>
                      </Tooltip>
                    </td>
                    <td>
                      <Tooltip title={item.product_name} arrow placement="top">
                        <button
                          type="button"
                          className="product-link-btn"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedId(isExpanded ? null : item.id)
                          }
                        >
                          <span className="product-expand-icon" aria-hidden="true">
                            {isExpanded ? (
                              <KeyboardArrowDownIcon fontSize="small" />
                            ) : (
                              <KeyboardArrowRightIcon fontSize="small" />
                            )}
                          </span>
                          <span className="truncate-text">{item.product_name}</span>
                        </button>
                      </Tooltip>
                    </td>
                    <td className="supplier-cell">
                      <Tooltip title={supplierName} arrow placement="top">
                        <span className="truncate-text">{supplierName}</span>
                      </Tooltip>
                    </td>
                    <td className="paid-cell">{formatInr(item.total_inr)}</td>
                    <td>
                      <Tooltip title={taxLabel} arrow placement="top">
                        <span className="pill-badge pill-green truncate-pill">
                          {taxLabel}
                        </span>
                      </Tooltip>
                    </td>
                    <td>
                      {item.has_pdf ? (
                        <Tooltip
                          title={
                            loadingPdfId === item.id ? "Opening PDF..." : "Open PDF"
                          }
                        >
                          <span>
                            <IconButton
                              size="small"
                              className="view-pdf-icon-btn"
                              aria-label="Open bill PDF"
                              disabled={loadingPdfId === item.id}
                              onClick={() => handleOpenPdf(item.id)}
                            >
                              <img
                                className="pdf-icon-image"
                                src={pdfIcon}
                                alt=""
                              />
                            </IconButton>
                          </span>
                        </Tooltip>
                      ) : (
                        <span className="sub-cell">—</span>
                      )}
                    </td>
                    <td className="action-cell">
                      <IconButton
                        size="small"
                        className="delete-purchase-btn"
                        aria-label={`Delete ${item.product_name}`}
                        onClick={() => onDeletePurchase(item.id)}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="details-row">
                      <td colSpan={7}>
                        <div className="details-grid">
                          <div className="detail-item detail-item-wide">
                            <span className="detail-label">Product</span>
                            <span className="detail-value">{item.product_name}</span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Sold By</span>
                            <span className="detail-value">
                              {item.sold_by || item.supplier || "—"}
                            </span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Quantity</span>
                            <span className="detail-value">{item.quantity}</span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Payment Mode</span>
                            <span className="detail-value">
                              {item.payment_mode || "Invoice"}
                            </span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Invoice Date</span>
                            <span className="detail-value">
                              {item.purchase_date || "—"}
                            </span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Pre-Tax Unit Price</span>
                            <span className="detail-value">
                              {formatInr(item.unit_price_inr)}
                            </span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Order #</span>
                            <span className="detail-value">
                              {item.order_number || "—"}
                            </span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Seller GSTIN</span>
                            <span className="detail-value">
                              {item.supplier_gstin || "—"}
                            </span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Seller PAN</span>
                            <span className="detail-value">
                              {item.supplier_pan || "—"}
                            </span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Place of Supply</span>
                            <span className="detail-value">
                              {item.place_of_supply || "—"}
                            </span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Transaction ID</span>
                            <span className="detail-value">
                              {item.payment_txn_id || "—"}
                            </span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Uploaded File</span>
                            <span className="detail-value">
                              {item.file_name || "—"}
                            </span>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
