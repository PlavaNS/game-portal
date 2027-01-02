(() => {
  const B = (window.SITE && window.SITE.base) || '';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const card = g => `<a class="card" href="${B}/games/${g.id}/"><img src="${esc(g.thumb)}" alt="${esc(g.title)}" width="512" height="384" loading="lazy"><span>${esc(g.title)}</span></a>`;

  // cover images go through a resizing proxy (GameMonetize has no small size);
  // if the proxy ever fails, fall back to the original cover so a card is never blank
  addEventListener('error', e => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG' || t.dataset.fb) return;
    const m = /^https:\/\/wsrv\.nl\/\?url=([^&]+)/.exec(t.src || '');
    if (!m) return;
    t.dataset.fb = '1';
    t.src = 'https://' + decodeURIComponent(m[1]);
  }, true);

  // mobile menu
  const mb = $('[data-menu]'), drawer = $('.drawer'), dbg = $('.drawer-bg');
  const setMenu = o => { document.body.classList.toggle('menu-open', o); if (mb) mb.setAttribute('aria-expanded', o); if (drawer) drawer.hidden = !o; if (dbg) dbg.hidden = !o; };
  if (mb) mb.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  $$('[data-menu-close]').forEach(x => x.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
  const here = location.pathname.replace(/\/\d+\/$/, '/');
  

  // cookie consent
  const box = $('[data-consent]');
  const choice = store.get('consent', null);
  // ask in Europe only (EEA/UK/CH rules); everyone else keeps the defaults
  let inEurope = true; try { inEurope = /^(Europe|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe))/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || ''); } catch (e) {}
  if (box && !choice && inEurope) box.hidden = false;
  const setConsent = v => {
    store.set('consent', { v, t: Date.now() }); if (box) box.hidden = true;
    const g = v === 'all' ? 'granted' : 'denied';
    try { if (window.gtag) window.gtag('consent', 'update', { ad_storage: g, ad_user_data: g, ad_personalization: g, analytics_storage: g }); } catch (e) {}
    if (v === 'all') loadAds();
  };
  $('[data-consent-accept]')?.addEventListener('click', () => setConsent('all'));
  $('[data-consent-reject]')?.addEventListener('click', () => setConsent('essential'));
  $$('[data-consent-open]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    if (box) { box.hidden = false; return; }
    // Google's consent tool (AdSense Privacy & messaging)
    window.googlefc = window.googlefc || {}; window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];
    window.googlefc.callbackQueue.push(() => window.googlefc.showRevocationMessage && window.googlefc.showRevocationMessage());
  }));

  // Adsterra banners (display + native only). They fill the [data-ad] slots that the build puts outside the game
  // frame, and only where the visitor is outside Europe or accepted ads. Every banner tag reads the same global
  // atOptions, so banners load one after another, and only once the page has settled (first tap/scroll or 3 s).
  const AD_HOST = 'https://bauval.org';
  const AD_BANNER = { lead_d: ['a8a34ed1094b5f255312c40b2724c5ae', 728, 90], lead_m: ['9f39117eb8d47add50a69fcf395f338a', 320, 50], side: ['1409b178406162b31794f1217b84c89b', 300, 250], rail: ['7afd51ca3875a8fc0cda5717b6770c08', 160, 600] };
  const AD_NATIVE = 'c35e677a7fdc231cb725f06d32a16430';
  // Paused 27.12.2026 (Marko): Google Ads disapproved the sponsor ads as "Compromised Site" the day these banners went up.
  const ADS_ON = false;
  let adsStarted = false;
  function loadAds() {
    if (!ADS_ON || adsStarted || !$('[data-ad]')) return;
    adsStarted = true;
    const banner = (slot, [key, width, height]) => new Promise(done => {
      window.atOptions = { key, format: 'iframe', height, width, params: {} };
      const s = document.createElement('script');
      s.dataset.cfasync = 'false'; s.src = `${AD_HOST}/22/${key}`;
      s.onload = () => done();
      s.onerror = () => { s.remove(); slot.style.minHeight = ''; done(); }; // ad blocker: leave no empty gap
      slot.style.minHeight = height + 'px'; slot.appendChild(s);
    });
    (async () => {
      const wide = matchMedia('(min-width: 760px)').matches;
      for (const slot of $$('[data-ad="lead"]')) {
        if (slot.dataset.dev === (wide ? 'm' : 'd')) continue; // game page: 728x90 above the game on desktop, 320x50 under it on phones
        await banner(slot, AD_BANNER[wide ? 'lead_d' : 'lead_m']);
      }
      const rail = $('[data-ad="rail"]'); // 160x600 beside the game, only where the screen has a free margin
      if (rail && matchMedia('(min-width: 1900px)').matches) await banner(rail, AD_BANNER.rail);
      const side = $('[data-ad="side"]'); // the empty slot is display:none, so ask whether its sidebar shows
      if (side && matchMedia('(min-width: 1100px)').matches && side.parentElement.offsetParent) await banner(side, AD_BANNER.side);
      const box = $('[data-ad="box"]'); // homepage: 300x250 beside Play a random game
      if (box) await banner(box, AD_BANNER.side);
      const nat = $('[data-ad="native"]');
      if (nat) {
        nat.innerHTML = `<div id="container-${AD_NATIVE}"></div>`;
        const s = document.createElement('script');
        s.async = true; s.dataset.cfasync = 'false'; s.src = `${AD_HOST}/21/${AD_NATIVE}`;
        s.onerror = () => { nat.innerHTML = ''; };
        nat.appendChild(s);
      }
    })();
  }
  if (!inEurope || (choice && choice.v === 'all')) {
    const go = () => { removeEventListener('pointerdown', go); removeEventListener('scroll', go); loadAds(); };
    addEventListener('pointerdown', go, { once: true, passive: true }); addEventListener('scroll', go, { once: true, passive: true });
    addEventListener('load', () => setTimeout(go, 3000));
  }

  // our own anonymous counter (no cookies, no personal data): which categories people open and which games they start.
  // The daily build reads the totals to order the menu and the Most played lists.
  // INP: a tap has to paint first. Anything that only reports what happened (counter, analytics,
  // the recently-played list) runs after that frame, never inside the click handler itself.
  const afterPaint = fn => requestAnimationFrame(() => setTimeout(fn, 0));
  const count = (kind, slug) => afterPaint(() => { try {
    const K = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
    fetch('https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/site_events', { method: 'POST', keepalive: true,
      headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ kind, slug }) }).catch(() => {});
  } catch {} });
  { const m = location.pathname.match(/^\/(?:[a-z]{2}\/)?c\/([a-z0-9-]+)\/(?:\d+\/)?$/); if (m) count('cat', m[1]); }
  // recently played row
  const recent = store.get('recent', []);
  const rec = $('[data-recent]');
  // games we took off the site must not come back through the visitor's own history or favourites
  const showRecent = list => { if (rec && list.length) { rec.hidden = false; $('.grid', rec).innerHTML = list.slice(0, 12).map(card).join(''); } };
  if (rec && recent.length) {
    fetch((document.documentElement.dataset.base || '') + '/assets/retired.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).catch(() => [])
      .then(gone => { const out = new Set(gone); const keep = recent.filter(g => !out.has(g.id)); if (keep.length !== recent.length) store.set('recent', keep);
        const f = store.get('favs', []); const fk = f.filter(g => !out.has(g.id)); if (fk.length !== f.length) store.set('favs', fk); showRecent(keep); });
  }

  // hero video plays on view
  $$('video[data-hover-play]').forEach(v => {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause(); }), { threshold: .4 });
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !(navigator.connection && navigator.connection.saveData)) io.observe(v);
  });

  // covers of the video cards further down the page load just before they scroll into view
  const posters = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.poster = e.target.dataset.poster; posters.unobserve(e.target); } }), { rootMargin: '800px' });
  $$('video[data-poster]').forEach(v => posters.observe(v));

  // sound button on a playing trailer (Marko 1.1.2027): videos start muted, one sound at a time
  let loud = null;
  const soundButton = (host, set) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'snd'; b.hidden = true;
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path class="x" d="M17 9l5 6M22 9l-5 6"/><path class="w" d="M17 8.5a5 5 0 010 7M19.5 6a8.5 8.5 0 010 12"/></svg>';
    const paint = on => { b.classList.toggle('on', on); b.setAttribute('aria-label', on ? 'Mute' : 'Unmute'); };
    const api = {
      mute() { set(false); paint(false); if (loud === api) loud = null; },
      show(visible) {
        b.hidden = !visible;
        if (!visible) return api.mute();
        // bottom right corner of the picture, wherever the layout puts it (phone rows have it on the left)
        const m = host.querySelector('.pv-media, .trio-media, .il-media') || host;
        const box = m === host ? { l: 0, t: 0 } : { l: m.offsetLeft, t: m.offsetTop };
        b.style.left = (box.l + m.offsetWidth - b.offsetWidth - 8) + 'px';
        b.style.top = (box.t + m.offsetHeight - b.offsetHeight - 8) + 'px';
      }
    };
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); if (loud === api) return api.mute(); if (loud) loud.mute(); set(true); paint(true); loud = api; });
    b.addEventListener('pointerdown', e => e.stopPropagation());
    paint(false); host.appendChild(b); return api;
  };
  const videoSound = (v, host) => {
    // our own recorded clips have no sound track, so no button on them
    const src = v.getAttribute('src') || (v.querySelector('source') || {}).src || '';
    if (src && !/^https?:/.test(src)) return;
    const s = soundButton(host, on => { v.muted = !on; });
    v.addEventListener('playing', () => s.show(true));
    v.addEventListener('pause', () => s.show(false));
  };

  // Home top row, Prime Video layout: large cards, dots page through them (Marko 29.12.2026).
  const track = $('.pv-track');
  if (track) {
    const dots = $('.pv-dots');
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
    const wide = matchMedia('(min-width: 981px) and (hover: hover)').matches;
    const cards = () => $$('.pv-card', track).filter(c => c.offsetParent);
    const left = c => c.offsetLeft + c.offsetWidth / 2 - track.clientWidth / 2;
    const page = () => cards().reduce((best, c, i) => Math.abs(left(c) - track.scrollLeft) < Math.abs(left(cards()[best]) - track.scrollLeft) ? i : best, 0);
    const go = i => track.scrollTo({ left: left(cards()[(i + cards().length) % cards().length]), behavior: calm ? 'auto' : 'smooth' });
    // a developer's YouTube video plays muted over the cover: desktop only, created when its card is first seen
    const youtube = box => {
      if (box.querySelector('iframe') || calm || !wide) return;
      const from = +box.dataset.from, to = +box.dataset.to;
      const f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${box.dataset.yt}?autoplay=1&mute=1&controls=0&playsinline=1&rel=0&enablejsapi=1&start=${from}`;
      f.allow = 'autoplay; encrypted-media'; f.tabIndex = -1; f.title = '';
      f.setAttribute('aria-hidden', 'true'); f.referrerPolicy = 'strict-origin-when-cross-origin';
      const say = (func, args) => f.contentWindow && f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube-nocookie.com');
      const sound = soundButton(box.parentElement, on => say(on ? 'unMute' : 'mute', []));
      box.sound = sound;
      f.addEventListener('load', () => {
        setTimeout(() => { f.classList.add('on'); sound.show(true); }, 2500);
        setInterval(() => { say('seekTo', [from, true]); say('playVideo', []); }, (to - from) * 1000);
      });
      box.appendChild(f);
    };
    const seen = new IntersectionObserver(es => es.forEach(e => {
      const v = $('video', e.target);
      if (!e.isIntersecting) { if (v) v.pause(); if (e.target.sound) e.target.sound.mute(); return; }
      if (v && !calm) v.play().catch(() => {});
      if (e.target.dataset.yt) youtube(e.target);
    }), { threshold: .6 });
    $$('.pv-media', track).forEach(m => { const v = $('video', m); if (v) videoSound(v, m.parentElement); seen.observe(m); });
    const mark = () => [...dots.children].forEach((d, n) => d.classList.toggle('on', n === page()));
    const build = () => {
      dots.textContent = '';
      if (cards().length > 1) for (let n = 0; n < cards().length; n++) {
        const d = document.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', `${n + 1} / ${cards().length}`);
        d.addEventListener('click', () => go(n)); dots.appendChild(d);
      }
      mark();
    };
    track.addEventListener('scroll', mark, { passive: true });
    addEventListener('resize', build);
    build();
    // dragging with the mouse moves one slide in that direction
    let start = 0;
    track.addEventListener('pointerdown', () => { start = page(); });
    track.addEventListener('dragged', e => go(Math.max(0, Math.min(cards().length - 1, start + e.detail))));
    let over = false;
    track.addEventListener('mouseenter', () => { over = true; });
    track.addEventListener('mouseleave', () => { over = false; });
    if (!calm) setInterval(() => { if (!over && !loud && cards().length > 1 && document.visibilityState === 'visible' && scrollY < 200) go(page() + 1); }, 3000);
  }

  // home: every section is one row of same-size cards, moved left and right (Marko 29.12.2026)
  if (document.body.classList.contains('home')) {
    $$('.home section.trio-spon, .home section.trio-indie, .home section.trio-ours, .home .grid, .home .cat-games, .home .t10').forEach(el => {
      el.classList.add('car');
      const head = el.querySelector(':scope > .trio-head');
      const wrap = document.createElement('div'); wrap.className = 'car-wrap';
      const track = head ? document.createElement('div') : el;
      if (head) { track.className = 'car-track'; [...el.children].filter(c => c !== head).forEach(c => track.appendChild(c)); el.appendChild(wrap); wrap.appendChild(track); }
      else { track.classList.add('car-track'); el.parentNode.insertBefore(wrap, el); wrap.appendChild(el); }
      const btns = [-1, 1].map(dir => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'car-btn ' + (dir < 0 ? 'prev' : 'next');
        b.setAttribute('aria-label', dir < 0 ? 'Scroll left' : 'Scroll right'); b.textContent = dir < 0 ? '\u2039' : '\u203A';
        b.addEventListener('click', () => track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: 'smooth' }));
        wrap.appendChild(b); return b;
      });
      const sync = () => { btns[0].hidden = track.scrollLeft < 8; btns[1].hidden = track.scrollLeft > track.scrollWidth - track.clientWidth - 8; };
      track.addEventListener('scroll', sync, { passive: true });
      new ResizeObserver(sync).observe(track);
    });
  }

  // trio featured cards: play video only on mouse hover, pause and reset on leave
  if (matchMedia('(hover: hover)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches && !(navigator.connection && navigator.connection.saveData)) {
    $$('video[data-trio-hover]').forEach(v => {
      const a = v.closest('.trio-media');
      if (!a) return;
      videoSound(v, a.parentElement);
      a.parentElement.addEventListener('mouseenter', () => { if (v.paused) { v.preload = 'auto'; v.play().catch(() => {}); } });
      a.parentElement.addEventListener('mouseleave', () => { v.pause(); v.preload = 'none'; v.load(); }); // load() brings the cover back
    });
  }

  // Any card of a game that has a video (Marko 1.1.2027): the cover first, then the video while the mouse is on it,
  // with mute / unmute where the video has sound. Off on touch, slow connections and reduced motion.
  if (matchMedia('(hover: hover)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches && !(navigator.connection && navigator.connection.saveData)) {
    let list; const videos = () => list || (list = fetch(`${B}/videos.json`).then(r => r.json()).catch(() => ({})));
    const set = (el, css) => Object.entries(css).forEach(([k, v]) => el.style.setProperty(k, v, 'important'));
    const wire = (a, img, source) => {
      const host = a.classList.contains('card') ? a : a.parentElement;
      if (getComputedStyle(a).position === 'static') a.style.position = 'relative';
      let el, snd, timer;
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      const place = () => set(el, { position: 'absolute', left: `${img.offsetLeft}px`, top: `${img.offsetTop}px`, right: 'auto', bottom: 'auto', width: `${img.offsetWidth}px`, height: `${img.offsetHeight}px`, 'max-width': 'none', border: '0', 'object-fit': 'contain', background: '#000', 'border-radius': getComputedStyle(img).borderRadius, 'pointer-events': 'none', transition: 'opacity .25s', 'z-index': '1' });
      const show = on => set(el, { opacity: on ? '1' : '0' });
      const start = () => {
        if (!el) {
          if (source.yt) {
            el = document.createElement('iframe'); el.allow = 'autoplay; encrypted-media'; el.title = img.alt;
            el.src = `https://www.youtube-nocookie.com/embed/${source.yt}?autoplay=1&mute=1&controls=0&playsinline=1&rel=0&enablejsapi=1&loop=1&start=${source.from || 0}&end=${source.to || ''}`;
            const say = func => el.contentWindow && el.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: [] }), 'https://www.youtube-nocookie.com');
            snd = soundButton(host, on => say(on ? 'unMute' : 'mute'));
            el.addEventListener('load', () => { show(true); snd.show(true); });
          } else {
            el = document.createElement('video'); el.muted = true; el.loop = true; el.playsInline = true; el.src = source;
            el.addEventListener('playing', () => show(true));
            videoSound(el, host);
          }
          img.after(el);
        } else if (source.yt) { img.after(el); }
        place(); show(false); if (el.play) el.play().catch(() => {});
      };
      const enter = () => { clearTimeout(timer); timer = setTimeout(start, 600); };
      host.addEventListener('mouseenter', enter);
      host.addEventListener('mouseleave', () => {
        clearTimeout(timer); if (!el) return; show(false);
        if (el.pause) { el.pause(); el.currentTime = 0; } else { snd.show(false); el.remove(); el = null; snd = null; host.querySelectorAll(':scope > .snd').forEach(b => b.remove()); }
      });
      if (host.matches(':hover')) enter();
    };
    document.addEventListener('mouseover', e => {
      const a = e.target.closest && e.target.closest('a[href*="/games/"]');
      if (!a || a.dataset.hv || a.closest('.pv-card, .trio-item, .hx-fan, .tenbox')) return;
      const img = a.querySelector('img'); if (!img || img.offsetWidth < 150) return;
      const slug = (a.getAttribute('href').match(/\/games\/([^/?#]+)/) || [])[1];
      a.dataset.hv = '1';
      videos().then(v => { if (v[slug]) wire(a, img, v[slug]); });
    });
  }

  // game player
  const p = $('[data-player]');
  if (p) {
    const info = { id: p.dataset.id, title: p.dataset.title, thumb: p.dataset.thumb };
    const stage = $('.stage', p);
    const mobile = () => matchMedia('(max-width: 860px), (pointer: coarse)').matches;
    const remember = () => store.set('recent', [info, ...store.get('recent', []).filter(g => g.id !== info.id)].slice(0, 24));
    const frame = () => {
      const f = document.createElement('iframe');
      // INP: the overlay and the frame paint first; the game itself starts loading on the next frame.
      // On phones a cross-site game can share the page's main thread, so loading it inside the tap
      // delayed the first paint after Play now.
      afterPaint(() => { f.src = p.dataset.src; });
      f.title = info.title;
      // a third-party game must not be able to send the whole page somewhere else (no allow-top-navigation)
      f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-pointer-lock allow-modals allow-orientation-lock allow-presentation allow-downloads allow-storage-access-by-user-activation');
      f.allow = 'autoplay; fullscreen; gamepad; accelerometer; gyroscope; clipboard-write';
      f.allowFullscreen = true;
      // indie games are often whole web pages taller than a phone screen: let those scroll (iOS hides buttons otherwise)
      if (!p.dataset.scroll) f.setAttribute('scrolling', 'no');
      return f;
    };
    // "really played": the game stayed open 60 s while the tab was visible (Marko 19.12.2026; a click alone is only intent)
    let engagedSent = false, seen = 0, tick = null;
    const watchEngaged = () => {
      if (engagedSent || tick) return;
      tick = setInterval(() => {
        if (document.visibilityState !== 'visible' || !document.querySelector('[data-player] iframe, .overlay iframe')) return;
        if ((seen += 5) < 60) return;
        clearInterval(tick); engagedSent = true; count('engaged', info.id);
        try { window.gtag && gtag('event', 'game_engaged_60s', { game_id: info.id, game_title: info.title }); } catch {}
      }, 5000);
    };
    const play = () => {
      watchEngaged();
      afterPaint(() => {
        remember();
        try { window.gtag && gtag('event', 'play_game', { game_id: info.id, game_title: info.title }); } catch {}
      });
      count('play', info.id);
      if (mobile()) {
        const ov = document.createElement('div');
        ov.className = 'overlay';
        ov.innerHTML = '<button class="close" aria-label="Close game">✕</button>';
        ov.appendChild(frame());
        document.body.appendChild(ov); document.body.classList.add('noscroll');
        history.pushState({ ov: 1 }, '');
        const close = () => { try { screen.orientation?.unlock?.(); } catch {} ov.remove(); document.body.classList.remove('noscroll'); };
        $('.close', ov).addEventListener('click', () => history.back());
        addEventListener('popstate', close, { once: true });
        const land = p.dataset.orient === 'landscape';
        const fs = ov.requestFullscreen ? ov.requestFullscreen() : null;
        // landscape games: try to turn the screen (works on Android once full screen), otherwise show a short hint
        Promise.resolve(fs).then(() => land && screen.orientation?.lock?.('landscape')).catch(() => {}).finally(() => {
          if (land && matchMedia('(orientation: portrait)').matches) {
            const hint = document.createElement('div');
            hint.className = 'rotate-hint';
            hint.textContent = '\u21BB Turn your phone sideways for the best view';
            ov.appendChild(hint);
            const bye = () => hint.remove();
            setTimeout(bye, 4500);
            matchMedia('(orientation: landscape)').addEventListener?.('change', bye, { once: true });
          }
        });
      } else if (!$('iframe', stage)) {
        stage.appendChild(frame());
        // the hero becomes the game window; favorite, votes and share move to the bar under it
        p.classList.add('live'); $('.bar', p).insertBefore($('.bh-icons', p), $('[data-fs]', p));
      }
    };
    $('[data-play]', p).addEventListener('click', play);
    $('[data-fs]', p).addEventListener('click', () => {
      if (mobile()) return play();
      if (!$('iframe', stage)) play();
      (document.fullscreenElement ? document.exitFullscreen() : p.requestFullscreen?.())?.catch?.(() => {});
    });
    const like = $('[data-like]', p);
    const favs = () => store.get('favs', []);
    const paint = () => { const on = favs().some(g => g.id === info.id); like.classList.toggle('on', on); $('.ic', like).className = `ic ic-h-mark${on ? '-on' : ''}`; };
    like.addEventListener('click', () => { const f = favs(); store.set('favs', f.some(g => g.id === info.id) ? f.filter(g => g.id !== info.id) : [info, ...f]); paint(); });
    paint();
    // share button
    $('[data-share]', p).addEventListener('click', async () => {
      const data = { title: info.title, text: `Play ${info.title} for free`, url: location.href };
      if (navigator.share) { try { await navigator.share(data); } catch {} }
      else { try { await navigator.clipboard.writeText(location.href); $('[data-share]', p).title = 'Link copied'; $('[data-share]', p).classList.add('on'); } catch {} }
    });
  }

  // the like button in the hero
  const voteBlock = $('[data-vote]');
  if (voteBlock) {
    const slug = voteBlock.dataset.slug, key = 'vote:' + slug, ub = $('[data-up]', voteBlock);
    let up = +$('b', ub).textContent || 0;
    const paint = () => { $('b', ub).textContent = up; ub.classList.toggle('on', store.get(key, null) === 'up'); };
    ub.addEventListener('click', () => {
      if (store.get(key, null)) return; // one vote per browser
      store.set(key, 'up'); count('up', slug); up++;
      paint();
    });
    try { // live counts, because the page itself is rebuilt only once a day
      const K = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
      fetch('https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/rpc/game_vote_counts', { method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' }, body: JSON.stringify({ s: slug }) })
        .then(r => r.json()).then(rows => { const r = rows && rows[0]; if (!r) return; up = +r.up || 0; paint(); }).catch(() => {});
    } catch {}
    paint();
  }

  // comments under a game (Marko 19.12.2026: they show right away, like on social networks).
  // A simple filter stops links and abuse before posting; the nightly moderation can still hide one later.
  // Keep COMMENT_BLOCK in step with the same regex in scripts/build.mjs.
  const COMMENT_BLOCK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|ru|ly|gg|co|me|info|top|site|online|shop|app|biz)\b|fuck|shit|cunt|nigg|fagg|porn|xxx|casino|viagra|escort|bitcoin|crypto|telegram|whatsapp)/i;
  const cf = $('[data-comment]');
  if (cf) {
    const K = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k', SB = 'https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/game_comments';
    const talk = cf.closest('.talk'), hide = new Set((cf.dataset.hide || '').split(',').filter(Boolean));
    const escH = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const render = rows => {
      if (!rows.length) return;
      let list = $('.talk-list', talk);
      if (!list) { list = document.createElement('ol'); list.className = 'talk-list'; const e = $('.talk-empty', talk); e ? e.replaceWith(list) : talk.appendChild(list); }
      list.innerHTML = rows.map(c => { const d = String(c.created_at).slice(0, 10); return `<li><div class="talk-h"><b>${escH(c.name)}</b><time datetime="${d}">${d}</time></div><p>${escH(c.body)}</p></li>`; }).join('');
      const n = $('.talk-n', talk); if (n) n.textContent = `(${rows.length})`;
    };
    let shown = [];
    fetch(`${SB}?select=id,name,body,created_at&slug=eq.${encodeURIComponent(cf.dataset.slug)}&order=created_at.desc&limit=200`, { headers: { apikey: K, Authorization: 'Bearer ' + K } })
      .then(r => r.ok ? r.json() : []).then(rows => { shown = rows.filter(c => !hide.has(String(c.id)) && !COMMENT_BLOCK.test(c.name + ' ' + c.body)); render(shown); }).catch(() => {});
    cf.addEventListener('submit', async e => {
      e.preventDefault();
      const el = cf.elements;
      if (el.website.value) return;                       // honeypot: only a bot fills this in
      const name = el.name.value.trim(), body = el.body.value.trim();
      if (name.length < 2 || body.length < 3) return;
      const note = $('.talk-note', cf);
      if (COMMENT_BLOCK.test(name + ' ' + body)) { note.textContent = 'Links and rude words are not allowed. Please change your comment.'; note.classList.add('bad'); return; }
      const btn = $('button', cf), label = btn.textContent; btn.disabled = true; btn.textContent = '\u2026';
      let row = null;
      try {
        const r = await fetch(SB, { method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ slug: cf.dataset.slug, name, body }) });
        if (r.ok) { const j = await r.json().catch(() => null); row = (Array.isArray(j) && j[0]) || { name, body, created_at: new Date().toISOString() }; }
      } catch {}
      if (row) { shown = [row, ...shown]; render(shown); cf.reset(); note.textContent = 'Posted. Thanks!'; note.classList.remove('bad'); }
      else { note.textContent = 'That did not go through. Please try again in a minute.'; note.classList.add('bad'); }
      btn.disabled = false; btn.textContent = label;
    });
  }

  // "play a random game": pick one out of the whole catalogue
  const goRandom = async el => {
    const oldHTML = el.innerHTML;
    el.setAttribute('aria-busy', 'true'); el.textContent = '\u2026';
    try {
      const r = await fetch('/search.json', { cache: 'force-cache' });
      const list = await r.json();
      const kind = el.dataset.rkind, cur = el.dataset.cur;
      const pool = list.filter(x => x[0] !== cur && (kind === 'kids' ? x[6] === 1 : kind === 'nokids' ? x[6] !== 1 : true));
      const g = pool[Math.floor(Math.random() * pool.length)];
      location.href = B + '/games/' + g[0] + '/';
    } catch {
      el.removeAttribute('aria-busy'); el.innerHTML = oldHTML;
    }
  };
  $$('[data-random]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); goRandom(el); }));
  if (location.hash === '#rnd' && $('[data-random]')) { history.replaceState(null, '', location.pathname); goRandom($('[data-random]')); }

  // header search: live list of matching games (title or studio) while typing (19.12.2026)
  const hs = $('.top .search input');
  if (hs) {
    const form = hs.closest('form');
    const box = document.createElement('ul'); box.className = 'hs-list'; box.hidden = true; box.setAttribute('role', 'listbox');
    form.appendChild(box); hs.setAttribute('role', 'combobox'); hs.setAttribute('aria-expanded', 'false');
    let rows = null, loading = null, act = -1, t;
    const load = () => loading || (loading = fetch('/search.json', { cache: 'force-cache' }).then(r => r.json()).then(d => {
      rows = d.map(([id, title, thumb, cat, tags, studio]) => ({ id, title, thumb, studio: studio || '', t: title.toLowerCase(), hay: `${title} ${studio || ''}`.toLowerCase() }));
    }).catch(() => { loading = null; }));
    const close = () => { box.hidden = true; hs.setAttribute('aria-expanded', 'false'); act = -1; };
    const show = () => {
      const q = hs.value.trim().toLowerCase();
      if (q.length < 2 || !rows) return close();
      const words = q.split(/\s+/);
      const hits = rows.filter(g => words.every(w => g.hay.includes(w)))
        .sort((a, b) => (b.t.startsWith(q) - a.t.startsWith(q)) || a.t.length - b.t.length).slice(0, 6);
      box.innerHTML = hits.map(g => `<li role="option"><a href="${B}/games/${g.id}/"><img src="${esc(g.thumb)}" alt="" width="48" height="36" loading="lazy"><span><b>${esc(g.title)}</b>${g.studio && g.studio.toLowerCase() !== g.t ? `<small>${esc(g.studio)}</small>` : ''}</span></a></li>`).join('')
        + `<li class="hs-all"><a href="${form.getAttribute('action')}?q=${encodeURIComponent(hs.value.trim())}">${hits.length ? 'See all results' : 'No exact match. Search all games'} \u203A</a></li>`;
      act = -1; box.hidden = false; hs.setAttribute('aria-expanded', 'true');
    };
    hs.addEventListener('focus', load);
    hs.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { if (rows) show(); else load().then(show); }, 90); });
    hs.addEventListener('keydown', e => {
      const items = [...box.querySelectorAll('li')];
      if (box.hidden || !items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); if (act >= 0) items[act].classList.remove('on');
        act = (act + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items[act].classList.add('on');
      } else if (e.key === 'Enter' && act >= 0) { e.preventDefault(); location.href = items[act].querySelector('a').href; }
      else if (e.key === 'Escape') close();
    });
    document.addEventListener('click', e => { if (!form.contains(e.target)) close(); });
  }

  // search page
  const si = $('[data-search-input]');
  if (si) { // remember the term (not who typed it) so the site can show what people look for
    let last = '', timer;
    const remember = () => { const q = si.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
      if (q.length >= 3 && q !== last) { last = q; count('search', q); } };
    si.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(remember, 2500); });
  }
  if (si) {
    const out = $('[data-search-results]'), cnt = $('[data-search-count]');
    const q0 = new URLSearchParams(location.search).get('q') || '';
    si.value = q0;
    fetch(`${B}/search.json`).then(r => r.json()).then(rows => {
      const items = rows.map(([id, title, thumb, cat, tags]) => ({ id, title, thumb, hay: `${title} ${cat} ${tags}`.toLowerCase() }));
      const run = () => {
        const q = si.value.trim().toLowerCase();
        if (!q) { cnt.textContent = ''; out.innerHTML = items.slice(0, 48).map(card).join(''); return; }
        const words = q.split(/\s+/);
        const hits = items.filter(g => words.every(w => g.hay.includes(w)))
          .sort((a, b) => (b.title.toLowerCase().startsWith(q)) - (a.title.toLowerCase().startsWith(q)));
        cnt.textContent = `${hits.length} game${hits.length === 1 ? '' : 's'} found`;
        out.innerHTML = hits.slice(0, 120).map(card).join('');
      };
      let t; si.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { run(); history.replaceState(null, '', `?q=${encodeURIComponent(si.value)}`); }, 120); });
      run();
    });
  }
})();

