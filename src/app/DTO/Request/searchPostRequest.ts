// Body của POST employer/posts/search — tìm bài đăng của chính tài khoản.

export interface SearchPostRequest {
  /** Tìm theo tiêu đề. Bỏ trống thì lấy hết. */
  keyword: string;
  /**
   * Lọc theo trạng thái: DRAFT | ACTIVE | CLOSED | EXPIRED.
   * Chuỗi rỗng nghĩa là mọi trạng thái — xem postService.searchPosts(), nó bỏ
   * hẳn khoá này ra khỏi body chứ không gửi rỗng, vì backend coi chuỗi rỗng là
   * một giá trị enum không hợp lệ.
   */
  status: string;
  /**
   * Khoảng ngày tạo tin, dạng 'yyyy-MM-dd' của ô chọn ngày; rỗng là không chặn.
   * postService đổi sang createdFrom/createdTo (đầu cuối loại trừ) lúc gửi.
   */
  createdFrom?: string;
  createdTo?: string;
  /** Đếm từ 0. */
  page: number;
  size: number;
}
