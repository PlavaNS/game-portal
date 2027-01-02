// Seller dashboard: sign in with Google, then read only your own rows (database function seller_dashboard()).
(() => {
  const box = document.getElementById('seller');
  if (!box) return;
  const { sb, key, client } = box.dataset;
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const money = (n, cur) => (cur === 'EUR' ? '€' : '$') + Number(n || 0).toFixed(2);
  const day = s => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const msg = box.querySelector('.sl-msg'), login = box.querySelector('.sl-login'), out = box.querySelector('.sl-dash');
  const fail = (text, err) => { msg.textContent = text; if (err) console.error('seller', err); };
  const rpc = async (token, name, body = {}) => {
    const r = await fetch(`${sb}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
    return r.json();
  };
  const table = (head, rows, empty) => {
    if (!rows.length) return el('p', empty, 'muted');
    const wrap = el('div', null, 'sl-scroll'), t = el('table'), h = t.insertRow();
    head.forEach(x => h.append(el('th', x)));
    rows.forEach(row => { const tr = t.insertRow(); row.forEach(x => tr.append(el('td', x))); });
    wrap.append(t); return wrap;
  };
  const signOut = () => { try { sessionStorage.removeItem('seller'); } catch (e) {} location.reload(); };
  const show = (token, d) => {
    if (!d) return fail('Please sign in with Google.');
    const title = Object.fromEntries(d.items.map(i => [i.slug, i.title]));
    const curOf = Object.fromEntries(d.items.map(i => [i.slug, i.currency]));
    // one total per currency, never adding euros to dollars; payouts are made in dollars
    const currencies = [...new Set(d.items.map(i => i.currency))];
    const total = pick => currencies.map(c => money(pick(c), c)).join(' + ');
    const earned = c => d.sales.filter(s => curOf[s.slug] === c).reduce((a, s) => a + Number(s.share), 0);
    const paid = c => c === 'USD' ? d.payouts.reduce((a, p) => a + Number(p.amount), 0) : 0;
    login.hidden = true; msg.textContent = ''; out.textContent = '';
    const who = el('p', 'Signed in as ' + d.email + '. ', 'muted'), exit = el('button', 'Sign out', 'sl-link'); exit.type = 'button'; exit.onclick = signOut; who.append(exit); out.append(who);
    if (!d.items.length) { out.append(el('p', 'Nothing is for sale under this e-mail yet. Use the same e-mail as your Google account on the sell form; your items show here after we check them.')); return; }
    const proof = el('div', null, 'sg-proof');
    [[d.sales.length, 'sales'], [total(earned), 'your earnings'], [total(paid), 'paid to you'], [total(c => earned(c) - paid(c)), 'balance']].forEach(([v, l]) => { const c = el('div'); c.append(el('b', String(v)), el('span', l)); proof.append(c); });
    out.append(proof, el('h2', 'Your listings'), table(['Title', 'Price', 'Discount', 'Sales', 'Earned'], d.items.map(i => {
      const s = d.sales.filter(x => x.slug === i.slug);
      return [i.title, money(i.price, i.currency), i.sale_price ? `${money(i.sale_price, i.currency)} (-${Math.round((1 - i.sale_price / i.price) * 100)}%) until ${day(i.sale_until)}` : 'none', String(s.length), money(s.reduce((a, x) => a + Number(x.share), 0), i.currency)];
    }), ''));
    out.append(el('h2', 'Sales'), table(['Date', 'Title', 'Paid by buyer', 'PayPal fee', 'Your share'], d.sales.map(s => [day(s.sold_at), title[s.slug] || s.slug, money(s.gross, curOf[s.slug]), money(s.paypal_fee, curOf[s.slug]), money(s.share, curOf[s.slug])]), 'No sales yet.'));
    out.append(el('h2', 'Payouts'), table(['Date', 'Amount'], d.payouts.map(p => [day(p.paid_at), money(p.amount)]), 'No payouts yet. We pay once a month when your balance is $10 or more.'));
    out.append(el('h2', 'Your prices and discounts'));
    d.items.forEach(item => {
      const form = el('form', null, 'sg-form sl-price');
      const field = (label, type, value, attrs) => { const l = el('label', label), i = el('input'); i.type = type; i.value = value ?? ''; Object.assign(i, attrs); l.append(i); form.append(l); return i; };
      const cur = item.currency === 'EUR' ? '€' : '$';
      form.append(el('b', item.title));
      const price = field(`Price (${cur})`, 'number', item.price, { min: 1, max: 500, step: '0.01', required: true });
      const sale = field(`Discount price (${cur}), empty for none`, 'number', item.sale_price, { min: 1, max: 500, step: '0.01' });
      const off = field('Discount in percent (%)', 'number', '', { min: 1, max: 99, step: '1' });
      const fromSale = () => { off.value = sale.value && price.value ? Math.round((1 - sale.value / price.value) * 100) : ''; };
      off.oninput = () => { sale.value = off.value && price.value ? (price.value * (1 - off.value / 100)).toFixed(2) : ''; };
      sale.oninput = price.oninput = fromSale; fromSale();
      const until = field('Last day of the discount', 'date', item.sale_until, { min: new Date().toISOString().slice(0, 10) });
      const save = el('button', 'Save', 'btn'), note = el('p'); note.setAttribute('role', 'status'); form.append(save, note);
      form.onsubmit = async e => {
        e.preventDefault();
        const sp = sale.value ? Number(sale.value) : null;
        if (sp != null && !(sp < Number(price.value) && until.value)) { note.textContent = 'A discount needs a price lower than your price, and a last day.'; return; }
        save.disabled = true;
        try {
          const ok = await rpc(token, 'seller_set_price', { p_slug: item.slug, p_price: Number(price.value), p_sale_price: sp, p_sale_until: sp == null ? null : until.value });
          if (ok) return open(token);
          note.textContent = 'That price was not accepted. Please check the numbers.';
        } catch (err) { console.error('seller price', err); note.textContent = 'That did not go through. Please try again.'; }
        save.disabled = false;
      };
      out.append(form);
    });
    out.append(el('h2', 'Your page texts'), el('p', 'We check the text and then put it on your page.', 'muted'));
    d.items.forEach(item => {
      const form = el('form', null, 'sg-form sl-info'), boxes = {};
      form.append(el('b', item.title));
      [['about', 'About this game'], ['features', 'Key features'], ['included', 'What you get'], ['characters', 'Characters'], ['languages', 'Languages'], ['before', 'Before you play'], ['faq', 'Questions and answers'], ['note', 'Developer note']].forEach(([k, t]) => {
        const l = el('label', t), a = el('textarea'); a.rows = k === 'about' ? 6 : 3; a.maxLength = k === 'about' ? 2500 : 900; a.value = (item.page_info && item.page_info[k]) || ''; l.append(a); form.append(l); boxes[k] = a;
      });
      const save = el('button', 'Send', 'btn'), status = el('p'); status.setAttribute('role', 'status'); form.append(save, status);
      form.onsubmit = async e => {
        e.preventDefault();
        save.disabled = true;
        try {
          const info = Object.fromEntries(Object.entries(boxes).map(([k, a]) => [k, a.value.trim()]).filter(x => x[1]));
          status.textContent = await rpc(token, 'seller_set_info', { p_slug: item.slug, p_info: info }) ? 'Sent. We check it and then put it on your page.' : 'That was not accepted. Please shorten the text.';
        } catch (err) { console.error('seller info', err); status.textContent = 'That did not go through. Please try again.'; }
        save.disabled = false;
      };
      out.append(form);
    });
  };
  const open = async token => {
    try { show(token, await rpc(token, 'seller_dashboard')); }
    catch (err) { if (err.status === 401) return signOut(); fail('Your dashboard could not be loaded. Please try again.', err); }
  };
  const signedIn = async ({ credential }) => {
    msg.textContent = 'Signing in…';
    try {
      const r = await fetch(`${sb}/auth/v1/token?grant_type=id_token`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'google', id_token: credential }) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const { access_token: token } = await r.json();
      try { sessionStorage.setItem('seller', token); } catch (e) {}
      await open(token);
    } catch (err) { fail('Google sign-in did not work. Please try again.', err); }
  };
  let saved = null; try { saved = sessionStorage.getItem('seller'); } catch (e) {}
  if (saved) return open(saved);
  const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = () => { google.accounts.id.initialize({ client_id: client, callback: signedIn }); google.accounts.id.renderButton(login, { theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill' }); };
  s.onerror = () => fail('Google sign-in could not be loaded.');
  document.head.append(s);
})();
