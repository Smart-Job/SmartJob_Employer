// Dựng tờ CV từ mẫu HTML của backend cộng dữ liệu từng mục.
//
// Chỉ dùng khi `ResumeContentResponse.html` rỗng. Phần lớn CV đã có sẵn `html`
// dựng từ lúc ứng viên nộp; đây là đường dự phòng cho những bản chỉ có
// `templateHtml` kèm dữ liệu rời.
//
// Mẫu là HTML rỗng đánh dấu bằng hai thuộc tính:
//   data-repeat="experiences"        nhân bản phần tử cho từng phần tử của mảng
//   data-repeat="sectionItems.AWARD" nhân bản theo nhóm mục tuỳ biến có mã đó
//   data-field="profile.email"       điền giá trị theo đường dẫn từ gốc dữ liệu
//   data-field="companyName"         điền giá trị của phần tử đang được lặp
// data-section-code chỉ để backend nhận diện mục, dựng hình không cần tới.
//
// ĐÂY LÀ BẢN RÚT GỌN CHỈ ĐỂ ĐỌC. Bản đầy đủ nằm ở web ứng viên
// (Services/resumeRenderer.ts) và có thêm chế độ sửa tại chỗ: data-path,
// contenteditable, writeAt/parseDate để chữ gõ trên trang chảy ngược về dữ
// liệu. Nhà tuyển dụng không sửa CV của ứng viên nên toàn bộ chiều ghi đó
// không mang sang, cùng với Models/resume.ts và BLANK_ITEM.

/**
 * Dữ liệu CV. Để lỏng vì phía nhà tuyển dụng chỉ đọc rồi đổ vào mẫu — ràng
 * buộc kiểu từng mục là việc của màn soạn CV bên web ứng viên.
 */
export interface ResumeData {
  [key: string]: unknown;

  sectionItems?: {sectionCode?: string; items?: unknown[]}[];
}

/**
 * Backend lưu ngày theo ISO: yyyy-MM cho mốc thời gian, yyyy-MM-dd cho ngày
 * sinh. Trên tờ CV thì hiện dạng người Việt quen đọc.
 */
const MONTH_FIELDS = ['startDate', 'endDate', 'issuedDate', 'expiredDate'];
const DAY_FIELDS = ['dateOfBirth'];

function isDateField(field: string): boolean {
  return MONTH_FIELDS.includes(field) || DAY_FIELDS.includes(field);
}

function displayDate(field: string, value: string): string {
  if (DAY_FIELDS.includes(field)) {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return day ? `${day[3]}/${day[2]}/${day[1]}` : value;
  }
  if (!MONTH_FIELDS.includes(field)) {
    return value;
  }
  const month = /^(\d{4})-(\d{2})$/.exec(value);
  return month ? `${month[2]}/${month[1]}` : value;
}

/** Dựng tờ CV. Trả về chuỗi HTML đã điền đầy đủ. */
export function renderResume(templateHtml: string, data: ResumeData): string {
  const root = parse(templateHtml);
  expandRepeats(root, data);
  fillFields(root, data);
  return root.innerHTML;
}

/**
 * Bọc mẫu trong một <div> chứ không dùng DOMParser: mẫu CV mang theo thẻ
 * <style> của chính nó ở mức cao nhất, mà DOMParser sẽ nhấc thẻ đó lên <head>,
 * nên đọc lại body.innerHTML là mất sạch bố cục tờ giấy.
 *
 * Mẫu do quản trị viên soạn và backend trả về, không phải thứ ứng viên gõ vào.
 * Dữ liệu của ứng viên không bao giờ đi qua đường này — xem setText.
 */
