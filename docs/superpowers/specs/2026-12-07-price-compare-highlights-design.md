# Price Compare Product Highlights Design

## Intent

Make the selected product's Type, Specs, Feature, and Memory details easier to scan in Price Compare by matching the supplied checkmark-list reference and adding a visible rating.

## Goals and constraints

- Replace the specification label/value table with a compact checkmark list of specification values.
- Show rating and review count as a separate badge/label when supplied by the listing; never invent missing values.
- Keep the existing price, buy action, summary, alternatives, and overall page layout unchanged.
- Limit the product change to the Price Compare detail card.

## Approaches

- **Checkmark list + separate rating (chosen):** matches the supplied reference and gives rating its own clear treatment.
- **Keep the table + add rating:** preserves labels but does not match the requested visual style.

The chosen approach will use existing `rating` and `reviews` product fields. Supplier and delivery metadata will not be presented as product highlights; delivery remains in its existing price metadata area.

## Implementation scope

Update the Price Compare view and its styles, with focused rendering tests for populated specifications, available rating data, and missing rating data. Do not change other views or product behavior.