// light / dark mode toggle (choice remembered in this browser)
(function () {
  var root = document.documentElement, meta = document.querySelector('meta[name="theme-color"]');
  function apply(t) { if (t === 'light') root.dataset.theme = 'light'; else delete root.dataset.theme; if (meta) meta.content = t === 'light' ? '#f6f7fc' : '#0f1720'; }
  apply(root.dataset.theme === 'light' ? 'light' : 'dark');
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]'); if (!b) return;
    var t = root.dataset.theme === 'light' ? 'dark' : 'light'; apply(t);
    try { localStorage.setItem('theme', t); } catch (err) {}
  });
})();

// Home rows: hold the mouse button on a picture and drag the row (Marko 29.12.2026). Touch already scrolls by itself.
document.querySelectorAll('.home .car-track, .home .pv-track').forEach(track => {
  let from = null, left = 0, moved = false;
  track.addEventListener('dragstart', e => e.preventDefault());
  track.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    from = e.clientX; left = track.scrollLeft; moved = false;
  });
  addEventListener('pointermove', e => {
    if (from === null) return;
    const d = e.clientX - from;
    if (!moved && Math.abs(d) < 6) return;
    moved = true; track.classList.add('drag'); track.scrollLeft = left - d;
  });
  addEventListener('pointerup', e => {
    if (from === null) return;
    const dir = Math.sign(from - e.clientX);
    from = null; track.classList.remove('drag');
    if (moved && dir) track.dispatchEvent(new CustomEvent('dragged', { detail: dir }));
  });
  // letting go after a drag must not open the game under the pointer
  track.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
});

