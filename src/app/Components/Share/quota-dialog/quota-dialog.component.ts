import {CommonModule} from '@angular/common';
import {Component, EventEmitter, Input, Output} from '@angular/core';
import {Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {QuotaExceeded} from '../../../Models/payment';
import {ReturnContext} from '../../../Models/payment';
import {rememberWork} from '../../../Services/pendingWork';

/**
 * Hộp thoại "hết hạn mức", dùng chung cho cả ba chỗ tiêu hạn mức: đăng tin,
 * đẩy tin nổi bật, đặt lịch phỏng vấn trực tuyến.
 *
 * Để ở một chỗ vì phần khó không phải cái hộp mà là thứ tự: PHẢI nhớ việc đang
 * làm dở TRƯỚC khi rời trang, nếu không người dùng mua gói xong quay về sẽ
 * không còn đường nào quay lại việc cũ. Viết lại ba lần là ba cơ hội quên.
 *
 * Màn hình gọi:
 *   <app-quota-dialog [quota]="quota" [work]="{action: 'PUBLISH_POST', postId: id}"
 *                     (closed)="quota = null" (useOnsite)="switchToOnsite()"/>
 */
@Component({
  selector: 'app-quota-dialog',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './quota-dialog.component.html',
  styleUrl: './quota-dialog.component.scss'
})
export class QuotaDialogComponent {
  /** null là không hiện gì. Gán bằng kết quả của quotaFrom(error). */
  @Input() quota: QuotaExceeded | null = null;
  /** Việc đang làm dở, để quay lại được sau khi mua xong. */
  @Input() work: ReturnContext | null = null;

  @Output() closed = new EventEmitter<void>();
  /**
   * Chỉ dùng cho hạn mức phút phỏng vấn: đổi buổi sang gặp trực tiếp thì không
   * tốn phút nào, và đó thường là lối thoát hợp lý hơn là mua gói ngay.
   */
  @Output() useOnsite = new EventEmitter<void>();

  constructor(private router: Router, private translate: TranslateService) {
  }

  /** Tên tài nguyên đã hết, bằng tiếng người. */
  get featureName(): string {
    return this.quota ? this.translate.instant('quota.feature.' + this.quota.feature) : '';
  }

  /** Đang nói về phút phỏng vấn? Chỉ lúc đó mới mời chuyển sang gặp trực tiếp. */
  get isMinutes(): boolean {
    return this.quota?.feature === 'INTERVIEW_MINUTES';
  }

  /**
   * Hạn mức dạng "3/3". Gói không giới hạn không bao giờ rơi vào hộp này nên
   * không cần lo trường hợp limit null, nhưng vẫn phòng để khỏi hiện "3/null".
   */
  get usage(): string {
    const used = this.quota?.used;
    const limit = this.quota?.limit;
    if (used == null) {
      return '';
    }
    return limit == null ? String(used) : used + '/' + limit;
  }

  /** Mốc hạn mức được cấp lại, theo giờ máy người dùng. */
  get resetText(): string {
    const value = this.quota?.resetAt;
    if (!value) {
      return '';
    }
    const time = new Date(value);
    if (isNaN(time.getTime())) {
      return '';
    }
    const locale = (this.translate.currentLang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN';
    return time.toLocaleString(locale, {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  close(): void {
    this.closed.emit();
  }

  chooseOnsite(): void {
    this.useOnsite.emit();
    this.closed.emit();
  }

  /**
   * Sang trang gói. Nhớ việc đang làm dở TRƯỚC khi đi — xem chú thích đầu lớp.
   */
  goUpgrade(): void {
    rememberWork(this.work);
    this.closed.emit();
    this.router.navigate(['/subscription']);
  }
}
