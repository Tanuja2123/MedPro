import { useRef, useState } from "react";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import PurchasesTable, { formatInr } from "./PurchasesTable";
import "./PurchasesView.css";

export default function PurchasesView({
  purchases,
  draftOrders = [],
  loading = false,
  uploading,
  purchaseError,
  uploadSuccess,
  onUploadInvoice,
  onViewPdf,
  onDeletePurchase,
  onGoToChat,
}) {
  const fileInputRef = useRef(null);
  const [activeTab, setActiveTab] = useState("purchased");

  const totalSpend = purchases.reduce(
    (sum, item) => sum + (Number(item.total_inr) || 0),
    0
  );
  const totalGst = purchases.reduce(
    (sum, item) => sum + (Number(item.tax_amount_inr) || 0),
    0
  );

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadInvoice(file);
    }
    event.target.value = "";
  };

  return (
    <section className="purchases-view" aria-label="Purchases and Cost Optimization">
      <div className="purchases-container">
        <header className="purchases-header">
          <div>
            <h2>Purchases &amp; Cost Optimization</h2>
            <p>
              Track products purchased through MedProcure Copilot and uploaded hospital GST invoices
            </p>
          </div>
          <div className="purchases-header-actions">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              hidden
              onChange={handleFileChange}
            />
            <Button
              variant="contained"
              size="small"
              className="upload-invoice-btn"
              disabled={uploading}
              startIcon={<UploadFileIcon fontSize="small" />}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? "Parsing Invoice..." : "Upload Invoice PDF"}
            </Button>
          </div>
        </header>

        {uploading && (
          <div className="purchases-loading" role="status" aria-live="polite">
            <CircularProgress size={18} />
            <span>
              <strong>Processing your invoice PDF...</strong> Extracting line items, GST details, and saving bill to storage. Please do not refresh or close this page.
            </span>
          </div>
        )}

        {purchaseError && (
          <div className="purchases-error" role="alert">
            {purchaseError}
          </div>
        )}

        {uploadSuccess && (
          <div className="purchases-success" role="status">
            {uploadSuccess}
          </div>
        )}

        <div className="purchases-kpis">
          <div className="purchases-kpi">
            <span>Total Purchased</span>
            <strong>{loading && purchases.length === 0 ? "—" : formatInr(totalSpend)}</strong>
          </div>
          <div className="purchases-kpi">
            <span>Total GST Paid</span>
            <strong className="kpi-green">
              {loading && purchases.length === 0 ? "—" : formatInr(totalGst)}
            </strong>
          </div>
          <div className="purchases-kpi">
            <span>Recorded Items</span>
            <strong className="kpi-blue">
              {loading && purchases.length === 0 ? "—" : purchases.length}
            </strong>
          </div>
        </div>

        {loading && purchases.length === 0 && draftOrders.length === 0 ? (
          <div className="purchases-table-panel">
            <div className="purchases-table-title">Purchased Products</div>
            <div className="purchases-fetch-loading" role="status" aria-live="polite">
              <CircularProgress size={22} />
              <span>Loading your purchased products...</span>
            </div>
          </div>
        ) : (
          <PurchasesTable
            purchases={purchases}
            draftOrders={draftOrders}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            title="Purchased Products"
            onViewPdf={onViewPdf}
            onDeletePurchase={onDeletePurchase}
            onGoToChat={onGoToChat}
          />
        )}
      </div>
    </section>
  );
}
