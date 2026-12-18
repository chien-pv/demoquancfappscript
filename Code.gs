/**
 * Quản lý quán cà phê bằng Google Sheets + Apps Script
 * Order trên điện thoại · tự trừ kho · báo sắp hết hàng · chấm công · báo cáo cuối ngày
 * Video hướng dẫn: Nghiền AI
 */
const PIN = '1234';          // mã nhân viên nhập khi mở trang order: ĐỔI số này
const EMAIL_CHU_QUAN = '';   // để trống = gửi về email của chủ bảng tính
const GIO_BAO_CAO = 22;      // mấy giờ tối gửi báo cáo

// ① Chạy một lần: tạo các trang tính mẫu + hẹn giờ báo cáo mỗi tối
function caiDat() {
  const ss = SpreadsheetApp.getActive();
  taoTrang_(ss, 'Menu', ['Món', 'Giá', 'Công thức (nguyên liệu: lượng)'], [
    ['Cà phê đen', 20000, 'Cà phê: 20'],
    ['Cà phê sữa', 25000, 'Cà phê: 20, Sữa đặc: 30'],
    ['Bạc xỉu', 29000, 'Cà phê: 10, Sữa đặc: 30, Sữa tươi: 60'],
    ['Trà đào', 35000, 'Trà: 5, Đào: 3'],
  ]);
  taoTrang_(ss, 'Kho', ['Nguyên liệu', 'Còn lại', 'Đơn vị', 'Báo khi dưới'], [
    ['Cà phê', 1000, 'g', 200], ['Sữa đặc', 1500, 'ml', 300], ['Sữa tươi', 2000, 'ml', 500],
    ['Trà', 300, 'g', 50], ['Đào', 60, 'miếng', 15],
  ]);
  taoTrang_(ss, 'Order', ['Thời gian', 'Mã đơn', 'Món', 'SL', 'Thành tiền', 'Nhân viên'], []);
  taoTrang_(ss, 'Nhân viên', ['Tên', 'Lương/giờ'], [['An', 25000], ['Bình', 25000]]);
  taoTrang_(ss, 'Chấm công', ['Ngày', 'Tên', 'Vào', 'Ra', 'Số giờ', 'Tiền công'], []);
  taoTrang_(ss, 'Báo cáo', ['Ngày', 'Số đơn', 'Doanh thu', 'Món bán chạy', 'Tiền công'], []);
  ss.getSheetByName('Order').getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm');
  ss.getSheetByName('Chấm công').getRange('A:A').setNumberFormat('dd/MM/yyyy');
  ss.getSheetByName('Chấm công').getRange('C:D').setNumberFormat('HH:mm');
  ss.getSheetByName('Báo cáo').getRange('A:A').setNumberFormat('dd/MM/yyyy');
  [['Menu', 'B:B'], ['Order', 'E:E'], ['Nhân viên', 'B:B'], ['Chấm công', 'F:F'], ['Báo cáo', 'C:C'], ['Báo cáo', 'E:E']]
    .forEach(([ten, cot]) => ss.getSheetByName(ten).getRange(cot).setNumberFormat('#,##0'));   // tiền: 25,000
  ss.getSheets().forEach(s => { if (s.getLastRow() === 0) ss.deleteSheet(s); }); // bỏ trang trống
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('baoCaoCuoiNgay').timeBased().atHour(GIO_BAO_CAO).everyDays(1).create();
}

// ② Trang order + chấm công cho nhân viên (Triển khai › Ứng dụng web)
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Trang')
    .setTitle('Order quán')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function layDuLieu(pin) {
  kiemPin_(pin);
  const ss = SpreadsheetApp.getActive();
  const menu = bang_(ss, 'Menu').filter(r => r[0]).map(r => ({ ten: r[0], gia: Number(r[1]) }));
  const nv = bang_(ss, 'Nhân viên').filter(r => r[0]).map(r => r[0]);
  return { menu, nv };
}

function datMon(pin, nhanVien, gio) {          // gio = { 'Cà phê sữa': 2, ... }
  kiemPin_(pin);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActive();
    const menu = {};
    bang_(ss, 'Menu').forEach(r => { if (r[0]) menu[r[0]] = { gia: Number(r[1]), ct: String(r[2] || '') }; });
    const now = new Date();
    const ma = Utilities.formatDate(now, ss.getSpreadsheetTimeZone(), 'HHmmss');
    const dong = [], can = {};
    let tong = 0;
    for (const mon in gio) {
      const sl = Number(gio[mon]), m = menu[mon];
      if (!m || !(sl > 0)) continue;
      dong.push([now, ma, mon, sl, m.gia * sl, nhanVien]);
      tong += m.gia * sl;
      m.ct.split(',').forEach(p => {             // "Cà phê: 20" → cần 20 × số ly
        const [nl, luong] = p.split(':').map(s => (s || '').trim());
        if (nl && luong) can[nl] = (can[nl] || 0) + Number(luong) * sl;
      });
    }
    if (!dong.length) throw new Error('Chưa chọn món');
    const sh = ss.getSheetByName('Order');
    sh.getRange(sh.getLastRow() + 1, 1, dong.length, 6).setValues(dong);
    const sapHet = truKho_(ss, can);
    if (sapHet.length) MailApp.sendEmail(email_(), '⚠️ Quán sắp hết nguyên liệu', 'Cần nhập thêm:\n' + sapHet.join('\n'));
    return tong;
  } finally {
    lock.releaseLock();
  }
}

