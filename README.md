# tacit

*Knows. Never says.*

A private log for handling people and situations with good judgment. It replaces the earlier Psychology app and uses the same `psychology_*` tables in the General_apps Supabase project. Log entries are rows in `psychology_incidents`.

Plain HTML, CSS and JavaScript, with no build step. GitHub Pages serves `main` from the root.

## Setup

In Supabase (General_apps), open **Authentication → URL Configuration → Redirect URLs** and add:

    https://celeritas7.github.io/tacit/

Then run the files in `sql/` in order, in the SQL Editor.

## Privacy

This repository is public. Keep entries, names, email addresses and secret keys out of it. The URL and publishable key in `config.js` are meant for browsers; row-level security limits each account to its own rows.

## Run locally

    python3 -m http.server 8000

Google sign-in works locally only if `http://localhost:8000/` is also in the redirect URLs.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell and content security policy |
| `app.js` | Sign-in and screens |
| `entries.js` | Reading and writing log entries |
| `tips.js` | Tip card wording |
| `theme.js` | Light, dark and automatic appearance |
| `styles.css` | Design |
| `config.js` | Public Supabase settings |
| `sql/` | Database changes, run by hand |
| `tests/access.sh` | Checks, on a throwaway local Postgres, that one account can't reach another's entries |
| `vendor/` | Supabase client 2.121.0, unmodified |
