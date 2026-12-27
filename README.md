# Night Owl 2D V2
Independent project based on the supplied Tartay reference. Eight evening rounds (17:00–00:00 Asia/Yangon). Public screen shows published results only, not simulated market numbers.

## Cloudflare setup
1. npm install
2. npx wrangler d1 create night-owl-db
3. Replace REPLACE_WITH_NEW_D1_DATABASE_ID in wrangler.jsonc with the new ID. Never use the old database.
4. npx wrangler d1 execute night-owl-db --remote --file=schema.sql
5. npx wrangler secret put ADMIN_PASSWORD
6. npm run deploy
7. Open /admin.html to manage results.

Android APK and domain not configured. UI is responsive HTML/CSS, not a pixel-identical screenshot. Existing admin/history logic adapted from reference; live external deployment not tested.

V2: replace public files and wrangler.jsonc in existing repository. Existing D1 binding retained.
