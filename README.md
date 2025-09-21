# PWA-Database (Wells PWA)

A Progressive Web App to manage groundwater wells and related data using Supabase (PostgreSQL).

Features
- Wells: add and list wells; map visualization (Leaflet).
- Monthly Readings:
  - Single Entry: choose a well, enter meters/levels, abstraction auto or manual.
  - Batch Entry Grid: multiple rows, per-row well select; “Save All” upserts by (well, year, month).
- Water Quality, Maintenance, Service Areas forms (create).
- Readings List: searchable, newest first, labeled by well metadata (no DB joins).
- PWA: offline shell (service worker + manifest).

Getting Started
1) Supabase
- Create a project, copy URL and anon key.
- SQL → run `sql/schema.sql`.
- For development, run `sql/rls_demo_open.sql` to enable anon read/write (do NOT use in production).

2) Configure
- Edit `config.js` with your Supabase URL and anon key.

3) Run
- Serve statically (e.g., `npx serve .`, GitHub Pages, or Vercel).
- Open in browser. If you update code and don’t see changes, hard-refresh or bump the query version in script tags (e.g., ?v=2).

Notes
- `monthly_abstraction_m3` is editable; if you leave it blank, a trigger auto-fills it from (meter_current - meter_last).
- Unique reading per well per month enforced via index (well_id, year, month). Upserts update existing rows.
- RLS demo policies allow anon read/write for quick testing; tighten for production.