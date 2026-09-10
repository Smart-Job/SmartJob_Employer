// Menu động lấy từ server. Bỏ file này nếu dự án mới dùng menu tĩnh.
export interface Menu {
  id: number;
  name: string;
  children: Menu[];
}
