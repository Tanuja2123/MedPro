import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import ProductCard from "../ProductCard/ProductCard";
import "./FavouritesView.css";

export default function FavouritesView({
  favourites,
  loading = false,
  favouriteError,
  compareKeys,
  getProductKey,
  onToggleFavourite,
  onToggleCompare,
  onSelectProduct,
  onGoToChat,
}) {
  return (
    <section className="favourites-view" aria-label="Favourites">
      <div className="favourites-container">
        {favouriteError && (
          <div className="favourites-error" role="alert">
            {favouriteError}
          </div>
        )}

        {loading && favourites.length === 0 ? (
          <div className="favourites-loading" role="status" aria-live="polite">
            <CircularProgress size={22} />
            <span>Loading your favourite products...</span>
          </div>
        ) : favourites.length === 0 ? (
          <div className="favourites-empty">
            <h3>No favourites yet</h3>
            <p>
              Click the heart icon on any product card in Chat to save it here.
            </p>
            <Button variant="contained" size="small" onClick={onGoToChat}>
              Go to Chat
            </Button>
          </div>
        ) : (
          <div className="favourites-grid">
            {favourites.map((fav) => {
              const product = fav.product || {};
              const key = fav.product_key || getProductKey(product);
              return (
                <ProductCard
                  key={fav.id || key}
                  product={product}
                  isFavorite={true}
                  onToggleFavorite={onToggleFavourite}
                  isCompared={compareKeys.has(key)}
                  onToggleCompare={onToggleCompare}
                  onSelectProduct={onSelectProduct}
                  showSupplierTag
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
