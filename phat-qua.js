/* Mục Phát quà Tết 2027: tiến độ từng sale, danh sách khách, bàn giao quà giữa kho và sale.
   Dữ liệu nằm trong Google Sheet, đọc và ghi qua Apps Script; tệp này không chứa dữ liệu khách.
   Dùng: await PQ.start({api, user, pass, toast, nho}) rồi PQ.render(phần_tử). */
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
let S = null, goc = null, hang = [], loiLuu = [], dangMo = null, luot = 0, khoNho = '', goi, toast = () => {}, root = null, dlg, tab = 'tq', loc = { ...LOC0 }, hien = 50, hen;

// ---------- Kết nối ----------
/** Khóa gửi lên máy chủ được suy ra từ mật khẩu; mật khẩu không rời khỏi máy. */
async function khoa(pass, muoi) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: muoi, iterations: 150000, hash: 'SHA-256' }, k, 256);
  return btoa(String.fromCharCode(...new Uint8Array(b)));
}
function quaMang(api, user, pass) {
  const k = khoa(pass, new TextEncoder().encode('phat-qua-2027|' + user));
  const gui = async (a, p, m) => {
    const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ u: user, k: await k, a, p: p || {}, m }) });
    if (!r.ok) throw new Error('Không kết nối được Google Sheet, thử lại sau.');
    return r.json();
  };
  return async (action, p) => {
    let j = await gui(action, p);
    // Lần đầu dùng: máy chủ đối chiếu mật khẩu với web doanh số, người dùng không phải làm gì.
    if (j.muoi) j = await gui(action, p, await khoa(pass, Uint8Array.from(atob(j.muoi), c => c.charCodeAt(0))));
    if (!j.ok) throw new Error(j.error);
    return j;
  };
}
/** Mở kết nối. Gọi nhiều lần cùng lúc chỉ tải một lần. nho: dùng ngay dữ liệu đã lưu trong thẻ này rồi cập nhật ngầm. */
function start(o) {
  if (S) return Promise.resolve();
  return dangMo ??= mo(o).finally(() => { dangMo = null; });
}
async function mo(o) {
  toast = o.toast || toast;
  goi = o.goi || quaMang(o.api, o.user, o.pass);
  khoNho = 'pq27-' + o.user;
  let cu = null;
  if (o.nho) try { cu = JSON.parse(sessionStorage.getItem(khoNho)); } catch { /* không có thì tải mới */ }
  if (cu) { goc = cu; S = tinh(); setTimeout(tai); } else nhanGoc((await goi('state')).state);
  clearInterval(hen);
  hen = setInterval(() => { if (!document.hidden && root?.isConnected && !dlg?.open) tai(); }, 60000);
}
function nhanGoc(st) {
  goc = st; S = tinh(); luot++;
  try { sessionStorage.setItem(khoNho, JSON.stringify(st)); } catch { /* hết chỗ thì thôi */ }
}
/** Tải bản mới; bỏ kết quả nếu trong lúc chờ đã có thao tác ghi. */
async function tai() {
  if (hang.length) return;
  const l = luot;
  try { const r = await goi('state'); if (l !== luot || hang.length) return; nhanGoc(r.state); veLai(); } catch { /* lần sau thử lại */ }
}

