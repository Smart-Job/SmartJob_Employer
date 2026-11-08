// Tiến độ tuyển của đợt hiện tại, đặt trên đầu màn chi tiết tin — trả lời ngay
// ba câu người tuyển hay hỏi nhất khi mở một tin: đã tuyển được bao nhiêu
// người, còn bao lâu nhận hồ sơ, và tin còn hiển thị được bao lâu.
//
// Tách thành thành phần riêng vì stylesheet của màn chi tiết tin đã sát ngân
// sách 8 kB; nhét thêm vào đó là bản dựng báo vượt ngân sách.
//
// Số người đã tuyển lấy từ employer/applications/overview với ĐÚNG số đợt hiện
// tại: mỗi đợt có chỉ tiêu riêng, đếm gộp mọi đợt thì đợt hai đã "tuyển đủ" ngay
// khi vừa mở. Hỏng thì im lặng ẩn phần đó — đây là thông tin phụ của màn.

import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, Input, OnChanges, SimpleChanges} from '@angular/core';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {ApplicationOverview} from '../../../Models/application';
import {PostSummary, RecruitmentRound} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {ApplicationService} from '../../../Services/applicationService';
import {daysLeft, daysLeftKey} from '../../../Services/deadline';

/** Còn từng này ngày hiển thị trở xuống thì nhắc. */
const PAID_WARN_DAYS = 3;

@Component({
  selector: 'app-post-progress',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './post-progress.component.html',
  styleUrl: './post-progress.component.scss'
})
export class PostProgressComponent implements OnChanges {

  @Input() post: PostSummary | null = null;
  /** Đợt hiện tại. null là chưa đọc được đợt, hoặc tin chưa đăng lần nào. */
  @Input() round: RecruitmentRound | null = null;

  /** Số đơn HIRED của đợt. null là chưa biết — ẩn thanh tiến độ, không hiện 0. */
  hired: number | null = null;

  /** Đánh số lần nạp, để đổi tin nhanh không lấy nhầm số của tin trước. */
  private token: number = 0;

  constructor(private http: HttpClient, private translate: TranslateService) {
  }

  applicationService: ApplicationService = new ApplicationService(this.http);

  ngOnChanges(changes: SimpleChanges): void {
    // Màn cha đọc lại đợt mỗi lần đọc lại tin (đóng, mở lại, sửa chỉ tiêu) và
    // đưa xuống một object mới — mỗi lần như thế đếm lại cho chắc. Không bám
    // theo `post`: đổi sang tin khác thì đợt của tin đó tới sau, đếm lúc ấy là
    // đếm nhầm đợt của tin trước.
    if (changes['round']) {
      this.loadHired();
    }
  }

  private loadHired(): void {
    const token = ++this.token;
    const postId = this.post?.id;
    const number = this.round?.number;
    this.hired = null;
    if (!postId || !number) {
      return;
    }
    this.applicationService.getOverview(postId, number).subscribe({
      next: (response: ResponseBackend) => {
        if (token !== this.token || !response.success) {
          return;
        }
        const overview = (response.data ?? {}) as ApplicationOverview;
        this.hired = overview.byStatus?.['HIRED'] ?? 0;
      },
      error: () => {
        // Im lặng: không có số thì không vẽ thanh, phần hạn bên dưới vẫn đúng.
      }
    });
  }

  /** Mốc giờ hiện tại; tách riêng để bài kiểm thử cố định được hôm nay. */
  protected now(): number {
    return Date.now();
  }

  /* ---------- Tuyển được bao nhiêu ---------- */

  get total(): number {
    return this.round?.positions ?? 0;
  }

  get percent(): number {
    if (this.hired === null || this.total <= 0) {
      return 0;
    }
    return Math.min(100, Math.round(this.hired / this.total * 100));
  }

  get filled(): boolean {
    return this.hired !== null && this.total > 0 && this.hired >= this.total;
  }

  /* ---------- Hạn nhận hồ sơ ---------- */

  /**
   * Chỉ nói hạn khi tin đang mở hoặc vừa hết hạn. Tin nháp chưa nhận hồ sơ,
   * tin đã đóng tay thì hạn không còn là việc cần theo dõi.
   */
  get expireLeft(): number | null {
    const status = this.post?.status;
    if (status !== 'ACTIVE' && status !== 'EXPIRED') {
      return null;
    }
    // Tin EXPIRED mà mốc còn ở tương lai là dữ liệu lạ; tin vào trạng thái.
    return status === 'EXPIRED' ? -1 : daysLeft(this.post?.expireDate, this.now());
  }

  get expireKey(): string {
    return daysLeftKey(this.expireLeft, 'postProgress.expire');
  }

  /* ---------- Thời hạn hiển thị ---------- */

  /**
   * Nhắc khi tin đang hiển thị mà thời hạn đã trả tiền sắp hết: qua mốc đó thì
   * mở lại tin tốn một lượt đăng, nên người tuyển cần biết trước vài ngày.
   */
  get paidLeft(): number | null {
    if (this.post?.status !== 'ACTIVE') {
      return null;
    }
    const left = daysLeft(this.post.paidUntil, this.now());
    return left !== null && left <= PAID_WARN_DAYS ? left : null;
  }

  get paidKey(): string {
    return daysLeftKey(this.paidLeft, 'postProgress.paid');
  }

  get visible(): boolean {
    return (!!this.round && this.hired !== null) || !!this.expireKey || !!this.paidKey;
  }

  dateText(value?: string): string {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    return isNaN(date.getTime())
      ? ''
      : date.toLocaleDateString(this.translate.currentLang || 'vi',
        {day: '2-digit', month: '2-digit', year: 'numeric'});
  }
}
