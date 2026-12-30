import CloseIcon from "@mui/icons-material/Close";
import Button from "@mui/material/Button";
import "./CompareTray.css";

export default function CompareTray({
  items,
  comparing,
  onRemove,
  onClear,
  onCompareNow,
}) {
  if (!items.length) return null;

  return (
    <aside className="compare-tray" aria-label="Comparison queue">
      <div className="compare-tray-chips">
        {items.map((item) => (
          <span className="compare-tray-chip" key={item._key}>
            <span className="compare-tray-chip-label" title={item.name}>
              {item.name}
            </span>
            <button
              type="button"
              className="compare-tray-chip-remove"
              aria-label={`Remove ${item.name} from compare`}
              onClick={() => onRemove(item)}
              disabled={comparing}
            >
              <CloseIcon fontSize="inherit" />
            </button>
          </span>
        ))}
      </div>

      <div className="compare-tray-actions">
        <Button
          variant="contained"
          size="small"
          disabled={items.length < 2 || comparing}
          onClick={onCompareNow}
        >
          {comparing ? "Comparing..." : `Compare Now (${items.length}/4)`}
        </Button>
        <Button
          variant="text"
          size="small"
          className="compare-tray-clear"
          disabled={comparing}
          onClick={onClear}
        >
          Clear
        </Button>
      </div>
    </aside>
  );
}
