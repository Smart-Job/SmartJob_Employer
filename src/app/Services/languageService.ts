import {Injectable} from '@angular/core';
import {TranslateService} from '@ngx-translate/core';
import {DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES} from '../app.config';

export const LANGUAGE_STORAGE_KEY = 'language';

@Injectable({providedIn: 'root'})
export class LanguageService {
  constructor(private translate: TranslateService) {
  }

  init(): void {
    this.translate.addLangs([...SUPPORTED_LANGUAGES]);
    this.translate.setDefaultLang(DEFAULT_LANGUAGE);
    this.translate.use(this.getCurrentLanguage());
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
