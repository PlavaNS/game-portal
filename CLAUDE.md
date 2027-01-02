# Shared design

I Love All Books (PlavaNS/indie-books) and I Love Web Games (PlavaNS/game-portal) must always look the same (Marko, 30.12.2026). Every visual or layout change made on one site is made on the other in the same session. `static/assets/hero.css` is identical in both repos.

# Sponsor material

Marko 30.12.2026: always use the best images, videos and quotes we can get. We offer this as a service and profit from it. Before a sponsored or featured game goes live, fetch the largest original art, video and real quotes from the developer's own page or store listing, and check the hero at a wide screen and on a phone for blur or crop. Quotes must be real; developer quotes need the developer's yes. Hero art goes into `static/assets/community/` as WebP (quality 84, full size, keep the original JPG beside it): on 30.12.2026 three sponsor hero JPGs alone were 437 KB of the home page and pushed mobile LCP to 3.1 s.

# Uploaded files (30.12.2026)

The submit forms upload to the private bucket `submissions` (Supabase of the Lovable project Balls of Glory Showcase, bfa3fbfb-346f-4b51-84e6-3358c462cac3): `<uuid>/book.epub|pdf` (noted as `file:` in custom_game_inquiries.budget_note) and `<submission id>/game.zip`. To read or delete a file send the header `x-review-key` (value: `select key from private.upload_review_key`) with the publishable key. Never put that value in the repo. Uploads are untrusted: check them in an empty folder and publish nothing without review. The bucket takes at most 100 files, so delete each one after it is handled.

# No ratings, Top 100 (31.12.2026)

Marko: our scores were not accurate. Never show a rating anywhere: not ours, not the players' (no stars, percentages or "Top rated"). The Like heart under a game stays (Marko: do not touch it), and do not add `studioRating` to games. /top-100/ has one score (0-100) worked out the same way for every indie game from real starts on the site (scripts/rank-top100.mjs, once a day, run by deploy.yml); arrows show the movement.

# Sponsors take turns (1.1.2027)

