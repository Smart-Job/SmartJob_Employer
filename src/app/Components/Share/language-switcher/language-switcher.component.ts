import {CommonModule} from '@angular/common';
import {Component} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslateModule} from '@ngx-translate/core';
import {LanguageService} from '../../../Services/languageService';

/**
 * Nút đổi ngôn ngữ. Đặt component này vào bất kỳ màn hình nào cần.
 * Đổi ngôn ngữ có hiệu lực ngay, không phải tải lại trang.
 */
@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule],
  templateUrl: './language-switcher.component.html',
  styleUrl: './language-switcher.component.scss'
})
export class LanguageSwitcherComponent {
  languages: string[] = [];
  currentLanguage: string = '';

  constructor(private languageService: LanguageService) {
    this.languages = this.languageService.getLanguages();
    this.currentLanguage = this.languageService.getCurrentLanguage();
  }

  onChangeLanguage(language: string) {
    this.currentLanguage = language;
    this.languageService.setLanguage(language);
  }
}
