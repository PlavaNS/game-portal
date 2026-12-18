/* I Love Web Games helper bot "Lovey" (Marko 18.12.2026).
   Runs fully in the browser, no AI service and no cost: answers from /assets/bot-kb.json (FAQ, developer info,
   categories) and finds games in /search.json. Unknown questions get a search link and the contact address. */
(function () {
  if (window.__ilwgBot) return; window.__ilwgBot = 1;
  var A = '/assets/';
  var KB = null, GAMES = null, opened = false;
  var css = '.lb-btn{position:fixed;right:14px;bottom:14px;z-index:60;width:84px;height:84px;border:0;background:none;cursor:pointer;padding:0;filter:drop-shadow(0 8px 18px rgba(0,0,0,.45));transition:transform .2s}' +
    '.lb-btn:hover{transform:translateY(-4px) scale(1.05)}.lb-btn img{width:100%;height:100%;display:block}' +
    '.lb-tip{position:fixed;right:100px;bottom:62px;z-index:60;background:#fff;color:#1b0b3a;font:700 14px/1.3 system-ui,sans-serif;padding:10px 14px;border-radius:16px 16px 4px 16px;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:200px;cursor:pointer}' +
    '.lb-panel{position:fixed;right:16px;bottom:16px;z-index:61;width:min(380px,calc(100vw - 24px));height:min(560px,calc(100vh - 90px));display:flex;flex-direction:column;background:var(--card,#161a26);color:var(--text,#fff);border:1px solid var(--line,#2a2f40);border-radius:20px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.5)}' +
    '.lb-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:#05060b;color:#fff;border-bottom:2px solid var(--accent,#ff3d6e)}.lb-head img{width:44px;height:44px}.lb-head b{font-family:var(--head,system-ui);font-weight:900;text-transform:uppercase;letter-spacing:.03em;font-size:16px;display:block}.lb-head small{opacity:.9;font-size:12px}' +
    '.lb-x{margin-left:auto;background:#ffffff26;border:0;color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:16px}' +
    '.lb-log{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}' +
    '.lb-m{max-width:88%;padding:10px 13px;border-radius:16px;font-size:14px;line-height:1.45}.lb-m a{color:inherit;font-weight:700}' +
    '.lb-bot{background:var(--bg2,#0f1220);border:1px solid var(--line,#2a2f40);border-bottom-left-radius:4px;align-self:flex-start}' +
    '.lb-me{background:var(--btn,#d81b4f);color:#fff;border-bottom-right-radius:4px;align-self:flex-end}' +
    '.lb-games{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}.lb-games a{display:block;text-decoration:none;color:inherit;font-size:11px;font-weight:700;line-height:1.2}.lb-games img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;display:block;margin-bottom:3px}' +
    '.lb-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px}.lb-chips button{background:transparent;border:1px solid var(--line,#2a2f40);color:var(--text,#fff);border-radius:999px;padding:6px 11px;font:700 12px system-ui,sans-serif;cursor:pointer}.lb-chips button:hover{border-color:var(--accent,#ff3d6e)}' +
    '.lb-in{display:flex;gap:8px;padding:10px;border-top:1px solid var(--line,#2a2f40)}.lb-in input{flex:1;min-width:0;background:var(--bg2,#0f1220);border:1px solid var(--line,#2a2f40);color:var(--text,#fff);border-radius:999px;padding:10px 14px;font-size:14px;outline:none}.lb-in button{background:var(--btn,#d81b4f);color:#fff;border:0;border-radius:999px;padding:0 16px;font-family:var(--head,system-ui);font-weight:900;cursor:pointer}' +
    '.lb-panel[hidden],.lb-btn[hidden]{display:none!important}' +
    '@media(max-width:600px){.lb-btn{width:64px;height:64px;right:8px;bottom:8px}.lb-tip{right:76px;bottom:44px}.lb-panel{right:8px;bottom:8px}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var btn = document.createElement('button'); btn.className = 'lb-btn'; btn.type = 'button'; btn.setAttribute('aria-label', 'Ask Wolf, our game finder');
  btn.innerHTML = '<img src="' + A + 'bot-wolf.webp" alt="" width="84" height="84">'; document.body.appendChild(btn);
  var tip = null;
  try { if (!sessionStorage.getItem('lb-tip')) setTimeout(function () { if (opened) return; tip = document.createElement('div'); tip.className = 'lb-tip'; tip.textContent = 'Need a game? Ask me.'; tip.onclick = open; document.body.appendChild(tip); sessionStorage.setItem('lb-tip', '1'); setTimeout(function () { if (tip) tip.remove(); }, 9000); }, 7000); } catch (e) {}
  var panel, log, input;
  function el(h) { var d = document.createElement('div'); d.innerHTML = h; return d.firstChild; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function say(html, who) { var m = document.createElement('div'); m.className = 'lb-m ' + (who === 'me' ? 'lb-me' : 'lb-bot'); m.innerHTML = html; log.appendChild(m); log.scrollTop = log.scrollHeight; }
  function load() {
    var a = KB ? Promise.resolve() : fetch(A + 'bot-kb.json').then(function (r) { return r.json(); }).then(function (j) { KB = j; });
    var b = GAMES ? Promise.resolve() : fetch('/search.json', { cache: 'force-cache' }).then(function (r) { return r.json(); }).then(function (j) { GAMES = j; });
    return Promise.all([a, b]);
  }
  function open() {
    opened = true; if (tip) { tip.remove(); tip = null; }
    if (panel) { panel.hidden = false; btn.hidden = true; input.focus(); return; }
    panel = el('<div class="lb-panel" role="dialog" aria-label="Wolf, game finder"><div class="lb-head"><img src="' + A + 'bot-wolf-head.webp" alt=""><div><b>Wolf</b><small>Game finder · I Love Web Games</small></div><button class="lb-x" type="button" aria-label="Close">✕</button></div><div class="lb-log"></div><div class="lb-chips"></div><form class="lb-in"><input placeholder="Ask about games, or type a game name…" aria-label="Your question" maxlength="200"><button>Send</button></form></div>');
    document.body.appendChild(panel); btn.hidden = true;
    log = panel.querySelector('.lb-log'); input = panel.querySelector('input');
    function close() { panel.hidden = true; btn.hidden = false; }
    panel.querySelector('.lb-x').onclick = close;
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) close(); });
    var chips = ['Random game', 'Puzzle', 'Racing', '2 player', 'Most played', 'Submit my game', 'Feature my game'];
    var cw = panel.querySelector('.lb-chips');
    chips.forEach(function (c) { var b = document.createElement('button'); b.type = 'button'; b.textContent = c; b.onclick = function () { ask(c); }; cw.appendChild(b); });
    panel.querySelector('form').onsubmit = function (e) { e.preventDefault(); var q = input.value.trim(); if (q) { input.value = ''; ask(q); } };
    say('Tell me a genre, a game name or a question about the site, and I will point you to the right page.');
    load(); input.focus();
  }
  btn.onclick = open;
  var STOP = ' a an the is are do does i me my you your to of for in on and or can how what where which with it this that be any some there please want like play game games find show give get me ';
  function toks(s) { return String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function (w) { return w.length > 2 && STOP.indexOf(' ' + w + ' ') < 0; }); }
  function card(r) { return '<a href="/games/' + r[0] + '/"><img src="' + esc(r[2]) + '" alt="" loading="lazy">' + esc(r[1]) + '</a>'; }
  function gamesHtml(rows) { return '<div class="lb-games">' + rows.slice(0, 6).map(card).join('') + '</div>'; }
  function ask(q) {
    say(esc(q), 'me');
    load().then(function () { say(answer(q)); }).catch(function () { say('Sorry, I could not load my notes. Try the <a href="/search/?q=' + encodeURIComponent(q) + '">search</a>.'); });
  }
  function answer(q) {
    var l = q.toLowerCase(), t = toks(q), L = KB.links;
    if (/^(hi|hello|hey|yo|hej|zdravo|cao|ćao)\b/.test(l)) return 'Hey. What do you feel like playing?';
    if (/random|surprise|bored|anything|dosadno/.test(l)) { var r = GAMES[Math.floor(Math.random() * Math.min(GAMES.length, 600))]; return 'Try this one:' + gamesHtml([r]) + 'Say <b>random</b> again for another.'; }
    if (/most played|popular|best|top|trending/.test(l) && !/my game/.test(l)) return 'Most played right now:' + gamesHtml(GAMES.slice(0, 6)) + '<br>More: <a href="' + L.popular + '">Most played</a>';
    if (/\bnew\b|latest|newest/.test(l) && !/my game/.test(l)) return 'Newest games: <a href="' + L.new + '">New games</a>';
    if (/indie|independent/.test(l) && !/my game|submit/.test(l)) return 'Games sent to us by independent developers: <a href="' + L.indie + '">Indie games</a>';
    if (/your games|door 404|made by you/.test(l)) return 'Our own games: <a href="' + L.ours + '">Our games</a>';
    // site & developer questions
    var dev = /my game|developer|submit|publish|feature|sponsor|promot|package|price|cost|badge|trailer|revenue|earn|boost/.test(l);
    var best = null, bs = 0;
    KB.faq.forEach(function (f, i) {
      var qt = toks(f[0]), at = toks(f[1]), s = 0;
      t.forEach(function (w) { if (qt.some(function (x) { return x.indexOf(w) === 0 || w.indexOf(x) === 0; })) s += 3; else if (at.indexOf(w) > -1) s += 1; });
      if (dev && i >= KB.faq.length - 7) s += 2;
      if (s > bs) { bs = s; best = f; }
    });
    if (best && bs >= (dev ? 3 : Math.min(4, 3 * t.length))) return esc(best[1]) + '<br><a href="' + best[2] + '">' + esc(best[3]) + ' →</a>';
    // a game by name
    var nl = l.replace(/[^a-z0-9 ]+/g, ' ').trim();
    if (nl.length >= 3) {
      var hit = GAMES.filter(function (r) { var n = r[1].toLowerCase(); return n === nl || (nl.length >= 4 && n.indexOf(nl) === 0 && nl.length >= n.length * 0.6) || (n.length >= 5 && nl.indexOf(n) > -1); });
      if (hit.length) {
        var g = hit[0], tags = (g[4] || '').toLowerCase().split(' ');
        var sim = GAMES.filter(function (r) { return r[0] !== g[0] && r[3] === g[3] && tags.some(function (x) { return x && (r[4] || '').toLowerCase().indexOf(x) > -1; }); });
        return gamesHtml([g]) + (sim.length ? '<br>If you like it, try these too:' + gamesHtml(sim.slice(0, 3)) : '');
      }
    }
    // a category or a tag
    var cat = KB.cats.filter(function (c) { var n = (c[1] + ' ' + c[0]).toLowerCase(); return t.some(function (w) { return n.indexOf(w) > -1; }) || (/2 ?player|two player/.test(l) && c[0] === 'two-player'); })[0];
    var byTag = GAMES.filter(function (r) { var h = (r[1] + ' ' + r[3] + ' ' + r[4]).toLowerCase(); return t.length && t.every(function (w) { return h.indexOf(w.replace(/s$/, '')) > -1; }); });
    if (cat || byTag.length) {
      var rows = byTag.length ? byTag : GAMES.filter(function (r) { return r[3] === cat[0]; });
      return gamesHtml(rows) + (cat ? '<br>All ' + cat[3] + ' in <a href="' + cat[2] + '">' + esc(cat[1]) + '</a>' : '<br><a href="' + L.search + '?q=' + encodeURIComponent(q) + '">See all results</a>');
    }
    if (best && bs >= 2) return esc(best[1]) + '<br><a href="' + best[2] + '">' + esc(best[3]) + ' →</a>';
    return 'Hmm, I am not sure about that one. Try the <a href="' + L.search + '?q=' + encodeURIComponent(q) + '">search</a>, or write to <a href="mailto:' + KB.email + '">' + KB.email + '</a> and a real person will answer.';
  }
})();
