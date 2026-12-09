# Development

- Local app, no deployment or cloud database required.
- Frontend lives in `dist/`; the Python server uses the standard library.
- Start with `python3 serve.py --no-browser` on http://127.0.0.1:4173.
- Do not open a browser automatically during development.
- Preserve the IndexedDB schema and backup format when changing storage.
- Never commit personal product records, photos, receipts, credentials or backups.
- Run frontend checks with `node --test tests/*.test.mjs`.
- Run image download/server checks with `python3 -m unittest discover -s tests -p 'test_*.py'`.
