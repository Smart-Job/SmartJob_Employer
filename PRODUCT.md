# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Nhân sự / HR của doanh nghiệp vừa và nhỏ tại Việt Nam.

Họ không phải người tuyển dụng chuyên nghiệp làm hàng chục tin một ngày. Tuyển
dụng là một trong nhiều việc họ phải lo, nên mỗi lần vào đây là để làm xong một
việc cụ thể rồi thoát: đăng một tin mới, sửa hạn nộp, đóng một tin đã tuyển đủ.
Phần lớn thuật ngữ tuyển dụng họ chỉ biết ở mức thông thường.

## Product Purpose

Cổng doanh nghiệp của SmartJob — nơi công ty tự đăng và quản lý tin tuyển dụng.
Đây là một trong ba vai trò của hệ thống (`ADMIN`, `EMPLOYER`, `JOB_SEEKER`);
mã nguồn này chỉ phục vụ `EMPLOYER`, tách khỏi bản dành cho người tìm việc.

Bản dựng này là **đồ án tốt nghiệp**, chấm điểm và bảo vệ trước hội đồng. Thành
công nghĩa là đủ chức năng để trình bày trọn vẹn và chạy không lỗi trong buổi
demo — không phải số doanh nghiệp đăng ký hay doanh thu.

## Positioning

**Chưa quyết định.** Người dùng đã xác nhận hiện chưa có định vị rõ: đây là một
trang tuyển dụng tiêu chuẩn làm để học.

Không được bịa ra lợi thế cạnh tranh, khẩu hiệu kiểu "khớp ứng viên bằng AI",
hay bất kỳ tuyên bố khác biệt nào cho tới khi người dùng chốt. Chữ "Smart" trong
tên hiện chưa tương ứng với cơ chế nào có thật trong backend.

## Operating Context

- **Xác minh doanh nghiệp đi trước.** Công ty nộp giấy phép kinh doanh
  (`POST employer/company/business-registration`), admin duyệt hoặc từ chối.
  Trạng thái: `NOT_SUBMITTED` → `PENDING` → `VERIFIED` / `REJECTED`.
- **Vòng đời tin đăng** có đúng bốn trạng thái: `DRAFT`, `ACTIVE`, `CLOSED`,
  `EXPIRED`. `EXPIRED` do backend tự đặt theo hạn nộp, người dùng không đặt được.
- **Vòng đời hồ sơ ứng tuyển** có bảy trạng thái. Năm bước tiến:
  `APPLIED` → `REVIEWING` → `INTERVIEW` → `OFFER` → `HIRED`; hai điểm dừng rẽ
  ngang: `REJECTED` (nhà tuyển dụng từ chối) và `WITHDRAWN` (ứng viên tự rút).
  Backend trả `allowedNextStatuses` cho từng đơn — **dùng nó, đừng tự dựng bảng
  chuyển trạng thái ở FE**.
- **`HIRED` không còn là việc của nhà tuyển dụng** (cập nhật 01/11/2026). Đơn chỉ
  sang `HIRED` khi ứng viên **chấp nhận lời đề nghị làm việc**; gọi
  `PATCH .../status` với `HIRED` luôn trả 400.
- **Gửi đề nghị làm việc là một lệnh riêng**, `PUT employer/applications/{id}/offer`:
  nó vừa chuyển đơn sang `OFFER` vừa ghi nội dung (vị trí, lương, ngày bắt
  đầu, hạn trả lời). Đổi trạng thái trần sang `OFFER` vẫn chạy nhưng ứng viên
  chỉ thấy cái tên trạng thái, nên FE không dùng đường đó nữa.
- **Điều kiện gửi đề nghị nằm ở phía phỏng vấn**: không còn buổi đang mở, và
  buổi `COMPLETED` gần nhất được đánh giá `PASS`. Màn hình không suy ra được
  điều đó — đọc cờ `canSendOffer` của backend.
- **Khoá lạc quan bằng `version`.** Mọi lệnh ghi lên một đơn phải gửi kèm số bản
  đọc được gần nhất. Gửi sai thì backend từ chối thay vì ghi đè, nên lỗi ghi
  nào cũng phải đọc lại đơn trước khi cho bấm lại.
- **Bối cảnh pháp lý Việt Nam:** 9 loại hình doanh nghiệp (doanh nghiệp tư nhân,
  công ty TNHH một/hai thành viên, công ty cổ phần, hợp tác xã, hộ kinh doanh…)
  và đơn vị hành chính hai cấp tỉnh → phường.
