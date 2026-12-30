"""Unit tests for ComparisonStore (SQLite fallback mode, user-scoped)."""

from backend.services.comparison_store import ComparisonStore


def test_save_list_and_delete_comparison_scoped_by_user(tmp_path):
    store = ComparisonStore(sqlite_path=str(tmp_path / "cmp.db"))
    saved = store.save_comparison(
        user_email="alice@hospital.org",
        title="Slit Lamp Comparison",
        items=[{"name": "Matronix SL-20 C3", "price_inr": 53760}, {"name": "Labomed SLX 40", "price_inr": 111831}],
        matrix=[{"attribute": "Price", "values": ["₹53,760", "₹1,11,831"]}],
        winner_name="Matronix SL-20 C3",
        recommendation="Best value for routine OPD.",
        potential_savings="₹58,071 / unit",
    )
    assert saved["winner_name"] == "Matronix SL-20 C3"

    assert len(store.list_comparisons(user_email="alice@hospital.org")) == 1
    assert store.list_comparisons(user_email="bob@hospital.org") == []

    # Bob cannot delete Alice's comparison
    assert store.delete_comparison(saved["id"], user_email="bob@hospital.org") is False
    assert store.delete_comparison(saved["id"], user_email="alice@hospital.org") is True
    assert store.list_comparisons(user_email="alice@hospital.org") == []
