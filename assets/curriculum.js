/* หลักสูตรสถานศึกษา (2.40.0) — แท็บที่ครูทุกคนเห็นเมื่อเปิด: โครงสร้างหลักสูตร · ตารางเรียน · ตารางสอน
 * โครงสร้างหลักสูตร = แผนการเรียน × รุ่น (ปีที่เข้า) 3 ปี · ผู้ดูแลการจัดตารางแก้ / นำเข้าจาก Excel / คัดลอกเป็นรุ่นใหม่
 * ตารางเรียน / ตารางสอน = ตารางที่ใช้อยู่ในเว็บเช็คชื่อ (อ่านอย่างเดียว) · บันทึกเป็นรูป / PDF
 * ใช้ร่วมกับ timetable.js (CUR.rowsFor = วิชาตามโครงสร้างของห้อง · CUR.readBook = อ่านไฟล์ Excel) */
var CUR = (function () {
  var V = null, el = null, SL = null, SLAT = 0, SCH = {}, BUSY = {}, onNav = null;
  var s = { coh: '', lvl: 'lo', plan: null, sid: '', yi: '1', grade: '', room: '', tch: '', dept: '', next: false, edit: null, done: false }, CATC = null;
  try { var sv = JSON.parse(localStorage.getItem('curSt') || '{}'); ['coh', 'lvl', 'plan', 'sid', 'yi', 'grade', 'room', 'tch', 'dept'].forEach(function (k) { if (sv[k] !== undefined && sv[k] !== null) s[k] = sv[k]; }); } catch (e) { /* ไม่มีที่เก็บ */ }
  function keep() { try { localStorage.setItem('curSt', JSON.stringify({ coh: s.coh, lvl: s.lvl, plan: s.plan, sid: s.sid, yi: s.yi, grade: s.grade, room: s.room, tch: s.tch, dept: s.dept })); } catch (e) { /* ข้าม */ } }
  function esc(x) { return escapeHtml(x == null ? '' : String(x)); }
  function ic(n) { return '<i class="fa-solid ' + n + '" aria-hidden="true"></i>'; }
  function err(m) { return '<div class="card"><div class="error-box">' + esc(m) + '</div></div>'; }
  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { n = Math.round(n * 10) / 10; return String(n); }
  // วาดใหม่โดยไม่กระพริบ: เนื้อหาเดิมไม่เปลี่ยน = ไม่แตะ · กันความสูงหดชั่วคราว (หน้าไม่กระโดด)
  function paint(h, fade) {
    if (!el) return;
    if (el._h === h) return;
    var y = window.scrollY, ht = el.offsetHeight; el.style.minHeight = ht + 'px';
    el.innerHTML = h; el._h = h;
    if (fade) { el.classList.remove('tt-fade'); void el.offsetWidth; el.classList.add('tt-fade'); }
    requestAnimationFrame(function () { el.style.minHeight = ''; if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); shrink(el); });
  }

  // ---------- อ่าน Excel (.xlsx) ทุกแผ่น — ไม่ใช้ไลบรารีภายนอก ----------
  async function readBook(file) {
    var buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), td = new TextDecoder();
    var e = buf.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('ไฟล์ไม่ใช่ Excel (.xlsx)');
    var n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true), files = {};
    for (var i = 0; i < n; i++) { var fl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true); files[td.decode(buf.subarray(p + 46, p + 46 + fl))] = { m: dv.getUint16(p + 10, true), cs: dv.getUint32(p + 20, true), lo: dv.getUint32(p + 42, true) }; p += 46 + fl + xl + cl; }
    async function get(name) {
      var f = files[name]; if (!f) return null;
      var s0 = f.lo + 30 + dv.getUint16(f.lo + 26, true) + dv.getUint16(f.lo + 28, true), data = buf.subarray(s0, s0 + f.cs);
      if (f.m === 0) return td.decode(data);
      if (typeof DecompressionStream === 'undefined') throw new Error('เบราว์เซอร์นี้อ่าน Excel ไม่ได้ — ลองใช้ Chrome / Edge รุ่นใหม่');
      return td.decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    }
    var X = function (t) { return new DOMParser().parseFromString(t, 'application/xml'); }, tags = function (d, t) { return Array.prototype.slice.call(d.getElementsByTagName(t)); };
    var ss = [], sx = await get('xl/sharedStrings.xml');
    if (sx) tags(X(sx), 'si').forEach(function (si) { ss.push(tags(si, 't').filter(function (t) { return !(t.parentNode && t.parentNode.nodeName === 'rPh'); }).map(function (t) { return t.textContent; }).join('')); });
    var rel = {}, rx = await get('xl/_rels/workbook.xml.rels'); if (rx) tags(X(rx), 'Relationship').forEach(function (r) { rel[r.getAttribute('Id')] = String(r.getAttribute('Target') || '').replace(/^\/?xl\//, ''); });
    var wb = await get('xl/workbook.xml'), list = [];
    if (wb) tags(X(wb), 'sheet').forEach(function (sh) { var rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); if (rel[rid] && sh.getAttribute('state') !== 'hidden') list.push({ name: sh.getAttribute('name') || '', path: 'xl/' + rel[rid] }); });
    if (!list.length) list = Object.keys(files).filter(function (k) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(k); }).sort().map(function (k, i) { return { name: 'แผ่นที่ ' + (i + 1), path: k }; });
    var out = [];
    for (var k = 0; k < list.length; k++) {
      var txt = await get(list[k].path); if (!txt) continue;
      var rows = [];
      tags(X(txt), 'row').forEach(function (row) {
        var r = [];
        tags(row, 'c').forEach(function (c) {
          var ref = c.getAttribute('r') || '', col = 0, m = /^([A-Z]+)/.exec(ref); if (m) for (var q = 0; q < m[1].length; q++) col = col * 26 + (m[1].charCodeAt(q) - 64); col = col ? col - 1 : r.length;
          var t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], val = '';
          if (t === 's') val = ss[+(v && v.textContent)] || ''; else if (t === 'inlineStr') val = tags(c, 't').map(function (x) { return x.textContent; }).join(''); else val = v ? v.textContent : '';
          r[col] = String(val).trim();
        });
        for (var z = 0; z < r.length; z++) if (r[z] == null) r[z] = '';
        rows.push(r);
      });
      out.push({ name: list[k].name, rows: rows });
    }
    return out;
  }
  // ข้อความจากไฟล์สำรวจ: ช่องว่างซ้ำ · สระ / วรรณยุกต์พิมพ์ซ้ำ (สัังคม · ศึึกษา · พื้ื้นฐาน) · เเ → แ
  function clean(t) { return String(t == null ? '' : t).replace(/[​﻿]/g, '').replace(/\s+/g, ' ').replace(/เเ/g, 'แ').replace(/(([ัิ-ฺ็-๎]){2})\1+/g, '$1').replace(/([ัิ-ฺ็-๎])\1+/g, '$1').trim(); }
  function codeOk(c) { return /^[ก-ฮA-Za-z]\d{5}$/.test(String(c || '').replace(/\s+/g, '')); }

  // ---------- ข้อมูล ----------
  function plans() { return (V && V.plans) || []; }
  function planObj(id) { return plans().filter(function (p) { return p.id === id; })[0] || null; }
  function planName(id, star) { if (!id) return 'ปกติ'; var p = planObj(id); return p ? p.name + (star !== false && p.foreign ? ' ★' : '') : '(แผนที่ลบแล้ว)'; }
  function isMgr() { return !!(V && V.role === 'm'); }
  async function loadStructs(force) {
    if (SL && !force && Date.now() - SLAT < 60000) return SL;
    var r = await apiCall('ttStructList', {}); SL = r.list || []; SLAT = Date.now();
    if (r.plans) V.plans = r.plans; if (r.roomPlans) V.roomPlans = r.roomPlans;
    return SL;
  }
  function startOf(lvl) { return lvl === 'up' ? 4 : 1; }
  function lvlOfGrade(g) { return +g >= 4 ? 'up' : 'lo'; }
  function rpYear(y) { var R = (V && V.roomPlans) || {}; if (R[y]) return R[y]; var pv = R[String(+y - 1)]; if (!pv) return null; var o = {}; Object.keys(pv).forEach(function (r) { var m = /^m(\d)_(\d+)$/.exec(r); if (!m) return; var g = +m[1]; if (g === 1 || g === 2 || g === 4 || g === 5) o['m' + (g + 1) + '_' + m[2]] = pv[r]; if (g === 1 || g === 4) o[r] = pv[r]; }); return o; }
  // 2.40.1: ปีการศึกษาปัจจุบัน (เว็บส่งงาน) · สถานะรุ่น · เส้นทางห้อง 3 ปีของรุ่น
  function curY() { return +(V && V.term && V.term.year) || thYear(); }
  function cohStat(c) { var d = curY() - +c; return d < 0 ? 'f' : d > 2 ? 'done' : 'now'; }
  function defYi(c) { var d = curY() - +c + 1; return String(Math.max(1, Math.min(3, d))); }
  function roomPath(x) {
    var st = startOf(x.lvl), Y = curY(), o = [];
    for (var yi = 1; yi <= 3; yi++) {
      var y = +x.cohort + yi - 1, g = st + yi - 1, M = rpYear(String(y));
      var R = M && x.plan ? Object.keys(M).filter(function (r) { return M[r] === x.plan && r.indexOf('m' + g + '_') === 0; }).sort(function (a, b) { return +a.split('_')[1] - +b.split('_')[1]; }).map(function (r) { return r.replace(/m(\d)_(\d+)/, 'ม.$1/$2'); }) : null;
      o.push({ yi: yi, y: y, g: g, rooms: R, st: y === Y ? 'now' : y < Y ? 'past' : 'fut' });
    }
    return o;
  }
  function pathHtml(x) {
    if (!x.plan) return '<p class="cv-use">' + ic('fa-door-open') + ' ห้องที่ไม่ได้ตั้งแผน (ปกติ) ของรุ่นนี้</p>';
    return '<div class="cv-path"><b>' + ic('fa-door-open') + ' ห้องที่ใช้</b>' + roomPath(x).map(function (o) {
      return '<span class="cv-pth ' + o.st + (o.rooms && o.rooms.length ? '' : ' none') + '"><small>ม.' + o.g + ' · ' + o.y + (o.st === 'now' ? ' (ปีนี้)' : '') + '</small><b>' + (o.rooms && o.rooms.length ? esc(o.rooms.join(', ')) : o.st === 'fut' ? 'ยังไม่ตั้ง' : o.st === 'past' ? ic('fa-check') + ' ผ่านมาแล้ว' : '—') + '</b></span>';
    }).join('<i class="fa-solid fa-angle-right cv-arr" aria-hidden="true"></i>') + '</div>';
  }
  // รวมโครงสร้างที่ซ้ำ (แผน + รุ่น + ระดับเดียวกัน) — ปี / ภาคที่มีวิชามากกว่าเป็นหลัก
  function mergeInto(a, b) { ['1', '2', '3'].forEach(function (k) { ['1', '2'].forEach(function (t) { var A = ((a.data.years[k] || {})[t]) || [], X = ((b.data.years[k] || {})[t]) || []; if (X.length > A.length) { a.data.years[k] = a.data.years[k] || { 1: [], 2: [] }; a.data.years[k][t] = X.slice(); } }); }); if (!a.name && b.name) a.name = b.name; return a; }
  function dupsOf(x) { return SL.filter(function (o) { return o.plan === x.plan && o.cohort === x.cohort && o.lvl === x.lvl; }); }
  // วิชาตามโครงสร้างของห้อง (timetable.js: ใส่วิชาตามแผน / ตรวจกับภาระงานสอน) — ไม่มีโครงสร้าง = null
  function rowsFor(room, year, term, planId) {
    if (!SL) return null;
    var m = /^m(\d)_/.exec(room || ''); if (!m || !/^\d{4}$/.test(String(year || ''))) return null;
    var g = +m[1], lvl = lvlOfGrade(g), yi = g - startOf(lvl) + 1, cohort = String(+year - yi + 1);
    var x = SL.filter(function (o) { return o.plan === (planId || '') && o.cohort === cohort && o.lvl === lvl; })[0];
    if (!x) return null;
    var Y = (x.data.years || {})[String(yi)] || {}; return { s: x, rows: (Y[String(term)] || []).slice(), label: planName(x.plan, false) + ' รุ่น ' + x.cohort };
  }
  function per(h) { return Math.round(num(h) / 20 * 2) / 2; } // ชม./ภาค (20 สัปดาห์) → คาบ/สัปดาห์

  // ---------- แท็บ โครงสร้างหลักสูตร ----------
  var SEC = [['b', 'รายวิชาพื้นฐาน'], ['a', 'รายวิชาเพิ่มเติม'], ['x', 'กิจกรรมพัฒนาผู้เรียน']];
  function cohorts() { return SL.map(function (o) { return o.cohort; }).filter(function (c, i, a) { return a.indexOf(c) === i; }).sort(function (a, b) { return b.localeCompare(a); }); }
  function curStruct() {
    var C = cohorts(); if (!C.length) return null;
    if (C.indexOf(s.coh) === -1) { s.coh = C.filter(function (c) { return cohStat(c) === 'now'; })[0] || C[0]; s.yi = defYi(s.coh); }
    var L = SL.filter(function (o) { return o.cohort === s.coh; });
    if (!L.some(function (o) { return o.lvl === s.lvl; })) s.lvl = L.some(function (o) { return o.lvl === 'lo'; }) ? 'lo' : 'up';
    var srt = planOrder(); L = L.filter(function (o) { return o.lvl === s.lvl; }).sort(function (a, b) { return srt(a.plan, b.plan); });
    var x = L.filter(function (o) { return o.id === s.sid; })[0] || L.filter(function (o) { return o.plan === s.plan; })[0] || L[0];
    s.sid = x.id; s.plan = x.plan; return x;
  }
  function planOrder() { var o = {}; plans().forEach(function (p, i) { o[p.id] = i; }); o[''] = 999; return function (a, b) { return (o[a] === undefined ? 500 : o[a]) - (o[b] === undefined ? 500 : o[b]); }; }
  function termTable(rows, t, ed) {
    var h = '<table class="cv-st"><thead><tr><th class="cd">รหัสวิชา</th><th>ชื่อวิชา</th><th class="n">นก.</th><th class="n">ชม.</th><th class="n">คาบ/สป.</th>' + (ed ? '<th></th>' : '') + '</tr></thead><tbody>';
    var tc = 0, th = 0;
    SEC.forEach(function (sc) {
      var R = rows.map(function (r, i) { return { r: r, i: i }; }).filter(function (o) { return o.r.k === sc[0]; });
      if (!R.length && !ed) return;
      h += '<tr class="sec"><td colspan="' + (ed ? 6 : 5) + '">' + sc[1] + '</td></tr>';
      var c = 0, hh = 0;
      R.forEach(function (o) {
        var r = o.r; c += sc[0] === 'x' ? 0 : num(r.cr); hh += num(r.h);
        if (ed) h += '<tr data-ri="' + t + '|' + o.i + '"><td class="cd"><input class="sb-in" data-sf="c" value="' + esc(r.c) + '" maxlength="30" placeholder="' + (sc[0] === 'x' ? '—' : 'รหัส') + '" /></td><td><input class="sb-in" data-sf="n" value="' + esc(r.n) + '" maxlength="120" />' + (CATC && sc[0] !== 'x' && r.c && !catOf(r.c) ? '<button type="button" class="cv-nocat" data-scat="' + t + '|' + o.i + '" title="เพิ่มวิชานี้ลงคลังรายวิชา">' + ic('fa-circle-exclamation') + ' ไม่มีในคลัง · ' + ic('fa-plus') + ' เพิ่มลงคลัง</button>' : '') + '</td><td class="n">' + (sc[0] === 'x' ? '' : '<input type="number" class="sb-num" data-sf="cr" min="0" max="20" step="0.5" value="' + r.cr + '" />') + '</td><td class="n"><input type="number" class="sb-num" data-sf="h" min="0" max="400" step="20" value="' + r.h + '" /></td><td class="n">' + fmt(per(r.h)) + '</td><td><button type="button" class="sb-x" data-sdel="' + t + '|' + o.i + '" aria-label="ลบแถว">' + ic('fa-trash') + '</button></td></tr>';
        else h += '<tr><td class="cd">' + esc(r.c) + '</td><td>' + esc(r.n) + '</td><td class="n">' + (sc[0] === 'x' ? '' : fmt(num(r.cr))) + '</td><td class="n">' + fmt(num(r.h)) + '</td><td class="n">' + fmt(per(r.h)) + '</td></tr>';
      });
      if (ed) h += '<tr class="add"><td colspan="6"><button type="button" class="btn btn-ghost btn-sm" data-sadd="' + t + '|' + sc[0] + '">' + ic('fa-plus') + ' เพิ่ม' + (sc[0] === 'x' ? 'กิจกรรม' : 'วิชา') + '</button><button type="button" class="btn btn-ghost btn-sm" data-spick="' + t + '|' + sc[0] + '">' + ic('fa-book') + ' เลือกจากคลัง</button></td></tr>';
      if (R.length) h += '<tr class="tot"><td colspan="2">รวม' + sc[1].replace('รายวิชา', '') + '</td><td class="n">' + (sc[0] === 'x' ? '' : fmt(c)) + '</td><td class="n">' + fmt(hh) + '</td><td class="n">' + fmt(per(hh)) + '</td>' + (ed ? '<td></td>' : '') + '</tr>';
      tc += c; th += hh;
    });
    if (!rows.length && !ed) h += '<tr><td colspan="5" class="cb-mut">ยังไม่มีรายวิชา</td></tr>';
    else h += '<tr class="all"><td colspan="2">รวมทั้งสิ้น</td><td class="n">' + fmt(tc) + '</td><td class="n">' + fmt(th) + '</td><td class="n">' + fmt(per(th)) + '</td>' + (ed ? '<td></td>' : '') + '</tr>';
    return h + '</tbody></table>';
  }
  function yearsHtml(x, ed) {
    var st = startOf(x.lvl), yi = s.yi;
    var tabs = '<div class="cv-yt" role="tablist">' + ['1', '2', '3'].map(function (k) { var Y = (x.data.years || {})[k] || {}, n = ((Y['1'] || []).length + (Y['2'] || []).length); return '<button type="button" class="' + (k === yi ? 'on' : '') + '" data-syi="' + k + '">ม.' + (st + +k - 1) + ' · ปี ' + (x.cohort ? +x.cohort + +k - 1 : '-') + (x.cohort && +x.cohort + +k - 1 === curY() ? ' <em>ปีนี้</em>' : '') + (n ? '' : ' <small>ว่าง</small>') + '</button>'; }).join('') + '</div>';
    var Y = (x.data.years || {})[yi] || { 1: [], 2: [] };
    return tabs + '<div class="cv-2t">' + ['1', '2'].map(function (t) { return '<div><h4>ภาคเรียนที่ ' + t + '</h4>' + termTable(Y[t] || [], t, ed) + '</div>'; }).join('') + '</div>';
  }
  function viewBanner(k) {
    if (!isMgr()) return '';
    var on = k === 'struct' ? V.viewStruct : V.viewTT;
    return '<div class="cv-vis' + (on ? ' on' : '') + '">' + ic(on ? 'fa-eye' : 'fa-eye-slash') + '<span>' + (on ? 'ครูทุกคนเห็นแท็บนี้แล้ว' : 'ครูทั่วไปยังไม่เห็นแท็บนี้ — เห็นเฉพาะผู้ดูแล') + '</span>' +
      (V.isAdm ? '<label class="cv-swl"><span>' + (on ? 'เปิดให้ครูดู' : 'ปิดอยู่') + '</span><span class="switch"><input type="checkbox" data-vis="' + (k === 'struct' ? 'viewStruct' : 'viewTT') + '"' + (on ? ' checked' : '') + ' /><span class="slider"></span></span></label>' : '<small>เปิด / ปิดได้ที่ผู้ดูแลระบบ</small>') + '</div>';
  }
  async function showStruct(fade) {
    if (!SL) { if (!el._h || el._h.indexOf('cv-load') === -1) paint('<div class="card cv-load"><div class="loading">กำลังโหลดโครงสร้างหลักสูตร...</div></div>', fade); try { await loadStructs(); } catch (e) { paint(err(e.message)); return; } if (CURK !== 'struct') return; }
    if (s.edit) { paint(editHtml(), fade); return; }
    var x = curStruct();
    var h = viewBanner('struct') + '<div class="card cv-card"><div class="sb-bar"><h3 style="margin:0">' + ic('fa-sitemap ui-icon') + ' โครงสร้างหลักสูตร</h3><span class="sb-sp"></span>' +
      (isMgr() ? '<button type="button" class="btn btn-ghost btn-sm" data-simp>' + ic('fa-file-import') + ' นำเข้าจาก Excel</button><button type="button" class="btn btn-ghost btn-sm" data-snew>' + ic('fa-plus') + ' เพิ่มโครงสร้าง</button>' : '') +
      (x ? '<button type="button" class="btn btn-ghost btn-sm" data-sxls>' + ic('fa-file-excel') + ' ส่งออก</button><button type="button" class="btn btn-ghost btn-sm" data-cvx="png|struct">' + ic('fa-image') + ' รูป</button><button type="button" class="btn btn-secondary btn-sm" data-cvx="pdf|struct">' + ic('fa-file-pdf') + ' PDF</button>' : '') + '</div>';
    if (!x) { paint(h + '<p class="cb-mut" style="margin:14px 0 4px">' + (isMgr() ? 'ยังไม่มีโครงสร้างหลักสูตร — กด "นำเข้าจาก Excel" (ไฟล์โครงสร้างหลักสูตรแบบแผ่นละแผน) หรือ "เพิ่มโครงสร้าง"' : 'ยังไม่มีโครงสร้างหลักสูตร') + '</p></div>', fade); return; }
    var C = cohorts(), Y = curY(), CL = function (c) { var L = SL.filter(function (o) { return o.cohort === c; }), d = Y - +c, st = cohStat(c); return st === 'done' ? 'จบแล้ว' : st === 'f' ? 'เริ่มปี ' + c : ['lo', 'up'].filter(function (v) { return L.some(function (o) { return o.lvl === v; }); }).map(function (v) { return 'ม.' + (startOf(v) + d); }).join(' / ') + ' ปีนี้'; };
    var CS = C.filter(function (c) { return cohStat(c) !== 'done' || s.done || c === s.coh; }), nDone = C.filter(function (c) { return cohStat(c) === 'done'; }).length;
    var LV = SL.filter(function (o) { return o.cohort === x.cohort; }), PL = LV.filter(function (o) { return o.lvl === x.lvl; }).map(function (o) { return o.plan; }).filter(function (p, i, a) { return a.indexOf(p) === i; }).sort(planOrder());
    var dup = dupsOf(x);
    h += '<div class="cv-rowl"><b>รุ่น</b><div class="cv-chips">' + CS.map(function (c) { return '<button type="button" class="cv-chip' + (c === x.cohort ? ' on' : '') + (cohStat(c) === 'done' ? ' done' : '') + '" data-scoh="' + esc(c) + '">รุ่น ' + esc(c) + ' <small>' + CL(c) + '</small></button>'; }).join('') + (nDone ? '<button type="button" class="cv-chip ghost" data-sdone>' + ic(s.done ? 'fa-angle-left' : 'fa-box-archive') + ' ' + (s.done ? 'ซ่อนรุ่นที่จบแล้ว' : 'รุ่นที่จบแล้ว (' + nDone + ')') + '</button>' : '') + '</div></div>' +
      '<div class="cv-rowl"><b>ระดับ</b><div class="cv-seg2 sm">' + [['lo', 'ม.ต้น'], ['up', 'ม.ปลาย']].map(function (o) { var n = LV.filter(function (q) { return q.lvl === o[0]; }).length; return '<button type="button" class="' + (x.lvl === o[0] ? 'on' : '') + '" data-slvl="' + o[0] + '"' + (n ? '' : ' disabled') + '>' + o[1] + ' <small>' + n + '</small></button>'; }).join('') + '</div></div>' +
      '<div class="cv-rowl"><b>แผนการเรียน</b><div class="cv-chips">' + PL.map(function (p) { return '<button type="button" class="cv-chip' + (p === x.plan ? ' on' : '') + '" data-splan="' + esc(p) + '">' + esc(planName(p)) + '</button>'; }).join('') + '</div>' +
      (isMgr() ? '<span class="sb-sp"></span><button type="button" class="btn btn-ghost btn-sm" data-sedit>' + ic('fa-pen') + ' แก้ไข</button><button type="button" class="btn btn-ghost btn-sm" data-scopy>' + ic('fa-copy') + ' คัดลอกเป็นรุ่นใหม่</button><button type="button" class="btn btn-ghost btn-sm tt-danger" data-sdelst title="ลบโครงสร้างนี้">' + ic('fa-trash') + '</button>' : '') + '</div>' +
      pathHtml(x) +
      (dup.length > 1 ? '<div class="tt-sck bad">' + ic('fa-clone') + '<span><b>รุ่นนี้มีโครงสร้างซ้ำ ' + dup.length + ' รายการ</b> (นำเข้าแล้วชื่อแผนแต่ละปีพิมพ์ไม่ตรงกัน)' + (isMgr() ? ' — กดรวมเป็นรายการเดียว (ปี / ภาคที่มีวิชามากกว่าเป็นหลัก)' : '') + '</span>' + (isMgr() ? '<button type="button" class="btn btn-secondary btn-sm" data-smerge>' + ic('fa-object-group') + ' รวมเป็นรุ่นเดียว</button>' : '') + '</div>' : '') +
      '<div class="cv-sheet" id="cvSheet"><div class="cv-sttl">โครงสร้างหลักสูตรสถานศึกษา · ' + (x.lvl === 'up' ? 'มัธยมศึกษาตอนปลาย' : 'มัธยมศึกษาตอนต้น') + ' · ' + esc(x.name || planName(x.plan, false)) + ' (รุ่นปีการศึกษา ' + esc(x.cohort) + ' – ' + (+x.cohort + 2) + ')</div>' + yearsHtml(dup.length > 1 ? mergeInto(clone(dup[0]), dup[1]) : x, false) + '</div>' +
      (x.updatedAt ? '<p class="cb-mut" style="margin:8px 0 0;font-size:.8rem">แก้ล่าสุด ' + esc(formatDateTimeThai(x.updatedAt)) + (x.by ? ' · ' + esc(x.by) : '') + '</p>' : '') + '</div>';
    paint(h, fade);
  }
  // แก้ไข (ผู้ดูแล) — แก้ในหน้า แล้วกด "บันทึกโครงสร้าง"
  function editHtml() {
    var E = s.edit, x = E.x, opt = '<option value=""' + (!x.plan ? ' selected' : '') + '>ปกติ (ไม่มีแผน)</option>' + plans().map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === x.plan ? ' selected' : '') + '>' + esc(p.name) + (p.foreign ? ' ★' : '') + '</option>'; }).join('');
    return '<div class="card cv-card cv-edit"><div class="sb-bar"><h3 style="margin:0">' + ic('fa-pen-to-square ui-icon') + ' ' + (E.isNew ? 'เพิ่มโครงสร้างหลักสูตร' : 'แก้ไขโครงสร้างหลักสูตร') + '</h3><span class="sb-sp"></span>' + (E.dirty ? '<span class="sb-chip wt">' + ic('fa-pen') + ' ยังไม่บันทึก</span>' : '') + '</div>' +
      '<div class="cv-ef"><label>แผนการเรียน<select class="sb-in" data-se="plan">' + opt + '</select></label><label>ระดับ<select class="sb-in" data-se="lvl"><option value="lo"' + (x.lvl === 'lo' ? ' selected' : '') + '>ม.ต้น (ม.1–3)</option><option value="up"' + (x.lvl === 'up' ? ' selected' : '') + '>ม.ปลาย (ม.4–6)</option></select></label><label>รุ่น (ปีที่เข้า ม.' + startOf(x.lvl) + ')<input class="sb-in" data-se="cohort" inputmode="numeric" maxlength="4" value="' + esc(x.cohort) + '" placeholder="เช่น 2569" /></label><label class="w">ชื่อที่แสดง (ไม่ใส่ = ชื่อแผน)<input class="sb-in" data-se="name" maxlength="80" value="' + esc(x.name) + '" /></label></div>' +
      '<p class="cb-mut" style="margin:4px 0 0;font-size:.84rem">ชม. = ชั่วโมงต่อภาคเรียน (20 สัปดาห์ · 40 ชม. = 2 คาบ/สัปดาห์) · กิจกรรมพัฒนาผู้เรียนไม่มีรหัส / หน่วยกิต</p>' +
      yearsHtml(x, true) +
      '<div class="cv-eact">' + (E.isNew ? '' : '') + '<span class="sb-sp"></span><button type="button" class="btn btn-ghost" data-scancel>' + ic('fa-xmark') + ' ยกเลิก</button><button type="button" class="btn btn-success" data-ssave>' + ic('fa-floppy-disk') + ' บันทึกโครงสร้าง</button></div></div>';
  }
  // ---------- 2.40.1: คลังรายวิชา (ผู้ดูแล) — เลือกวิชาจากคลัง · วิชาใหม่เพิ่มลงคลัง ----------
  var GL = { 'ท': 'ภาษาไทย', 'ค': 'คณิตศาสตร์', 'ว': 'วิทยาศาสตร์และเทคโนโลยี', 'ส': 'สังคมศึกษา ศาสนา และวัฒนธรรม', 'พ': 'สุขศึกษาและพลศึกษา', 'ศ': 'ศิลปะ', 'ง': 'การงานอาชีพ', 'อ': 'ภาษาต่างประเทศ', 'จ': 'ภาษาต่างประเทศ', 'ญ': 'ภาษาต่างประเทศ', 'ก': 'ภาษาต่างประเทศ', 'ฝ': 'ภาษาต่างประเทศ', 'I': 'IS' };
  var GS = [['ภาษาไทย', 'ไทย'], ['คณิตศาสตร์', 'คณิต'], ['วิทยาศาสตร์และเทคโนโลยี', 'วิทย์'], ['สังคมศึกษา ศาสนา และวัฒนธรรม', 'สังคม'], ['สุขศึกษาและพลศึกษา', 'สุขศึกษา'], ['ศิลปะ', 'ศิลปะ'], ['การงานอาชีพ', 'การงาน'], ['ภาษาต่างประเทศ', 'ต่างประเทศ'], ['IS', 'IS'], ['กิจกรรมพัฒนาผู้เรียน', 'กิจกรรม'], ['อื่น ๆ', 'อื่น ๆ']];
  function grpOf(c) { if (c.fx) return 'กิจกรรมพัฒนาผู้เรียน'; return GL[String(c.code || '').charAt(0)] || c.group || 'อื่น ๆ'; }
  function nc(c) { return String(c || '').replace(/\s+/g, ''); }
  function catOf(code) { var k = nc(code); return k && CATC ? CATC.filter(function (c) { return nc(c.code) === k; })[0] || null : null; }
  async function ensureCat(force) { if (CATC && !force) return CATC; try { CATC = (await apiCall('ttCourses', {})).courses || []; } catch (e) { CATC = CATC || null; } return CATC; }
  function catItem(r, t, g) { var y = +((/^[ก-ฮA-Za-z]\d(\d)/.exec(r.c) || [])[1] || 1); return { code: nc(r.c), name: r.n || r.c, grade: y === 0 ? 0 : g, term: t, n: Math.max(1, Math.min(10, Math.round(per(r.h)) || 1)), credits: num(r.cr), group: GL[r.c.charAt(0)] && GL[r.c.charAt(0)] !== 'IS' ? GL[r.c.charAt(0)] : '', fx: '', active: true, note: '', plans: [] }; }
  async function addToCat(items) {
    var r = await apiCall('ttCourseSave', { upsert: items }); CATC = r.courses || CATC; if (onNav) onNav('cat'); return r;
  }
  function missingCat(x) {
    var M = {}, st = startOf(x.lvl);
    ['1', '2', '3'].forEach(function (k) { ['1', '2'].forEach(function (t) { (x.data.years[k][t] || []).forEach(function (r) { if (r.k === 'x' || !nc(r.c) || catOf(r.c)) return; var c = nc(r.c); if (M[c]) { if (M[c].term !== t) M[c].term = ''; return; } M[c] = catItem(Object.assign({}, r, { c: c }), t, st + +k - 1); }); }); });
    return Object.keys(M).map(function (k) { return M[k]; });
  }
  function pickCat(t, k) {
    var x = s.edit.x, g = startOf(x.lvl) + +s.yi - 1, rows = x.data.years[s.yi][t], have = {};
    rows.forEach(function (r) { have[r.c ? 'c:' + nc(r.c) : 'n:' + r.n] = 1; });
    var F = { q: '', grp: '', all: false }, sel = {}, m = document.createElement('div'); m.className = 'modal-backdrop';
    var list = function () { return (CATC || []).filter(function (c) { return c.active && (k === 'x' ? !!c.fx : !c.fx) && (F.all || !c.grade || c.grade === g) && (F.all || !c.term || c.term === t) && (!F.grp || grpOf(c) === F.grp) && (!F.q || (c.code + ' ' + c.name).toLowerCase().indexOf(F.q) !== -1); }).sort(function (a, b) { return String(a.code || '~').localeCompare(String(b.code || '~'), 'th') || a.name.localeCompare(b.name, 'th'); }); };
    var pnt = function (keepQ) {
      var L = list(), base = (CATC || []).filter(function (c) { return c.active && (k === 'x' ? !!c.fx : !c.fx) && (F.all || !c.grade || c.grade === g) && (F.all || !c.term || c.term === t); }), n = {}; base.forEach(function (c) { var q = grpOf(c); n[q] = (n[q] || 0) + 1; });
      var nSel = Object.keys(sel).length;
      m.innerHTML = '<div class="modal-box modal-box-wide" style="text-align:left;max-width:720px"><button type="button" class="modal-close-x" data-x aria-label="ปิด">✕</button><h3>' + ic('fa-book') + ' เลือกจากคลังรายวิชา</h3><p class="cb-mut" style="margin-top:-4px">' + (k === 'x' ? 'กิจกรรมพัฒนาผู้เรียน' : k === 'a' ? 'รายวิชาเพิ่มเติม' : 'รายวิชาพื้นฐาน') + ' · ม.' + g + ' ภาคเรียนที่ ' + t + ' · ชม. = คาบ/สัปดาห์ในคลัง × 20 (แก้ได้ทีหลัง)</p>' +
        '<div class="tm-row" style="margin-bottom:8px"><input type="search" class="sb-in" id="cpQ" placeholder="ค้นหารหัส / ชื่อวิชา" value="' + esc(F.q) + '" style="flex:1;min-width:180px" /><label class="tt-ck"><input type="checkbox" id="cpAll"' + (F.all ? ' checked' : '') + ' /> แสดงทุกชั้น / ทุกภาค</label></div>' +
        '<div class="tt-gchips"><button type="button" class="tt-gchip' + (!F.grp ? ' on' : '') + '" data-cpg="">ทุกกลุ่มสาระ <small>' + base.length + '</small></button>' + GS.filter(function (q) { return n[q[0]]; }).map(function (q) { return '<button type="button" class="tt-gchip' + (F.grp === q[0] ? ' on' : '') + '" data-cpg="' + esc(q[0]) + '">' + esc(q[1]) + ' <small>' + n[q[0]] + '</small></button>'; }).join('') + '</div>' +
        '<div class="tt-catpick" style="max-height:min(52vh,420px)">' + (L.length ? L.map(function (c) { var dup = have[c.code ? 'c:' + nc(c.code) : 'n:' + c.name]; return '<label class="tt-catit' + (dup ? ' dup' : '') + '"><input type="checkbox" data-pc="' + esc(c.id) + '"' + (dup ? ' disabled' : sel[c.id] ? ' checked' : '') + ' /><span><b>' + esc((c.code ? c.code + ' ' : '') + c.name) + '</b><small>' + (c.grade ? 'ม.' + c.grade : 'ทุกระดับ') + ' · ' + (c.term ? 'ภาค ' + c.term : 'ทั้งสองภาค') + ' · ' + c.credits + ' นก. · ' + c.n + ' คาบ' + (dup ? ' · มีแล้ว' : '') + '</small></span></label>'; }).join('') : '<p class="cb-mut">ไม่พบวิชาในคลังตามตัวกรอง — ติ๊ก "แสดงทุกชั้น / ทุกภาค" หรือเพิ่มเป็นแถวใหม่แล้วกด "เพิ่มลงคลัง"</p>') + '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-ghost btn-close" data-x>ยกเลิก</button><button type="button" class="btn btn-success" data-ok' + (nSel ? '' : ' disabled') + '>' + ic('fa-plus') + ' เพิ่ม ' + nSel + ' วิชา</button></div></div>';
      if (keepQ) { var q = m.querySelector('#cpQ'); q.focus(); try { q.setSelectionRange(q.value.length, q.value.length); } catch (e) { /* ข้าม */ } }
    };
    pnt(); document.body.appendChild(m); showModalEl(m);
    var close = function () { hideModalEl(m); setTimeout(function () { m.remove(); }, 300); };
    m.addEventListener('input', function (e) { if (e.target.id === 'cpQ') { F.q = e.target.value.trim().toLowerCase(); var sc = m.querySelector('.tt-catpick'); pnt(true); void sc; } });
    m.addEventListener('change', function (e) { var t2 = e.target, v; if (t2.id === 'cpAll') { F.all = t2.checked; pnt(); } else if ((v = t2.getAttribute('data-pc'))) { if (t2.checked) sel[v] = 1; else delete sel[v]; var b = m.querySelector('[data-ok]'), n0 = Object.keys(sel).length; b.disabled = !n0; b.innerHTML = ic('fa-plus') + ' เพิ่ม ' + n0 + ' วิชา'; } });
    m.addEventListener('click', function (e) {
      var b;
      if (e.target.closest('[data-x]')) { close(); return; }
      if ((b = e.target.closest('[data-cpg]'))) { F.grp = b.getAttribute('data-cpg'); pnt(); return; }
      if (!e.target.closest('[data-ok]')) return;
      var at = -1; rows.forEach(function (r, i) { if (r.k === k) at = i; }); if (at === -1) { at = k === 'b' ? -1 : rows.length - 1; }
      var add = (CATC || []).filter(function (c) { return sel[c.id]; }).sort(function (a, b2) { return String(a.code || '~').localeCompare(String(b2.code || '~'), 'th'); }).map(function (c) { return { c: nc(c.code), n: c.name, cr: k === 'x' ? 0 : +c.credits || 0, h: (+c.n || 1) * 20, k: k }; });
      Array.prototype.splice.apply(rows, [at + 1, 0].concat(add));
      s.edit.dirty = true; close(); showStruct(); showToast('เพิ่ม ' + add.length + ' วิชาจากคลัง');
    });
  }
  function emptyYears() { return { 1: { 1: [], 2: [] }, 2: { 1: [], 2: [] }, 3: { 1: [], 2: [] } }; }
  function thYear() { var d = new Date(); return d.getFullYear() + 543 - (d.getMonth() < 4 ? 1 : 0); }
  function startEdit(x, isNew) { ensureCat().then(function () { if (s.edit && CURK === 'struct') showStruct(); }); s.edit = { x: clone(x), isNew: !!isNew, dirty: !!isNew }; if (!s.edit.x.data || !s.edit.x.data.years) s.edit.x.data = { years: emptyYears() }; ['1', '2', '3'].forEach(function (k) { var Y = s.edit.x.data.years[k] = s.edit.x.data.years[k] || {}; Y['1'] = Y['1'] || []; Y['2'] = Y['2'] || []; }); showStruct(true); }
  async function saveEdit() {
    var x = s.edit.x;
    if (!/^\d{4}$/.test(String(x.cohort))) { showToast('ใส่รุ่น (ปีที่เข้า) เป็นปี พ.ศ. 4 หลัก', true); return; }
    var dup = SL.filter(function (o) { return o.id !== x.id && o.plan === x.plan && o.cohort === String(x.cohort) && o.lvl === x.lvl; })[0];
    if (dup && !(await askConfirm('มีโครงสร้าง <b>' + esc(planName(x.plan)) + ' รุ่น ' + esc(x.cohort) + '</b> อยู่แล้ว — บันทึกทับของเดิมไหม?', 'บันทึกทับ'))) return;
    ['1', '2', '3'].forEach(function (k) { ['1', '2'].forEach(function (t) { x.data.years[k][t] = x.data.years[k][t].filter(function (r) { return String(r.c || '').trim() || String(r.n || '').trim(); }); }); });
    var miss = CATC ? missingCat(x) : [], addCat = false;
    if (miss.length) addCat = await askConfirm('มีวิชาที่ยังไม่มีในคลังรายวิชา <b>' + miss.length + ' วิชา</b>:<br><small>' + esc(miss.slice(0, 8).map(function (c) { return c.code + ' ' + c.name; }).join(' · ')) + (miss.length > 8 ? ' …' : '') + '</small><br>เพิ่มลงคลังด้วยเลยไหม? (ชั้น / ภาคเรียนตามโครงสร้าง · คาบ = ชม. ÷ 20 · ใช้ทุกแผน)<br><small>กด "ยกเลิก" = บันทึกโครงสร้างอย่างเดียว</small>', 'เพิ่มวิชาลงคลังรายวิชา');
    var r = await withProgress('กำลังบันทึกโครงสร้างหลักสูตร', async function () { if (addCat) await addToCat(miss); return apiCall('ttStructSave', { item: x }); }, { successLabel: addCat ? 'บันทึกแล้ว · เพิ่มลงคลัง ' + miss.length + ' วิชา' : 'บันทึกแล้ว' });
    if (!r.ok) return;
    SL = r.data.list || []; SLAT = Date.now(); s.sid = (r.data.saved || [])[0] || s.sid; s.lvl = x.lvl; s.plan = x.plan; s.edit = null; keep(); showStruct(true);
  }

  // นำเข้าจากไฟล์โครงสร้างหลักสูตร (แผ่นละแผน · มีหัว "…(ปีการศึกษา 2569 - 2571)" · "ปีการศึกษา 2569" · "ชั้นมัธยมศึกษาปีที่ 1" · หัวตาราง รหัสวิชา|ชื่อวิชา|นก.|ชม. ของภาค 1 และภาค 2)
  function parseStructSheet(sh) {
    var out = [], cur = null, cols = [], k = 'b', g = 0;
    var txt = function (r) { return clean(r.filter(Boolean).join(' ')); };
    sh.rows.forEach(function (r) {
      var line = txt(r); if (!line) return;
      var mh = /ปีการศึกษา\s*(\d{4})\s*[-–]\s*(\d{4})/.exec(line);
      if (mh) { var nm = clean(line.replace(/\(?\s*ปีการศึกษา[\s\S]*$/, '').replace(/^กลุ่มการเรียน\s*/, '').replace(/[()]/g, '')); nm = nm || sh.name; cur = out.filter(function (o) { return normName(o.name) === normName(nm) && o.cohort === mh[1]; })[0]; if (!cur) { cur = { sheet: sh.name, name: nm, cohort: mh[1], lvl: '', years: emptyYears(), n: 0 }; out.push(cur); } g = 0; cols = []; return; } // หัวซ้ำทุกปี = โครงสร้างเดียวกัน
      if (!cur) return;
      var mg = /ชั้นมัธยมศึกษาปีที่?\s*(\d)/.exec(line); if (mg) { g = +mg[1]; if (!cur.lvl) cur.lvl = lvlOfGrade(g); cols = []; return; }
      var hi = []; r.forEach(function (c, i) { if (/^รหัสวิชา$/.test(clean(c))) hi.push(i); }); if (hi.length) { cols = hi; k = 'b'; return; }
      if (/^รายวิชาพื้นฐาน/.test(line)) { k = 'b'; return; } if (/^รายวิชาเพิ่มเติม/.test(line)) { k = 'a'; return; } if (/^กิจกรรมพัฒนาผู้เรียน/.test(line)) { k = 'x'; return; }
      if (!g || !cols.length || /^รวม/.test(line)) return;
      var yi = String(g - startOf(lvlOfGrade(g)) + 1); if (!cur.years[yi]) return;
      cols.forEach(function (c0, ti) {
        var end = ti + 1 < cols.length ? cols[ti + 1] : c0 + 4, cell = function (i) { return clean(r[i] || ''); };
        var code = cell(c0).replace(/\s+/g, ''), name = cell(c0 + 1), cr = num(r[c0 + 2]), h = num(r[c0 + 3]);
        if (codeOk(code)) { cur.years[yi][String(ti + 1)].push({ c: code, n: name, cr: cr, h: h, k: k === 'x' ? 'a' : k }); cur.n++; return; }
        if (k !== 'x') return;
        var an = '', ah = 0; for (var i = c0; i < end; i++) { var v = cell(i); if (!v) continue; if (/^[\d.]+$/.test(v)) { if (!ah) ah = num(v); } else if (!an) an = v.replace(/^[-–•]\s*/, ''); }
        if (an && ah && !/^กิจกรรมนักเรียน$/.test(an)) { cur.years[yi][String(ti + 1)].push({ c: '', n: an, cr: 0, h: ah, k: 'x' }); cur.n++; }
      });
    });
    return out.filter(function (x) { return x.n; }).map(function (x) { x.lvl = x.lvl || 'lo'; return x; });
  }
  function normName(t) { return clean(t).toLowerCase().replace(/[\s\-–/().★]/g, '').replace(/นาฏ|นาฎ/g, 'นาฏ').replace(/^กลุ่มการเรียน/, ''); }
  function guessPlan(name) { var n = normName(name), P = plans(); var hit = P.filter(function (p) { return normName(p.name) === n; })[0] || P.filter(function (p) { var q = normName(p.name); return q && (n.indexOf(q) !== -1 || q.indexOf(n) !== -1); })[0]; return hit ? hit.id : '+'; }
  async function importStruct() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx';
    inp.onchange = async function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var found = [];
      try { (await readBook(f)).forEach(function (sh) { found = found.concat(parseStructSheet(sh)); }); } catch (e) { showToast(e.message, true); return; }
      if (!found.length) { showToast('ไม่พบโครงสร้างหลักสูตรในไฟล์นี้ (ต้องมีหัว "ปีการศึกษา 2569 - 2571" · "ชั้นมัธยมศึกษาปีที่ …" · หัวตาราง "รหัสวิชา")', true); return; }
      found.forEach(function (x) { x.pick = guessPlan(x.name); x.on = true; });
      importModal(found);
    };
    inp.click();
  }
  function importModal(F) {
    var m = document.createElement('div'); m.className = 'modal-backdrop';
    var popt = function (x) { return '<option value="+"' + (x.pick === '+' ? ' selected' : '') + '>+ สร้างแผนใหม่ "' + esc(x.name) + '"</option><option value=""' + (x.pick === '' ? ' selected' : '') + '>ปกติ (ไม่มีแผน)</option>' + plans().map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === x.pick ? ' selected' : '') + '>' + esc(p.name) + (p.foreign ? ' ★' : '') + '</option>'; }).join(''); };
    var pnt = function () {
      m.innerHTML = '<div class="modal-box modal-box-wide cv-imp" style="text-align:left"><button type="button" class="modal-close-x" data-x aria-label="ปิด">✕</button><h3>' + ic('fa-file-import') + ' นำเข้าโครงสร้างหลักสูตร</h3><p class="cb-mut" style="margin-top:-4px">พบ ' + F.length + ' โครงสร้าง — เลือกแผนการเรียนที่ตรงกัน · แผน + รุ่น + ระดับเดียวกับที่มีอยู่ = บันทึกทับ</p>' +
        F.map(function (x, i) {
          var ny = ['1', '2', '3'].filter(function (k) { return x.years[k]['1'].length + x.years[k]['2'].length; }).length, ex = SL.some(function (o) { return o.plan === x.pick && x.pick !== '+' && o.cohort === x.cohort && o.lvl === x.lvl; });
          return '<div class="cv-impr' + (x.on ? '' : ' off') + '"><label class="tt-ck"><input type="checkbox" data-ion="' + i + '"' + (x.on ? ' checked' : '') + ' /> <b>' + esc(x.name) + '</b></label><span class="cb-mut">แผ่น "' + esc(x.sheet) + '" · ' + (x.lvl === 'up' ? 'ม.ปลาย' : 'ม.ต้น') + ' รุ่น ' + esc(x.cohort) + ' · ' + ny + ' ปี · ' + x.n + ' รายการ</span><select class="sb-in" data-ipk="' + i + '">' + popt(x) + '</select>' + (ex ? '<span class="sb-chip wt">' + ic('fa-rotate') + ' ทับของเดิม</span>' : '') + '</div>';
        }).join('') +
        '<div class="modal-actions"><button type="button" class="btn btn-ghost btn-close" data-x>ยกเลิก</button><button type="button" class="btn btn-success" data-ok>' + ic('fa-check') + ' นำเข้า</button></div></div>';
    };
    pnt(); document.body.appendChild(m); showModalEl(m);
    var close = function () { hideModalEl(m); setTimeout(function () { m.remove(); }, 300); };
    m.addEventListener('change', function (e) { var t = e.target, i; if ((i = t.getAttribute('data-ion')) !== null) { F[+i].on = t.checked; pnt(); } else if ((i = t.getAttribute('data-ipk')) !== null) { F[+i].pick = t.value; pnt(); } });
    m.addEventListener('click', async function (e) {
      if (e.target.closest('[data-x]')) { close(); return; }
      if (!e.target.closest('[data-ok]')) return;
      var L = F.filter(function (x) { return x.on; }); if (!L.length) { showToast('ยังไม่ได้เลือก', true); return; }
      close();
      var r = await withProgress('กำลังนำเข้าโครงสร้างหลักสูตร', async function () {
        var add = [], P = plans().slice();
        L.forEach(function (x) { if (x.pick !== '+') return; var ex = P.filter(function (p) { return normName(p.name) === normName(x.name); })[0]; if (ex) x.pick = ex.id; else { var np = { id: uid(), name: x.name.slice(0, 40), foreign: false }; P.push(np); add.push(np); x.pick = np.id; } });
        if (add.length) { var pr = await apiCall('ttPlansSave', { plans: P }); V.plans = pr.plans || P; }
        var G = {}, items = [];
        L.forEach(function (x) { var k = x.pick + '|' + x.cohort + '|' + x.lvl, o = { plan: x.pick, cohort: x.cohort, lvl: x.lvl, name: x.name, data: { years: x.years } }; if (G[k]) mergeInto(G[k], o); else { G[k] = o; items.push(o); } });
        return apiCall('ttStructSave', { items: items });
      }, { successLabel: 'นำเข้าแล้ว ' + L.length + ' โครงสร้าง' });
      if (!r.ok) return;
      SL = r.data.list || []; SLAT = Date.now(); var f0 = SL.filter(function (o) { return o.id === (r.data.saved || [])[0]; })[0]; if (f0) { s.sid = f0.id; s.plan = f0.plan; s.lvl = f0.lvl; s.coh = f0.cohort; s.yi = defYi(f0.cohort); } keep(); showStruct(true);
      if (onNav) onNav('plans');
    });
  }
  function structXlsx(x) {
    var rows = [], st = startOf(x.lvl), K = { b: 'พื้นฐาน', a: 'เพิ่มเติม', x: 'กิจกรรม' };
    ['1', '2', '3'].forEach(function (k) { ['1', '2'].forEach(function (t) { ((x.data.years[k] || {})[t] || []).forEach(function (r) { rows.push([String(+x.cohort + +k - 1), 'ม.' + (st + +k - 1), t, K[r.k] || '', r.c, r.n, r.k === 'x' ? '' : r.cr, r.h, per(r.h)]); }); }); });
    downloadBlob(buildXlsx('โครงสร้าง', ['ปีการศึกษา', 'ชั้น', 'ภาคเรียน', 'ประเภท', 'รหัสวิชา', 'ชื่อวิชา', 'หน่วยกิต', 'ชม.', 'คาบ/สัปดาห์'], rows, [10, 7, 8, 10, 10, 34, 8, 7, 10], 'โครงสร้างหลักสูตร ' + (x.name || planName(x.plan, false)) + ' รุ่น ' + x.cohort), 'โครงสร้างหลักสูตร-' + (x.name || planName(x.plan, false)).replace(/[\\/:*?"<>|\s]+/g, '-') + '-' + x.cohort + '.xlsx');
  }

  // ---------- แท็บ ตารางเรียน / ตารางสอน (ตารางที่ใช้อยู่ในเว็บเช็คชื่อ) ----------
  var CV_T = { 1: '08.30–09.20', 2: '09.20–10.10', 3: '10.20–11.10', 4: '11.10–12.00', 5: '13.00–13.50', 6: '13.50–14.40', 7: '14.40–15.30', 8: '15.30–16.20' }, CV_D = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'];
  var GK = { 'ท': 'th', 'ค': 'ma', 'ว': 'sc', 'ส': 'so', 'พ': 'pe', 'ศ': 'ar', 'ง': 'wk', 'อ': 'fl', 'จ': 'fl', 'ญ': 'fl', 'ก': 'fl', 'ฝ': 'fl', 'I': 'is' };
  async function loadSch(next, fresh) {
    var k = next ? 'n' : 'c';
    if (SCH[k] && !fresh) return SCH[k];
    if (BUSY[k]) return BUSY[k];
    BUSY[k] = apiCall('ttViewSched', { next: !!next, fresh: !!fresh }).then(function (r) { SCH[k] = r; return r; }).finally(function () { BUSY[k] = null; });
    return BUSY[k];
  }
  function cellMap(slots) { var m = {}; (slots || []).forEach(function (x) { if (x.period < 1 || x.period > 8 || x.day < 1 || x.day > 5) return; var k = x.day + '-' + x.period; (m[k] = m[k] || []).push(x); }); return m; }
  function gridHtml(slots, mode) {
    var m = cellMap(slots), h = '<table class="cv-grid"><thead><tr><th class="dh"></th>';
    for (var p = 1; p <= 8; p++) { h += '<th>คาบ ' + p + '<small>' + CV_T[p] + '</small></th>'; if (p === 4) h += '<th class="lh">พัก</th>'; }
    h += '</tr></thead><tbody>';
    for (var d = 1; d <= 5; d++) {
      h += '<tr><td class="dy">' + CV_D[d - 1] + '</td>';
      for (var q = 1; q <= 8; q++) {
        var xs = m[d + '-' + q] || [];
        if (xs.length) {
          var x = xs[0], sys = !!x.system, g = (/^m(\d)_/.exec(x.roomId || '') || [])[1] || '', gk = GK[String(x.code || '').charAt(0)] || 'ot';
          var top = sys ? x.subject : (x.code || x.subject), bot = mode === 'room' ? (x.teachers || []).join(', ') : x.room;
          h += '<td class="cv-c ' + (sys ? 'sys' : mode === 'room' ? 'k-' + gk : 'g' + g) + (xs.length > 1 ? ' clash' : '') + '" title="' + esc((x.subject || '') + (x.code ? ' (' + x.code + ')' : '') + ' · ' + x.room + ((x.teachers || []).length ? ' · ' + x.teachers.join(', ') : '') + (xs.length > 1 ? ' · ซ้อน ' + xs.length + ' รายการ' : '')) + '"><div class="cv-in"><b>' + esc(top) + '</b>' + (!sys && x.code && x.subject && x.subject !== x.code ? '<i>' + esc(x.subject) + '</i>' : '') + (bot ? '<span>' + esc(bot) + '</span>' : '') + '</div>' + (xs.length > 1 ? '<em>+' + (xs.length - 1) + '</em>' : '') + '</td>';
        } else h += '<td class="cv-e"></td>';
        if (q === 4) h += d === 1 ? '<td class="lu" rowspan="5"><span>พัก<br>กลาง<br>วัน</span></td>' : '';
      }
      h += '</tr>';
    }
    return h + '</tbody></table>';
  }
  function shrink(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('.cv-in'), function (x) {
      x.style.fontSize = ''; if (!x.clientWidth) return;
      for (var k = 1; k > 0.55 && (x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1); k -= 0.06) x.style.fontSize = (k - 0.06).toFixed(2) + 'em';
    });
  }
  function stats(slots) { var c = (slots || []).filter(function (x) { return !x.system; }), R = {}, S = {}; c.forEach(function (x) { R[x.roomId] = 1; S[x.code || x.subject] = 1; }); return c.length + ' คาบ/สัปดาห์ · ' + Object.keys(S).length + ' รายวิชา' + (Object.keys(R).length > 1 ? ' · ' + Object.keys(R).length + ' ห้อง' : ''); }
  function termBar(d, kind) {
    var nx = d.next, cur = d.isNext ? nx : { term: d.term, year: d.year };
    var btn = function (on, next, label) { return '<button type="button" class="' + (on ? 'on' : '') + '" data-cvterm="' + (next ? 'n' : 'c') + '">' + label + '</button>'; };
    var seg = '';
    if (d.isNext) seg = '<div class="cv-seg2 sm">' + btn(false, false, 'ภาคเรียนที่ ' + esc(nx.term + '/' + nx.year) + ' (ใช้อยู่)') + btn(true, true, 'ภาคเรียนที่ ' + esc(d.term + '/' + d.year) + ' (ประกาศล่วงหน้า)') + '</div>';
    else if (nx && nx.n) seg = '<div class="cv-seg2 sm">' + btn(true, false, 'ภาคเรียนที่ ' + esc(d.term + '/' + d.year) + ' (ใช้อยู่)') + btn(false, true, 'ภาคเรียนที่ ' + esc(nx.term + '/' + nx.year) + ' (ประกาศล่วงหน้า)') + '</div>';
    else seg = '<span class="tt-pill">' + ic('fa-calendar-check') + ' ภาคเรียนที่ ' + esc(d.term + '/' + d.year) + '</span>';
    void cur;
    return '<div class="sb-bar"><h3 style="margin:0">' + ic((kind === 'room' ? 'fa-table-cells' : 'fa-chalkboard-user') + ' ui-icon') + ' ' + (kind === 'room' ? 'ตารางเรียน' : 'ตารางสอน') + '</h3>' + seg + '<span class="sb-sp"></span>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-cvre title="ดึงตารางล่าสุดจากเว็บเช็คชื่อ">' + ic('fa-rotate') + '</button><button type="button" class="btn btn-ghost btn-sm" data-cvx="png|' + kind + '">' + ic('fa-image') + ' บันทึกเป็นรูป</button><button type="button" class="btn btn-secondary btn-sm" data-cvx="pdf|' + kind + '">' + ic('fa-file-pdf') + ' PDF</button></div>';
  }
  async function showSched(kind, fade) {
    var k = s.next ? 'n' : 'c';
    if (!SCH[k]) { paint('<div class="card cv-load"><div class="loading">กำลังดึงตารางจากเว็บเช็คชื่อ...</div></div>', fade); try { await loadSch(s.next); } catch (e) { paint(err(e.message)); return; } if (CURK !== kind) return; fade = true; }
    var d = SCH[k], h = viewBanner('tt') + '<div class="card cv-card">' + termBar(d, kind);
    if (kind === 'room') {
      var R = d.rooms.filter(function (r) { return /^m\d_/.test(r.roomId); }), G = R.map(function (r) { return r.roomId.charAt(1); }).filter(function (g, i, a) { return a.indexOf(g) === i; });
      if (!R.length) { paint(h + '<p class="cb-mut">ยังไม่มีตารางเรียนในภาคเรียนนี้</p></div>', fade); return; }
      if (G.indexOf(String(s.grade)) === -1) s.grade = G[0];
      var RG = R.filter(function (r) { return r.roomId.charAt(1) === String(s.grade); });
      var rr = RG.filter(function (r) { return r.roomId === s.room; })[0] || RG[0]; s.room = rr.roomId;
      h += '<div class="cv-rowl"><b>ระดับชั้น</b><div class="cv-seg2 sm">' + G.map(function (g) { return '<button type="button" class="' + (String(s.grade) === g ? 'on' : '') + '" data-cvg="' + g + '">ม.' + g + '</button>'; }).join('') + '</div></div>' +
        '<div class="cv-rowl"><b>ห้อง</b><div class="cv-chips">' + RG.map(function (r) { return '<button type="button" class="cv-chip' + (r.roomId === s.room ? ' on' : '') + '" data-cvr="' + esc(r.roomId) + '">' + esc(r.roomName) + '</button>'; }).join('') + '</div></div>';
      var pid = ((rpYear(d.year) || {})[rr.roomId]) || '';
      h += liveBar(rr, d) + '<div class="cv-sheet wide" id="cvSheet"><div class="cv-sttl">ตารางเรียน ชั้น ' + esc(rr.roomName) + (pid ? ' · ' + esc(planName(pid, false)) : '') + ' · ภาคเรียนที่ ' + esc(d.term + '/' + d.year) + '</div><div class="cv-gw">' + gridHtml(rr.slots, 'room') + '</div><div class="cv-ft"><span>' + esc(stats(rr.slots)) + '</span><span>โรงเรียนบุ่งคล้านคร</span></div></div>';
    } else {
      var T = d.teachers.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'th'); }), all = [];
      d.rooms.forEach(function (r) { r.slots.forEach(function (x) { all.push(x); }); });
      var busy = {}; all.forEach(function (x) { (x.teachers || []).forEach(function (n) { busy[n] = (busy[n] || 0) + (x.system ? 0 : 1); }); });
      T = T.filter(function (t) { return busy[t.name] || t.hubId === V.me.id; });
      var me = T.filter(function (t) { return t.hubId === V.me.id; })[0] || T.filter(function (t) { return t.name === V.me.name; })[0];
      if (!T.length) { paint(h + '<p class="cb-mut">ยังไม่มีตารางสอนในภาคเรียนนี้</p></div>', fade); return; }
      if (!T.some(function (t) { return t.name === s.tch; })) s.tch = me ? me.name : T[0].name;
      var DP = T.map(function (t) { return t.dept || 'อื่น ๆ'; }).filter(function (g, i, a) { return a.indexOf(g) === i; }).sort(function (a, b) { return a.localeCompare(b, 'th'); });
      if (s.dept && DP.indexOf(s.dept) === -1) s.dept = '';
      var TL = T.filter(function (t) { return !s.dept || (t.dept || 'อื่น ๆ') === s.dept; });
      h += (d.limited ? '<p class="cb-mut" style="margin:6px 0">ตารางสอนของคุณ และครูพี่เลี้ยง</p>' : '<div class="cv-rowl"><b>กลุ่มสาระ</b><div class="cv-chips">' + '<button type="button" class="cv-chip' + (!s.dept ? ' on' : '') + '" data-cvd="">ทั้งหมด</button>' + DP.map(function (g) { return '<button type="button" class="cv-chip' + (s.dept === g ? ' on' : '') + '" data-cvd="' + esc(g) + '">' + esc(g) + '</button>'; }).join('') + '</div></div>') +
        '<div class="cv-rowl"><b>ครู</b><select class="sb-in" id="cvTch">' + (s.dept && TL.every(function (t) { return t.name !== s.tch; }) ? '<option value="" selected>— เลือกครู —</option>' : '') + TL.map(function (t) { return '<option value="' + esc(t.name) + '"' + (t.name === s.tch ? ' selected' : '') + '>' + esc(t.name) + (me && t.name === me.name ? ' (ฉัน)' : '') + ' · ' + (busy[t.name] || 0) + ' คาบ</option>'; }).join('') + '</select>' + (me && s.tch !== me.name ? '<button type="button" class="btn btn-ghost btn-sm" data-cvme>' + ic('fa-user') + ' ตารางของฉัน</button>' : '') + '</div>';
      var mine = all.filter(function (x) { return (x.teachers || []).indexOf(s.tch) !== -1; }), tt = T.filter(function (t) { return t.name === s.tch; })[0];
      h += '<div class="cv-sheet wide" id="cvSheet"><div class="cv-sttl">ตารางสอน ' + esc(s.tch) + (tt && tt.dept ? ' · ' + esc(tt.dept) : '') + ' · ภาคเรียนที่ ' + esc(d.term + '/' + d.year) + '</div><div class="cv-gw">' + gridHtml(mine, 'tch') + '</div><div class="cv-ft"><span>' + esc(stats(mine)) + '</span><span>โรงเรียนบุ่งคล้านคร</span></div></div>';
    }
    h += '<p class="cb-mut" style="margin:8px 0 0;font-size:.8rem">ข้อมูลจากเว็บเช็คชื่อ (ตารางที่ใช้อยู่) · ' + (kind === 'room' ? 'สีตามกลุ่มสาระ' : 'สีตามระดับชั้น') + '</p></div>';
    keep(); paint(h, fade);
  }

  // ---------- 2.40.1: ตรวจตารางที่ใช้อยู่กับโครงสร้างหลักสูตร (เฉพาะผู้ดูแล) — นับคาบตามรหัสวิชาจากตารางจริง ----------
  var LVT = 0;
  function liveCheck(room, d) {
    var pid = ((rpYear(d.year) || {})[room.roomId]) || '', x = rowsFor(room.roomId, d.year, d.term, pid);
    if (!x) return { none: true, plan: pid };
    var want = {}, nm = {}, have = {};
    x.rows.forEach(function (r) { if (r.k === 'x' || !r.c) return; var c = nc(r.c); want[c] = (want[c] || 0) + per(r.h); nm[c] = r.n; });
    room.slots.forEach(function (q) { if (q.system) return; var c = nc(q.code); if (!c) return; have[c] = (have[c] || 0) + 1; if (!nm[c]) nm[c] = q.subject; });
    var W = Object.keys(want), miss = W.filter(function (k) { return have[k] === undefined; }), extra = Object.keys(have).filter(function (k) { return want[k] === undefined; }), diff = W.filter(function (k) { return have[k] !== undefined && have[k] !== want[k]; });
    return { label: x.label, n: W.length, ok: W.length - miss.length - diff.length, miss: miss, extra: extra, diff: diff, want: want, have: have, nm: nm, pw: W.reduce(function (a, k) { return a + want[k]; }, 0), ph: Object.keys(have).reduce(function (a, k) { return a + have[k]; }, 0), good: !miss.length && !extra.length && !diff.length };
  }
  function liveBar(room, d) {
    if (!isMgr()) return '';
    if (!SL) { if (!LVT) { LVT = 1; loadStructs().then(function () { if (CURK === 'room') { el._h = ''; show('room'); } }).catch(function () { /* ข้าม */ }); } return ''; }
    var k = liveCheck(room, d), lst = function (a, f) { return a.slice(0, 5).map(f).join(' · ') + (a.length > 5 ? ' · อีก ' + (a.length - 5) : ''); };
    var btn = '<button type="button" class="btn btn-ghost btn-sm" data-cvchk>' + ic('fa-list-check') + ' ตรวจทุกห้อง</button>';
    if (k.none) return '<p class="tt-sck none">' + ic('fa-sitemap') + ' ยังไม่มีโครงสร้างหลักสูตรของห้องนี้ (' + esc(planName(k.plan, false)) + ' · ปี ' + esc(d.year) + ') ' + btn + '</p>';
    return '<div class="tt-sck ' + (k.good ? 'ok' : 'bad') + '">' + ic(k.good ? 'fa-circle-check' : 'fa-sitemap') + '<span><b>ตรวจกับโครงสร้าง ' + esc(k.label) + '</b> <small>(เห็นเฉพาะผู้ดูแล)</small> · ครบ ' + k.ok + '/' + k.n + ' วิชา · ' + k.ph + '/' + k.pw + ' คาบ' +
      (k.miss.length ? '<em class="m">ขาด: ' + esc(lst(k.miss, function (c) { return c + ' ' + (k.nm[c] || ''); })) + '</em>' : '') + (k.diff.length ? '<em class="d">คาบไม่ตรง: ' + esc(lst(k.diff, function (c) { return c + ' (มี ' + k.have[c] + ' ต้อง ' + k.want[c] + ')'; })) + '</em>' : '') + (k.extra.length ? '<em class="x">ไม่อยู่ในโครงสร้าง: ' + esc(lst(k.extra, function (c) { return c + ' ' + (k.nm[c] || ''); })) + '</em>' : '') + '</span>' + btn + '</div>';
  }
  async function liveAll() {
    var d = SCH[s.next ? 'n' : 'c']; if (!d) return;
    try { await loadStructs(); } catch (e) { showToast(e.message, true); return; }
    var R = d.rooms.filter(function (r) { return /^m\d_/.test(r.roomId); }).map(function (r) { return { r: r, k: liveCheck(r, d) }; });
    var nG = R.filter(function (o) { return !o.k.none && o.k.good; }).length, nB = R.filter(function (o) { return !o.k.none && !o.k.good; }).length, nN = R.filter(function (o) { return o.k.none; }).length;
    var m = document.createElement('div'); m.className = 'modal-backdrop';
    m.innerHTML = '<div class="modal-box modal-box-wide" style="text-align:left;max-width:900px"><button type="button" class="modal-close-x" data-x aria-label="ปิด">✕</button><h3>' + ic('fa-list-check') + ' ตารางที่ใช้อยู่ กับ โครงสร้างหลักสูตร · ภาคเรียนที่ ' + esc(d.term + '/' + d.year) + '</h3>' +
      '<div class="tt-tcs" style="margin:-2px 0 8px"><span class="sb-chip ok">' + ic('fa-check') + ' ตรง ' + nG + ' ห้อง</span><span class="sb-chip wt">' + ic('fa-triangle-exclamation') + ' ไม่ตรง ' + nB + ' ห้อง</span>' + (nN ? '<span class="sb-chip">ไม่มีโครงสร้าง ' + nN + ' ห้อง</span>' : '') + '<span class="sb-sp"></span><button type="button" class="btn btn-ghost btn-sm" data-lxls>' + ic('fa-file-excel') + ' ส่งออก</button></div>' +
      '<p class="cb-mut" style="margin:0 0 8px;font-size:.84rem">ข้อมูลจากตารางในเว็บเช็คชื่อ · นับคาบตามรหัสวิชา (รหัสเดียวกันหลายวิชา เช่น ดนตรี + นาฏศิลป์ = รวมกัน) · ไม่นับกิจกรรมพัฒนาผู้เรียน / คาบระบบ · กดชื่อห้องเพื่อดูตาราง</p>' +
      '<div class="sb-tw"><table class="sb-tb tt-sckt"><thead><tr><th>ห้อง</th><th>โครงสร้าง</th><th class="c">ครบ</th><th>ขาด</th><th>คาบไม่ตรง (มี/ต้อง)</th><th>ไม่อยู่ในโครงสร้าง</th><th class="c">คาบ</th></tr></thead><tbody>' +
      R.map(function (o) { var k = o.k, rl = '<button type="button" class="tt-rlink" data-go="' + esc(o.r.roomId) + '">' + esc(o.r.roomName) + '</button>'; if (k.none) return '<tr class="none"><td>' + rl + '</td><td colspan="6" class="cb-mut">ยังไม่มีโครงสร้าง (' + esc(planName(k.plan, false)) + ')</td></tr>'; return '<tr class="' + (k.good ? 'ok' : 'bad') + '"><td>' + rl + '</td><td>' + esc(k.label) + '</td><td class="c">' + k.ok + '/' + k.n + (k.good ? ' ' + ic('fa-check') : '') + '</td><td>' + esc(k.miss.join(', ')) + '</td><td>' + esc(k.diff.map(function (c) { return c + ' (' + k.have[c] + '/' + k.want[c] + ')'; }).join(', ')) + '</td><td>' + esc(k.extra.join(', ')) + '</td><td class="c">' + k.ph + '/' + k.pw + '</td></tr>'; }).join('') +
      '</tbody></table></div><div class="modal-actions"><button type="button" class="btn btn-ghost btn-close" data-x>ปิด</button></div></div>';
    document.body.appendChild(m); showModalEl(m);
    var close = function () { hideModalEl(m); setTimeout(function () { m.remove(); }, 300); };
    m.addEventListener('click', function (e) {
      var g = e.target.closest('[data-go]');
      if (e.target.closest('[data-lxls]')) { downloadBlob(buildXlsx('ตรวจโครงสร้าง', ['ห้อง', 'โครงสร้าง', 'ผล', 'ครบ (วิชา)', 'ขาด', 'คาบไม่ตรง (มี/ต้อง)', 'ไม่อยู่ในโครงสร้าง', 'คาบที่มี', 'คาบตามโครงสร้าง'], R.map(function (o) { var k = o.k; return k.none ? [o.r.roomName, 'ไม่มีโครงสร้าง', '', '', '', '', '', '', ''] : [o.r.roomName, k.label, k.good ? 'ตรง' : 'ไม่ตรง', k.ok + '/' + k.n, k.miss.map(function (c) { return c + ' ' + (k.nm[c] || ''); }).join(', '), k.diff.map(function (c) { return c + ' (' + k.have[c] + '/' + k.want[c] + ')'; }).join(', '), k.extra.map(function (c) { return c + ' ' + (k.nm[c] || ''); }).join(', '), k.ph, k.pw]; }), [9, 22, 8, 10, 40, 26, 34, 9, 12], 'ตรวจตารางที่ใช้อยู่กับโครงสร้างหลักสูตร · ภาคเรียนที่ ' + d.term + '/' + d.year), 'ตรวจโครงสร้าง-' + d.term + '-' + d.year + '.xlsx'); return; }
      if (e.target.closest('[data-x]') || g) close();
      if (g) { s.room = g.getAttribute('data-go'); s.grade = s.room.charAt(1); show('room'); }
    });
  }

  // ---------- บันทึกเป็นรูป / PDF (A4 · ธีมสว่างเสมอ · ย่อให้พอดี 1 หน้า) ----------
  async function exportSheet(kind, what, btn) {
    var sh = document.getElementById('cvSheet'); if (!sh) return;
    var land = what !== 'struct', PW = land ? 1062 : 733, PH = land ? 733 : 1062, FW = land ? 1120 : 900;
    var styles = Array.prototype.map.call(document.querySelectorAll('link[rel="stylesheet"]'), function (l) { return '<link rel="stylesheet" href="' + l.href + '">'; }).join('');
    var tv = document.getElementById('bnkahThemeVars'), base = location.href.replace(/[^/]*([?#].*)?$/, '');
    var html = '<!doctype html><html lang="th" data-theme="light"><head><meta charset="utf-8"><base href="' + base + '">' + styles + (tv ? '<style>' + tv.textContent + '</style>' : '') +
      '<style>html,body{margin:0;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}.pg{width:' + PW + 'px;height:' + PH + 'px;overflow:hidden;background:#fff}.fit{width:' + FW + 'px;transform-origin:top left;padding:8px;box-sizing:border-box}.cv-sheet{margin:0;animation:none}.cv-sheet .cv-gw{overflow:visible}table.cv-grid{min-width:0}.cv-stamp{display:flex;justify-content:space-between;font-size:12px;color:#475569;margin-top:6px}</style></head><body><div class="pg" id="pg"><div class="fit" id="fit">' + sh.outerHTML +
      '<div class="cv-stamp"><span>พิมพ์เมื่อ ' + esc(formatDateThai(todayYmd())) + '</span><span>BNKAcademicHub · หลักสูตรสถานศึกษา</span></div></div></div></body></html>';
    if (btn) btn.disabled = true;
    var fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + (Math.max(PW, FW) + 40) + 'px;height:' + (PH + 400) + 'px;border:0;';
    document.body.appendChild(fr);
    try {
      var dd = fr.contentWindow.document; dd.open(); dd.write(html); dd.close();
      await new Promise(function (res) { var go = function () { (dd.fonts && dd.fonts.ready ? dd.fonts.ready : Promise.resolve()).then(function () { setTimeout(res, 160); }); }; if (dd.readyState === 'complete') go(); else fr.contentWindow.addEventListener('load', go); });
      shrink(dd);
      var f = dd.getElementById('fit'), sc = Math.min(PW / f.scrollWidth, PH / f.scrollHeight, 1); f.style.transform = 'scale(' + sc + ')';
      var pg = dd.getElementById('pg'); if (kind === 'png') { pg.style.width = Math.ceil(f.scrollWidth * sc) + 'px'; pg.style.height = Math.ceil(f.scrollHeight * sc) + 'px'; }
      await loadScriptOnce('assets/html2canvas.min.js');
      var canvas = await html2canvas(pg, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true, windowWidth: Math.max(PW, FW) + 40 });
      var ttl = (sh.querySelector('.cv-sttl') || {}).textContent || 'ตาราง', name = ttl.replace(/[\\/:*?"<>|·]+/g, ' ').replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 90);
      if (kind === 'png') { var a = document.createElement('a'); a.href = canvas.toDataURL('image/png'); a.download = name + '.png'; document.body.appendChild(a); a.click(); a.remove(); showToast('บันทึกรูปแล้ว'); }
      else {
        await loadScriptOnce('assets/jspdf.umd.min.js');
        var W = land ? 297 : 210, H = land ? 210 : 297, pdf = new window.jspdf.jsPDF({ orientation: land ? 'landscape' : 'portrait', unit: 'mm', format: 'a4', compress: true });
        var w = W - 16, hh = w * canvas.height / canvas.width; if (hh > H - 16) { hh = H - 16; w = hh * canvas.width / canvas.height; }
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', (W - w) / 2, 8, w, hh); downloadBlob(pdf.output('blob'), name + '.pdf'); showToast('ดาวน์โหลด PDF แล้ว');
      }
    } catch (e) { showToast('สร้างไฟล์ไม่สำเร็จ: ' + e.message, true); }
    finally { fr.remove(); if (btn) btn.disabled = false; }
  }

  // ---------- เหตุการณ์ ----------
  var CURK = '';
  function show(k, fade) { CURK = k; if (k === 'struct') showStruct(fade); else showSched(k === 'room' ? 'room' : 'tch', fade); }
  function bind() {
    el.addEventListener('click', async function (e) {
      var t;
      if ((t = e.target.closest('[data-cvx]'))) { var a = t.getAttribute('data-cvx').split('|'); exportSheet(a[0], a[1], t); return; }
      if (e.target.closest('[data-cvre]')) { var k0 = s.next ? 'n' : 'c'; delete SCH[k0]; try { await loadSch(s.next, true); } catch (x) { showToast(x.message, true); } show(CURK); return; }
      if ((t = e.target.closest('[data-cvterm]'))) { s.next = t.getAttribute('data-cvterm') === 'n'; show(CURK, true); return; }
      if ((t = e.target.closest('[data-cvg]'))) { s.grade = t.getAttribute('data-cvg'); s.room = ''; show(CURK); return; }
      if ((t = e.target.closest('[data-cvr]'))) { s.room = t.getAttribute('data-cvr'); show(CURK); return; }
      if ((t = e.target.closest('[data-cvd]'))) { s.dept = t.getAttribute('data-cvd'); show(CURK); return; }
      if (e.target.closest('[data-cvme]')) { s.tch = ''; s.dept = ''; show(CURK); return; }
      // โครงสร้าง
      if ((t = e.target.closest('[data-scoh]'))) { s.coh = t.getAttribute('data-scoh'); s.sid = ''; s.yi = defYi(s.coh); keep(); showStruct(); return; }
      if (e.target.closest('[data-sdone]')) { s.done = !s.done; showStruct(); return; }
      if ((t = e.target.closest('[data-slvl]'))) { s.lvl = t.getAttribute('data-slvl'); s.sid = ''; keep(); showStruct(); return; }
      if (e.target.closest('[data-cvchk]')) { liveAll(); return; }
      if ((t = e.target.closest('[data-splan]'))) { s.plan = t.getAttribute('data-splan'); s.sid = ''; keep(); showStruct(); return; }
      if ((t = e.target.closest('[data-ssid]'))) { s.sid = t.getAttribute('data-ssid'); keep(); showStruct(); return; }
      if ((t = e.target.closest('[data-syi]'))) { s.yi = t.getAttribute('data-syi'); keep(); showStruct(); return; }
      if (e.target.closest('[data-sxls]')) { var xx = curStruct(); if (xx) structXlsx(xx); return; }
      if (!isMgr()) return;
      if (e.target.closest('[data-simp]')) { importStruct(); return; }
      if (e.target.closest('[data-smerge]')) { var xm = curStruct(), dd0 = dupsOf(xm); if (dd0.length < 2) return; var mg = clone(dd0[0]); dd0.slice(1).forEach(function (o) { mergeInto(mg, o); }); var rmg = await withProgress('กำลังรวมโครงสร้าง', function () { return apiCall('ttStructSave', { item: mg }); }, { successLabel: 'รวมแล้ว' }); if (rmg.ok) { SL = rmg.data.list || []; SLAT = Date.now(); s.sid = mg.id; showStruct(); } return; }
      if (e.target.closest('[data-snew]')) { startEdit({ id: '', plan: s.plan || (plans()[0] ? plans()[0].id : ''), cohort: String(thYear()), lvl: s.lvl, name: '', data: { years: emptyYears() } }, true); return; }
      if (e.target.closest('[data-sedit]')) { var x1 = curStruct(); if (x1) startEdit(x1, false); return; }
      if (e.target.closest('[data-scopy]')) { var x2 = curStruct(); if (!x2) return; var mx = SL.filter(function (o) { return o.plan === x2.plan && o.lvl === x2.lvl; }).reduce(function (a, o) { return Math.max(a, +o.cohort); }, +x2.cohort); var c2 = clone(x2); c2.id = ''; c2.cohort = String(mx + 1); startEdit(c2, true); showToast('คัดลอกแล้ว — ตรวจรุ่น / แก้วิชาที่เปลี่ยน แล้วกดบันทึก'); return; }
      if (e.target.closest('[data-sdelst]')) { var x3 = curStruct(); if (!x3) return; if (!(await askConfirm('ลบโครงสร้าง <b>' + esc(planName(x3.plan)) + ' รุ่น ' + esc(x3.cohort) + '</b>? (ลบแล้วกู้คืนไม่ได้ · ส่งออกเก็บไว้ก่อนได้)', 'ลบโครงสร้าง'))) return; var rd = await withProgress('กำลังลบ', function () { return apiCall('ttStructDel', { id: x3.id }); }, { successLabel: 'ลบแล้ว' }); if (rd.ok) { SL = rd.data.list || []; s.sid = ''; showStruct(); } return; }
      if (s.edit) {
        var E = s.edit, Yr = E.x.data.years[s.yi];
        if (e.target.closest('[data-scancel]')) { if (E.dirty && !(await askConfirm('ยกเลิกการแก้ไข? (ที่แก้ไว้จะหาย)', 'ยกเลิกการแก้ไข'))) return; s.edit = null; showStruct(true); return; }
        if (e.target.closest('[data-ssave]')) { saveEdit(); return; }
        if ((t = e.target.closest('[data-sadd]'))) { var aa = t.getAttribute('data-sadd').split('|'), L0 = Yr[aa[0]], at = -1; L0.forEach(function (r, i) { if (r.k === aa[1]) at = i; }); L0.splice(at === -1 ? (aa[1] === 'b' ? 0 : L0.length) : at + 1, 0, { c: '', n: '', cr: aa[1] === 'x' ? 0 : 1, h: 40, k: aa[1] }); E.dirty = true; showStruct(); var ins = el.querySelectorAll('[data-ri^="' + aa[0] + '|"] [data-sf="c"]'); void ins; return; }
        if ((t = e.target.closest('[data-spick]'))) { var pk = t.getAttribute('data-spick').split('|'); await ensureCat(); if (!CATC) { showToast('โหลดคลังรายวิชาไม่ได้', true); return; } pickCat(pk[0], pk[1]); return; }
        if ((t = e.target.closest('[data-scat]'))) { var sa = t.getAttribute('data-scat').split('|'), rw = Yr[sa[0]][+sa[1]]; if (!rw || !nc(rw.c)) return; var it = catItem(Object.assign({}, rw, { c: nc(rw.c) }), sa[0], startOf(E.x.lvl) + +s.yi - 1); var ra = await withProgress('กำลังเพิ่มลงคลังรายวิชา', function () { return addToCat([it]); }, { successLabel: 'เพิ่ม ' + it.code + ' ลงคลังแล้ว' }); if (ra.ok) showStruct(); return; }
        if ((t = e.target.closest('[data-sdel]'))) { var dd = t.getAttribute('data-sdel').split('|'); Yr[dd[0]].splice(+dd[1], 1); E.dirty = true; showStruct(); return; }
      }
    });
    el.addEventListener('change', async function (e) {
      var t = e.target, v;
      if (t.id === 'cvTch') { if (t.value) { s.tch = t.value; show(CURK); } return; }
      if ((v = t.getAttribute('data-vis'))) { var on = t.checked, o = {}; o[v] = on; var r = await withProgress(on ? 'กำลังเปิดให้ครูดู' : 'กำลังปิด', function () { return apiCall('ttViewCfg', o); }, { successLabel: on ? 'เปิดให้ครูดูแล้ว' : 'ปิดแล้ว' }); if (r.ok) { V.viewStruct = r.data.viewStruct; V.viewTT = r.data.viewTT; } else t.checked = !on; show(CURK); return; }
      if (!s.edit) return;
      var E = s.edit;
      if ((v = t.getAttribute('data-se'))) { E.x[v] = String(t.value).trim(); E.dirty = true; if (v === 'lvl' || v === 'plan') showStruct(); else paintDirty(); return; }
      var tr = t.closest('[data-ri]'), f = t.getAttribute('data-sf'); if (!tr || !f) return;
      var a = tr.getAttribute('data-ri').split('|'), row = E.x.data.years[s.yi][a[0]][+a[1]]; if (!row) return;
      row[f] = f === 'cr' || f === 'h' ? Math.max(0, num(t.value)) : clean(t.value); if (f === 'c') { row.c = row.c.replace(/\s+/g, ''); var cc = catOf(row.c); if (cc) { if (!row.n) row.n = cc.name; if (!num(row.cr) && row.k !== 'x') row.cr = +cc.credits || 0; if (!num(row.h)) row.h = (+cc.n || 1) * 20; } E.dirty = true; showStruct(); return; }
      E.dirty = true; if (f === 'h' || f === 'cr') showStruct(); else paintDirty();
    });
  }
  function paintDirty() { var b = el.querySelector('.cv-edit .sb-bar'); if (b && !b.querySelector('.sb-chip.wt')) { var c = document.createElement('span'); c.className = 'sb-chip wt'; c.innerHTML = ic('fa-pen') + ' ยังไม่บันทึก'; b.appendChild(c); } }
  return {
    init: function (v, node, nav) { V = v; el = node; onNav = nav || null; bind(); if (window.BackNav) BackNav.dirty(function () { return !!(s.edit && s.edit.dirty); }, 'โครงสร้างหลักสูตรที่แก้ยังไม่ได้บันทึก ออกจากหน้านี้เลยไหม?'); },
    show: show,
    editing: function () { return !!(s.edit && s.edit.dirty); },
    cancelEdit: function () { s.edit = null; },
    setPlans: function (p, rp) { if (!V) return; if (p) V.plans = p; if (rp) V.roomPlans = rp; },
    ensure: function () { return loadStructs(); },
    rowsFor: rowsFor, per: per, readBook: readBook, clean: clean, codeOk: codeOk, planName: planName,
    list: function () { return SL || []; }
  };
})();