function truKho_(ss, can) {
  const sh = ss.getSheetByName('Kho');
  const data = sh.getDataRange().getValues();
  const sapHet = [];
  for (let i = 1; i < data.length; i++) {
    const [nl, con, donVi, nguong] = data[i];
    if (!(nl in can)) continue;
    const moi = Number(con) - can[nl];
    sh.getRange(i + 1, 2).setValue(moi);
    if (moi < nguong && Number(con) >= nguong) sapHet.push(`${nl}: còn ${moi} ${donVi}`); // chỉ báo lúc vừa chạm ngưỡng
  }
  return sapHet;
}

function chamCong(pin, ten, loai) {            // loai = 'vao' hoặc 'ra'
  kiemPin_(pin);
  const ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone();
  const sh = ss.getSheetByName('Chấm công');
  const now = new Date();
  if (loai === 'vao') {
    sh.getRange(sh.getLastRow() + 1, 1, 1, 3).setValues([[now, ten, now]]);   // không dùng appendRow: nó xoá định dạng giờ
    return `${ten} vào ca lúc ${Utilities.formatDate(now, tz, 'HH:mm')}`;
  }
  const data = sh.getDataRange().getValues();
  for (let i = data.length - 1; i >= 1; i--) {
    if (data[i][1] === ten && data[i][3] === '') {
      const soGio = Math.round((now - data[i][2]) / 36e5 * 100) / 100;
      const luong = bang_(ss, 'Nhân viên').find(r => r[0] === ten);
      sh.getRange(i + 1, 4, 1, 3).setValues([[now, soGio, Math.round(soGio * Number(luong ? luong[1] : 0))]]);
      return `${ten} ra ca: ${soGio} giờ`;
    }
  }
  throw new Error(`${ten} chưa bấm Vào ca`);
}

// ③ Tự chạy mỗi tối (hẹn giờ trong caiDat). Muốn xem thử thì chọn hàm này rồi bấm Chạy
function baoCaoCuoiNgay() {
  const ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone();
  const ngay = d => Utilities.formatDate(d, tz, 'dd/MM/yyyy');
  const homNay = ngay(new Date());
  const laHomNay = r => r[0] instanceof Date && ngay(r[0]) === homNay;
  const orders = bang_(ss, 'Order').filter(laHomNay);
  const soDon = new Set(orders.map(r => r[1])).size;
  const doanhThu = orders.reduce((s, r) => s + Number(r[4]), 0);
  const dem = {};
  orders.forEach(r => { dem[r[2]] = (dem[r[2]] || 0) + Number(r[3]); });
  const top = Object.entries(dem).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m, n]) => `${m} (${n} ly)`);
  const cong = bang_(ss, 'Chấm công').filter(laHomNay);
  const tienCong = cong.reduce((s, r) => s + Number(r[5] || 0), 0);
  const bc = ss.getSheetByName('Báo cáo');
  bc.getRange(bc.getLastRow() + 1, 1, 1, 5).setValues([[new Date(), soDon, doanhThu, top.join(', '), tienCong]]);
  const kho = bang_(ss, 'Kho').filter(r => Number(r[1]) < Number(r[3])).map(r => `${r[0]}: còn ${r[1]} ${r[2]}`);
  MailApp.sendEmail(email_(), `☕ Báo cáo ${homNay}: ${tien_(doanhThu)}`, [
    `Doanh thu: ${tien_(doanhThu)} (${soDon} đơn)`,
    `Bán chạy: ${top.join(', ') || 'chưa có'}`,
    `Tiền công hôm nay: ${tien_(tienCong)}`,
    `Sắp hết: ${kho.join(', ') || 'không có'}`,
    '', ss.getUrl(),
  ].join('\n'));
}

function bang_(ss, ten) { return ss.getSheetByName(ten).getDataRange().getValues().slice(1); }
function kiemPin_(pin) { if (String(pin) !== PIN) throw new Error('Sai mã PIN'); }
function email_() { return EMAIL_CHU_QUAN || Session.getEffectiveUser().getEmail(); }
function tien_(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ'; }

function taoTrang_(ss, ten, tieuDe, dong) {
  if (ss.getSheetByName(ten)) return;          // đã có thì giữ nguyên dữ liệu của bạn
  const sh = ss.insertSheet(ten);
  sh.appendRow(tieuDe);
  sh.getRange(1, 1, 1, tieuDe.length).setFontWeight('bold').setBackground('#f3e5d8');
  sh.setFrozenRows(1);
  if (dong.length) sh.getRange(2, 1, dong.length, tieuDe.length).setValues(dong);
  sh.autoResizeColumns(1, tieuDe.length);
  for (let c = 1; c <= tieuDe.length; c++) sh.setColumnWidth(c, Math.max(120, sh.getColumnWidth(c) + 20));
}
