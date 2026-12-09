// Helpers for filling zastech Microsoft Partner Center submissions (run in the Partner Center page).
(function () {
  const W = (ms) => new Promise((r) => setTimeout(r, ms));
  const RAW = 'https://raw.githubusercontent.com/zastechdev/zastech-tests/main/store-listings/';
  window.__cap = [];
  if (!window.__patched) {
    const oc = URL.createObjectURL;
    URL.createObjectURL = function (b) { try { b.text().then((t) => window.__cap.push({ text: t })); } catch (e) {} return oc.apply(this, arguments); };
    const oa = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.download || /blob:/.test(this.href)) return; return oa.apply(this, arguments); };
    window.__patched = 1;
  }
  const find = (pred) => { let f; const walk = (r) => r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); if (!f && pred(e)) f = e; }); walk(document); return f; };
  const get = (u, t) => new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('GET', u); x.responseType = t; x.onload = () => (x.status == 200 ? ok(x.response) : no(x.status)); x.onerror = () => no('net'); x.send(); });
  const setFile = (id, files) => { const inp = find((e) => e.tagName === 'INPUT' && e.id === id); const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f)); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); return !!inp; };
  const clickSave = (label) => { const b = [...document.querySelectorAll('button,input[type=submit],input[type=button],he-button')].find((e) => e.offsetParent && (e.value || e.innerText || e.textContent || '').trim() === (label || 'Save')); if (b) setTimeout(() => b.click(), 50); return !!b; };
  const Z = {};
  Z.status = () => { const t = (document.querySelector('main') || document.body).innerText.replace(/\n{2,}/g, '\n'); const k = t.indexOf('Pricing and availability'); return t.slice(k, k + 700); };
  Z.exportCsv = async () => { window.__cap = []; find((e) => e.tagName === 'A' && e.textContent.trim() === 'Export listings').click(); for (let i = 0; i < 20 && !window.__cap.length; i++) await W(500); return window.__cap[0] && window.__cap[0].text; };
  Z.text = async (slug, pid) => {
    const tpl = await Z.exportCsv();
    const L = (window.__L = window.__L || (await get(RAW + 'listings.json', 'json')));
    const rows = tpl.split('\r\n').map((l) => l.split(','));
    const head = rows[0]; const map = { 'en-us': 'en', 'pt-br': 'pt', 'zh-hans': 'zh' };
    const q = (v) => (/[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
    const val = (f, lc) => { const a = (L[map[lc] || lc] || []).find((x) => x.slug === slug); if (!a) return; const m = a.msstore; let k;
      if (f === 'Description') return m.description; if (f === 'ShortDescription') return m.short_description;
      if (f === 'CopyrightTrademarkInformation') return '© 2026 ZASTECHDEV (SMC-PRIVATE) LIMITED';
      if ((k = f.match(/^Feature(\d+)$/))) return m.features[k[1] - 1] || '';
      if ((k = f.match(/^SearchTerm(\d+)$/))) return m.search_terms[k[1] - 1] || ''; };
    const csv = rows.map((r, i) => { if (i === 0 || !r[0]) return r.join(','); return r.map((c, j) => { if (j < 4) return c; const v = val(r[0], head[j]); return v === undefined ? c : q(v); }).join(','); }).join('\r\n');
    return setFile('listing-import-filename', [new File([csv], 'listingData-' + pid + '.csv', { type: 'text/csv' })]);
  };
  Z.copyShots = async (pid) => {
    const tpl = await Z.exportCsv(); const lines = tpl.split('\r\n'); const nl = lines[0].split(',').length - 4; let n = 0;
    const csv = lines.map((l) => { const m = l.match(/^(DesktopScreenshot\d+),(\d+),([^,]*),,(https:[^,]+),/); if (!m) return l; n++; return [m[1], m[2], m[3], ''].concat(Array(nl).fill(m[4])).join(','); }).join('\r\n');
    if (n) setFile('listing-import-filename', [new File([csv], 'listingData-' + pid + '.csv', { type: 'text/csv' })]);
    return n;
  };
  Z.count = () => { const t = (document.querySelector('main') || document.body).innerText; return +((t.match(/Desktop\s*\((\d+)\)/) || [0, 0])[1]); };
  Z.upShot = async (slug, n) => {
    const b = await get(RAW + 'screenshots/' + slug + '/' + n + '.png', 'blob');
    const inp = find((e) => e.tagName === 'INPUT' && e.type === 'file' && e.id === 'image-upload-input' && e.closest('.clear-upload-card'));
    const dt = new DataTransfer(); dt.items.add(new File([b], slug + '-' + n + '.png', { type: 'image/png' })); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  };
  Z.upShots = async (slug) => { const t0 = Date.now(); for (let n = Z.count() + 1; n <= 4; n++) { const before = Z.count(); await Z.upShot(slug, n); let k = 0; while (Z.count() <= before && k < 15) { await W(1000); k++; } await W(2000); if (Date.now() - t0 > 33000) return 'partial:' + Z.count(); } return 'done:' + Z.count(); };
  Z.shotSizes = () => [...document.querySelectorAll('.listing-image-inner.asset-card img.thumbnail-image')].map((e) => Math.round(((e.src.length - 22) * 3) / 4));
  Z.props = async (cat, sub, slug) => {
    const sel = (n, v) => { const s = document.querySelector('select[name=' + n + ']'); const o = [...s.options].find((o) => o.value === v || o.text.trim() === v); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return o.text; };
    const r = [sel('CategorySelect', cat)]; await W(800); if (sub) r.push(sel('SubcategorySelect', sub)); r.push(sel('privacyPolicySelection', 'Yes')); await W(1000);
    const setIn = (lab, v) => { const e = [...document.querySelectorAll('input')].find((e) => e.offsetParent && e.getAttribute('aria-label') === lab); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; e.focus(); s.call(e, v); ['input', 'change', 'keyup', 'blur'].forEach((t) => e.dispatchEvent(new Event(t, { bubbles: true }))); };
    setIn('Apps privacy policy URL', 'https://zastech.dev/privacy/'); setIn('Apps website URL', /^https:/.test(slug) ? slug : 'https://zastech.dev/software/' + slug + '/'); setIn('Apps support contact URL', 'https://zastech.dev/contact/');
    const p = [...document.querySelectorAll('he-checkbox')].find((e) => e.offsetParent && /Microsoft Store commerce/.test(e.textContent)); if (!p.checked) p.click(); await W(500); r.push(p.checked);
    r.push(clickSave('Save')); return r;
  };
  Z.ages = async () => {
    const clickTxt = (t) => { const e = [...document.querySelectorAll('label,he-radio,[role=radio],input[type=radio]')].filter((e) => e.offsetParent).find((e) => (e.textContent || e.getAttribute('aria-label') || '').trim().startsWith(t)); if (e) e.click(); return !!e; };
    clickTxt("I'm ready to complete"); await W(800); clickTxt('All Other App Types'); await W(1500);
    const answer = () => { const groups = {}; document.querySelectorAll('input[type=radio]').forEach((r) => { (groups[r.name] = groups[r.name] || []).push(r); }); let n = 0;
      const lab = (r) => ((r.labels && r.labels[0] && r.labels[0].textContent) || r.getAttribute('aria-label') || '').trim();
      for (const rs of Object.values(groups)) { if (rs.some((r) => r.checked)) continue; if (!rs.every((r) => /^(Yes|No)$/.test(lab(r)))) continue;
        let el = rs[0], txt = ''; for (let i = 0; i < 8 && el; i++) { el = el.parentElement; txt = (el && el.innerText) || ''; if (txt.length > 40) break; }
        const want = /purchase digital goods/.test(txt) ? 'Yes' : 'No'; const r = rs.find((r) => lab(r) === want); if (r) { r.click(); n++; } }
      return n; };
    let tot = 0; for (let i = 0; i < 3; i++) { tot += answer(); await W(800); }
    const inc = ((document.querySelector('main') || document.body).innerText.match(/Incomplete/g) || []).length;
    if (inc) return { tot, inc };
    [...document.querySelectorAll('he-button')].find((e) => e.textContent.trim() === 'Preview ratings').click(); await W(7000);
    const c = [...document.querySelectorAll('he-checkbox,input[type=checkbox]')].find((e) => /IARC Terms/.test(e.textContent || (e.parentElement && e.parentElement.textContent) || '')); if (c && !c.checked) c.click(); await W(600);
    return { tot, inc, iarc: c && c.checked, saved: clickSave('Save') };
  };
  Z.pkg = async (slug) => {
    const blob = await get('https://app.zastech.dev/store/' + slug + '.msix', 'blob');
    const inp = find((e) => e.tagName === 'INPUT' && e.type === 'file'); const dt = new DataTransfer(); dt.items.add(new File([blob], slug + '.msix', { type: 'application/octet-stream' })); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    let t = ''; for (let i = 0; i < 7; i++) { await W(5000); t = (document.querySelector('main') || document.body).innerText; if (/runFullTrust|Validated/.test(t) && !/Analyzing|Uploading/.test(t)) break; }
    const ok = !/Analyzing|Uploading/.test(t); if (ok) { const s = document.querySelector('input[value="Save"]'); setTimeout(() => s.click(), 50); }
    return [blob.size, ok];
  };
  Z.options = (name, extra) => {
    const ta = document.querySelector('textarea'); if (!ta) return 'no textarea';
    const v = name + ' is a Flutter desktop app packaged as a Win32 (full-trust) MSIX, which is how Flutter Windows apps run. It needs runFullTrust to launch its desktop executable, ' + extra + ' and save and open local backup and PDF files. It does not install drivers, services or background tasks, and all business data stays on the device.';
    const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; ta.focus(); s.call(ta, v); ['input', 'change', 'keyup', 'blur'].forEach((t) => ta.dispatchEvent(new Event(t, { bubbles: true })));
    return [v.length, clickSave('Save')];
  };
  Z.startSubmission = () => { const b = find((e) => e.tagName === 'HE-BUTTON' && e.textContent.trim() === 'Start submission'); if (b) setTimeout(() => b.click(), 50); return !!b; };
  Z.subId = () => { const a = find((e) => e.tagName === 'A' && /submissions\/\d+\/availability/.test(e.getAttribute('href') || '')); return a && a.getAttribute('href').match(/submissions\/(\d+)/)[1]; };
  window.Z = Z;
  return 'zs lib ready';
})();
