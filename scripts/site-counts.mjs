// Totals from our anonymous counter. The API returns at most 1,000 rows per request and the answer is
// close to that already (949 rows for 28 days on 31.12.2026), so it is read page by page.
const K = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
export async function siteCounts(days) {
  const all = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await fetch(`https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/rpc/site_counts?order=kind,slug&limit=1000&offset=${offset}`, { method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' }, body: JSON.stringify({ days }), signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`site_counts: HTTP ${r.status}`);
    const page = await r.json();
    all.push(...page);
    if (page.length < 1000) return all;
  }
}
