// Nhớ việc đang làm dở khi người dùng bị chặn vì hết hạn mức.
//
// Luồng: đang đăng tin thì hết lượt → sang /subscription mua gói → nhảy sang
// VNPay → quay về /payment/result. Giữa chừng trang bị tải lại vài lần và đi
// qua cả tên miền khác, nên không giữ được bằng biến trong bộ nhớ.
//
// sessionStorage chứ không phải localStorage: việc đang làm dở thuộc về MỘT
// phiên làm việc. Để ở localStorage thì tuần sau mở lại máy vẫn còn một cái
// nút "Tiếp tục đăng tin" cho một tin có khi đã xoá rồi.
//
// Đây chỉ là bộ nhớ tạm của màn hình. Thứ quyết định vẫn là `returnContext`
// backend trả về trong đơn — xem Models/payment.ts.

import {ReturnContext} from '../Models/payment';

const KEY = 'smartjob.pendingWork';

/** Nhớ việc đang làm dở. Gọi ngay lúc bắt được lỗi hết hạn mức. */
export function rememberWork(work: ReturnContext | null): void {
  try {
    if (!work?.action) {
      sessionStorage.removeItem(KEY);
      return;
    }
    sessionStorage.setItem(KEY, JSON.stringify(work));
  } catch {
    // Trình duyệt chặn lưu trữ (cửa sổ ẩn danh chẳng hạn): mất nút "Tiếp tục",
    // không mất việc mua gói. Không có gì để báo người dùng ở đây.
  }
}

/** Việc đang nhớ, hay null. */
export function rememberedWork(): ReturnContext | null {
  try {
    const saved = sessionStorage.getItem(KEY);
    if (!saved) {
      return null;
    }
    const work = JSON.parse(saved) as ReturnContext;
    return work?.action ? work : null;
  } catch {
    return null;
  }
}

/** Quên đi — gọi sau khi đã tạo đơn, vì từ đó đơn mới là nơi giữ việc này. */
export function forgetWork(): void {
  rememberWork(null);
}