// Today's 10 games: the home banner picks a daily set, game pages show "next game"
const day10 = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
const t10 = document.getElementById('tenData');
if (t10) {
  const d = JSON.parse(t10.textContent), box = t10.closest('.tenbox');
  const playable = g => g[3] || !matchMedia('(pointer:coarse)').matches;
  let seed = day10;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const list = d.pool.filter(playable).map(g => [rnd(), g]).sort((a, b) => a[0] - b[0]).slice(0, 10).map(x => x[1]);
  const spon = d.spon.filter(playable);
  if (spon.length) list.splice(1, 0, [...spon[Math.floor(Math.random() * spon.length)], 1]), list.length = 10;
  box.querySelector('.tenbox-art').append(...list.slice(0, 3).map(g => Object.assign(new Image(), { src: g[1], alt: '', loading: 'lazy' })));
  if (spon.length) box.append(Object.assign(document.createElement('small'), { className: 'tenbox-spon', textContent: `${d.labels.spon}: ${list[1][2]}` }));
  const timer = Object.assign(document.createElement('small'), { className: 'tenbox-timer' });
  const tick = () => { const now = new Date(), left = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now;
    timer.textContent = `${d.labels.in} ${[left / 36e5, left / 6e4 % 60, left / 1e3 % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':')}`; };
  tick(); setInterval(tick, 1000);
  box.querySelector('p').after(timer);
  const start = box.querySelector('.tenbox-start');
  start.href = list[0][0];
  start.addEventListener('click', () => sessionStorage.setItem('t10', JSON.stringify({ day: day10, labels: d.labels, list: list.map(g => [g[0], g[4] || 0]) })));
}
const run10 = JSON.parse(sessionStorage.getItem('t10') || 'null');
if (run10 && run10.day === day10) {
  const i = run10.list.findIndex(x => x[0] === location.pathname);
  if (i >= 0) {
    const L = run10.labels, next = run10.list[i + 1];
    const bar = Object.assign(document.createElement('div'), { className: 'tenbox-bar' });
    bar.append(Object.assign(document.createElement('span'), { textContent: `${L.title} \u00b7 ${i + 1}/10${run10.list[i][1] ? ' \u00b7 ' + L.spon : ''}` }));
    bar.append(next ? Object.assign(document.createElement('a'), { className: 'btn', href: next[0], textContent: L.next + ' \u2192' }) : Object.assign(document.createElement('b'), { textContent: L.done }));
    const x = Object.assign(document.createElement('button'), { textContent: '\u00d7', ariaLabel: 'Close' });
    x.onclick = () => { sessionStorage.removeItem('t10'); bar.remove(); };
    bar.append(x);
    document.body.append(bar);
  }
}

