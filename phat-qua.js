/* Mục Phát quà Tết 2027: tiến độ từng sale, danh sách khách, bàn giao quà giữa kho và sale.
   Dữ liệu nằm trong Google Sheet, đọc và ghi qua Apps Script; tệp này không chứa dữ liệu khách.
   Dùng: await PQ.start({api, user, pass, toast, ma}) rồi PQ.render(phần_tử). */
window.PQ = (() => {
const h = x => String(x ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const VIP = ['VIP 1', 'VIP 2', 'VIP 3', 'VIP 4', 'VIP 5'], Z = () => [0, 0, 0, 0, 0];
const sum = a => a.reduce((x, y) => x + y, 0), cong = (a, b, k = 1) => a.map((x, i) => x + k * b[i]);
const dm = d => /^\d{4}-/.test(d) ? d.slice(8, 10) + '/' + d.slice(5, 7) : d;
const gio = d => d ? d.slice(11, 16) + ' ' + dm(d) : '';
const mota = sl => VIP.map((t, i) => sl[i] ? `${sl[i]} ${t}` : '').filter(Boolean).join(', ') || '0 set';
const khongDau = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const ico = (n, c) => `<span class="ic ${c}"><svg class="i"><use href="#i-${n}"/></svg></span>`;
const TABS = [['tq', 'Tổng quan'], ['kh', 'Khách'], ['bg', 'Bàn giao'], ['nk', 'Nhật ký']];
const TT = ['Quá lịch', 'Hôm nay', 'Sắp tới', 'Chưa có lịch', 'Đã giao', 'Chưa gửi', 'Đã gửi', 'Thiếu ảnh', 'Kiểm tra địa chỉ'];
const LOC0 = { q: '', sale: '', ht: '', tt: '', tinh: '' };
let S = null, goi, toast = () => {}, root = null, dlg, tab = 'tq', loc = { ...LOC0 }, hien = 50, ban = false, hen;

// ---------- Kết nối ----------
/** Khóa gửi lên máy chủ được suy ra từ mật khẩu; mật khẩu không rời khỏi máy. */
async function khoa(user, pass) {
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: e.encode('phat-qua-2027|' + user), iterations: 150000, hash: 'SHA-256' }, k, 256);
  return btoa(String.fromCharCode(...new Uint8Array(b)));
}
function quaMang(api, user, pass, ma) {
  const k = khoa(user, pass);
  return async (action, p) => {
    const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ u: user, k: await k, a: action, p: p || {}, m: ma }) });
    if (!r.ok) throw new Error('Không kết nối được Google Sheet, thử lại sau.');
    const j = await r.json();
    if (!j.ok) throw Object.assign(new Error(j.error), { kichHoat: j.kichHoat });
    ma = undefined;
    return j;
  };
}
async function start(o) {
  toast = o.toast || toast;
  goi = o.goi || quaMang(o.api, o.user, o.pass, o.ma);
  S = (await goi('state')).state;
  clearInterval(hen);
  hen = setInterval(tai, 60000);
}
async function tai() {
  if (document.hidden || ban || !root?.isConnected || dlg?.open) return;
  try { const r = await goi('state'); if (ban || dlg?.open) return; S = r.state; if (tab === 'kh') veDs(); else ve(); } catch { /* lần sau thử lại */ }
}

/** Màn hình nhập mã kích hoạt, chỉ hiện ở lần đầu của mỗi tài khoản. */
function kichHoat(V, o, xong) {
  V.innerHTML = `<div class="eb">Quà Tết 2027, Miền Bắc</div><h1 class="h1">Kích hoạt mục Phát quà</h1><p class="lead">Tài khoản ${h(o.user)} mở mục này lần đầu. Nhập mã kích hoạt; quản lý xem mã ở tab Phan_quyen trong Google Sheet.</p>
  <form class="pq card kh"><label>Mã kích hoạt<input name="ma" required autocomplete="off" autocapitalize="characters"></label><button class="xb">Kích hoạt</button><p class="wn" role="alert"></p></form>`;
  const f = V.querySelector('form');
  f.onsubmit = async e => {
    e.preventDefault();
    const b = f.querySelector('button'); b.disabled = true;
    try { await start({ ...o, ma: f.ma.value }); xong(); } catch (x) { f.querySelector('.wn').textContent = x.message; b.disabled = false; }
  };
}

