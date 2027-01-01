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
      return [i.title, money(i.price, i.currency), i.sale_price ? `${money(i.sale_price, i.currency)} until ${day(i.sale_until)}` : 'none', String(s.length), money(s.reduce((a, x) => a + Number(x.share), 0), i.currency)];
    }), ''));
    out.append(el('h2', 'Sales'), table(['Date', 'Title', 'Paid by buyer', 'PayPal fee', 'Your share'], d.sales.map(s => [day(s.sold_at), title[s.slug] || s.slug, money(s.gross, curOf[s.slug]), money(s.paypal_fee, curOf[s.slug]), money(s.share, curOf[s.slug])]), 'No sales yet.'));
    out.append(el('h2', 'Payouts'), table(['Date', 'Amount'], d.payouts.map(p => [day(p.paid_at), money(p.amount)]), 'No payouts yet. We pay once a month when your balance is $10 or more.'));
    out.append(el('h2', 'Change a price or a discount'));
    const form = el('form', null, 'sg-form'), area = el('textarea'); area.required = true; area.minLength = 3; area.maxLength = 1000; area.rows = 3; area.placeholder = 'Which title, the new price or discount, and the last day of the discount.'; area.setAttribute('aria-label', 'Your request');
    const send = el('button', 'Send request', 'btn'), note = el('p'); note.setAttribute('role', 'status');
    form.append(area, send, note);
    form.onsubmit = async e => {
      e.preventDefault(); send.disabled = true;
      try { note.textContent = await rpc(token, 'seller_request', { p_message: area.value.trim() }) ? 'Sent. We reply by e-mail.' : 'That could not be saved. Please e-mail us.'; form.reset(); }
      catch (err) { console.error('seller request', err); note.textContent = 'That did not go through. Please try again.'; }
      send.disabled = false;
    };
    out.append(form, table(['Sent', 'Request', 'Status'], d.requests.map(r => [day(r.created_at), r.message, r.status === 'done' ? 'done' : 'waiting']), ''));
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