// Marko 2.1.2027: every cover is shown whole and all cards look the same. Where its shape differs from the card,
// a blurred copy fills the rest and the edge of the cover fades into it, so there are no stripes.
{
  const BOX = '.card,.t10-card,.trio-media,.t1-art,.il-media,.ft-ex-slides .you';
  const paint = (el, ratio, src) => {
    const box = el.offsetWidth / el.offsetHeight;
    if (!el.offsetWidth || !el.offsetHeight || Math.abs(ratio / box - 1) <= 0.04) return;
    let fill = el.previousElementSibling;
    if (!fill || fill.tagName !== 'COVER-FILL') {
      fill = document.createElement('cover-fill');
      el.before(fill);
      if (getComputedStyle(el.parentElement).position === 'static') el.parentElement.style.position = 'relative';
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      if (getComputedStyle(el).zIndex === 'auto') el.style.zIndex = '1';
      el.style.setProperty('background', 'none', 'important');
      new ResizeObserver(() => paint(el, ratio, src)).observe(el);
    }
    fill.style.cssText = `left:${el.offsetLeft}px;top:${el.offsetTop}px;width:${el.offsetWidth}px;height:${el.offsetHeight}px;border-radius:${getComputedStyle(el).borderRadius}`;
    fill.style.setProperty('--src', `url("${src}")`);
    const wide = ratio > box, free = 1 - (wide ? box / ratio : ratio / box);
    const at = parseFloat(getComputedStyle(el).objectPosition.split(' ')[wide ? 1 : 0]) / 100;
    const from = 100 * free * at, to = 100 - 100 * free * (1 - at);
    const mask = `linear-gradient(${wide ? '180deg' : '90deg'},transparent ${from}%,#000 ${from + 5}%,#000 ${to - 5}%,transparent ${to}%)`;
    el.style.webkitMaskImage = el.style.maskImage = mask;
  };
  const fill = img => { if (img.closest(BOX) && img.naturalWidth) paint(img, img.naturalWidth / img.naturalHeight, img.currentSrc); };
  const fillPoster = v => {
    if (!v.closest(BOX) || !v.poster) return;
    const i = new Image(); i.onload = () => paint(v, i.naturalWidth / i.naturalHeight, v.poster); i.src = v.poster;
  };
  document.addEventListener('load', e => { if (e.target.tagName === 'IMG') fill(e.target); }, true);
  document.querySelectorAll('img').forEach(i => { if (i.complete) fill(i); });
  document.querySelectorAll('video[poster]').forEach(fillPoster);
  new MutationObserver(m => m.forEach(x => fillPoster(x.target))).observe(document.body, { subtree: true, attributeFilter: ['poster'] });
}