// ---------- Tính toán ----------
const vtp = k => k.ht === 'Gửi VTP';
/** Quà giao trực tiếp của một sale, tính riêng từng hạng VIP. */
function kho(sale) {
  let can = Z(), giao = Z(), nhan = Z(), cho = Z();
  for (const k of S.kh) if (k.sale === sale && !vtp(k)) { can = cong(can, k.sl); if (k.ngay) giao = cong(giao, k.sl); }
  for (const p of S.phieu) if (p.sale === sale) {
    if (p.tt === 'Đã nhận') nhan = cong(nhan, p.nhan, p.loai === 'Trả kho' ? -1 : 1);
    if (p.tt === 'Chờ xác nhận' && p.loai === 'Giao sale') cho = cong(cho, p.sl);
  }
  return { can, giao, nhan, cho,
    giu: nhan.map((n, i) => Math.max(0, n - giao[i])), thieu: giao.map((n, i) => Math.max(0, n - nhan[i])),
    con: can.map((n, i) => Math.max(0, n - Math.max(nhan[i], giao[i]) - cho[i])) };
}
function tinhTrang(k) {
  if (k.ngay) return vtp(k) ? 'Đã gửi' : 'Đã giao';
  if (vtp(k)) return 'Chưa gửi';
  if (!k.tuyen) return 'Chưa có lịch';
  return k.tuyen < S.homNay ? 'Quá lịch' : k.tuyen === S.homNay ? 'Hôm nay' : 'Sắp tới';
}
const canKiemTra = k => /kiểm tra|chưa xác định|không hợp lệ|bổ sung/i.test(k.gc) || k.ktra;
const choLau = p => p.tt === 'Chờ xác nhận' && Date.now() - Date.parse(p.tao) > 2 * 864e5;
const lech = p => p.tt === 'Đã nhận' && p.sl.some((n, i) => n !== p.nhan[i]);
const xacNhanDuoc = p => p.tt === 'Chờ xác nhận' && (S.me.vai === 'Quản lý' || (p.loai === 'Trả kho' ? S.me.vai === 'Kho' : S.me.vai === 'Sale'));
const huyDuoc = p => p.tt === 'Chờ xác nhận' && (S.me.vai === 'Quản lý' || (p.loai === 'Trả kho' ? S.me.vai === 'Sale' : S.me.vai === 'Kho'));
const ghiDuoc = k => vtp(k) || S.me.vai !== 'Kho';
const thanh = a => { const t = sum(a) || 1; return `<div class="mbar" aria-hidden="true">${a.map((n, i) => `<i class="p${i + 1}" style="width:${n / t * 100}%"></i>`).join('')}</div>`; };