function parse(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

// Có mẫu đặt data-repeat và data-field lên cùng một phần tử (ví dụ ô kỹ năng:
// <span data-repeat="skills" data-field="name">). querySelectorAll chỉ trả về
// phần tử con, nên phải xét cả chính phần tử gốc, không thì những ô đó rỗng.
function slotsIn(scope: HTMLElement, selector: string): HTMLElement[] {
  const found = Array.from(scope.querySelectorAll<HTMLElement>(selector));
  if (scope.matches(selector)) {
    found.unshift(scope);
  }
  return found;
}

/** Mảng ứng với một đường dẫn data-repeat. */
function listAt(data: ResumeData, repeatPath: string): unknown[] {
  if (!repeatPath.startsWith('sectionItems.')) {
    const value = data[repeatPath];
    return Array.isArray(value) ? value : [];
  }
  const code = repeatPath.slice('sectionItems.'.length);
  const group = (data.sectionItems ?? []).find(item => item.sectionCode === code);
  return Array.isArray(group?.items) ? group!.items! : [];
}

function expandRepeats(root: HTMLElement, data: ResumeData): void {
  for (const holder of Array.from(root.querySelectorAll<HTMLElement>('[data-repeat]'))) {
    const parent = holder.parentNode;
    const repeatPath = holder.dataset['repeat'] ?? '';
    if (!parent || !repeatPath) {
      continue;
    }

    for (const item of listAt(data, repeatPath)) {
      const clone = holder.cloneNode(true) as HTMLElement;
      clone.removeAttribute('data-repeat');
      rebase(clone);
      fillItem(clone, item);
      parent.insertBefore(clone, holder);
    }

    // Bỏ khuôn gốc đi, kể cả khi mảng rỗng: để lại thì tờ CV có một dòng trống
    // mang nguyên chữ mẫu.
    parent.removeChild(holder);
  }
}

// Đánh dấu ô nào thuộc phần tử đang lặp. Ô mang đường dẫn có dấu chấm là đường
// dẫn tính từ gốc dữ liệu, không thuộc phần tử này nên để nguyên cho lượt cuối.
function rebase(scope: HTMLElement): void {
  for (const slot of slotsIn(scope, '[data-field]')) {
    const path = slot.dataset['field'] ?? '';
    if (!path.includes('.')) {
      slot.setAttribute('data-relative', path);
      slot.removeAttribute('data-field');
    }
  }
}

// Điền một phần tử được lặp: tra bằng tên trường ngắn vì nguồn chính là phần tử
// đó. Ô mang đường dẫn tuyệt đối nằm lẫn trong đây để dành cho lượt cuối.
function fillItem(scope: HTMLElement, item: unknown): void {
  for (const slot of slotsIn(scope, '[data-relative]')) {
    const field = slot.dataset['relative'] ?? '';
    setText(slot, field, walk(item, [field]));
    slot.removeAttribute('data-relative');
  }
}

// Lượt cuối ở gốc dữ liệu. Ô đã điền ở vòng lặp không còn data-field nên không
// bị điền đè bằng dữ liệu gốc rồi thành rỗng.
function fillFields(root: HTMLElement, data: ResumeData): void {
  for (const slot of Array.from(root.querySelectorAll<HTMLElement>('[data-field]'))) {
    const path = (slot.dataset['field'] ?? '').split('.');
    setText(slot, path[path.length - 1] ?? '', walk(data, path));
    slot.removeAttribute('data-field');
  }
}

function setText(slot: HTMLElement, field: string, value: unknown): void {
  // textContent chứ không phải innerHTML: chữ ứng viên gõ không được phép trở
  // thành thẻ HTML trong tờ CV. Giá trị backend lưu có thể đã bọc thẻ <p>, bóc
  // ra để không thấy thẻ hiện nguyên văn trên trang.
  const text = value === null || value === undefined ? '' : stripTags(String(value));
  slot.textContent = isDateField(field) ? displayDate(field, text) : text;
}

/**
 * Bóc thẻ khỏi chữ của ứng viên.
 *
 * Dùng DOMParser chứ không phải div.innerHTML: DOMParser dựng ra một tài liệu
 * không gắn với cửa sổ nào, nên `<img src=...>` hay `<img onerror=...>` lẫn
 * trong chữ không hề được tải hay chạy. Ở đây không sợ mất thẻ <style> như lúc
 * đọc mẫu, vì thứ cần lấy chỉ là chữ trần.
 */
function stripTags(text: string): string {
  if (!text.includes('<')) {
    return text;
  }
  const parsed = new DOMParser().parseFromString(text, 'text/html');
  return (parsed.body.textContent ?? '').trim();
}

function walk(source: unknown, tokens: string[]): unknown {
  let cursor: unknown = source;
  for (const token of tokens) {
    if (cursor === null || cursor === undefined) {
      return undefined;
    }
    // Mảng sectionItems tra theo mã mục chứ không theo số thứ tự, và tra xong
    // thì phải đi tiếp vào items: đường dẫn sectionItems.AWARD.0.title dùng cả
    // hai kiểu chỉ mục, nếu dừng ở nhóm thì token "0" không tìm thấy gì.
    if (Array.isArray(cursor) && !/^\d+$/.test(token)) {
      const group = cursor.find(entry => (entry as {sectionCode?: string}).sectionCode === token);
      cursor = group ? (group as {items?: unknown}).items : undefined;
    } else {
      cursor = (cursor as {[name: string]: unknown})[token];
    }
  }
  return cursor;
}
