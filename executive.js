/* Executive dashboard for the admin "Executive" tab.
   Uses these globals from admin.html: adminToken, callServer, handleSessionExpired. All dynamic text goes through textContent. */
(function () {
  'use strict';
  var PAL = { vio: '#4F17A8', lav: '#9B7FD1', aqua: '#05BFE0', org: '#FF610F', grn: '#16A34A', gry: '#94A3B8', soft: '#C4B5FD' };
  var S = { f: { from: '', to: '', mode: 'all', audience: 'all', event: 'all' }, data: null, charts: {}, built: false, selStart: null, timer: null, debounce: null, board: false };
  var $ = function (id) { return document.getElementById(id); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var iso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
  var pct = function (v) { return (v === null || v === undefined) ? '—' : Math.round(v * 100) + '%'; };
  var num = function (v) { return Number(v || 0).toLocaleString('en-IN'); };

  var PRESETS = [['all', 'All time'], ['ytd', 'This year'], ['90d', 'Last 90 days'], ['30d', 'Last 30 days']];
  var MODES = [['all', 'All'], ['Physical', 'Physical'], ['Virtual', 'Virtual']];
  var AUDS = [['all', 'All'], ['Members Only', 'Members only'], ['Members + Non-Members', 'Open']];

  function build() {
    var root = $('exec-root');
    root.innerHTML =
      '<div class="exec-wrap" id="exec-wrap">' +
      '<section class="exec-hero">' +
        '<div class="exec-hero-top"><div><div class="exec-eyebrow">PMI CHENNAI CHAPTER</div><h2>Executive Dashboard</h2><p id="exec-sub">Event &amp; engagement overview</p></div>' +
        '<div class="exec-actions"><button class="exec-btn" id="exec-refresh">↻ Refresh</button><button class="exec-btn" id="exec-sheet">▦ Update Sheet</button><button class="exec-btn" id="exec-board">⛶ Board view</button></div></div>' +
        '<div class="exec-filterbar">' +
          '<div class="exec-fgroup"><span class="exec-flabel">PERIOD</span><div class="exec-chips" id="exec-presets"></div></div>' +
          '<div class="exec-fgroup"><span class="exec-flabel">FROM</span><input type="date" id="exec-from"></div>' +
          '<div class="exec-fgroup"><span class="exec-flabel">TO</span><input type="date" id="exec-to"></div>' +
          '<div class="exec-fgroup"><span class="exec-flabel">MODE</span><div class="exec-chips" id="exec-mode"></div></div>' +
          '<div class="exec-fgroup"><span class="exec-flabel">AUDIENCE</span><div class="exec-chips" id="exec-aud"></div></div>' +
          '<div class="exec-fgroup grow"><span class="exec-flabel">EVENT</span><select id="exec-event"><option value="all">All events</option></select></div>' +
        '</div>' +
        '<div class="exec-timeline"><div class="exec-tl-head"><span>TIMELINE</span><span class="note" id="exec-tl-note">Click a month to start, then another month to end</span><button class="exec-link" id="exec-tl-reset">Reset timeline</button></div><div class="exec-tl" id="exec-tl"></div></div>' +
        '<div class="exec-active" id="exec-active"></div>' +
      '</section>' +
      '<div class="exec-msg" id="exec-msg" style="display:none"></div>' +
      '<div class="exec-kpis" id="exec-kpis"></div>' +
      '<div class="exec-grid exec-g-main">' +
        '<div class="exec-card" style="--i:1"><h3>Registrations vs attendance</h3><div class="exec-canvas"><canvas id="exec-c-events"></canvas></div></div>' +
        '<div class="exec-card" style="--i:2"><h3>Event mix</h3><div class="exec-two"><div><div class="exec-canvas"><canvas id="exec-c-mode"></canvas></div><div class="cap">Mode</div></div><div><div class="exec-canvas"><canvas id="exec-c-aud"></canvas></div><div class="cap">Audience</div></div></div></div>' +
      '</div>' +
      '<div class="exec-grid exec-g-sec">' +
        '<div class="exec-card" style="--i:3"><h3>Registrations by event month</h3><div class="exec-canvas"><canvas id="exec-c-month"></canvas></div></div>' +
        '<div class="exec-card" style="--i:4"><h3>Who registers</h3><div class="exec-canvas"><canvas id="exec-c-profile"></canvas></div></div>' +
      '</div>' +
      '<div class="exec-grid exec-g-lists">' +
        '<div class="exec-card" style="--i:5"><h3>Top events by registrations</h3><div id="exec-top"></div></div>' +
        '<div class="exec-card" style="--i:6"><h3>Upcoming pipeline</h3><div id="exec-upcoming"></div></div>' +
        '<div class="exec-card" style="--i:7"><h3>Key insights</h3><div id="exec-insights"></div></div>' +
      '</div>' +
      '<p class="exec-foot" id="exec-foot"></p></div>';

    chips('exec-presets', PRESETS, function (v) { applyPreset(v); });
    chips('exec-mode', MODES, function (v) { S.f.mode = v; reload(); });
    chips('exec-aud', AUDS, function (v) { S.f.audience = v; reload(); });
    $('exec-from').onchange = function () { S.f.from = this.value; S.selStart = null; reload(); };
    $('exec-to').onchange = function () { S.f.to = this.value; S.selStart = null; reload(); };
    $('exec-event').onchange = function () { S.f.event = this.value; reload(); };
    $('exec-tl-reset').onclick = function () { S.f.from = ''; S.f.to = ''; S.selStart = null; reload(); };
    $('exec-refresh').onclick = function () { fetchData(true); };
    $('exec-board').onclick = function () { toggleBoard(!S.board); };
    $('exec-sheet').onclick = updateSheet;
    S.built = true;
  }

  function chips(id, opts, onPick) {
    var box = $(id); box.innerHTML = '';
    opts.forEach(function (o) {
      var b = el('button', 'exec-chip', o[1]); b.setAttribute('data-v', o[0]);
      b.onclick = function () { onPick(o[0]); };
      box.appendChild(b);
    });
  }
  function markChips(id, value) {
    Array.prototype.forEach.call($(id).children, function (b) { b.classList.toggle('on', b.getAttribute('data-v') === value); });
  }

  function applyPreset(p) {
    var now = new Date(), t = iso(now);
    var back = function (n) { return iso(new Date(now.getTime() - n * 86400000)); };
    if (p === 'ytd') { S.f.from = now.getFullYear() + '-01-01'; S.f.to = t; }
    else if (p === '90d') { S.f.from = back(90); S.f.to = t; }
    else if (p === '30d') { S.f.from = back(30); S.f.to = t; }
    else { S.f.from = ''; S.f.to = ''; }
    S.selStart = null; reload();
  }
  function currentPreset() {
    var f = S.f; if (!f.from && !f.to) return 'all';
    var now = new Date(), t = iso(now);
    var back = function (n) { return iso(new Date(now.getTime() - n * 86400000)); };
    if (f.to === t && f.from === now.getFullYear() + '-01-01') return 'ytd';
    if (f.to === t && f.from === back(90)) return '90d';
    if (f.to === t && f.from === back(30)) return '30d';
    return '';
  }

  function reload() { syncControls(); clearTimeout(S.debounce); S.debounce = setTimeout(function () { fetchData(false); }, 220); }
  function syncControls() {
    markChips('exec-presets', currentPreset()); markChips('exec-mode', S.f.mode); markChips('exec-aud', S.f.audience);
    $('exec-from').value = S.f.from; $('exec-to').value = S.f.to;
    var tags = $('exec-active'); tags.innerHTML = '';
    var add = function (text, clear) {
      var t = el('span', 'exec-tag', text), x = el('button', '', '✕'); x.title = 'Clear'; x.onclick = clear; t.appendChild(x); tags.appendChild(t);
    };
    if (S.f.from || S.f.to) add('Timeline: ' + (S.f.from || 'start') + ' → ' + (S.f.to || 'today'), function () { S.f.from = ''; S.f.to = ''; reload(); });
    if (S.f.mode !== 'all') add('Mode: ' + S.f.mode, function () { S.f.mode = 'all'; reload(); });
    if (S.f.audience !== 'all') add('Audience: ' + S.f.audience, function () { S.f.audience = 'all'; reload(); });
    if (S.f.event !== 'all') add('Event filter on', function () { S.f.event = 'all'; reload(); });
  }

  window.loadExecutive = function (force) {
    if (!S.built) { build(); syncControls(); }
    fetchData(!!force);
  };

  function note(msg, linkUrl, linkText) {
    var m = $('exec-msg'); m.innerHTML = '';
    if (!msg) { m.style.display = 'none'; return; }
    m.appendChild(document.createTextNode(msg + ' '));
    if (linkUrl && linkUrl.indexOf('https://docs.google.com/') === 0) { var a = el('a', '', linkText || 'Open'); a.href = linkUrl; a.target = '_blank'; a.rel = 'noopener'; m.appendChild(a); }
    m.style.display = 'block';
  }

  function fetchData(force) {
    var wrap = $('exec-wrap'); wrap.classList.add('exec-loading');
    callServer('getExecutiveDashboardData', [adminToken, S.f, !!force]).then(function (r) {
      wrap.classList.remove('exec-loading');
      if (r && r.sessionExpired) { handleSessionExpired(); return; }
      if (!r || !r.success) { note((r && r.message) || 'Could not load the dashboard. Please try again.'); return; }
      S.data = r; note('');
      if (S.f.event !== 'all' && !r.events.some(function (e) { return e.full === S.f.event; })) S.f.event = 'all';
      render(r);
    }).catch(function () { wrap.classList.remove('exec-loading'); note('Could not reach the server. Check your connection and press Refresh.'); });
  }

  function render(d) {
    $('exec-sub').textContent = 'Event & engagement overview · updated ' + d.generatedAt;
    renderTimeline(d); renderEventSelect(d); renderKpis(d); renderCharts(d); renderLists(d); syncControls();
    $('exec-foot').textContent = 'Figures cover completed events; attendance rate uses Physical events only. No personal details are shown on this page.';
    if (!d.kpis.events) note('No completed events match these filters. Widen the timeline or clear a filter.');
  }

  function renderTimeline(d) {
    var box = $('exec-tl'); box.innerHTML = '';
    var max = 1; d.timeline.forEach(function (m) { max = Math.max(max, m.registered); });
    var fk = S.f.from ? S.f.from.slice(0, 7) : '', tk = S.f.to ? S.f.to.slice(0, 7) : '';
    if (!d.timeline.length) { box.appendChild(el('div', 'exec-empty', 'No completed events yet.')); return; }
    d.timeline.forEach(function (m) {
      var b = el('button', 'exec-tl-bar'); b.title = m.label + ': ' + m.registered + ' registrations, ' + m.events + ' event(s)';
      var bar = el('span', 'bar'); bar.style.height = Math.max(8, Math.round(m.registered / max * 60)) + 'px';
      b.appendChild(bar); b.appendChild(el('span', 'lbl', m.label));
      var inRange = (!fk && !tk) ? false : ((!fk || m.key >= fk) && (!tk || m.key <= tk));
      if (inRange) b.classList.add('in');
      b.onclick = function () { pickMonth(m.key); };
      box.appendChild(b);
    });
    $('exec-tl-note').textContent = S.selStart ? 'Now click the end month' : 'Click a month to start, then another month to end';
  }
  function monthEdge(key, end) {
    var y = Number(key.slice(0, 4)), m = Number(key.slice(5, 7));
    return end ? iso(new Date(y, m, 0)) : key + '-01';
  }
  function pickMonth(key) {
    if (!S.selStart) { S.selStart = key; S.f.from = monthEdge(key, false); S.f.to = monthEdge(key, true); }
    else { var a = S.selStart < key ? S.selStart : key, b = S.selStart < key ? key : S.selStart; S.f.from = monthEdge(a, false); S.f.to = monthEdge(b, true); S.selStart = null; }
    reload();
  }

  function renderEventSelect(d) {
    var sel = $('exec-event'); sel.innerHTML = '';
    var all = el('option', '', 'All events'); all.value = 'all'; sel.appendChild(all);
    d.events.forEach(function (e) { var o = el('option', '', e.short + (e.date ? ' · ' + e.date : '')); o.value = e.full; sel.appendChild(o); });
    sel.value = S.f.event;
  }

  function delta(v) {
    if (v === null || v === undefined) return null;
    var p = Math.round(v * 100), d = el('span', 'exec-delta ' + (p > 0 ? 'up' : (p < 0 ? 'down' : 'flat')), (p > 0 ? '▲ ' : (p < 0 ? '▼ ' : '● ')) + Math.abs(p) + '%');
    d.title = 'Change versus the previous period of equal length'; return d;
  }
  function renderKpis(d) {
    var k = d.kpis, dl = d.deltas || {};
    var defs = [
      ['Events held', k.events, k.physical + ' physical · ' + k.virtual + ' virtual', dl.events, 'n'],
      ['Registrations', k.registrations, 'after cancellations', dl.registrations, 'n'],
      ['Attended', k.attended, k.late + ' late arrivals', dl.attended, 'n'],
      ['Attendance rate', k.attendanceRate, 'physical events only', null, 'p'],
      ['Unique attendees', k.uniqueAttendees, k.repeatAttendees + ' came to 2+ events', null, 'n'],
      ['Active members', k.activeMemberShare, 'of registrations', null, 'p'],
      ['Cancellations', k.cancellationRate, 'of all sign-ups', null, 'p'],
      ['Upcoming', k.upcomingEvents, num(k.pipeline) + ' registered so far', null, 'n']
    ];
    var box = $('exec-kpis'); box.innerHTML = '';
    defs.forEach(function (x, i) {
      var c = el('div', 'exec-kpi'); c.style.setProperty('--i', i);
      c.appendChild(el('div', 'l', x[0]));
      var v = el('div', 'v', '0'); c.appendChild(v); c.appendChild(el('div', 's', x[2]));
      var dd = delta(x[3]); if (dd) c.appendChild(dd);
      box.appendChild(c); countUp(v, x[1], x[4]);
    });
  }
  function countUp(node, target, kind) {
    if (target === null || target === undefined) { node.textContent = '—'; return; }
    var end = kind === 'p' ? Math.round(target * 100) : Number(target), fmt = function (n) { return kind === 'p' ? n + '%' : num(n); };
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { node.textContent = fmt(end); return; }
    var t0 = null, dur = 900;
    function step(ts) { if (!t0) t0 = ts; var p = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - p, 3); node.textContent = fmt(Math.round(end * e)); if (p < 1) requestAnimationFrame(step); }
    requestAnimationFrame(step);
  }

  function chart(id, cfg) {
    if (S.charts[id]) { S.charts[id].destroy(); delete S.charts[id]; }
    var cv = $(id); if (!cv || !window.Chart) return;
    S.charts[id] = new Chart(cv.getContext('2d'), cfg);
  }
  function emptyCanvas(id, text) {
    if (S.charts[id]) { S.charts[id].destroy(); delete S.charts[id]; }
    var cv = $(id); if (!cv) return; var ctx = cv.getContext('2d'); ctx.clearRect(0, 0, cv.width, cv.height);
  }
  function renderCharts(d) {
    if (!window.Chart) { note('The chart library did not load. Reload the page.'); return; }
    var dark = document.body.getAttribute('data-theme') === 'dark';
    Chart.defaults.color = dark ? '#cbd5e1' : '#475569'; Chart.defaults.borderColor = dark ? '#334155' : '#ece6f7'; Chart.defaults.font.family = 'Arial, Helvetica, sans-serif';
    var common = { responsive: true, maintainAspectRatio: false, animation: { duration: 900 } };
    var ev = d.byEvent;
    chart('exec-c-events', ev.length ? { type: 'bar', data: { labels: ev.map(function (e) { return e.name.length > 18 ? e.name.slice(0, 17) + '…' : e.name; }), datasets: [
      { type: 'bar', label: 'Registered', data: ev.map(function (e) { return e.registered; }), backgroundColor: PAL.lav, borderRadius: 8, order: 2 },
      { type: 'bar', label: 'Attended', data: ev.map(function (e) { return e.attended === null ? 0 : e.attended; }), backgroundColor: PAL.vio, borderRadius: 8, order: 2 },
      { type: 'line', label: 'Attendance rate', data: ev.map(function (e) { return e.rate === null ? null : Math.round(e.rate * 100); }), yAxisID: 'y1', borderColor: PAL.org, backgroundColor: PAL.org, tension: .35, pointRadius: 5, pointHoverRadius: 7, borderWidth: 3, spanGaps: true, order: 1 }] },
      options: Object.assign({}, common, { interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, y1: { position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false }, ticks: { callback: function (v) { return v + '%'; } } } }, plugins: { legend: { position: 'bottom' } } }) } : emptyCanvas('exec-c-events'));
    var donut = function (id, labels, values, colors) {
      var total = values.reduce(function (a, b) { return a + b; }, 0);
      if (!total) { emptyCanvas(id); return; }
      chart(id, { type: 'doughnut', data: { labels: labels, datasets: [{ data: values, backgroundColor: colors, borderWidth: 3, borderColor: dark ? '#1e293b' : '#ffffff', hoverOffset: 8 }] },
        options: Object.assign({}, common, { cutout: '66%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } } }) });
    };
    donut('exec-c-mode', ['Physical', 'Virtual'], [d.mix.mode.Physical, d.mix.mode.Virtual], [PAL.vio, PAL.aqua]);
    donut('exec-c-aud', ['Members only', 'Open'], [d.mix.audience['Members Only'], d.mix.audience['Members + Non-Members']], [PAL.org, PAL.lav]);
    var mo = d.monthly;
    chart('exec-c-month', mo.length ? { type: 'line', data: { labels: mo.map(function (m) { return m.label; }), datasets: [
      { label: 'Registrations', data: mo.map(function (m) { return m.registered; }), borderColor: PAL.vio, backgroundColor: 'rgba(79,23,168,.18)', fill: true, tension: .4, pointRadius: 4, borderWidth: 3 },
      { label: 'Attended', data: mo.map(function (m) { return m.attended; }), borderColor: PAL.aqua, backgroundColor: 'rgba(5,191,224,.12)', fill: true, tension: .4, pointRadius: 4, borderWidth: 3 }] },
      options: Object.assign({}, common, { interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { position: 'bottom' } } }) } : emptyCanvas('exec-c-month'));
    if (d.profile) donut('exec-c-profile', ['Active member', 'Inactive member', 'Not in members list', 'No PMI ID'], [d.profile.active, d.profile.inactive, d.profile.notFound, d.profile.noId], [PAL.grn, PAL.org, PAL.gry, PAL.soft]);
    else emptyCanvas('exec-c-profile');
  }

  function renderLists(d) {
    var top = $('exec-top'); top.innerHTML = '';
    var max = 1; d.top.forEach(function (e) { max = Math.max(max, e.registered); });
    if (!d.top.length) top.appendChild(el('div', 'exec-empty', 'No events in this view.'));
    d.top.forEach(function (e, i) {
      var r = el('div', 'exec-rank'); r.appendChild(el('div', 'n', String(i + 1))); var t = el('div', 't', e.name); t.title = e.name; r.appendChild(t); r.appendChild(el('div', 'c', num(e.registered)));
      var tr = el('div', 'track'), bar = el('i'); bar.style.width = Math.round(e.registered / max * 100) + '%'; tr.appendChild(bar); r.appendChild(tr); top.appendChild(r);
    });
    var up = $('exec-upcoming'); up.innerHTML = '';
    if (!d.upcoming.length) up.appendChild(el('div', 'exec-empty', 'No upcoming events.'));
    d.upcoming.forEach(function (e) {
      var row = el('div', 'exec-up'), parts = (e.date || '').split(' '), chip = el('div', 'exec-date');
      chip.appendChild(el('b', '', parts[0] || '–')); chip.appendChild(el('span', '', parts[1] || ''));
      var mid = el('div'); var t = el('div', 't', e.name); t.title = e.name; mid.appendChild(t); mid.appendChild(el('div', 'm', e.mode + ' · ' + (e.audience === 'Members Only' ? 'Members only' : 'Open')));
      row.appendChild(chip); row.appendChild(mid); row.appendChild(el('div', 'exec-pill', num(e.registered) + ' reg')); up.appendChild(row);
    });
    var ins = $('exec-insights'); ins.innerHTML = '';
    if (!d.insights.length) ins.appendChild(el('div', 'exec-empty', 'Insights appear once events have data.'));
    d.insights.forEach(function (x) { var r = el('div', 'exec-ins'); r.appendChild(el('div', 'i', x.icon)); r.appendChild(el('div', '', x.text)); ins.appendChild(r); });
  }

  function updateSheet() {
    var b = $('exec-sheet'); b.disabled = true; b.textContent = 'Updating…';
    callServer('refreshExecutiveSheet', [adminToken]).then(function (r) {
      b.disabled = false; b.textContent = '▦ Update Sheet';
      if (r && r.sessionExpired) { handleSessionExpired(); return; }
      note((r && r.message) || 'Done.', r && r.sheetUrl, 'Open the sheet');
    }).catch(function () { b.disabled = false; b.textContent = '▦ Update Sheet'; note('Could not update the sheet. Try again.'); });
  }

  function toggleBoard(on) {
    S.board = on; document.body.classList.toggle('exec-board', on); $('exec-board').textContent = on ? '✕ Exit board view' : '⛶ Board view';
    clearInterval(S.timer);
    if (on) {
      S.timer = setInterval(function () { fetchData(true); }, 300000);
      var de = document.documentElement; if (de.requestFullscreen) de.requestFullscreen().catch(function () {});
    } else if (document.fullscreenElement && document.exitFullscreen) { document.exitFullscreen().catch(function () {}); }
  }
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && S.board) toggleBoard(false); });
  window.leaveExecutive = function () { if (S.board) toggleBoard(false); };
})();
