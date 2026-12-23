// One link to the next game on the end screen of our own games. Only on ilovewebgames.com: the same files also run on other portals.
// <script src="/assets/next-game.js" data-card="#over .panel" data-href="/games/forever-dunk/" data-text="Next: Forever Dunk"></script>
(() => {
  if (!/(^|\.)ilovewebgames\.com$|^localhost$/.test(location.hostname)) return;
  const d = document.currentScript.dataset, card = document.querySelector(d.card);
  if (!card) throw new Error('next-game: no card ' + d.card);
  const a = document.createElement('a');
  a.href = d.href; a.target = '_top'; a.textContent = d.text + ' \u2192';
  a.style.cssText = 'display:block;width:fit-content;margin:14px auto 0;padding:10px 16px;min-height:44px;box-sizing:border-box;color:inherit;font-size:15px;line-height:24px;font-weight:600;text-align:center;text-decoration:underline;text-underline-offset:3px;opacity:.9';
  card.append(a);
})();
