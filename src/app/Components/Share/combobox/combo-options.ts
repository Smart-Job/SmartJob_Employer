import {ComboOption} from './combobox.component';

/**
 * Giữ nguyên mảng `options` giữa các lượt kiểm tra thay đổi.
 *
 * Getter trả mảng mới mỗi lần thì Angular coi như input đổi liên tục (và ở chế
 * độ dev báo lỗi "changed after checked"). Cache này chỉ dựng lại khi một trong
 * các `deps` đổi (so bằng ===): mảng dữ liệu gốc, và chính các nhãn đã dịch —
 * nên đổi ngôn ngữ hay bản dịch tải xong là danh sách tự dựng lại.
 *
 *   private combos = new ComboOptionsCache();
 *   get provinceOptions(): ComboOption[] {
 *     const choose = this.translate.instant('post.choose');
 *     return this.combos.get('province', [this.provinces, choose], () => [
 *       {value: null, label: choose},
 *       ...this.provinces.map(item => ({value: item.code, label: item.name}))
 *     ]);
 *   }
 */
export class ComboOptionsCache {

  private entries = new Map<string, {deps: readonly unknown[]; options: ComboOption[]}>();

  get(key: string, deps: readonly unknown[], build: () => ComboOption[]): ComboOption[] {
    const entry = this.entries.get(key);
    if (entry && entry.deps.length === deps.length && entry.deps.every((dep, i) => dep === deps[i])) {
      return entry.options;
    }
    const options = build();
    this.entries.set(key, {deps: [...deps], options});
    return options;
  }
}

/** Danh mục {code, name} → các mục chọn, có (hoặc không) một mục đầu cho "chưa chọn". */
export function lookupOptions(items: readonly {code: any; name: string}[],
                              first?: ComboOption): ComboOption[] {
  const rows = (items ?? []).map(item => ({value: item.code, label: item.name}));
  return first ? [first, ...rows] : rows;
}
