# Mail to a developer when their game goes live (Marko approved 18.12.2026)

Every publish mail carries ALL of this, and stays short ("taman"). English. Sent from contact@ilovewebgames.com via ilwg-outbox.jsonl (cron sends 01-05 Belgrade).
If they already gave a trailer_url in the form, drop the trailer sentence.
Never: advice on how to earn money, promotion spend amounts, rejection mails.

Subject: {Game} is live on I Love Web Games

Hi {name},

Thanks for sending {Game}. {ONE concrete sentence from actually playing it}

It's live now: https://ilovewebgames.com/games/{slug}/
Your studio page: https://ilovewebgames.com/studio/{studio}/ (your games, a link to your site, and our notes from playing)

If you'd like to help players find it, a link from your site or itch page to your game page helps us both on Google. This badge links straight to it:

<a href="https://ilovewebgames.com/games/{slug}/" target="_blank" rel="noopener"><img src="https://ilovewebgames.com/assets/featured-badge.svg" alt="Play it on I Love Web Games" width="230" height="56"></a>

If it ever goes up on Playgama, GameMonetize or GamePix, send me the link and I'll swap the embed over.

Want more eyes on it? You can put it in the Sponsored row on our homepage, with a YouTube Short of your game: https://ilovewebgames.com/featured/
Got a trailer? Send me the link (optional) and we'll cut the Short from it in our style.

Marko
I Love Web Games

Check before queueing: /games/{slug}/ and /studio/{studio}/ both return 200.

Submissions since 18.12.2026 can carry `screenshots` (text[], up to 3 images in the private Supabase bucket submission-shots;
read them with the anon key as apikey + Bearer header) and `studio_about` (up to 600 chars). Before publishing: use the
screenshots for the cover (cover standard in the ILWG plan) and put them on the game page by dispatching the workflow import-screens.yml (inputs slug + urls, space-separated) — it copies them into the site and adds "screens"; they show as a Screenshots gallery on the game page; copy `studio_about` unchanged into
`"studioAbout"` of that game in data/community-games.json (it shows as "About <studio>" on the studio page).

HTML: ilwg-cron.php wraps every mail in the site style (server/ilwg-mail-html.php, copied to /home/escapero1/ilwg-mail-html.php; payload html => ilwg_html_mail($text)). Keep writing plain text in the outbox; links, the badge code and buttons are added automatically. If you change the template, upload it there too.