Marko: every page load starts the Sponsored places at a random one, so each sponsor is first equally often (banner, rows, tiles, Today's 10). Paid Top spot stays ahead of the other packages. Mark every new sponsored place with data-sp and follow it with ROTATE (scripts/build.mjs). On I Love All Books his own book takes turns too.

# Monthly game jam (1.1.2027)

/jam/ is built from data/jam.json (first: One button, February 2027). Jam entries are the rows of game_submissions whose referrer contains `jam=`; review them like any submission. After the dates close, play every accepted entry, send Marko the pick, and after his yes set `winner` {slug, from, until (7 days)} and add a news item. I Love All Books has no jam.

# Selling games and books (1.1.2027)

Marko: both sites sell what developers and authors send, paid to our PayPal (contact@ilovewebgames.com). data/shop.json {"items": {slug: {"price": 4.99}}} adds the Buy button, the card price, /shop/ and the Shop menu link. The maker gets 80% after PayPal's fee, monthly from $10 (/sell/). List an item only after the maker sent price, download link or keys and PayPal address, and confirmed the rights. Keep download links and addresses out of the repo. After a payment, email the download within 24 hours. Payouts and refunds need Marko's yes. Submissions with a price have `sell=` in referrer. Before the first sale Marko checks VAT and bookkeeping with an accountant. Our own games for sale are in data/shop.json "own" (Better World Alliance: "checkout" goes to www.escaperoom.co.rs/bwa/api/buy, which makes, shows and emails the team code by itself) and may sit in the Sponsored places through data/featured.json with "own": true. The minimum price on /sell/ is $1, on both sites (Marko 1.1.2027). The submit forms no longer ask for a vertical image. Discounts: items.<slug>.sale {price, until}; the maker asks on /sell/ or by email. Sellers (only sellers) have a dashboard at /seller/ on both sites, Google sign-in only (site.config.json googleClientId). Its data is in seller_items, seller_sales, seller_payouts, seller_requests (same database): add a row to seller_items when listing, to seller_sales for every PayPal payment (share = 80% of gross minus paypal_fee), to seller_payouts for every payout; check seller_requests for status new.

# Covers (1.1.2027)

Marko: every cover is always seen whole, never cut. Change only what he asked for: the rank numbers of the Top list stay where they are (he did not ask to move them). Cards use object-fit contain; static/assets/app.js fills the rest with a darkened copy. Check this after any layout change, wide and phone.

# Cover uploads (1.1.2027)

The sell and submit forms on both sites take a cover file into the `submission-shots` bucket (`<uuid>/cover.jpg|png|webp`): game_submissions.thumb, or `cover:` in custom_game_inquiries.budget_note for books. The bucket is not public: download with the publishable key as `apikey` and Bearer header. The two /sell/ pages keep the same field order.

Storage and currency (1.1.2027): `submission-shots` can be read by exact address with the publishable key, but listing it needs the review key, and uploads are accepted only as `<uuid or time>/(cover|poster|1|2|3).(jpg|png|webp)`. seller_items.currency is USD or EUR (Marko's BWA is EUR, listed under marko.plavsic.ns@gmail.com; its payments are handled by the escape site; the daily 05:37 PayPal task writes each one to seller_sales, same formula as for other sellers).

# Seller prices (1.1.2027)

Marko: sellers set price and discount themselves in /seller/ (no requests). seller_items in the database is the source of the price shown and charged: app.js reads public_prices() for price tags and Buy buttons, and the BWA checkout on the escape site reads it too. Never draw a price into a cover. When you list an item, put the same price in data/shop.json and seller_items. A new sell upload mails the dashboard link by itself (database trigger seller_welcome).

# Mascot (2.1.2027)

Marko: the owls looked like a site for kids. The owl appears only in the logo, on the 404 page and after a submission. Do not put it back anywhere else, on either site.

# Logo (2.1.2027)

Marko chose A2: blue gradient heart with a white gamepad on I Love Web Games, with an open book on I Love All Books (static/favicon.svg, assets/icon-*.png, share image). No owl in the logo: he finds the owl childish. This replaces "the owl appears only in the logo" above.

# New logo (2.1.2027, 11:27)

Marko: ILWG logo is now the winged gamer owl in a ring (static/assets/logo-owl.webp, icons, og-v9.png; favicon.svg holds the head only). This replaces the A2 heart and the "no owl in the logo" notes above. He said he is not fully satisfied yet, so it may change. I Love All Books keeps its logo until he approves an owl with a book. Do not run scripts/make-icons.mjs (old design).

# Lettered shield logo (2.1.2027, 11:42)

Marko chose the owl on a white shield: with headphones on I Love Web Games, without them and with an open book on I Love All Books. Header: static/assets/logo-shield.webp (same shield without the name banner, unreadable that small). The share image (og-v10.png / og-v8.jpg) carries the full lettered logo; favicon.svg holds the head. This replaces every earlier logo note. Header bar is 72px (Marko: "povecaj tu meni traku"). Do not run scripts/make-icons.mjs.

# Header logo with the name (2.1.2027, 12:01)

Marko: a header logo without its lettering is wrong. The header shows the full lettered shield (static/assets/logo-full.webp, 92px, 72px on phones, bar 98px / 80px) and no separate text beside it. This replaces the logo-shield notes above.

# Puzzles are never shown (2.1.2027)

Marko: on sale pages no puzzle, clue or hint may be readable. Blur it into the image file itself (CSS blur leaves the sharp file downloadable) and never commit the sharp version; covers and certificates stay sharp.

# Page texts for items on sale (2.1.2027)

Marko: sellers write About, Characters, Languages, Before you play/read and a Developer/Author note. They arrive in page_info (game_submissions, custom_game_inquiries; later changes in seller_items.page_info from /seller/). Nothing shows by itself: check the text, then copy it into data/shop.json as "info" of the item. When checking seller_requests, also look for seller_items.page_info that differs from shop.json.

# Wingless shield logo on I Love Web Games (2.1.2027, 18:49)

Marko: the winged owl reads as four wings. I Love Web Games now uses the wingless owl with headphones in a blue shield that he sent (header, icons, favicon head, og-v11.png). I Love All Books keeps its logo until he approves a matching book version. This replaces the earlier logo notes for I Love Web Games. Do not run scripts/make-icons.mjs.