// ---------- Màn hình ----------
function tongQuan() {
  const M = S.sales.map(s => ({ s, ...kho(s) })), T = k => sum(M.map(m => sum(m[k])));
  const v = S.kh.filter(vtp), vg = sum(v.filter(k => k.ngay).map(k => k.set)), vt = sum(v.map(k => k.set));
  const tong = sum(S.kh.map(k => k.set)), den = T('giao') + vg, con = T('con') + vt - vg, pt = tong ? Math.round(den / tong * 1000) / 10 : 0;
  const dem = t => S.kh.filter(k => tinhTrang(k) === t).length;
  const viec = [
    [dem('Quá lịch'), 'Khách đã qua ngày tuyến mà chưa ghi nhận giao', 'tt:Quá lịch'], [dem('Hôm nay'), 'Khách có lịch tuyến hôm nay', 'tt:Hôm nay'],
    [S.phieu.filter(xacNhanDuoc).length, 'Phiếu bàn giao chờ xác nhận', 'bg'], [S.phieu.filter(choLau).length, 'Phiếu chờ xác nhận quá 2 ngày', 'bg'],
    [S.phieu.filter(lech).length, 'Phiếu có số thực nhận khác số giao', 'bg'], [T('thieu'), 'Set đã giao khách nhưng chưa có phiếu kho giao sale', 'bg'],
    [S.kh.filter(k => tinhTrang(k) === 'Đã giao' && !k.anh).length, 'Khách đã giao nhưng chưa có ảnh xác nhận', 'tt:Thiếu ảnh'],
    [S.kh.filter(k => !k.ngay && canKiemTra(k)).length, 'Khách có địa chỉ cần sale kiểm tra lại', 'tt:Kiểm tra địa chỉ']].filter(x => x[0]);
  const tuyen = {};
  for (const k of S.kh) if (k.tuyen && !vtp(k)) { const t = tuyen[k.tuyen] ??= { n: 0, g: 0, s: new Set, tinh: new Set }; t.n += k.set; if (k.ngay) t.g += k.set; t.s.add(k.sale.split(' ').pop()); t.tinh.add(k.tinh); }
  const o = (t, n, ct, i, c) => `<div class="stat"><div class="hd">${t}${ico(i, c)}</div><b>${n}<small>set</small></b><span class="c">${ct}</span></div>`;
  return `<div class="grid g4">${o('Quà theo kế hoạch', tong, S.kh.length + ' khách', 'gift', 't')}${o('Kho còn phải xuất', con, 'Gồm cả quà gửi VTP', 'store', 'g')}${o('Chờ sale nhận', T('cho'), 'Kho đã giao, chờ xác nhận', 'clock', 'a')}${o('Sale đang giữ', T('giu'), 'Đã nhận, còn phải giao khách', 'users', 'b')}</div>
  <div class="sp"></div><div class="grid g2" style="align-items:start"><div class="prog"><div class="row1"><span class="ebs">Tiến độ phát quà</span></div><div class="mid"><div><div class="pct">${String(pt).replace('.', ',')}<small>%</small></div><div class="cap">quà đã đến khách hoặc đã gửi VTP</div></div></div>${thanh([den, T('giu'), T('cho'), con])}<div class="pf"><span><b>${den}</b> / ${tong} set</span><span><b>${S.kh.filter(k => k.ngay).length}</b> / ${S.kh.length} khách</span></div></div>
  <div class="card"><div class="ct"><h3>Cần xử lý</h3></div>${viec.map(x => `<button class="todo" data-loc="${x[2]}"><span>${x[1]}</span><b>${x[0]}</b></button>`).join('') || '<p class="gp">Không có việc tồn.</p>'}</div></div>
  <div class="sp"></div><div class="card"><div class="ct"><h3>Tình hình từng sale</h3></div><div class="leg" style="margin:0 0 14px">${['Đã giao khách', 'Sale đang giữ', 'Chờ sale nhận', 'Kho còn phải xuất'].map((t, i) => `<span><i class="p${i + 1}"></i>${t}</span>`).join('')}</div>
  ${M.map(m => {
    const a = v.filter(k => k.sale === m.s), c = sum(m.can), tre = S.kh.filter(k => k.sale === m.s && tinhTrang(k) === 'Quá lịch').length;
    return `<div class="sale"><div class="hd"><h4>${h(m.s)}</h4><span>Giao trực tiếp <b>${sum(m.giao)}/${c}</b> set (${c ? Math.round(sum(m.giao) / c * 100) : 0}%)</span></div>${thanh([sum(m.giao), sum(m.giu), sum(m.cho), sum(m.con)])}
    <div class="kv"><span>Đã nhận từ kho <b>${sum(m.nhan)}</b></span><span>Đang giữ <b>${sum(m.giu)}</b></span><span>Chờ nhận <b>${sum(m.cho)}</b></span><span>Kho còn phải xuất <b>${sum(m.con)}</b></span><span>Gửi VTP <b>${sum(a.filter(k => k.ngay).map(k => k.set))}/${sum(a.map(k => k.set))}</b></span>${tre ? `<span class="wn">Quá lịch ${tre} khách</span>` : ''}<button class="lk" data-loc="sale:${h(m.s)}">Xem khách</button></div></div>`;
  }).join('')}</div>
  <div class="sp"></div><div class="grid g2" style="align-items:start"><div class="card"><div class="ct"><h3>Theo hạng quà</h3></div><table><thead><tr><th>Hạng</th><th>Tổng</th><th>Sale đã nhận</th><th>Đã phát</th></tr></thead><tbody>${VIP.map((t, i) => `<tr><td>${t}</td><td>${sum(S.kh.map(k => k.sl[i]))}</td><td>${sum(M.map(m => m.nhan[i]))}</td><td>${sum(S.kh.filter(k => k.ngay).map(k => k.sl[i]))}</td></tr>`).join('')}</tbody></table></div>
  <div class="card"><div class="ct"><h3>Lịch tuyến đi tỉnh</h3></div><table><thead><tr><th>Ngày</th><th>Sale</th><th>Đã giao</th></tr></thead><tbody>${Object.keys(tuyen).sort().map(d => { const t = tuyen[d]; return `<tr><td><b>${dm(d)}</b> <span class="gp">${h([...t.tinh].join(', '))}</span></td><td>${h([...t.s].join(', '))}</td><td class="${d < S.homNay && t.g < t.n ? 'wn' : ''}">${t.g}/${t.n}</td></tr>`; }).join('') || '<tr><td colspan="3">Chưa có lịch tuyến.</td></tr>'}</tbody></table></div></div>`;
}
function locKhach() {
  const q = khongDau(loc.q.trim());
  return S.kh.filter(k => (!loc.sale || k.sale === loc.sale) && (!loc.ht || k.ht === loc.ht) && (!loc.tinh || k.tinh === loc.tinh)
    && (!loc.tt || (loc.tt === 'Thiếu ảnh' ? tinhTrang(k) === 'Đã giao' && !k.anh : loc.tt === 'Kiểm tra địa chỉ' ? !k.ngay && canKiemTra(k) : tinhTrang(k) === loc.tt))
    && (!q || khongDau([k.ma, k.ten, k.dc, k.sdt, k.vd].join(' ')).includes(q)))
    .sort((a, b) => !!a.ngay - !!b.ngay || (a.tuyen || '9').localeCompare(b.tuyen || '9') || a.tinh.localeCompare(b.tinh, 'vi'));
}
const chon = (id, nhan, ds) => `<select data-f="${id}" aria-label="${nhan}"><option value="">${nhan}</option>${ds.map(x => `<option ${loc[id] === x ? 'selected' : ''}>${h(x)}</option>`).join('')}</select>`;
const danhSach = () => `<div class="card"><div class="srch" style="margin:0"><svg class="i"><use href="#i-search"/></svg><input data-f="q" type="search" placeholder="Tìm tên, mã khách, địa chỉ, SĐT" aria-label="Tìm khách nhận quà" value="${h(loc.q)}"></div>
  <div class="f">${chon('sale', 'Tất cả sale', S.sales)}${chon('ht', 'Mọi hình thức', ['Trực tiếp', 'Gửi VTP'])}${chon('tt', 'Mọi tình trạng', TT)}${chon('tinh', 'Mọi khu vực', [...new Set(S.kh.map(k => k.tinh))].sort((a, b) => a.localeCompare(b, 'vi')))}</div></div><div class="sp"></div><div class="card" data-ds></div>`;
