# Changelog

## 0.1.0 (unreleased)

### Added
- Import from .xlsx, .csv, .tsv and pasted cells, with layout and column detection
- Review with errors, warnings and notes, one-click fixes, inline editing, undo and autosave
- Seven documents with print previews, and PDF, Excel, CSV, web page and ZIP exports
- Dashboard, orders, import templates, business details, help and six sample orders
- Accounts, team workspaces with switching, plans enforced on the server, Stripe Checkout and Customer Portal
- Website with pricing, six free tools and eight guides

### Fixed during review, before any release
- A stray quotation mark in a CSV no longer hides the rows after it
- Total rows with unusual labels or prices are recognized, or asked about
- `S-M`, `0-3M`, `1X` and `1XL` are no longer read as a different size
- A merged quantity cell is counted once
- A second heading row further down no longer hides the rows above it
- "Same people, combine them" affects only the names it lists
- Two checkout tabs can't lead to two subscriptions, and deleting an account ends all of them
- Reopening an order while it is saving shows the latest edit