// ---------- Lưu ngầm ----------
/** Trạng thái hiển thị = dữ liệu máy chủ + các thao tác đang chờ lưu. */
function tinh() {
  if (!hang.length) return goc;
  const st = structuredClone(goc);
  hang.forEach(v => apDung(st, v.action, v.p));
  return st;
}
function apDung(st, action, p) {
  const luc = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 19) + '+07:00';
  const k = st.kh.find(x => x.ma === p.ma), f = st.phieu.find(x => x.id === p.id);
  if (action === 'giao' && k) Object.assign(k, { ngay: luc.slice(0, 10), luc, anh: !!p.anh, dang: true }, p.nguoi && { nguoi: p.nguoi }, vtp(k) && { vd: p.vd });
  if (action === 'huyGiao' && k) Object.assign(k, { ngay: '', luc: '', anh: false, dang: true }, vtp(k) ? { vd: '' } : { nguoi: '' });
  if (action === 'suaNgay' && k) Object.assign(k, { ngay: p.ngay, luc: '', dang: true });
  if (action === 'taoPhieu') st.phieu.push({ id: 'Phiếu mới', loai: p.loai, sale: p.sale, tao: luc, nguoiTao: st.me.ten, sl: p.sl, tt: 'Chờ xác nhận', nhan: Z(), luc: '', nguoiXN: '', gc: p.gc, dang: true });
  if (action === 'xacNhan' && f) Object.assign(f, { tt: 'Đã nhận', nhan: p.sl, luc, nguoiXN: st.me.ten, gc: [f.gc, p.gc].filter(Boolean).join(' | '), dang: true });
  if (action === 'huyPhieu' && f) Object.assign(f, { tt: 'Đã hủy', dang: true });
}
/** Hiện kết quả ngay, gửi lên Google Sheet lần lượt phía sau. Lỗi thì trả lại như cũ và báo. */
function lam(action, p, xong, ten) {
  hang.push({ action, p, xong, ten });
  luot++;
  S = tinh();
  dlg.close();
  if (root?.isConnected) ve();
  if (hang.length === 1) guiHang();
}
async function guiHang() {
  while (hang.length) {
    const v = hang[0];
    let st = null, loi = '';
    try { st = (await goi(v.action, v.p)).state; } catch (e) { loi = e.message; }
    // Mất mạng giữa chừng thì chưa biết Sheet đã ghi hay chưa, nên tải lại để hiện đúng.
    if (loi) try { st = (await goi('state')).state; } catch { /* giữ dữ liệu cũ */ }
    hang.shift();
    if (loi) loiLuu.push(`${v.ten}: ${loi}`);
    if (st) nhanGoc(st); else S = tinh();
    veLai();
    toast(loi ? 'Chưa lưu được: ' + v.ten : v.xong);
  }
}
addEventListener('beforeunload', e => { if (hang.length) e.preventDefault(); });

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
const xacNhanDuoc = p => !p.dang && p.tt === 'Chờ xác nhận' && (S.me.vai === 'Quản lý' || (p.loai === 'Trả kho' ? S.me.vai === 'Kho' : S.me.vai === 'Sale'));
const huyDuoc = p => !p.dang && p.tt === 'Chờ xác nhận' && (S.me.vai === 'Quản lý' || (p.loai === 'Trả kho' ? S.me.vai === 'Sale' : S.me.vai === 'Kho'));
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
    const t = tinhTrang(k), nut = k.dang ? '<span class="gp">Đang lưu…</span>' : !ghiDuoc(k) ? '' : k.ngay ? `${S.me.vai === 'Quản lý' ? `<button class="lk" data-sn="${h(k.ma)}">Sửa ngày</button>` : ''}<button class="lk" data-huy="${h(k.ma)}">Hủy ghi nhận</button>` : `<button class="xb" data-giao="${h(k.ma)}">${vtp(k) ? 'Ghi gửi VTP' : 'Ghi đã giao'}</button>`;
    return `<article class="row"><div><h4>${h(k.ten)}</h4><div class="gp">${h(k.ma)} · ${h(k.tinh)} · ${h(k.sale)}</div>${k.gc ? `<div class="wn">${h(k.gc)}</div>` : ''}</div>
    <div><span class="st ${t === 'Quá lịch' ? 'off' : t === 'Hôm nay' ? 'mid' : 'on'}">${t}${k.ngay ? ' ' + (k.luc ? gio(k.luc) : dm(k.ngay)) : k.tuyen && !vtp(k) ? ' ' + dm(k.tuyen) : ''}</span> <b>${h(mota(k.sl))}</b> <span class="gp">${h(k.ht)}</span>
    <div class="gp">${h([k.dc, k.sdt, k.nguoi && 'Người nhận: ' + k.nguoi, k.vd && 'Vận đơn: ' + k.vd].filter(Boolean).join(' · '))}</div></div>
    <div class="b">${k.anh && !k.dang ? `<button class="lk" data-anh="${h(k.ma)}">Xem ảnh</button>` : ''}${nut}</div></article>`;
  }).join('') + (a.length > hien ? `<button class="more" data-them>Xem thêm ${Math.min(50, a.length - hien)} khách</button>` : a.length ? '' : '<p class="gp">Không có khách nào khớp bộ lọc.</p>');
}
function banGiao() {
  const ds = [...S.phieu].reverse(), cho = ds.filter(p => p.tt === 'Chờ xác nhận'), xong = ds.filter(p => p.tt !== 'Chờ xác nhận');
  const phieu = p => `<article class="row"><div><h4>${h(p.id)} · ${p.loai === 'Trả kho' ? h(p.sale) + ' trả kho' : 'Kho giao ' + h(p.sale)}</h4><div class="gp">Lập ${gio(p.tao)} bởi ${h(p.nguoiTao)}${p.luc ? `, xác nhận ${gio(p.luc)} bởi ${h(p.nguoiXN)}` : ''}</div></div>
    <div><span class="st ${choLau(p) || lech(p) ? 'off' : p.tt === 'Đã nhận' ? 'on' : 'mid'}">${lech(p) ? 'Lệch số' : h(p.tt)}</span> <b>${sum(p.sl)} set</b> <span class="gp">${h(mota(p.sl))}</span>${lech(p) ? `<div class="wn">Thực nhận ${sum(p.nhan)} set: ${h(mota(p.nhan))}</div>` : ''}${p.gc ? `<div class="gp">${h(p.gc)}</div>` : ''}</div>
    <div class="b">${p.dang ? '<span class="gp">Đang lưu…</span>' : ''}${huyDuoc(p) ? `<button class="lk" data-hp="${h(p.id)}">Hủy phiếu</button>` : ''}${xacNhanDuoc(p) ? `<button class="xb" data-xn="${h(p.id)}">Xác nhận nhận quà</button>` : ''}</div></article>`;
  return `<div class="card"><div class="ct"><h3>Quà sale đang giữ</h3></div><div class="scroll"><table><thead><tr><th>Sale</th>${VIP.map(t => `<th>${t}</th>`).join('')}<th>Đang giữ</th><th>Còn phải nhận</th></tr></thead><tbody>${S.sales.map(s => { const m = kho(s); return `<tr><td>${h(s)}</td>${m.giu.map(n => `<td>${n}</td>`).join('')}<td><b>${sum(m.giu)}</b></td><td>${sum(m.con)}</td></tr>`; }).join('')}</tbody></table></div>
  <div class="acts">${S.me.vai !== 'Sale' ? '<button class="xb" data-lap="Giao sale">Lập phiếu kho giao sale</button>' : ''}${S.me.vai !== 'Kho' ? '<button class="xb ghost" data-lap="Trả kho">Lập phiếu sale trả kho</button>' : ''}</div></div>
  <div class="sp"></div><div class="card"><div class="ct"><h3>Chờ xác nhận (${cho.length})</h3></div>${cho.map(phieu).join('') || '<p class="gp">Không có phiếu nào đang chờ.</p>'}</div>
  <div class="sp"></div><div class="card"><div class="ct"><h3>Đã xử lý (${xong.length})</h3></div>${xong.map(phieu).join('') || '<p class="gp">Chưa có phiếu nào.</p>'}</div>`;
}
const nhatKy = () => `<div class="card"><div class="ct"><h3>Nhật ký thao tác</h3><small>${S.log.length} lượt gần nhất</small></div>${S.log.map(l => `<article class="row"><div><h4>${h(l.viec)}</h4><div class="gp">${gio(l.luc)} · ${h(l.ai)}</div></div><div>${h(l.doi)} <span class="gp">${h(l.ma)}</span><div class="gp">${h(l.ct)}</div></div></article>`).join('') || '<p class="gp">Chưa có thao tác nào.</p>'}</div>`;

