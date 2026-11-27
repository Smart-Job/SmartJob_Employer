// Cách hiện số, tiền và chữ viết tắt của tên, dùng chung cho mọi màn.
//
// Ngày giờ không nằm ở đây mà ở dateText.ts. File này không import gì trong dự
// án để màn nào cũng gọi được mà không kéo theo vòng phụ thuộc.

/** Ngôn ngữ ứng dụng → locale của Intl: tiếng Anh là en-GB, còn lại vi-VN. */
export function localeOf(lang: string | null | undefined): string {
  return (lang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN';
}

/** Số tiền kèm chữ "đ" theo ngôn ngữ đang dùng (vi: 1.234.000đ). Không có số thì trả ''. */
export function moneyText(amount: number | null | undefined, lang: string | null | undefined): string {
  if (amount == null) {
    return '';
  }
  return amount.toLocaleString(localeOf(lang)) + 'đ';
}

/**
 * Chữ cái đầu của từ đầu và từ cuối trong tên, viết hoa: "Nguyễn Văn An" → "NA".
 * Tên rỗng thì trả '?' để ô ảnh đại diện không bị trống.
 */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return '?';
  }
  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
  return (first + last).toUpperCase();
}
