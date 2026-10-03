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
  /** Đếm từ 0. */
  page: number;
  size: number;
}