function veDs() {
  const a = locKhach();
  root.querySelector('[data-ds]').innerHTML = `<p class="gp" style="margin:0 0 10px">${a.length} khách, ${sum(a.map(k => k.set))} set</p>` + a.slice(0, hien).map(k => {
    const t = tinhTrang(k), nut = !ghiDuoc(k) ? '' : k.ngay ? `<button class="lk" data-huy="${h(k.ma)}">Hủy ghi nhận</button>` : `<button class="xb" data-giao="${h(k.ma)}">${vtp(k) ? 'Ghi gửi VTP' : 'Ghi đã giao'}</button>`;
    return `<article class="row"><div><h4>${h(k.ten)}</h4><div class="gp">${h(k.ma)} · ${h(k.tinh)} · ${h(k.sale)}</div>${k.gc ? `<div class="wn">${h(k.gc)}</div>` : ''}</div>
    <div><span class="st ${t === 'Quá lịch' ? 'off' : t === 'Hôm nay' ? 'mid' : 'on'}">${t}${k.ngay ? ' ' + dm(k.ngay) : k.tuyen && !vtp(k) ? ' ' + dm(k.tuyen) : ''}</span> <b>${h(mota(k.sl))}</b> <span class="gp">${h(k.ht)}</span>
    <div class="gp">${h([k.dc, k.sdt, k.nguoi && 'Người nhận: ' + k.nguoi, k.vd && 'Vận đơn: ' + k.vd].filter(Boolean).join(' · '))}</div></div>
    <div class="b">${k.anh ? `<button class="lk" data-anh="${h(k.ma)}">Xem ảnh</button>` : ''}${nut}</div></article>`;
  }).join('') + (a.length > hien ? `<button class="more" data-them>Xem thêm ${Math.min(50, a.length - hien)} khách</button>` : a.length ? '' : '<p class="gp">Không có khách nào khớp bộ lọc.</p>');
}
function banGiao() {
  const ds = [...S.phieu].reverse(), cho = ds.filter(p => p.tt === 'Chờ xác nhận'), xong = ds.filter(p => p.tt !== 'Chờ xác nhận');
  const phieu = p => `<article class="row"><div><h4>${h(p.id)} · ${p.loai === 'Trả kho' ? h(p.sale) + ' trả kho' : 'Kho giao ' + h(p.sale)}</h4><div class="gp">Lập ${gio(p.tao)} bởi ${h(p.nguoiTao)}${p.luc ? `, xác nhận ${gio(p.luc)} bởi ${h(p.nguoiXN)}` : ''}</div></div>
    <div><span class="st ${choLau(p) || lech(p) ? 'off' : p.tt === 'Đã nhận' ? 'on' : 'mid'}">${lech(p) ? 'Lệch số' : h(p.tt)}</span> <b>${sum(p.sl)} set</b> <span class="gp">${h(mota(p.sl))}</span>${lech(p) ? `<div class="wn">Thực nhận ${sum(p.nhan)} set: ${h(mota(p.nhan))}</div>` : ''}${p.gc ? `<div class="gp">${h(p.gc)}</div>` : ''}</div>
    <div class="b">${huyDuoc(p) ? `<button class="lk" data-hp="${h(p.id)}">Hủy phiếu</button>` : ''}${xacNhanDuoc(p) ? `<button class="xb" data-xn="${h(p.id)}">Xác nhận nhận quà</button>` : ''}</div></article>`;
  return `<div class="card"><div class="ct"><h3>Quà sale đang giữ</h3></div><div class="scroll"><table><thead><tr><th>Sale</th>${VIP.map(t => `<th>${t}</th>`).join('')}<th>Đang giữ</th><th>Còn phải nhận</th></tr></thead><tbody>${S.sales.map(s => { const m = kho(s); return `<tr><td>${h(s)}</td>${m.giu.map(n => `<td>${n}</td>`).join('')}<td><b>${sum(m.giu)}</b></td><td>${sum(m.con)}</td></tr>`; }).join('')}</tbody></table></div>
  <div class="acts">${S.me.vai !== 'Sale' ? '<button class="xb" data-lap="Giao sale">Lập phiếu kho giao sale</button>' : ''}${S.me.vai !== 'Kho' ? '<button class="xb ghost" data-lap="Trả kho">Lập phiếu sale trả kho</button>' : ''}</div></div>
  <div class="sp"></div><div class="card"><div class="ct"><h3>Chờ xác nhận (${cho.length})</h3></div>${cho.map(phieu).join('') || '<p class="gp">Không có phiếu nào đang chờ.</p>'}</div>
  <div class="sp"></div><div class="card"><div class="ct"><h3>Đã xử lý (${xong.length})</h3></div>${xong.map(phieu).join('') || '<p class="gp">Chưa có phiếu nào.</p>'}</div>`;
}
const nhatKy = () => `<div class="card"><div class="ct"><h3>Nhật ký thao tác</h3><small>${S.log.length} lượt gần nhất</small></div>${S.log.map(l => `<article class="row"><div><h4>${h(l.viec)}</h4><div class="gp">${gio(l.luc)} · ${h(l.ai)}</div></div><div>${h(l.doi)} <span class="gp">${h(l.ma)}</span><div class="gp">${h(l.ct)}</div></div></article>`).join('') || '<p class="gp">Chưa có thao tác nào.</p>'}</div>`;

