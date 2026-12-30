# Price Compare Product Highlights Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the selected product's specification table with a compact checkmark list and show its supplied rating separately.

**Architecture:** Keep `extractSpecRows` as the source of display-ready specification values. In `PriceCompareView`, render product spec rows as a list, excluding supplier, delivery, and rating metadata; render rating and review count directly from the selected product. Style only the detail-card additions.

**Tech Stack:** React, CSS, Node.js built-in test runner, Vite SSR test setup.

**Spec:** `docs/superpowers/specs/2026-12-07-price-compare-highlights-design.md`

## Global Constraints

- Change only the Price Compare detail card and its focused tests.
- Keep the existing price, buy action, summary, alternatives, and overall page layout unchanged.
- Only display real `rating` / `reviews` values supplied by the listing; do not fabricate missing values.

## Review Focus

- Missing `rating`: show no rating badge.
- Missing `reviews`: show the rating without a fabricated count.
- Supplier and delivery metadata: do not render either as a checkmark product highlight.
- Empty specifications: render no empty checklist.
- Non-finite rating values: show no rating badge.

---

### Task 1: Updating Price Compare product highlights

**Files:**
- Modify: `frontend/src/components/PriceCompareView/PriceCompareView.jsx`
- Modify: `frontend/src/components/PriceCompareView/PriceCompareView.css`
- Test: `frontend/tests/priceCompareView.test.js`

**Interfaces:**
- Consumes: `extractSpecRows(product)` rows with `label` and `value`; product `rating` and `reviews` fields.
- Produces: checkmark list markup for eligible specification values, plus an independent rating badge and optional localized ratings count.

- [x] **Step 1: Add failing rendering tests** for the checkmark list and label-free values, excluding Supplier and Delivery; rating `4.3` with `18000` reviews renders `4.3` and `18,000 ratings`; missing reviews omit the count; missing or non-finite ratings omit the badge; empty specifications render no empty list.
- [x] **Step 2: Run the focused test** with `node --test frontend/tests/priceCompareView.test.js` and confirm the new assertions fail against the current table.
- [x] **Step 3: Update the detail-card JSX and CSS** to render eligible spec values with check icons and a separate rating row. Format the optional review count with `toLocaleString("en-IN")`; guard ratings with `Number.isFinite`.
- [x] **Step 4: Run focused tests and build** with `node --test frontend/tests/priceCompareView.test.js` and `npm --prefix frontend run build`; both must pass.
