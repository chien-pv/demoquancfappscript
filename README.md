# Quản lý quán cà phê bằng Google Sheets + Apps Script

Một bảng tính Google lo việc **order trên điện thoại, tự trừ kho, báo sắp hết nguyên liệu, chấm công và gửi báo cáo cuối ngày**. Miễn phí, chỉ cần tài khoản Google.

| File | Việc |
|---|---|
| `Code.gs` | Toàn bộ logic: tạo trang tính mẫu, ghi order, trừ kho, chấm công, email báo cáo |
| `Trang.html` | Trang order / chấm công cho nhân viên (mở trên điện thoại) |

## Cài đặt (5 bước)

1. **Bảng tính**: mở Google Sheets, tạo bảng tính mới (vd "Quán Cà Phê").
2. **Code**: *Tiện ích › Apps Script* → xoá code mẫu → dán `Code.gs`. Bấm **＋** cạnh *Tệp › HTML*, đặt tên `Trang` → dán `Trang.html`.
   Ở đầu `Code.gs` đổi `PIN = '1234'` thành mã của bạn → *Lưu*.
3. **Cài đặt**: chọn hàm `caiDat` → *Chạy* → *Xem lại quyền* → chọn tài khoản → *Cho phép*.
   Nếu gặp "Google chưa xác minh ứng dụng này": *Nâng cao › Đi tới …* (script do bạn tự dán, chạy trên Drive của bạn).
   Bảng tính có 6 trang: Menu, Kho, Order, Nhân viên, Chấm công, Báo cáo. Sửa Menu (món, giá, công thức), Kho (còn lại, mức báo), Nhân viên (lương/giờ).
4. **Trang order**: *Triển khai › Tùy chọn triển khai mới* → loại *Ứng dụng web* → *Thực thi bằng tên: Tôi* → *Người có quyền truy cập: Bất kỳ ai* → *Triển khai*. Gửi URL ứng dụng web cho nhân viên.
5. **Dùng thử**: nhân viên mở link → nhập PIN → chọn tên → bấm ＋ từng món → *Gửi order*. Tab *Chấm công*: *Vào ca / Ra ca*.
   Báo cáo tự gửi lúc 22h (đổi `GIO_BAO_CAO`). Muốn xem ngay: chạy hàm `baoCaoCuoiNgay`.

> ⚠ **Sửa code xong**: *Triển khai › Quản lý các tùy chọn triển khai › ✏️ › Phiên bản: Phiên bản mới › Triển khai*. Không làm bước này thì trang order vẫn chạy code cũ.

## Cấu hình ở đầu `Code.gs`

| Hằng số | Ý nghĩa |
|---|---|
| `PIN` | Mã nhân viên nhập khi mở trang order. **Bắt buộc đổi**, chỉ gửi link cho nhân viên |
| `EMAIL_CHU_QUAN` | Email nhận báo cáo; để trống = email của chủ bảng tính |
| `GIO_BAO_CAO` | Giờ gửi báo cáo mỗi tối |

Công thức trong trang Menu viết dạng `Cà phê: 20, Sữa đặc: 30`; tên nguyên liệu phải trùng tên trong trang Kho.

## Lưu ý

- Trang order để "Bất kỳ ai" truy cập, chỉ có PIN chặn người lạ.
- Tài khoản Google Workspace của công ty có thể bị quản trị viên chặn script hoặc web app công khai; nên dùng Gmail cá nhân.

Video hướng dẫn: kênh **Nghiền AI**.
