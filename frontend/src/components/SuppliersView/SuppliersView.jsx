import { useEffect, useMemo, useState } from "react";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import Button from "@mui/material/Button";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CircularProgress from "@mui/material/CircularProgress";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import Tooltip from "@mui/material/Tooltip";
import PurchasesTable, { formatInr } from "../PurchasesView/PurchasesTable";
import "../PurchasesView/PurchasesView.css";
import "./SuppliersView.css";

function getSupplierKey(item) {
  const name = (item.supplier || "").trim().toLowerCase();
  if (name) return `name:${name}`;
  const gstin = (item.supplier_gstin || "").trim().toUpperCase();
  return gstin ? `gstin:${gstin}` : "unknown-supplier";
}

function getBillKey(item) {
  const inv = (item.invoice_number || "").trim();
  if (inv) return `inv:${inv}`;
  const ord = (item.order_number || "").trim();
  if (ord) return `ord:${ord}`;
  const file = (item.file_name || "").trim();
  if (file) return `file:${file}`;
  return `id:${item.id}`;
}

function formatFallbackDate(isoStr) {
  if (!isoStr) return "—";
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function aggregateSuppliers(purchases) {
  const map = new Map();

  for (const item of purchases) {
    const key = getSupplierKey(item);
    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        name: (item.supplier || "").trim() || "Unknown Supplier",
        gstin: (item.supplier_gstin || "").trim(),
        pan: (item.supplier_pan || "").trim(),
        placeOfSupply: (item.place_of_supply || "").trim(),
        totalSpend: 0,
        totalGst: 0,
        billKeys: new Set(),
        soldBySet: new Set(),
        items: [],
        paymentCounts: new Map(),
        lastPurchaseDate: (item.purchase_date || "").trim() || formatFallbackDate(item.created_at),
      };
      map.set(key, entry);
    }

    if (!entry.gstin && item.supplier_gstin) entry.gstin = item.supplier_gstin.trim();
    if (!entry.pan && item.supplier_pan) entry.pan = item.supplier_pan.trim();
    if (!entry.placeOfSupply && item.place_of_supply) {
      entry.placeOfSupply = item.place_of_supply.trim();
    }
    const soldBy = (item.sold_by || "").trim();
    if (soldBy) entry.soldBySet.add(soldBy);

    entry.totalSpend += Number(item.total_inr) || 0;
    entry.totalGst += Number(item.tax_amount_inr) || 0;
    entry.billKeys.add(getBillKey(item));
    entry.items.push(item);

    const mode = (item.payment_mode || "").trim();
    if (mode) {
      entry.paymentCounts.set(mode, (entry.paymentCounts.get(mode) || 0) + 1);
    }
  }

  return Array.from(map.values())
    .map((entry) => {
      let primaryPaymentMode = "Invoice";
      let topCount = 0;
      for (const [mode, count] of entry.paymentCounts.entries()) {
        if (count > topCount) {
          topCount = count;
          primaryPaymentMode = mode;
        }
      }
      return {
        key: entry.key,
        name: entry.name,
        soldByList: Array.from(entry.soldBySet),
        gstin: entry.gstin,
        pan: entry.pan,
        placeOfSupply: entry.placeOfSupply,
        totalSpend: Math.round(entry.totalSpend * 100) / 100,
        totalGst: Math.round(entry.totalGst * 100) / 100,
        billsCount: entry.billKeys.size,
        itemsCount: entry.items.length,
        lastPurchaseDate: entry.lastPurchaseDate,
        primaryPaymentMode,
        items: entry.items,
      };
    })
    .sort((a, b) => b.totalSpend - a.totalSpend);
}

