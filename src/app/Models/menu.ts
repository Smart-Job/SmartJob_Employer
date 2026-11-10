// Mục trên thanh menu. Menu không còn lấy từ server nên không phải theo hình
// dạng response của backend nữa: nhãn là key i18n chứ không phải chữ cứng, và
// mỗi mục mang sẵn route của nó.
export interface Menu {
  /** Key i18n của nhãn, ví dụ 'menu.companyInfo'. */
  labelKey: string;
  /** Route để điều hướng. Để rỗng khi màn hình chưa làm xong. */
  path: string;
  /**
   * Thuộc tính `d` của icon, vẽ trong khung 20x20 và tô bằng nét (stroke).
   * Bắt buộc có: lúc thu gọn cột thì chữ bị ẩn, chỉ còn icon để nhận ra mục.
   */
  icon: string;
  children?: Menu[];
  /** Mục mang huy hiệu số chưa đọc. 'chat' = tổng tin nhắn chưa đọc. */
  badge?: 'chat';
}