- **Danh mục dùng chung** lấy từ `lookups/{type}`: kỹ năng, phúc lợi, vị trí
  công việc, cấp bậc kinh nghiệm.

## Capabilities and Constraints

**Backend là cố định.** Người dùng không sửa được API. Mọi thiết kế phải vừa với
những gì backend đang có; không đề xuất tính năng cần endpoint mới.

- API: `https://api.phhjob.click/api/v1/`. OpenAPI công khai, không cần token, ở
  `https://api.phhjob.click/v3/api-docs` (gốc domain, KHÔNG nằm dưới `/api/v1`).
  Đọc spec để biết enum và tên trường, đừng dò bằng cách gọi thử.
- Vai trò `EMPLOYER` có **24 endpoint** (cập nhật 18/10/2026; backend đã tăng từ
  45 lên 92 path so với lần đọc 03/10): tài khoản, công ty + giấy phép kinh
  doanh, tin đăng, **hồ sơ ứng tuyển**, và **phỏng vấn**.
- **Quản lý hồ sơ ứng tuyển đã có API** — `employer/applications/*`: tìm kiếm,
  chi tiết, xem CV đã nộp, lịch sử, ghi chú nội bộ, đổi trạng thái, và thống kê
  tổng quan. Ô "nhận thông báo khi có hồ sơ mới" trong form tạo tin giờ đã có
  đích đến.
- **Phỏng vấn cũng đã có API** — `employer/interviews/*`: đặt lịch, sửa, huỷ,
  hoàn thành, đánh dấu vắng mặt, nhận/từ chối yêu cầu đổi lịch, ghi nhận xét.
- **Xoá tin là xoá hẳn.** Không có trạng thái `DELETED`, không có API liệt kê
  hay khôi phục bài đã xoá. Mọi nút xoá phải hỏi lại trước.
- `workType`, `jobType`, `salary.period` trong spec là **chuỗi tự do** (tối đa
  50/50/30 ký tự) chứ không phải enum. Danh sách lựa chọn trong FE hiện chưa đủ
  và đang chờ backend cung cấp danh mục.
- **Bắt buộc song ngữ Việt – Anh.** Mọi chữ mới phải có cả hai bản dịch trong
  `src/assets/i18n/`; không viết chết tiếng Việt vào template.
- **Phải dùng tốt trên điện thoại.** Doanh nghiệp đăng tin từ điện thoại, không
  chỉ ngồi máy tính.

## Brand Commitments

Cố định, không được đổi khi thiết kế lại:

- Tên **SmartJob**, kèm hậu tố phân biệt vai trò: "Doanh nghiệp" / "for Employers".
- Màu chủ đạo xanh dương doanh nghiệp `#2563EB`.
- Linh vật **Jobi** (SVG tự vẽ trong `src/app/Components/Share/mascot/`).

Bản dành cho doanh nghiệp cố ý khác bản cho người tìm việc về mặt thị giác, dù
dùng chung tên và linh vật.

## Evidence on Hand

Không có khách hàng thật, lời chứng thực, số liệu, hay nghiên cứu điển hình nào.
**Không được bịa ra.**

- Tài khoản dùng để phát triển **chưa có tin đăng nào**, nên nhiều hình dạng dữ
  liệu thật chưa từng được nhìn thấy chạy. Model `PostSummary` dựng theo schema
  OpenAPI chứ không theo bản ghi quan sát được.
- Chưa có logo doanh nghiệp, ảnh công ty, hay nội dung tin đăng thật để dùng làm
  ví dụ. Dữ liệu mẫu phải được gọi rõ là dữ liệu mẫu.

## Product Principles

1. **Backend là sự thật, giao diện thích nghi.** Mở OpenAPI ra đọc trước khi
   đoán tên trường hay danh sách giá trị. Không thiết kế thứ cần API chưa có.
2. **Trọn vẹn quan trọng hơn hoa mỹ.** Thước đo là buổi bảo vệ: mỗi luồng đi
   được từ đầu đến cuối và không vỡ khi trình bày, hơn là một màn hình đẹp nằm
   cạnh ba màn hình dở dang.
3. **Không bịa.** Chưa có định vị, chưa có khách hàng, chưa có số liệu — viết
   đúng như vậy thay vì lấp bằng chữ nghe hay.
4. **Một việc, một lần vào.** Người dùng là nhân sự bận việc khác, không phải
   người dùng thành thạo. Đường đi ngắn, chữ đời thường, ít bước bắt buộc.
5. **Song ngữ và điện thoại không phải việc làm sau.** Hai thứ này là ràng buộc
   ngay từ lúc dựng, không phải một đợt sửa ở cuối.