export default function SuppliersView({
  purchases,
  loading = false,
  purchaseError,
  onViewPdf,
  onDeletePurchase,
  onGoToPurchases,
}) {
  const [selectedSupplierKey, setSelectedSupplierKey] = useState(null);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim().toLowerCase());
    }, 250);
    return () => window.clearTimeout(timerId);
  }, [searchInput]);

  const suppliers = useMemo(() => aggregateSuppliers(purchases), [purchases]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.key === selectedSupplierKey) || null,
    [suppliers, selectedSupplierKey]
  );

  const filteredSuppliers = useMemo(() => {
    if (!debouncedQuery) return suppliers;
    return suppliers.filter((s) => s.name.toLowerCase().includes(debouncedQuery));
  }, [suppliers, debouncedQuery]);

  const totalSpendAll = useMemo(
    () => suppliers.reduce((sum, s) => sum + s.totalSpend, 0),
    [suppliers]
  );
  const totalBillsAll = useMemo(
    () => suppliers.reduce((sum, s) => sum + s.billsCount, 0),
    [suppliers]
  );

  if (selectedSupplier) {
    return (
      <section className="purchases-view" aria-label="Supplier Details">
        <div className="purchases-container">
          <div className="supplier-back-row">
            <Button
              size="small"
              variant="text"
              className="supplier-back-btn"
              startIcon={<ArrowBackIcon fontSize="small" />}
              onClick={() => setSelectedSupplierKey(null)}
            >
              Back to Suppliers
            </Button>
          </div>

          <div className="supplier-detail-card">
            <div className="supplier-detail-top">
              <h2 className="supplier-detail-name">{selectedSupplier.name}</h2>
            </div>

            <div className="supplier-detail-kpis">
              <div className="supplier-mini-kpi">
                <span>Total Purchased</span>
                <strong>{formatInr(selectedSupplier.totalSpend)}</strong>
              </div>
              <div className="supplier-mini-kpi">
                <span>Total GST Paid</span>
                <strong className="kpi-green">
                  {formatInr(selectedSupplier.totalGst)}
                </strong>
              </div>
              <div className="supplier-mini-kpi">
                <span>Bills &amp; Items</span>
                <strong className="kpi-blue">
                  {selectedSupplier.billsCount}{" "}
                  {selectedSupplier.billsCount === 1 ? "Bill" : "Bills"} ·{" "}
                  {selectedSupplier.itemsCount}{" "}
                  {selectedSupplier.itemsCount === 1 ? "Item" : "Items"}
                </strong>
              </div>
              <div className="supplier-mini-kpi">
                <span>Last Purchase</span>
                <strong>{selectedSupplier.lastPurchaseDate}</strong>
              </div>
            </div>
          </div>

          {purchaseError && (
            <div className="purchases-error" role="alert">
              {purchaseError}
            </div>
          )}

          <PurchasesTable
            purchases={selectedSupplier.items}
            title={`Bills & Purchased Products (${selectedSupplier.itemsCount})`}
            onViewPdf={onViewPdf}
            onDeletePurchase={onDeletePurchase}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="purchases-view" aria-label="Suppliers">
      <div className="purchases-container">
        <header className="purchases-header">
          <div>
            <p>
              Track vendor spend, GST paid, bill counts, and purchase history across uploaded hospital invoices
            </p>
          </div>
        </header>

        {purchaseError && (
          <div className="purchases-error" role="alert">
            {purchaseError}
          </div>
        )}

        <div className="purchases-kpis">
          <div className="purchases-kpi">
            <span>Total Suppliers</span>
            <strong className="kpi-blue">
              {loading && purchases.length === 0 ? "—" : suppliers.length}
            </strong>
          </div>
          <div className="purchases-kpi">
            <span>Total Spend Across Suppliers</span>
            <strong>
              {loading && purchases.length === 0 ? "—" : formatInr(totalSpendAll)}
            </strong>
          </div>
          <div className="purchases-kpi">
            <span>Total Bills</span>
            <strong className="kpi-green">
              {loading && purchases.length === 0 ? "—" : totalBillsAll}
            </strong>
          </div>
        </div>

        {loading && purchases.length === 0 ? (
          <div className="purchases-table-panel">
            <div className="purchases-table-title">All Suppliers</div>
            <div className="purchases-fetch-loading" role="status" aria-live="polite">
              <CircularProgress size={22} />
              <span>Loading suppliers...</span>
            </div>
          </div>
        ) : suppliers.length === 0 ? (
          <div className="purchases-empty">
            <h3>No suppliers recorded yet</h3>
            <p>
              Upload a GST invoice PDF in Purchases to automatically build your hospital supplier ledger and spend history.
            </p>
            <Button variant="outlined" size="small" onClick={onGoToPurchases}>
              Go to Purchases
            </Button>
          </div>
        ) : (
          <div className="purchases-table-panel">
            <div className="purchases-table-header">
              <div className="purchases-table-title">All Suppliers</div>
              <div className="purchases-search-box">
                <SearchIcon className="purchases-search-icon" fontSize="small" />
                <input
                  type="text"
                  className="purchases-search-input"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by supplier name..."
                  aria-label="Search suppliers by name"
                />
                {searchInput && (
                  <button
                    type="button"
                    className="purchases-search-clear"
                    aria-label="Clear supplier search"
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

            {filteredSuppliers.length === 0 ? (
              <div className="purchases-search-empty">
                <span>No suppliers match &ldquo;{searchInput.trim()}&rdquo;.</span>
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
                  <col className="sup-col-name" />
                  <col className="sup-col-bills" />
                  <col className="sup-col-spend" />
                  <col className="sup-col-gst" />
                  <col className="sup-col-date" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Supplier</th>
                    <th>Bills &amp; Items</th>
                    <th>Total Spend</th>
                    <th>Total GST Paid</th>
                    <th>Last Purchase</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSuppliers.map((sup) => {
                    const billItemsLabel = `${sup.billsCount} ${sup.billsCount === 1 ? "Bill" : "Bills"} · ${sup.itemsCount} ${sup.itemsCount === 1 ? "Item" : "Items"}`;
                    return (
                      <tr
                        key={sup.key}
                        className="purchases-row supplier-clickable-row"
                        onClick={() => setSelectedSupplierKey(sup.key)}
                      >
                        <td>
                          <Tooltip title={sup.name} arrow placement="top">
                            <button
                              type="button"
                              className="supplier-name-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedSupplierKey(sup.key);
                              }}
                            >
                              <span className="truncate-text">{sup.name}</span>
                              <ChevronRightIcon
                                className="supplier-row-arrow"
                                fontSize="small"
                              />
                            </button>
                          </Tooltip>
                        </td>
                        <td>
                          <span className="supplier-bills-text">{billItemsLabel}</span>
                        </td>
                        <td className="paid-cell">{formatInr(sup.totalSpend)}</td>
                        <td>
                          <span className="pill-badge pill-green">
                            {formatInr(sup.totalGst)}
                          </span>
                        </td>
                        <td className="supplier-date-cell">{sup.lastPurchaseDate}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
