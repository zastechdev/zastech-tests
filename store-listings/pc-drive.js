// Fills draft submissions in Partner Center one page at a time (never submits).
// Queue: localStorage.zq = JSON [{pid, slug, cat, sub, url}], state: localStorage.zs = {i, sid, stage}.
// Run in the Partner Center tab: eval(pc-lib.js); eval(pc-drive.js); await ZD.step()  (repeat).
(function () {
  const W = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms) => { for (let t = 0; t < ms; t += 500) { const v = f(); if (v) return v; await W(500); } return null; };
  const deep = (pred) => { const out = []; const walk = (r) => r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); if (pred(e)) out.push(e); }); walk(document); return out; };
  const get = (k, d) => JSON.parse(localStorage.getItem(k) || JSON.stringify(d));
  const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const base = (pid) => '/en-us/dashboard/products/' + pid;
  const go = (u) => setTimeout(() => { location.href = u; }, 300);
  const ZD = {};
  ZD.init = (queue) => { put('zq', queue); put('zs', { i: 0, stage: 'start' }); go(base(queue[0].pid) + '/overview'); return 'queued ' + queue.length; };
  ZD.pick = async (label, text) => {
    const host = await until(() => deep((e) => e.tagName === 'HE-SELECT' && e.getAttribute('label') === label)[0], 15000);
    if (!host) return 'no ' + label;
    const find = () => [...host.querySelectorAll('he-option'), ...deep((e) => e.getAttribute('role') === 'option' && e.tagName !== 'OPTION')]
      .find((o) => o.textContent.replace(/\s+/g, ' ').trim() === text && o.getClientRects().length);
    for (let k = 0; k < 6; k++) {
      const open = find(); if (open) { open.click(); await W(1200); return 'ok'; }
      host.scrollIntoView({ block: 'center' }); await W(600);
      const inp = (host.shadowRoot && host.shadowRoot.querySelector('input')) || host; const r = inp.getBoundingClientRect();
      const o = { bubbles: true, composed: true, clientX: r.x + 10, clientY: r.y + 5, button: 0, pointerType: 'mouse' };
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((t) => inp.dispatchEvent(t.startsWith('pointer') ? new PointerEvent(t, o) : new MouseEvent(t, o)));
      const opt = await until(find, 3000);
      if (opt) { opt.click(); await W(1200); return 'ok'; }
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true })); document.body.click(); await W(2500);
    }
    return 'no option ' + text;
  };
  ZD.step = async () => {
    const q = get('zq', []), s = get('zs', {});
    const a = q[s.i];
    if (!a) return 'all done';
    const at = location.pathname;
    if (s.stage === 'start') {
      if (!at.includes(a.pid + '/overview')) { go(base(a.pid) + '/overview'); return 'going to overview ' + a.slug; }
      await until(() => /Start submission|Product submission/.test(document.body.innerText), 20000);
      if (!Z.subId()) { Z.startSubmission(); }
      const sid = await until(() => Z.subId(), 30000);
      if (!sid) return 'no submission id for ' + a.slug;
      s.sid = sid; s.stage = 'price'; put('zs', s); go(base(a.pid) + '/submissions/' + sid + '/availability'); return a.slug + ': submission ' + sid;
    }
    const page = { price: '/availability', props: '/properties', ages: '/ageratings' }[s.stage];
    if (page && !at.includes(s.sid + page)) { go(base(a.pid) + '/submissions/' + s.sid + page); return 'going to ' + s.stage + ' of ' + a.slug; }
    if (s.stage === 'price') {
      await until(() => /Base price/.test(document.body.innerText), 20000);
      const bp = [...document.querySelectorAll('*')].find((e) => e.childElementCount === 0 && e.textContent.trim() === 'Base price'); if (bp) bp.scrollIntoView(); await W(1500);
      const r1 = await ZD.pick('Currency', 'USD - United States');
      const r2 = r1 === 'ok' ? await ZD.pick('Retail price', '0') : 'skipped';
      if (r1 !== 'ok' || r2 !== 'ok') return a.slug + ' price: ' + r1 + ' / ' + r2;
      const save = [...document.querySelectorAll('button,input[type=submit]')].find((b) => b.offsetParent && (b.value || b.innerText).trim() === 'Save draft');
      if (!save) return a.slug + ': no Save draft';
      s.stage = 'props'; put('zs', s); save.click(); await W(7000); go(base(a.pid) + '/submissions/' + s.sid + '/properties'); return a.slug + ': price saved';
    }
    if (s.stage === 'props') {
      await until(() => document.querySelector('select[name=CategorySelect]'), 20000); await W(1500);
      const r = await Z.props(a.cat, a.sub, a.url);
      s.stage = 'ages'; put('zs', s); await W(6000); go(base(a.pid) + '/submissions/' + s.sid + '/ageratings'); return a.slug + ': props ' + JSON.stringify(r);
    }
    if (s.stage === 'ages') {
      await until(() => /All Other App Types|ready to complete|Age ratings/.test(document.body.innerText), 20000); await W(2000);
      const r = await Z.ages();
      if (r && r.inc) return a.slug + ': ages incomplete ' + JSON.stringify(r);
      s.i++; s.stage = 'start'; delete s.sid; put('zs', s); await W(4000);
      const n = q[s.i]; if (n) go(base(n.pid) + '/overview'); return a.slug + ': ages ' + JSON.stringify(r) + (n ? ' -> next ' + n.slug : ' -> all done');
    }
    return 'unknown stage ' + s.stage;
  };
  window.ZD = ZD;
  return 'drive ready';
})();
// Phase 2 (after the MSIX exists): package, 17-language text, screenshots, submission options. Never submits.
// Queue: localStorage.zq2 = [{pid, sid, slug, name, kind, shots}], state: localStorage.zs2 = {i, stage}.
(function () {
  const W = (ms) => new Promise((r) => setTimeout(r, ms));
  const get = (k, d) => JSON.parse(localStorage.getItem(k) || JSON.stringify(d));
  const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const go = (u) => setTimeout(() => { location.href = u; }, 300);
  const main = () => (document.querySelector('main') || document.body).innerText;
  const saveBtn = () => [...document.querySelectorAll('button,input[type=submit],input[type=button],he-button')].find((e) => e.offsetParent && (e.value || e.innerText || e.textContent || '').trim() === 'Save');
  const ZE = {};
  ZE.init = (q) => { put('zq2', q); put('zs2', { i: 0, stage: 'pkg' }); return 'queued ' + q.length; };
  ZE.step = async () => {
    const q = get('zq2', []), s = get('zs2', {}); const a = q[s.i]; if (!a) return 'all done';
    const sub = '/en-us/dashboard/products/' + a.pid + '/submissions/' + a.sid;
    const ov = '/en-us/dashboard/products/' + a.pid + '/overview';
    const page = { pkg: sub + '/packages', text: ov, wait: ov, shots: sub + '/listings?languageid=4', copy: ov, opts: sub + '/options', check: ov }[s.stage];
    if (/Saving \d+ of/.test(main())) return a.slug + ': busy saving (' + s.stage + ')';
    if (s.stage === 'pkg' && location.pathname === ov) { await W(4000); if (/\.msix\s*\n\s*Validated/.test(main())) { s.stage = 'text'; put('zs2', s); } }
    const page2 = s.stage === 'pkg' ? page : { text: ov, wait: ov, shots: sub + '/listings?languageid=4', copy: ov, opts: sub + '/options', check: ov }[s.stage];
    if (location.pathname + location.search !== page2) { go(page2); return 'going to ' + s.stage + ' of ' + a.slug; }
    await W(6000);
    const next = (st) => { s.stage = st; put('zs2', s); };
    if (s.stage === 'pkg') {
      if (main().includes(a.slug + '.msix')) { const sv = document.querySelector('input[value="Save"]'); next('text'); if (sv && !/Validated/.test(main())) sv.click(); else go(ov); return a.slug + ': package already there'; }
      for (let k = 0; k < 20 && !document.querySelector('input[type=file]'); k++) await W(500);
      const r = await Z.pkg(a.slug); return a.slug + ': package ' + JSON.stringify(r) + ' (run again to confirm)';
    }
    if (s.stage === 'text') { const ok = await Z.text(a.slug, a.pid); for (let k = 0; k < 16 && !/Saving \d+ of/.test(main()); k++) await W(500); next('wait'); return a.slug + ': text import ' + ok; }
    if (s.stage === 'wait') { if (/Saving \d+ of/.test(main())) return a.slug + ': still saving text'; next('shots'); go(sub + '/listings?languageid=4'); return a.slug + ': text saved'; }
    if (s.stage === 'shots') {
      for (let n = Z.count() + 1; n <= a.shots; n++) { const b = Z.count(); await Z.upShot(a.slug, n); for (let k = 0; k < 20 && Z.count() <= b; k++) await W(1000); }
      const c = Z.count(); if (c < a.shots) return a.slug + ': screenshots ' + c + '/' + a.shots + ' (run again)';
      next('copy'); await W(2000); const b = saveBtn(); if (b) b.click(); return a.slug + ': screenshots ' + c + ' saved';
    }
    if (s.stage === 'copy') { if (/Saving \d+ of/.test(main())) return 'busy'; const n = await Z.copyShots(a.pid); for (let k = 0; k < 16 && !/Saving \d+ of/.test(main()); k++) await W(500); for (let k = 0; k < 30 && /Saving \d+ of/.test(main()); k++) await W(1000); next('opts'); return a.slug + ': copied ' + n + ' screenshots to all languages'; }
    if (s.stage === 'opts') {
      if (/Saving \d+ of/.test(main())) { go(ov); s.stage = 'copywait'; }
      const extra = a.kind === 'tool' ? 'read the CSV, Excel and PDF files the user opens,' : 'print receipts and reports,';
      const r = Z.options(a.name, extra); next('check'); await W(6000); return a.slug + ': options ' + JSON.stringify(r);
    }
    if (s.stage === 'check') {
      if (/Saving \d+ of/.test(main())) return a.slug + ': still saving';
      const t = main(); const inc = (t.match(/Incomplete|Not started/g) || []).length;
      s.i++; s.stage = 'pkg'; put('zs2', s); const n = q[s.i]; if (n) go('/en-us/dashboard/products/' + n.pid + '/submissions/' + n.sid + '/packages');
      return a.slug + ': ' + (inc ? inc + ' section(s) still incomplete' : 'draft complete') + (n ? ' -> next ' + n.slug : ' -> all done');
    }
    return 'stage ' + s.stage;
  };
  window.ZE = ZE; return 'phase 2 ready';
})();
