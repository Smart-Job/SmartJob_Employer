import {CommonModule} from '@angular/common';
import {Component, HostListener} from '@angular/core';
import {TranslateModule} from '@ngx-translate/core';
import {LanguageService} from '../../../Services/languageService';

/**
 * Nút đổi ngôn ngữ, dạng xổ xuống. Đặt vào bất kỳ màn hình nào cần.
 * Đổi ngôn ngữ có hiệu lực ngay, không phải tải lại trang.
 *
 * Trước đây nó bày hết các ngôn ngữ ra thành một thanh gạt. Thanh menu là cột
 * dọc hẹp nên bày hết ra thì chiếm mất một hàng; giờ chỉ hiện cờ đang chọn,
 * bấm mới xổ danh sách.
 */
@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './language-switcher.component.html',
  styleUrl: './language-switcher.component.scss'
})
export class LanguageSwitcherComponent {
  languages: string[] = [];
  currentLanguage: string = '';
  open: boolean = false;

  constructor(private languageService: LanguageService) {
    this.languages = this.languageService.getLanguages();
    this.currentLanguage = this.languageService.getCurrentLanguage();
  }

  // Chặn sự kiện nổi lên document, nếu không thì cái listener đóng bên dưới
  // bắt được ngay chính cú bấm này và đóng lại lập tức.
  toggle(event: MouseEvent): void {
    event.stopPropagation();
    this.open = !this.open;
  }

  onChangeLanguage(language: string): void {
    this.currentLanguage = language;
    this.languageService.setLanguage(language);
    this.open = false;
  }

  @HostListener('document:click')
  closeOnOutsideClick(): void {
    this.open = false;
  }

  @HostListener('document:keydown.escape')
  closeOnEscape(): void {
    this.open = false;
  }
}
