export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  type: ToastType;
  /** Câu chính, in đậm. */
  message: string;
  /** Các dòng phụ liệt kê bên dưới, ví dụ mảng 'errors' backend trả về. */
  details: string[];
  /** Mili giây trước khi tự tắt. Đặt 0 để bắt người dùng tự đóng. */
  duration: number;
  /** Đang chạy hiệu ứng biến mất, chờ hết mới gỡ khỏi danh sách. */
  leaving: boolean;
}
