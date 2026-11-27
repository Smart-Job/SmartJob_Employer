// Kiểm tra chung cho nút chuyển trang của các màn danh sách.

/**
 * Có nên chuyển sang trang `next` không: không âm, không vượt trang cuối, và
 * khác trang đang xem. `totalPages` bằng 0 (chưa biết tổng) thì không chặn trên.
 */
export function canGoToPage(next: number, current: number, totalPages: number): boolean {
  return !(next < 0 || (totalPages && next >= totalPages) || next === current);
}