function ve() {
  const n = S.phieu.filter(xacNhanDuoc).length;
  root.innerHTML = `<div class="ftabs">${TABS.map(([id, t]) => `<button class="ft" data-tab="${id}" aria-pressed="${id === tab}">${t}${id === 'bg' && n ? `<span>${n}</span>` : ''}</button>`).join('')}</div><div>${{ tq: tongQuan, kh: danhSach, bg: banGiao, nk: nhatKy }[tab]()}</div>`;
  if (tab === 'kh') veDs();
}
function render(V) {
  V.innerHTML = `<div class="eb">Quà Tết 2027, Miền Bắc</div><h1 class="h1">Phát quà Tết</h1><p class="lead">Tiến độ phát quà của từng sale và bàn giao quà giữa kho và sale. Đang xem với tài khoản ${h(S.me.ten)} (${h(S.me.vai)}).</p><div class="pq"></div>`;
  root = V.lastElementChild;
  root.onclick = bam;
  root.oninput = e => { const f = e.target.dataset.f; if (f) { loc[f] = e.target.value; hien = 50; veDs(); } };
  ve();
}

// ---------- Biểu mẫu ----------
async function lam(action, p, xong) {
  if (ban) return;
  ban = true;
  const nut = [...dlg.querySelectorAll('button')]; nut.forEach(b => { b.disabled = true; });
  try { S = (await goi(action, p)).state; dlg.close(); if (root?.isConnected) ve(); toast(xong); }
  catch (e) { dlg.querySelector('.loi').textContent = e.message; }
  finally { ban = false; nut.forEach(b => { b.disabled = false; }); }
}
function moForm(html, gui, nhan = 'Lưu') {
  if (!dlg) { dlg = document.createElement('dialog'); dlg.className = 'pqd'; document.body.append(dlg); }
  dlg.innerHTML = `<form>${html}<p class="loi" role="alert"></p><div class="end"><button type="button" class="xb ghost" data-dong>Đóng</button>${gui ? `<button class="xb">${nhan}</button>` : ''}</div></form>`;
  dlg.querySelector('[data-dong]').onclick = () => dlg.close();
  dlg.firstChild.onsubmit = e => { e.preventDefault(); gui?.(e.target); };
  dlg.showModal();
}
const oSl = a => `<div class="sl">${VIP.map((t, i) => `<label>${t}<input name="v${i}" type="number" inputmode="numeric" min="0" max="1000" step="1" value="${a[i]}"></label>`).join('')}</div>`;
const laySl = f => VIP.map((_, i) => Number(f['v' + i].value));
/** Thu nhỏ ảnh trên máy trước khi gửi. */
async function nenAnh(file) {
  const im = await createImageBitmap(file), t = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas');
  c.width = im.width * t; c.height = im.height * t; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .75);
}
function formGiao(ma) {
  const k = S.kh.find(x => x.ma === ma), v = vtp(k), du = v || kho(k.sale).giu.every((n, i) => n >= k.sl[i]);
  moForm(`<h3>${v ? 'Ghi nhận gửi VTP' : 'Ghi nhận đã giao'}</h3><div>${h(k.ten)}</div><div class="gp">${h(mota(k.sl))}</div>
  ${du ? '' : '<p class="loi">Sale chưa nhận đủ quà hạng này từ kho theo phiếu. Vẫn ghi nhận được, tổng quan sẽ báo thiếu phiếu.</p>'}
  <label>Ngày ${v ? 'gửi' : 'giao'}<input name="ngay" type="date" required max="${S.homNay}" value="${S.homNay}"></label>
  ${v ? '<label>Mã vận đơn<input name="vd" required maxlength="60"></label>' : '<label>Người nhận<input name="nguoi" maxlength="100"></label><label>Ảnh xác nhận<input name="anh" type="file" accept="image/*"></label>'}
  <label>Ghi chú<input name="gc" maxlength="300"></label>`, async f => {
    let anh = '';
    try { if (f.anh?.files[0]) anh = await nenAnh(f.anh.files[0]); } catch { [...dlg.querySelectorAll('.loi')].pop().textContent = 'Không đọc được ảnh này, hãy chọn ảnh khác.'; return; }
    lam('giao', { ma, ngay: f.ngay.value, vd: f.vd?.value.trim(), nguoi: f.nguoi?.value.trim(), gc: f.gc.value.trim(), anh }, 'Đã ghi nhận ' + k.ten);
  });
}
function formPhieu(loai) {
  const tra = loai === 'Trả kho';
  moForm(`<h3>${tra ? 'Sale trả quà về kho' : 'Kho giao quà cho sale'}</h3><label>Sale<select name="sale">${S.sales.map(s => `<option>${h(s)}</option>`).join('')}</select></label>
  ${tra ? '' : `<label>Lấy số lượng theo<select name="den"><option value="">Tự nhập số lượng</option><option value="het">Tất cả quà còn phải nhận</option>${[...new Set(S.kh.filter(k => !k.ngay && k.tuyen && !vtp(k)).map(k => k.tuyen))].sort().map(d => `<option value="${h(d)}">Đủ cho các tuyến đến ngày ${h(dm(d))}</option>`).join('')}</select></label>`}
  ${oSl(Z())}<label>Ghi chú<input name="gc" maxlength="300"></label>`, f => lam('taoPhieu', { loai, sale: f.sale.value, sl: laySl(f), gc: f.gc.value.trim() }, 'Đã lập phiếu, chờ ' + (tra ? 'kho' : 'sale') + ' xác nhận'));
  const f = dlg.firstChild;
  f.onchange = e => {
    if (tra || !f.den.value || !['sale', 'den'].includes(e.target.name)) return;
    const m = kho(f.sale.value); let sl = m.con;
    if (f.den.value !== 'het') {
      let c = Z();
      for (const k of S.kh) if (k.sale === f.sale.value && !vtp(k) && !k.ngay && k.tuyen && k.tuyen <= f.den.value) c = cong(c, k.sl);
      sl = c.map((n, i) => Math.max(0, n - m.giu[i] - m.cho[i]));
    }
    sl.forEach((n, i) => { f['v' + i].value = n; });
  };
}
function formXacNhan(id) {
  const p = S.phieu.find(x => x.id === id);
  moForm(`<h3>Xác nhận phiếu ${h(id)}</h3><div class="gp">Phiếu ghi ${sum(p.sl)} set: ${h(mota(p.sl))}</div><p>Đếm lại quà và sửa nếu số thực nhận khác.</p>${oSl(p.sl)}<label>Ghi chú (bắt buộc khi lệch số)<input name="gc" maxlength="300"></label>`,
    f => lam('xacNhan', { id, sl: laySl(f), gc: f.gc.value.trim() }, 'Đã xác nhận phiếu ' + id), 'Xác nhận');
}
async function bam(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset, sang = t => { tab = t; hien = 50; ve(); root.scrollIntoView({ block: 'nearest' }); };
  if (d.tab) { if (d.tab === 'kh') loc = { ...LOC0 }; sang(d.tab); }
  else if (d.loc === 'bg') sang('bg');
  else if (d.loc) { const i = d.loc.indexOf(':'); loc = { ...LOC0, [d.loc.slice(0, i)]: d.loc.slice(i + 1) }; sang('kh'); }
  else if (d.giao) formGiao(d.giao);
  else if (d.lap) formPhieu(d.lap);
  else if (d.xn) formXacNhan(d.xn);
  else if (d.huy) { const k = S.kh.find(x => x.ma === d.huy); moForm(`<h3>Hủy ghi nhận giao?</h3><p>${h(k.ten)} sẽ trở lại trạng thái chưa giao.</p>`, () => lam('huyGiao', { ma: k.ma }, 'Đã hủy ghi nhận'), 'Hủy ghi nhận'); }
  else if (d.hp) moForm(`<h3>Hủy phiếu ${h(d.hp)}?</h3><p>Phiếu vẫn được giữ lại trong lịch sử.</p>`, () => lam('huyPhieu', { id: d.hp }, 'Đã hủy phiếu'), 'Hủy phiếu');
  else if (d.anh) { try { const r = await goi('xemAnh', { ma: d.anh }); moForm('<h3>Ảnh xác nhận</h3><img alt="Ảnh xác nhận giao quà">'); dlg.querySelector('img').src = r.anh; } catch (x) { toast(x.message); } }
  else if ('them' in d) { hien += 50; veDs(); }
}
return { start, render, kichHoat, get ready() { return !!S; } };
})();
