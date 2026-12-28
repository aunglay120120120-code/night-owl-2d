# Night Owl 2D — Tartay feature parity build

This build keeps the Night Owl 2D identity, visual assets, Cloudflare Worker name, existing D1 database binding and database ID from the supplied Night Owl project. It ports/retains the Tartay 2D workflow features supported by the supplied Tartay source.

## Included
- Eight scheduled rounds (05:00 PM through 12:00 AM, Asia/Yangon operational time).
- Tartay public Live Market API integration at `https://tartay2d.com/api/market`.
- Public state, today's results, date/history APIs and daily/weekly gift APIs.
- Admin login, SET/VALUE-to-2D calculation, Save Schedule, Publish Now, Auto Publish, Undo Publish and save-all-rounds.
- Scheduled auto-publish via the existing every-minute Worker cron.
- Admin round status: `✓ Updated` is shown only when the backend reports that the round is public; scheduled/pending states remain distinct.
- System status, admin audit log, JSON backup, safety-backup-before-restore and merge restore.
- Calendar history browsing across up to 365 days.
- Existing Night Owl design/assets and existing D1 configuration retained.

## Important
- No D1 database was created, deleted, renamed or migrated by this source edit. The existing `DB` binding and database ID are preserved.
- Deployment has not been performed from this environment. Cloudflare secrets (including `ADMIN_PASSWORD`) and production API availability must be verified in the target account.
- The upstream Live Market API is read-only for live market data; Admin result publishing remains controlled by the Night Owl Worker and its existing D1 database.
