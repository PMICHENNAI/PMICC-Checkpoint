/* Admin > Reports > "Upcoming & current events": view / download / email participant lists.
   Uses globals from admin.html: adminToken, callServer, handleSessionExpired. All dynamic text goes through textContent. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
  var events = [];

  var st = document.createElement('style');
  st.textContent = '.pl-sum{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 8px}.pl-chip{background:#f1ecfa;color:#4F17A8;border-radius:999px;padding:5px 12px;font-size:12px;font-weight:700}' +
    '.pl-chip.warn{background:#fff1e6;color:#c2410c}.pl-chip.red{background:#fee2e2;color:#b91c1c}' +
    '.pl-table{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px}.pl-table th{background:#4F17A8;color:#fff;text-align:left;padding:7px 8px;white-space:nowrap}' +
    '.pl-table td{padding:7px 8px;border-bottom:1px solid #e8e1f5;vertical-align:top}.pl-table tr:nth-child(even) td{background:#faf8fd}' +
    '.pl-tag{display:inline-block;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:700;white-space:nowrap}.pl-tag.ok{background:#dcfce7;color:#15803d}.pl-tag.mem{background:#e0ecff;color:#1e3a8a}.pl-tag.auto{background:#fee2e2;color:#b91c1c}' +
    '.pl-h{font-size:16px;margin:22px 0 4px;color:#002855}.pl-note{font-size:13px;color:#64748b;margin:0 0 10px}';
  document.head.appendChild(st);

  function status(msg, kind) { var s = $('upcoming-status-msg'); if (!s) return; s.className = 'vol-status-msg' + (kind ? ' ' + kind : ''); s.textContent = msg || ''; }
  function selected() { return { event: $('upcoming-event-select').value, type: $('upcoming-list-type').value }; }

  window.loadUpcomingReportEvents = function () {
    var sel = $('upcoming-event-select'); if (!sel) return;
    callServer('getUpcomingReportEvents', [adminToken]).then(function (r) {
      if (r.sessionExpired) { handleSessionExpired(); return; }
      events = r.events || []; sel.innerHTML = '';
      var first = el('option', '', events.length ? 'Select an event...' : 'No upcoming or current events'); first.value = ''; sel.appendChild(first);
      events.forEach(function (e) {
        var o = el('option', '', e.eventName + ' (' + e.dateLabel + ') · ' + e.registered + ' registered · ' + (e.cancelledByMember + e.autoCancelled) + ' cancelled');
        o.value = e.eventName; sel.appendChild(o);
      });
    }).catch(function () { sel.innerHTML = '<option value="">Failed to load events</option>'; });
  };

  function fetchList(purpose, done) {
    var s = selected();
    if (!s.event) { status('Please select an event.', 'error'); return; }
    status(purpose === 'view' ? 'Loading...' : 'Preparing...');
    callServer('getParticipantList', [adminToken, s.event, s.type, purpose]).then(function (r) {
      if (r.sessionExpired) { handleSessionExpired(); return; }
      if (!r.success) { status(r.message || 'Could not load the list.', 'error'); return; }
      status(''); done(r);
    }).catch(function () { status('Something went wrong. Please try again.', 'error'); });
  }

  function tag(text, cls) { return el('span', 'pl-tag ' + cls, text); }
  function render(r) {
    var sum = $('upcoming-summary'); sum.innerHTML = '';
    var head = el('div', '', r.event.name + ' · ' + r.event.date + ' · ' + r.event.mode + ' · ' + r.event.audience); head.style.fontWeight = '700'; sum.appendChild(head);
    var chips = el('div', 'pl-sum');
    chips.appendChild(el('span', 'pl-chip', 'Registered: ' + r.summary.registered));
    chips.appendChild(el('span', 'pl-chip warn', 'Cancelled by member: ' + r.summary.cancelledByMember));
    chips.appendChild(el('span', 'pl-chip red', 'Auto-cancelled, PMI ID not found: ' + r.summary.autoCancelledNotFound));
    chips.appendChild(el('span', 'pl-chip red', 'Auto-cancelled, membership not active: ' + r.summary.autoCancelledInactive));
    sum.appendChild(chips);
    var wrap = $('upcoming-table-wrap'); wrap.innerHTML = '';
    if (!r.rows.length) { wrap.appendChild(el('p', 'pl-note', 'No participants in this list.')); return; }
    var showCancel = r.listType !== 'registered';
    var cols = ['#', 'Name', 'Email', 'Mobile', 'PMI ID', 'Registered on'].concat(showCancel ? ['Status', 'Cancelled on', 'Reason'] : []);
    var t = el('table', 'pl-table'), thr = el('tr'); cols.forEach(function (c) { thr.appendChild(el('th', '', c)); }); t.appendChild(thr);
    r.rows.forEach(function (x, i) {
      var tr = el('tr'); [String(i + 1), x.name, x.email, x.phone, x.pmi, x.registeredAt].forEach(function (v) { tr.appendChild(el('td', '', v)); });
      if (showCancel) {
        var s = el('td'); s.appendChild(tag(x.status, x.status === 'Registered' ? 'ok' : 'mem')); tr.appendChild(s);
        tr.appendChild(el('td', '', x.cancelledAt));
        var rs = el('td'); if (x.reason) rs.appendChild(tag(x.reason, x.reason.indexOf('Auto') === 0 ? 'auto' : 'mem')); tr.appendChild(rs);
      }
      t.appendChild(tr);
    });
    wrap.appendChild(t);
  }
  window.viewParticipantList = function () { fetchList('view', render); };

  function csvCell(v) {
    var s = String(v === null || v === undefined ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;   // block spreadsheet formula injection
    return '"' + s.replace(/"/g, '""') + '"';
  }
  window.downloadParticipantList = function () {
    fetchList('download', function (r) {
      var head = ['Status', 'First Name', 'Last Name', 'Email', 'Mobile', 'PMI ID', 'Registered On', 'Cancelled On', 'Cancellation Reason'];
      var lines = [head.map(csvCell).join(',')].concat(r.rows.map(function (x) { return [x.status, x.first, x.last, x.email, x.phone, x.pmi, x.registeredAt, x.cancelledAt, x.reason].map(csvCell).join(','); }));
      var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a'), safe = r.event.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60);
      a.href = URL.createObjectURL(blob); a.download = 'Participants_' + safe + '_' + r.listType + '_' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      render(r); status('Downloaded ' + r.rows.length + ' rows.', 'success');
    });
  };
  window.emailParticipantListNow = function () {
    var s = selected(); if (!s.event) { status('Please select an event.', 'error'); return; }
    var to = $('upcoming-recipient-input').value.trim(); status('Sending...');
    callServer('emailParticipantList', [adminToken, s.event, s.type, to]).then(function (r) {
      if (r.sessionExpired) { handleSessionExpired(); return; }
      status(r.message, r.success ? 'success' : 'error');
    }).catch(function () { status('Something went wrong. Please try again.', 'error'); });
  };
})();
