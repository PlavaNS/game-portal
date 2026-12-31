# Shared design

I Love All Books (PlavaNS/indie-books) and I Love Web Games (PlavaNS/game-portal) must always look the same (Marko, 30.12.2026). Every visual or layout change made on one site is made on the other in the same session. `static/assets/hero.css` is identical in both repos.

# Sponsor material

Marko 30.12.2026: always use the best images, videos and quotes we can get. We offer this as a service and profit from it. Before a sponsored or featured game goes live, fetch the largest original art, video and real quotes from the developer's own page or store listing, and check the hero at a wide screen and on a phone for blur or crop. Quotes must be real; developer quotes need the developer's yes. Hero art goes into `static/assets/community/` as WebP (quality 84, full size, keep the original JPG beside it): on 30.12.2026 three sponsor hero JPGs alone were 437 KB of the home page and pushed mobile LCP to 3.1 s.

# Uploaded files (30.12.2026)

The submit forms upload to the private bucket `submissions` (Supabase of the Lovable project Balls of Glory Showcase, bfa3fbfb-346f-4b51-84e6-3358c462cac3): `<uuid>/book.epub|pdf` (noted as `file:` in custom_game_inquiries.budget_note) and `<submission id>/game.zip`. To read or delete a file send the header `x-review-key` (value: `select key from private.upload_review_key`) with the publishable key. Never put that value in the repo. Uploads are untrusted: check them in an empty folder and publish nothing without review. The bucket takes at most 100 files, so delete each one after it is handled.

# Top 100 (31.12.2026)

/top-100/ ranks indie games by our `studioRating` and the players (scripts/rank-top100.mjs, once a day, run by deploy.yml). A game without `studioRating` cannot be on it. Every night play up to 5 unrated games from data/community-games.json, most played first, and add their `studioRating` (only after really playing them).
