/* U51 Breaches page. Reads breaches.json in the browser; no libraries, no network except that one file.
   Every value from the JSON is untrusted: it is only ever written with textContent / createTextNode, and links are
   created only for http(s) URLs. There is no innerHTML anywhere in this file. */
(function () {
  'use strict';
  var MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var MON_LONG = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var NS = 'http://www.w3.org/2000/svg';
  var PAGE = 50;
  var STALE_DAYS = 3;   // a disrupted / partially restored status checked more than this many days before "updated" is shown as unverified
  var OP_LABEL = { disrupted: 'Disrupted', partially_restored: 'Partially restored', restored: 'Restored', no_operational_impact: 'No operational impact', unknown: 'Operational status unknown', unverified: 'Status unverified' };
  var UPDATED_DAY = null;   // Melbourne calendar day of the JSON "updated" value, as a day number
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, attrs, kids) {
    var n = document.createElement(tag), k;
    for (k in (attrs || {})) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v; else if (k === 'class') n.className = v; else n.setAttribute(k, v === true ? '' : String(v));
    }
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function sv(tag, attrs, text) {
    var n = document.createElementNS(NS, tag), k;
    for (k in (attrs || {})) n.setAttribute(k, String(attrs[k]));
    if (text != null) n.textContent = text;
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function str(v) { return (typeof v === 'string' || (typeof v === 'number' && isFinite(v))) ? String(v).trim() : ''; }
  function fmtNum(n) { return n.toLocaleString('en-AU'); }
  function fmtBig(n) {
    if (n >= 1e6) return (Math.round(n / 1e5) / 10).toLocaleString('en-AU') + ' million';
    return fmtNum(n);
  }
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { y: y, m: mo, d: d, key: y * 10000 + mo * 100 + d, ym: y * 12 + (mo - 1) };
  }
  function fmtDate(p, raw) { return p ? (p.d + ' ' + MON[p.m - 1] + ' ' + p.y) : (raw || ''); }
  function safeUrl(u) {
    try { var x = new URL(u); return (x.protocol === 'https:' || x.protocol === 'http:') ? x : null; } catch (e) { return null; }
  }
  function dayNum(p) { return Math.floor(Date.UTC(p.y, p.m - 1, p.d) / 864e5); }
  function melbDay(dt) {
    var o = {}; new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Melbourne', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(dt).forEach(function (p) { o[p.type] = +p.value; });
    return Math.floor(Date.UTC(o.year, o.month - 1, o.day) / 864e5);
  }
  function safeLogo(v) {   // local paths relative to breaches/ only: no scheme, no leading slash (so no //), no "..", no odd characters
    var s = str(v);
    if (!s || s.length > 200 || /^[a-z][a-z0-9+.-]*:/i.test(s) || s.charAt(0) === '/' || s.indexOf('..') !== -1 || !/^[A-Za-z0-9_\-][A-Za-z0-9_.\/-]*\.(png|jpe?g|webp|gif|svg)$/i.test(s)) return '';
    return s;
  }
  function initials(name) {
    var w = name.replace(/\(sample\)/ig, ' ').split(/[^A-Za-z0-9]+/).filter(Boolean);
    return ((w[0] || '?').charAt(0) + (w.length > 1 ? w[1].charAt(0) : '')).toUpperCase();
  }
  function melbNow() {
    var parts = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Melbourne', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()), o = {};
    parts.forEach(function (p) { o[p.type] = +p.value; });
    return { y: o.year, m: o.month, ym: o.year * 12 + (o.month - 1) };
  }

  /* ---------- normalise (tolerates missing, null and wrongly typed fields) ---------- */
  function norm(r, i) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
    var disc = str(r.disclosed);
    var pa = (typeof r.people_affected === 'number' && isFinite(r.people_affected) && r.people_affected >= 0) ? Math.round(r.people_affected) : null;
    var srcs = (Array.isArray(r.sources) ? r.sources : []).map(function (s) {
      if (!s || typeof s !== 'object') return null;
      var url = safeUrl(str(s.url));
      return { title: str(s.title), url: url, rawUrl: str(s.url), date: str(s.date) };
    }).filter(Boolean);
    var o = {
      i: i, id: str(r.id), dateP: parseDate(disc), dateRaw: disc, incident: str(r.incident_date),
      org: str(r.organisation) || 'Unnamed organisation', sector: str(r.sector) || 'Unknown', jur: str(r.jurisdiction) || 'Unknown',
      people: pa, note: str(r.affected_note),
      types: (Array.isArray(r.data_types) ? r.data_types : []).map(str).filter(Boolean),
      vector: str(r.attack_vector) || 'Unknown', actor: str(r.threat_actor),
      status: (str(r.status) || 'unknown').toLowerCase(), summary: str(r.summary), sources: srcs,
      confidence: str(r.confidence), last: str(r.last_updated),
      claimedPeople: (typeof r.people_affected_claimed === 'number' && isFinite(r.people_affected_claimed) && r.people_affected_claimed >= 0) ? Math.round(r.people_affected_claimed) : null,
      op: str(r.operational_status).toLowerCase(), opNote: str(r.operational_note), opAsOfRaw: str(r.operational_as_of), opAsOf: parseDate(str(r.operational_as_of)),
      logo: safeLogo(r.logo)
    };
    if (!OP_LABEL.hasOwnProperty(o.op) || o.op === 'unverified') o.op = 'unknown';
    o.hay = [o.org, o.sector, o.jur, o.vector, o.actor, o.summary, o.status, o.id, o.opNote, o.types.join(' ')].join(' \n').toLowerCase();
    return o;
  }

  var ALL = [], view = [], shown = PAGE, sortKey = 'date', sortDir = 'desc', open = {};
  var F = { q: '', sector: '', jur: '', status: '', impacted: false };

  /* Operational state with the staleness rule: disrupted / partially restored only counts as current if it was checked within STALE_DAYS of "updated". */
  function opState(e) {
    var s = e.op;
    if (s === 'disrupted' || s === 'partially_restored') {
      if (!e.opAsOf || UPDATED_DAY == null || UPDATED_DAY - dayNum(e.opAsOf) > STALE_DAYS) return 'unverified';
    }
    return s;
  }

  /* ---------- loading ---------- */
  function fetchJson(url) {
    return fetch(url, { cache: 'no-store', credentials: 'omit' }).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r.json();
    });
  }
  function isLocal() { return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname); }
  function load() {
    var bust = '?v=' + Date.now();
    fetchJson('breaches.json' + bust).then(function (d) { start(d, false); }, function (err) {
      if (isLocal()) {   // local testing only: fall back to the clearly fake sample file
        fetchJson('sample.json' + bust).then(function (d) { start(d, true); }, function () { state(err); });
      } else state(err);
    });
  }
  function state(err) {
    var missing = err && err.status === 404;
    $('bz-state-h').textContent = missing ? 'Data coming soon' : 'We could not load the breach data';
    $('bz-state-p').textContent = missing ? 'The Australian data breaches list is still being compiled. Please check back soon.' : 'Something went wrong while loading the list. Please try again in a moment.';
    $('bz-state').hidden = false;
  }

  function start(d, isSample) {
    var entries = d && typeof d === 'object' && Array.isArray(d.entries) ? d.entries : null;
    if (!entries) { state({}); return; }
    ALL = entries.map(norm).filter(Boolean);
    var upd = new Date(str(d.updated));
    UPDATED_DAY = melbDay(isNaN(upd.getTime()) ? new Date() : upd);
    ALL.forEach(function (e) { e.opState = opState(e); e.impacted = e.opState === 'disrupted' || e.opState === 'partially_restored'; });
    var sd = $('bz-stale-days'); if (sd) sd.textContent = String(STALE_DAYS);
    $('bz-state').hidden = true;
    if (!ALL.length) { $('bz-state-h').textContent = 'No breaches listed yet'; $('bz-state-p').textContent = 'The list is empty at the moment. Please check back soon.'; $('bz-state').hidden = false; }
    var u = str(d.updated), t = $('bz-updated');
    if (u) {
      var dt = new Date(u);
      if (!isNaN(dt.getTime())) {
        var dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(u);
        t.textContent = new Intl.DateTimeFormat('en-AU', dateOnly ? { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' } :
          { timeZone: 'Australia/Melbourne', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(dt).replace(/\bam\b/, 'am').replace(/\bpm\b/, 'pm') + (dateOnly ? '' : ' (Melbourne time)');
        t.setAttribute('datetime', dt.toISOString());
      } else t.textContent = u;
    } else t.textContent = 'not stated';
    if (isSample || (d && d.sample === true)) {
      var b = $('bz-banner'); b.hidden = false;
      b.textContent = 'Sample data only. Every organisation on this page is made up for layout testing; none of it is a real breach.';
    }
    if (!ALL.length) return;
    $('bz-app').hidden = false;
    stats(); charts(); setupFilters(); apply();
  }

  /* ---------- headline stats ---------- */
  function stats() {
    var total = ALL.length, known = ALL.filter(function (e) { return e.people != null; });
    var sum = known.reduce(function (a, e) { return a + e.people; }, 0), unknown = total - known.length;
    var big = null; known.forEach(function (e) { if (!big || e.people > big.people) big = e; });
    var now = melbNow(), thisMonth = ALL.filter(function (e) { return e.dateP && e.dateP.ym === now.ym; }).length;
    $('st-total').textContent = fmtNum(total);
    $('st-total-n').textContent = ALL.filter(function (e) { return e.status === 'claimed'; }).length + ' claimed, ' + ALL.filter(function (e) { return e.status === 'confirmed'; }).length + ' confirmed';
    $('st-people').textContent = known.length ? fmtBig(sum) : 'Unknown';
    $('st-people-n').textContent = 'Officially stated figures only. ' + unknown + ' of ' + total + (total === 1 ? ' entry has' : ' entries have') + ' no stated count; claimed figures are never included.';
    $('st-big').textContent = big ? fmtBig(big.people) : 'Unknown';
    $('st-big-n').textContent = big ? big.org + (big.status === 'claimed' ? ' (claimed)' : '') : 'No counts available';
    $('st-month').textContent = fmtNum(thisMonth);
    var imp = ALL.filter(function (e) { return e.impacted; }).length, unver = ALL.filter(function (e) { return e.opState === 'unverified'; }).length;
    $('st-impact').textContent = fmtNum(imp);
    $('st-impact-n').textContent = (unver ? unver + ' more with an unverified status (not counted). ' : '') + 'Select to ' + 'filter the list.';
    $('st-month-n').textContent = 'disclosed in ' + MON_LONG[now.m - 1] + ' ' + now.y + ' (Melbourne time)';
  }

  /* ---------- charts (hand-rolled SVG) ---------- */
  function tally(key) {
    var m = {}; ALL.forEach(function (e) { m[e[key]] = (m[e[key]] || 0) + 1; });
    var a = Object.keys(m).map(function (k) { return { label: k, n: m[k] }; });
    a.sort(function (x, y) { return y.n - x.n || x.label.localeCompare(y.label, 'en-AU'); });
    var other = 0; a = a.filter(function (x) { if (x.label === 'Other') { other += x.n; return false; } return true; });
    if (a.length > 7) { other += a.slice(7).reduce(function (s, x) { return s + x.n; }, 0); a = a.slice(0, 7); }
    if (other) a.push({ label: 'Other', n: other });
    return a;
  }
  function hbars(host, items, cls, what) {
    clear(host);
    if (!items.length) { host.appendChild(el('p', { class: 'bz-empty', text: 'No data.' })); return; }
    var rowH = 25, W = 360, labW = 132, max = Math.max.apply(null, items.map(function (x) { return x.n; })), H = items.length * rowH + 4;
    var s = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': what + ': ' + items.map(function (x) { return x.label + ' ' + x.n; }).join(', ') });
    items.forEach(function (x, i) {
      var y = i * rowH + 2, w = Math.max(2, Math.round((W - labW - 36) * x.n / max)), lab = x.label.length > 21 ? x.label.slice(0, 20) + '\u2026' : x.label;
      var g = sv('g'); g.appendChild(sv('title', null, x.label + ': ' + x.n));
      g.appendChild(sv('text', { x: 0, y: y + 15, class: 'bz-txt' }, lab));
      g.appendChild(sv('rect', { x: labW, y: y + 3, width: w, height: 15, rx: 3, class: cls }));
      g.appendChild(sv('text', { x: labW + w + 5, y: y + 15, class: 'bz-val' }, String(x.n)));
      s.appendChild(g);
    });
    host.appendChild(s);
  }
  function monthChart(host) {
    clear(host);
    var now = melbNow(), latest = now.ym;
    ALL.forEach(function (e) { if (e.dateP && e.dateP.ym > latest) latest = e.dateP.ym; });
    var counts = {}, withDate = 0;
    ALL.forEach(function (e) { if (e.dateP) { counts[e.dateP.ym] = (counts[e.dateP.ym] || 0) + 1; withDate++; } });
    if (!withDate) { host.appendChild(el('p', { class: 'bz-empty', text: 'No dated entries.' })); return; }
    var months = []; for (var i = 11; i >= 0; i--) months.push(latest - i);
    var max = Math.max(1, Math.max.apply(null, months.map(function (m) { return counts[m] || 0; })));
    var W = 360, H = 170, base = 132, top = 22, bw = 22, step = W / 12;
    var s = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Breaches disclosed by month, last 12 months: ' + months.map(function (m) { return MON[m % 12] + ' ' + Math.floor(m / 12) + ' ' + (counts[m] || 0); }).join(', ') });
    s.appendChild(sv('line', { x1: 0, x2: W, y1: base, y2: base, class: 'bz-grid-line' }));
    months.forEach(function (m, i) {
      var n = counts[m] || 0, h = Math.round((base - top) * n / max), x = i * step + (step - bw) / 2, mo = m % 12, yr = Math.floor(m / 12);
      var g = sv('g'); g.appendChild(sv('title', null, MON_LONG[mo] + ' ' + yr + ': ' + n));
      if (n) { g.appendChild(sv('rect', { x: x, y: base - h, width: bw, height: h, rx: 3, class: 'bz-bar-a' })); g.appendChild(sv('text', { x: x + bw / 2, y: base - h - 4, 'text-anchor': 'middle', class: 'bz-val' }, String(n))); }
      g.appendChild(sv('text', { x: x + bw / 2, y: base + 14, 'text-anchor': 'middle', class: 'bz-txt' }, MON[mo]));
      if (i === 0 || mo === 0) g.appendChild(sv('text', { x: x + bw / 2, y: base + 27, 'text-anchor': 'middle', class: 'bz-txt' }, String(yr)));
      s.appendChild(g);
    });
    host.appendChild(s);
  }
  function charts() {
    monthChart($('ch-month')); hbars($('ch-sector'), tally('sector'), 'bz-bar-b', 'Breaches by sector'); hbars($('ch-vector'), tally('vector'), 'bz-bar-c', 'Breaches by attack vector');
  }

  /* ---------- filters and sorting ---------- */
  function fillSelect(sel, values, allLabel) {
    clear(sel); sel.appendChild(el('option', { value: '', text: allLabel }));
    values.forEach(function (v) { sel.appendChild(el('option', { value: v, text: v.charAt(0).toUpperCase() + v.slice(1) })); });
  }
  function uniq(key) { var m = {}; ALL.forEach(function (e) { m[e[key]] = 1; }); return Object.keys(m).sort(function (a, b) { return a.localeCompare(b, 'en-AU'); }); }
  function setupFilters() {
    fillSelect($('f-sector'), uniq('sector'), 'All sectors'); fillSelect($('f-jur'), uniq('jur'), 'All jurisdictions'); fillSelect($('f-status'), uniq('status'), 'All statuses');
    $('f-q').addEventListener('input', function () { F.q = this.value.trim().toLowerCase(); shown = PAGE; apply(); });
    [['f-sector', 'sector'], ['f-jur', 'jur'], ['f-status', 'status']].forEach(function (p) {
      $(p[0]).addEventListener('change', function () { F[p[1]] = this.value; shown = PAGE; apply(); });
    });
    $('st-impact-btn').addEventListener('click', function () { F.impacted = !F.impacted; shown = PAGE; apply(); if (F.impacted) $('bz-filters').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('f-reset').addEventListener('click', function () {
      F = { q: '', sector: '', jur: '', status: '', impacted: false }; $('f-q').value = ''; ['f-sector', 'f-jur', 'f-status'].forEach(function (id) { $(id).value = ''; }); shown = PAGE; apply();
    });
    $('bz-filters').addEventListener('submit', function (e) { e.preventDefault(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sort]'), function (b) {
      b.addEventListener('click', function () { var k = b.getAttribute('data-sort'); if (sortKey === k) sortDir = sortDir === 'asc' ? 'desc' : 'asc'; else { sortKey = k; sortDir = (k === 'date' || k === 'people') ? 'desc' : 'asc'; } apply(); });
    });
    $('f-sort').addEventListener('change', function () { sortKey = this.value; sortDir = (sortKey === 'date' || sortKey === 'people') ? 'desc' : 'asc'; apply(); });
    $('f-dir').addEventListener('click', function () { sortDir = sortDir === 'asc' ? 'desc' : 'asc'; apply(); });
    $('bz-more').addEventListener('click', function () { shown += PAGE; render(); });
  }
  function cmp(a, b) {
    var av, bv, dir = sortDir === 'asc' ? 1 : -1;
    if (sortKey === 'date') { av = a.dateP ? a.dateP.key : null; bv = b.dateP ? b.dateP.key : null; }
    else if (sortKey === 'people') { av = a.people; bv = b.people; }
    else { av = (sortKey === 'org' ? a.org : a[sortKey]).toLowerCase(); bv = (sortKey === 'org' ? b.org : b[sortKey]).toLowerCase(); }
    if (av == null && bv == null) return a.i - b.i;
    if (av == null) return 1; if (bv == null) return -1;   // unknowns always last
    var c = typeof av === 'string' ? av.localeCompare(bv, 'en-AU') : av - bv;
    return c ? c * dir : a.i - b.i;
  }
  function apply() {
    view = ALL.filter(function (e) {
      return (!F.sector || e.sector === F.sector) && (!F.jur || e.jur === F.jur) && (!F.status || e.status === F.status) && (!F.impacted || e.impacted) && (!F.q || e.hay.indexOf(F.q) !== -1);
    }).sort(cmp);
    $('st-impact-btn').setAttribute('aria-pressed', F.impacted ? 'true' : 'false'); $('bz-impact-note').hidden = !F.impacted;
    var ths = document.querySelectorAll('th[data-col]');
    Array.prototype.forEach.call(ths, function (th) { th.setAttribute('aria-sort', th.getAttribute('data-col') === sortKey ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'); });
    $('f-sort').value = sortKey; $('f-dir').textContent = sortDir === 'asc' ? 'Ascending' : 'Descending'; $('f-dir').setAttribute('aria-label', 'Sort direction: ' + (sortDir === 'asc' ? 'ascending' : 'descending') + '. Press to switch.');
    render();
  }

  /* ---------- table ---------- */
  function badge(status) {
    var known = status === 'confirmed' || status === 'claimed' || status === 'investigating';
    return el('span', { class: 'bz-badge ' + (known ? status : ''), text: status.charAt(0).toUpperCase() + status.slice(1) });
  }
  function opBadge(e) {
    var s = e.opState, when = e.opAsOf || e.opAsOfRaw ? fmtDate(e.opAsOf, e.opAsOfRaw) : 'unknown';
    return el('span', { class: 'bz-op op-' + s, title: s === 'unverified' ? 'The last check is more than ' + STALE_DAYS + ' days older than the data, so the current operational status is not verified.' : null },
      [el('strong', { text: OP_LABEL[s] }), el('small', { text: 'last checked ' + when })]);
  }
  function logo(e, big) {
    var box = el('span', { class: 'bz-logo' + (big ? ' big' : ''), 'aria-hidden': 'true' }, [el('span', { class: 'ini', text: initials(e.org) })]);
    if (e.logo) {
      var img = el('img', { src: e.logo, alt: '', width: big ? 56 : 24, height: big ? 56 : 24, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
      img.addEventListener('load', function () { box.className += ' has-img'; });
      img.addEventListener('error', function () { if (img.parentNode) img.parentNode.removeChild(img); });
      box.appendChild(img);
    }
    return box;
  }
  function unk(t) { return el('span', { class: 'bz-unknown', text: t || 'Unknown' }); }
  function td(label, kids, cls) { return el('td', { 'data-label': label, class: cls }, kids); }
  function detail(e, id) {
    var dl = el('dl', { class: 'bz-dl' });
    function add(k, v) { dl.appendChild(el('dt', { text: k })); dl.appendChild(el('dd', null, [v])); }
    add('Incident date', e.incident ? document.createTextNode(fmtDate(parseDate(e.incident), e.incident)) : unk('Not stated'));
    add('Threat actor', e.actor ? document.createTextNode(e.actor) : unk('Not stated'));
    add('Confidence', e.confidence ? document.createTextNode(e.confidence) : unk('Not stated'));
    add('People affected', e.people != null ? document.createTextNode(fmtNum(e.people)) : unk('No official figure'));
    if (e.claimedPeople != null) add('Claimed figure', el('span', null, [el('span', { class: 'bz-badge claimed', text: 'Claimed' }), ' ' + fmtNum(e.claimedPeople) + ' people, as asserted by the seller or attacker. Not verified and not counted in the headline figures.']));
    var opKids = [opBadge(e)];
    if (e.opNote) opKids.push(el('span', { class: 'bz-opnote', text: e.opNote }));
    if (e.opState === 'unverified' && e.op !== 'unknown') opKids.push(el('span', { class: 'bz-opnote', text: 'Last reported status: ' + OP_LABEL[e.op].toLowerCase() + '.' }));
    add('Operational status', el('div', { class: 'bz-opcell' }, opKids));
    if (e.note) add('About the figure', document.createTextNode(e.note));
    if (e.types.length) { var ul = el('ul', { class: 'bz-chips' }); e.types.forEach(function (t) { ul.appendChild(el('li', { text: t })); }); add('Data types', ul); } else add('Data types', unk('Not stated'));
    var src;
    if (e.sources.length) {
      src = el('ul');
      e.sources.forEach(function (s) {
        var li = el('li');
        if (s.url) { li.appendChild(el('a', { href: s.url.href, target: '_blank', rel: 'noopener noreferrer', text: s.title || s.url.hostname })); li.appendChild(document.createTextNode(' (' + s.url.hostname + (s.date ? ', ' + fmtDate(parseDate(s.date), s.date) : '') + ')')); }
        else li.appendChild(document.createTextNode((s.title || 'Source') + ' (link not shown: not an http or https address)'));
        src.appendChild(li);
      });
    } else src = unk('No sources listed');
    add('Sources', src);
    if (e.last) add('Record updated', document.createTextNode(fmtDate(parseDate(e.last), e.last)));
    var kids = [];
    kids.push(el('div', { class: 'bz-dhead' }, [logo(e, true), el('strong', { text: e.org })]));
    kids.push(e.summary ? el('p', { class: 'sum', text: e.summary }) : el('p', { class: 'sum' }, [unk('No summary yet.')]));
    kids.push(dl);
    return el('tr', { class: 'bz-detail', id: id, hidden: true }, [el('td', { colspan: 6 }, kids)]);
  }
  function render() {
    var body = $('bz-body'); clear(body);
    var list = view.slice(0, shown);
    $('bz-count').textContent = 'Showing ' + list.length + ' of ' + view.length + ' matching breaches (' + ALL.length + ' in total)';
    $('bz-none').hidden = view.length > 0;
    $('bz-more').hidden = view.length <= shown;
    list.forEach(function (e) {
      var did = 'bz-d-' + e.i, isOpen = !!open[e.i];
      var btn = el('button', { type: 'button', class: 'bz-org', 'aria-expanded': isOpen ? 'true' : 'false', 'aria-controls': did }, [el('span', { class: 'chev', 'aria-hidden': 'true' }), el('span', { text: e.org })]);
      var tr = el('tr', { class: 'bz-row' + (e.status === 'claimed' ? ' is-claimed' : '') }, [
        el('td', { 'data-label': 'Organisation' }, [el('div', { class: 'bz-orgline' }, [logo(e, false), btn])].concat(F.impacted ? [el('p', { class: 'bz-opnote' }, [(e.opNote || 'No note.') + ' (as of ' + (e.opAsOf || e.opAsOfRaw ? fmtDate(e.opAsOf, e.opAsOfRaw) : 'unknown') + ')'])] : [])),
        td('Date Reported', [e.dateP || e.dateRaw ? document.createTextNode(fmtDate(e.dateP, e.dateRaw)) : unk('Unknown')]),
        td('Sector', [e.sector === 'Unknown' ? unk() : document.createTextNode(e.sector)]),
        td('People affected', [e.people != null ? document.createTextNode(fmtNum(e.people)) : unk('Unknown')].concat(e.claimedPeople != null ? [el('small', { class: 'bz-claimnote', text: 'claimed: ' + fmtNum(e.claimedPeople) })] : []), 'num'),
        td('Attack vector', [e.vector === 'Unknown' ? unk() : document.createTextNode(e.vector)]),
        td('Status', [el('div', { class: 'bz-statcell' }, [badge(e.status), opBadge(e)])])
      ]);
      var dr = detail(e, did); dr.hidden = !isOpen;
      btn.addEventListener('click', function () { var o = !open[e.i]; open[e.i] = o; btn.setAttribute('aria-expanded', o ? 'true' : 'false'); dr.hidden = !o; });
      body.appendChild(tr); body.appendChild(dr);
    });
  }
  load();
})();
