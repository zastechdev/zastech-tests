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