/** Vẽ lại sau khi có dữ liệu mới, giữ nguyên ô đang gõ. */
function veLai() {
  if (!root?.isConnected) return;
  if (tab === 'kh') { veDs(); veLoi(); } else ve();
}
function veLoi() {
  root.querySelector('[data-loi]').innerHTML = (hang.length ? `<p class="gp luu" role="status">Đang lưu ${hang.length} thao tác lên Google Sheet…</p>` : '') + (loiLuu.length ? `<div class="card hong" role="alert"><b>Lỗi khi lưu. Bạn xem lại, nếu chưa có thì làm lại:</b>${loiLuu.map(x => `<p>${h(x)}</p>`).join('')}<button class="xb ghost" data-xoaloi>Đã hiểu</button></div>` : '');
}
function ve() {
  const n = S.phieu.filter(xacNhanDuoc).length;
  root.innerHTML = `<div data-loi></div><div class="ftabs">${TABS.map(([id, t]) => `<button class="ft" data-tab="${id}" aria-pressed="${id === tab}">${t}${id === 'bg' && n ? `<span>${n}</span>` : ''}</button>`).join('')}</div><div>${{ tq: tongQuan, kh: danhSach, bg: banGiao, nk: nhatKy }[tab]()}</div>`;
  veLoi();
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
const baoLoi = t => { [...dlg.querySelectorAll('.loi')].pop().textContent = t; };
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
/** Chỉ quản lý: sửa ngày của khách đã giao từ trước nhưng ghi nhận muộn. */
function formSuaNgay(ma) {
  const k = S.kh.find(x => x.ma === ma), nay = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
  moForm(`<h3>Sửa ngày ${vtp(k) ? 'gửi' : 'giao'}</h3><div>${h(k.ten)}</div><label>Ngày ${vtp(k) ? 'gửi' : 'giao'} đúng<input name="ngay" type="date" required max="${nay}" value="${h(k.ngay)}"></label>
  <p class="gp">Nhật ký sẽ ghi lại ngày cũ và ngày mới.</p>`, f => {
    if (f.ngay.value === k.ngay) return dlg.close();
    lam('suaNgay', { ma, ngay: f.ngay.value }, 'Đã sửa ngày', 'Sửa ngày ' + k.ten);
  }, 'Lưu ngày');
}
function formGiao(ma) {
  const k = S.kh.find(x => x.ma === ma), v = vtp(k), du = v || kho(k.sale).giu.every((n, i) => n >= k.sl[i]);
  moForm(`<h3>${v ? 'Ghi nhận gửi VTP' : 'Ghi nhận đã giao'}</h3><div>${h(k.ten)}</div><div class="gp">${h(mota(k.sl))}</div>
  ${du ? '' : '<p class="loi">Sale chưa nhận đủ quà hạng này từ kho theo phiếu. Vẫn ghi nhận được, tổng quan sẽ báo thiếu phiếu.</p>'}
  <p class="gp">Ngày giờ ${v ? 'gửi' : 'giao'} tự lấy theo lúc bạn bấm Ghi nhận.</p>
  ${v ? '<label>Mã vận đơn<input name="vd" required maxlength="60"></label>' : '<label>Người nhận<input name="nguoi" maxlength="100"></label><label>Ảnh xác nhận<input name="anh" type="file" accept="image/*"></label>'}
  <label>Ghi chú<input name="gc" maxlength="300"></label>`, async f => {
    let anh = '';
    const nut = dlg.querySelector('.end .xb:not(.ghost)');
    nut.disabled = true;
    try { if (f.anh?.files[0]) anh = await nenAnh(f.anh.files[0]); } catch { nut.disabled = false; baoLoi('Không đọc được ảnh này, hãy chọn ảnh khác.'); return; }
    if (!dlg.open || !f.isConnected) return;
    lam('giao', { ma, vd: f.vd?.value.trim(), nguoi: f.nguoi?.value.trim(), gc: f.gc.value.trim(), anh }, 'Đã ghi nhận ' + k.ten, (v ? 'Ghi gửi VTP ' : 'Ghi đã giao ') + k.ten);
  }, 'Ghi nhận');
}
function formPhieu(loai) {
  const tra = loai === 'Trả kho';
  moForm(`<h3>${tra ? 'Sale trả quà về kho' : 'Kho giao quà cho sale'}</h3><label>Sale<select name="sale">${S.sales.map(s => `<option>${h(s)}</option>`).join('')}</select></label>
  ${tra ? '' : `<label>Lấy số lượng theo<select name="den"><option value="">Tự nhập số lượng</option><option value="het">Tất cả quà còn phải nhận</option>${[...new Set(S.kh.filter(k => !k.ngay && k.tuyen && !vtp(k)).map(k => k.tuyen))].sort().map(d => `<option value="${h(d)}">Đủ cho các tuyến đến ngày ${h(dm(d))}</option>`).join('')}</select></label>`}
  ${oSl(Z())}<label>Ghi chú<input name="gc" maxlength="300"></label>`, f => {
    if (!sum(laySl(f))) return baoLoi('Phiếu chưa có số lượng.');
    lam('taoPhieu', { loai, sale: f.sale.value, sl: laySl(f), gc: f.gc.value.trim() }, 'Đã lập phiếu, chờ ' + (tra ? 'kho' : 'sale') + ' xác nhận', `Lập phiếu ${tra ? 'trả kho của' : 'giao'} ${f.sale.value}`);
  });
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
    f => {
      const sl = laySl(f), gc = f.gc.value.trim();
      if (!gc && sl.some((n, i) => n !== p.sl[i])) return baoLoi('Số thực nhận khác số trên phiếu, hãy ghi lý do.');
      lam('xacNhan', { id, sl, gc }, 'Đã xác nhận phiếu ' + id, 'Xác nhận phiếu ' + id);
    }, 'Xác nhận');
}
async function bam(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset, sang = t => { tab = t; hien = 50; ve(); root.scrollIntoView({ block: 'nearest' }); };
  if (d.tab) { if (d.tab === 'kh') loc = { ...LOC0 }; sang(d.tab); }
  else if (d.loc === 'bg') sang('bg');
  else if (d.loc) { const i = d.loc.indexOf(':'); loc = { ...LOC0, [d.loc.slice(0, i)]: d.loc.slice(i + 1) }; sang('kh'); }
  else if (d.giao) formGiao(d.giao);
  else if (d.sn) formSuaNgay(d.sn);
  else if (d.lap) formPhieu(d.lap);
  else if (d.xn) formXacNhan(d.xn);
  else if (d.huy) { const k = S.kh.find(x => x.ma === d.huy); moForm(`<h3>Hủy ghi nhận giao?</h3><p>${h(k.ten)} sẽ trở lại trạng thái chưa giao.</p>`, () => lam('huyGiao', { ma: k.ma }, 'Đã hủy ghi nhận', 'Hủy ghi nhận ' + k.ten), 'Hủy ghi nhận'); }
  else if (d.hp) moForm(`<h3>Hủy phiếu ${h(d.hp)}?</h3><p>Phiếu vẫn được giữ lại trong lịch sử.</p>`, () => lam('huyPhieu', { id: d.hp }, 'Đã hủy phiếu', 'Hủy phiếu ' + d.hp), 'Hủy phiếu');
  else if ('xoaloi' in d) { loiLuu = []; veLoi(); }
  else if (d.anh) {
    moForm('<h3>Ảnh xác nhận</h3><div data-khung class="gp">Đang tải ảnh…</div>');
    const o = dlg.querySelector('[data-khung]');
    try { const im = new Image(); im.alt = 'Ảnh xác nhận giao quà'; im.src = (await goi('xemAnh', { ma: d.anh })).anh; o.replaceWith(im); } catch (x) { o.textContent = x.message; }
  }
  else if ('them' in d) { hien += 50; veDs(); }
}
return { start, render, get ready() { return !!S; } };
})();