// a whole cover in a card of another shape sits on a copy of itself (Marko 1.1.2027)
document.querySelectorAll('.hx-fan:not(.ours) img, .tenbox-art img').forEach(i => { i.style.backgroundImage = `url("${i.src}")`; });

// sponsored covers in the hero fans open the game
document.addEventListener('click', e => { const i = e.target.closest && e.target.closest('.hx-fan img[data-href]'); if (i) location.href = i.dataset.href; });

// Live prices (Marko 1.1.2027): sellers change them in their dashboard. Every cover of a game or book for sale
// gets a price tag, and its Buy button follows the same price.
(() => {
  const box = document.querySelector('[data-prices]');
  if (!box) return;
  const { prices: url, key } = box.dataset;
  const fmt = (n, cur) => (cur === 'EUR' ? '€' : '$') + Number(n).toFixed(2);
  fetch(url, { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: '{}' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(all => {
      const show = p => (p.sale ? `<s>${fmt(p.price, p.currency)}</s> ` : '') + fmt(p.sale || p.price, p.currency) + (p.sale ? ` <b class="off">-${Math.round(100 - 100 * p.sale / p.price)}%</b>` : '');
      document.querySelectorAll('[data-price]').forEach(e => { const p = all[e.dataset.price]; if (p) e.innerHTML = show(p); });
      document.querySelectorAll('a[data-buy]').forEach(a => {
        const p = all[a.dataset.buy]; if (!p || !a.href.includes('paypal.com')) return;
        const u = new URL(a.href); u.searchParams.set('amount', Number(p.sale || p.price).toFixed(2)); a.href = u.href;
      });
      const tag = () => document.querySelectorAll('a[href*="/games/"] img, a[href*="/games/"] video, a[href*="/books/"] img, img[data-href]').forEach(img => {
        const href = img.dataset.href || img.closest('a').getAttribute('href');
        const p = all[(href.match(/\/(?:games|books)\/([^/?#]+)/) || [])[1]];
        if (!p || img.offsetWidth < 130 || img.dataset.priced || img.closest('.hx-fan') || img.closest('.card, .pv-card')?.querySelector('.badge.price, .pv-price')) return;
        img.dataset.priced = '1';
        const b = document.createElement('em'); b.className = 'price-tag'; b.innerHTML = show(p);
        const host = img.parentElement;
        if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
        img.after(b);
        b.style.left = (img.offsetLeft + img.offsetWidth - b.offsetWidth - 8) + 'px';
        b.style.top = (img.offsetTop + 8) + 'px';
      });
      tag(); addEventListener('load', tag);
    })
    .catch(err => console.error('prices', err));
})();
