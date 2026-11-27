import {Injectable} from '@angular/core';
import {TranslateService} from '@ngx-translate/core';
import {DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES} from '../app.constants';

export const LANGUAGE_STORAGE_KEY = 'language';

@Injectable({providedIn: 'root'})
export class LanguageService {
  constructor(private translate: TranslateService) {
  }

  init(): void {
    this.translate.addLangs([...SUPPORTED_LANGUAGES]);
    this.translate.setDefaultLang(DEFAULT_LANGUAGE);

    const language = this.getCurrentLanguage();
    this.translate.use(language);

    // Ghi lại ngay cả khi ngôn ngữ suy ra từ trình duyệt chứ không phải người
    // dùng tự chọn. buildHeaders() chỉ đọc được localStorage, không gọi được
    // hàm này — không ghi thì lần đầu vào bằng trình duyệt tiếng Anh sẽ ra
    // giao diện tiếng Anh nhưng Accept-Language lại gửi 'vi', và dữ liệu từ
    // API (tên kỹ năng, phúc lợi...) trả về tiếng Việt lẫn vào giao diện Anh.
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  }

  getCurrentLanguage(): string {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY)?.trim();
    if (saved && this.isSupported(saved)) {
      return saved;
    }

    const browserLang = navigator.language.split('-')[0];
    return this.isSupported(browserLang) ? browserLang : DEFAULT_LANGUAGE;
  }

  /** Đổi ngôn ngữ ngay lập tức, không cần tải lại trang. */
  setLanguage(language: string): void {
    if (!this.isSupported(language)) {
      return;
    }
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    this.translate.use(language);
  }

  getLanguages(): string[] {
    return [...SUPPORTED_LANGUAGES];
  }

  private isSupported(language: string): boolean {
    return (SUPPORTED_LANGUAGES as readonly string[]).includes(language);
  }
}
