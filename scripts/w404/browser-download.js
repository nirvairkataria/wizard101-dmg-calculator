/*
 * Wizard101 Damage Calculator: download every crafting recipe's ingredients from Wizard404, in your browser.
 *
 * Wizard404 (https://wizard404.com) has a public API, but its bot check blocks plain scripts. A wizard404.com
 * tab in your own browser passes that check, so this runs there and asks the same public API, slowly:
 * 50 requests a minute, under the API's limit of 60 a minute. About 13,400 recipes, so roughly 4.5 hours.
 *
 * How to run it:
 *   1. Open https://wizard404.com in Chrome or Edge.
 *   2. Press F12, click "Console". (Chrome may ask you to type  allow pasting  first.)
 *   3. Paste all of this file and press Enter. A small box in the bottom-right corner shows progress.
 *   4. Leave the tab open (playing games meanwhile is fine). When it's done, it saves w404_recipes.jsonl to
 *      your Downloads folder. Put that file in the repo's data-import folder and push or upload it.
 *
 * Safe to stop: close the tab or click Pause. Paste it again later on wizard404.com and it carries on
 * where it stopped (progress is kept in this browser, for wizard404.com only).
 * It only reads public recipe data. It sends nothing anywhere except requests to wizard404.com itself.
 */
(async () => {
  const PER_MINUTE = Math.min(55, Number(window.W101_PER_MINUTE) || 50);
  const BASE = location.origin + '/api/v1';
  const OUT = 'w404_recipes.jsonl';
  if (!/(^|\.)wizard404\.com$/.test(location.hostname) && !window.W101_TEST) {
    alert('Open https://wizard404.com first, then paste this into the Console of that tab.');
    return;
  }
  if (window.__w101Running) { alert('The recipe download is already running in this tab.'); return; }
  window.__w101Running = true;

  // ---- Progress box ----
  document.getElementById('w101-box')?.remove();
  const box = document.createElement('div');
  box.id = 'w101-box';
  box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;padding:12px 14px;' +
    'background:#1d1a2e;color:#eee;border:2px solid #d9b45a;border-radius:10px;font:13px/1.45 system-ui,sans-serif;' +
    'box-shadow:0 6px 24px rgba(0,0,0,.5)';
  box.innerHTML = '<b style="color:#e8c36a">Wizard101 calculator: recipe download</b>' +
    '<div id="w101-msg" style="margin:6px 0">Starting...</div>' +
    '<div id="w101-bar" style="height:6px;background:#333;border-radius:3px;overflow:hidden"><div style="height:100%;width:0;background:#e8c36a"></div></div>' +
    '<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">' +
    '<button id="w101-pause">Pause</button><button id="w101-dl">Save what is done so far</button><button id="w101-clear" style="display:none">Delete saved progress</button></div>';
  document.body.appendChild(box);
  for (const b of box.querySelectorAll('button')) b.style.cssText = 'font:12px system-ui;padding:3px 8px;border-radius:6px;border:1px solid #888;background:#2c2840;color:#eee;cursor:pointer';
  box.querySelector('#w101-clear').style.display = 'none'; // only once the download is done
  const say = (t) => { box.querySelector('#w101-msg').textContent = t; };
  const bar = (f) => { box.querySelector('#w101-bar > div').style.width = Math.round(f * 100) + '%'; };
  let paused = false;
  box.querySelector('#w101-pause').onclick = (e) => { paused = true; e.target.disabled = true; say('Pausing... Paste the script again to carry on.'); };

  // ---- A timer that keeps time in a background tab (browsers slow down timers in hidden tabs) ----
  let sleep;
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data.id),e.data.ms)'], { type: 'text/javascript' })));
    const waiting = new Map(); let seq = 0;
    w.onmessage = (e) => { waiting.get(e.data)?.(); waiting.delete(e.data); };
    sleep = (ms) => new Promise((res) => { const id = ++seq; waiting.set(id, res); w.postMessage({ id, ms: Math.max(0, ms) }); });
    await sleep(1);
  } catch {
    sleep = (ms) => new Promise((res) => setTimeout(res, Math.max(0, ms)));
    console.warn('Recipe download: keep this tab visible, or the browser may slow it down.');
  }

  // ---- Saved progress (IndexedDB, wizard404.com only) ----
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open('w101calc-recipes', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('recipes', { keyPath: 'id' }); r.result.createObjectStore('meta'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const req = (store, mode, fn) => new Promise((res, rej) => {
    const t = db.transaction(store, mode); const q = fn(t.objectStore(store));
    t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error);
  });
  const saveFile = async () => {
    const all = await req('recipes', 'readonly', (s) => s.getAll());
    const blob = new Blob([all.map((r) => JSON.stringify(r)).join('\n') + '\n'], { type: 'application/x-ndjson' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = OUT;
    document.body.appendChild(a); a.click(); a.remove();
    return all.length;
  };
  box.querySelector('#w101-dl').onclick = async () => { const n = await saveFile(); say(`Saved ${n} recipes so far to ${OUT}.`); };
  box.querySelector('#w101-clear').onclick = async () => {
    if (!confirm('Delete the saved recipe download from this browser? Only do this once you have the file.')) return;
    db.close(); indexedDB.deleteDatabase('w101calc-recipes'); say('Saved progress deleted.');
  };

  // ---- Requests ----
  class Blocked extends Error {}
  async function getJson(url) {
    for (let attempt = 1; attempt <= 6; attempt++) {
      let r;
      try { r = await fetch(url, { headers: { Accept: 'application/json' }, credentials: 'same-origin' }); }
      catch { await sleep(Math.min(300000, 5000 * 2 ** attempt)); continue; }
      const json = (r.headers.get('content-type') || '').includes('json');
      if (r.status === 404) return null;
      if (r.ok && json) return r.json();
      if (r.status === 429) {
        const wait = (Number(r.headers.get('retry-after')) || 65) + 1;
        say(`Wizard404 asked to slow down; waiting ${wait} seconds...`);
        await sleep(wait * 1000); continue;
      }
      if (r.status === 403 || !json) throw new Blocked();
      say(`Request failed (${r.status}); trying again...`);
      await sleep(Math.min(300000, 5000 * 2 ** attempt));
    }
    throw new Error('Gave up on ' + url);
  }

  try {
    // 1. Every recipe's ID (about 135 requests of 100).
    let ids = await req('meta', 'readonly', (s) => s.get('ids'));
    if (!ids) {
      ids = [];
      for (let page = 1; ; page++) {
        const t0 = performance.now();
        const r = await getJson(`${BASE}/items?type=recipe&page=${page}&per_page=100`);
        for (const it of r?.data?.items ?? []) ids.push(String(it.templateIdString));
        const p = r?.data?.pagination ?? {};
        say(`Listing recipes: ${ids.length} of ${p.total ?? '?'}...`);
        bar(p.total ? ids.length / p.total / 50 : 0);
        if (!p.has_next || paused) break;
        await sleep(1500 - (performance.now() - t0));
      }
      if (paused) { window.__w101Running = false; return; }
      await req('meta', 'readwrite', (s) => s.put(ids, 'ids'));
    }

    // 2. Each recipe's ingredients; recipes already saved are skipped.
    const done = new Set(await req('recipes', 'readonly', (s) => s.getAllKeys()));
    const gap = 60000 / PER_MINUTE;
    let n = 0;
    for (const id of ids) {
      n++;
      if (done.has(id)) continue;
      if (paused) { say(`Paused at ${done.size} of ${ids.length}. Paste the script again to carry on.`); window.__w101Running = false; return; }
      const t0 = performance.now();
      const r = await getJson(`${BASE}/recipes/${id}/preview`);
      const rec = { id };
      if (r?.data) {
        const p = r.data.parsed_data ?? {};
        const res = p.crafting_output?.result, prev = p.crafting_output?.preview;
        rec.name = String(r.data.display_name ?? '');
        if (res) Object.assign(rec, { makes: String(res.display_name ?? ''), makes_type: String(res.item_type ?? ''), makes_sub: String(res.sub_type ?? ''), makes_obj: String(res.object_name ?? '') });
        else if (prev) Object.assign(rec, { makes_type: String(prev.item_type ?? ''), makes_sub: String(prev.sub_type ?? '') });
        rec.stations = (p.crafting_stations ?? []).map((s) => String(s.display_name ?? ''));
        rec.ing = (p.ingredients ?? []).map((g) => ({ n: String(g.display_name ?? ''), q: g.quantity, t: String(g.item_type ?? ''), o: String(g.object_name ?? '') }));
      } else {
        rec.missing = true;
      }
      await req('recipes', 'readwrite', (s) => s.put(rec));
      done.add(id);
      const left = Math.round(((ids.length - done.size) * gap) / 60000);
      say(`${done.size} of ${ids.length} recipes saved - about ${left >= 60 ? Math.floor(left / 60) + ' h ' : ''}${left % 60} min left`);
      bar(done.size / ids.length);
      await sleep(gap - (performance.now() - t0));
    }

    const total = await saveFile();
    say(`Done: ${total} recipes saved to ${OUT} in your Downloads. Put it in the repo's data-import folder and push or upload it.`);
    bar(1);
    box.querySelector('#w101-pause').style.display = 'none';
    box.querySelector('#w101-clear').style.display = '';
  } catch (e) {
    if (e instanceof Blocked) say('Wizard404 wants its browser check again. Reload this page, then paste the script again: it carries on where it stopped.');
    else { say('Stopped: ' + e.message + '. Paste the script again to carry on.'); console.error(e); }
  }
  window.__w101Running = false;
})();
