# Shared design

I Love All Books (PlavaNS/indie-books) and I Love Web Games (PlavaNS/game-portal) must always look the same (Marko, 30.12.2026). Every visual or layout change made on one site is made on the other in the same session. `static/assets/hero.css` is identical in both repos.

# Sponsor material

Marko 30.12.2026: always use the best images, videos and quotes we can get. We offer this as a service and profit from it. Before a sponsored or featured game goes live, fetch the largest original art, video and real quotes from the developer's own page or store listing, and check the hero at a wide screen and on a phone for blur or crop. Quotes must be real; developer quotes need the developer's yes.

# Uploaded files (30.12.2026)

The submit forms upload to the private bucket `submissions` (Supabase of the Lovable project Balls of Glory Showcase, bfa3fbfb-346f-4b51-84e6-3358c462cac3): `<uuid>/book.epub|pdf` (noted as `file:` in custom_game_inquiries.budget_note) and `<submission id>/game.zip`. To read or delete a file send the header `x-review-key` (value: `select key from private.upload_review_key`) with the publishable key. Never put that value in the repo. Uploads are untrusted: check them in an empty folder and publish nothing without review. The bucket takes at most 100 files, so delete each one after it is handled.
