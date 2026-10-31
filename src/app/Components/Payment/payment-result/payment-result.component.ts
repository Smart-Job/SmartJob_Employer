import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {MenuComponent} from '../../Share/menu/menu.component';
import {PaymentOrder, VNPAY_USER_CANCELLED} from '../../../Models/payment';
import {ResponseBackend} from '../../../Models/response';
import {errorMessage} from '../../../Services/apiError';
import {PaymentService} from '../../../Services/paymentService';
import {PostService} from '../../../Services/postService';
import {ToastService} from '../../../Services/toastService';

/** Mỗi 2 giây một lần, tối đa 30 giây — theo tài liệu tích hợp. */
const POLL_EVERY = 2000;
const POLL_LIMIT = 15;

/**
 * Kết quả thanh toán — /payment/result?code=...
 *
 * VNPay chuyển trình duyệt về đây sau khi khách trả tiền. Backend đã ghim địa
 * chỉ này trong cấu hình (PAYMENT_RESULT_URL), nên ĐƯỜNG DẪN LÀ CỐ ĐỊNH: đổi
 * nó ở đây là khách trả tiền xong rơi vào trang 404.
 *
 * Nguyên tắc duy nhất của màn này: TIN TRẠNG THÁI TỪ SERVER. Tham số trên URL
 * là thứ khách hàng nhìn thấy và sửa được, còn thứ quyết định là bản ghi đơn ở
 * backend, nơi VNPay báo về bằng IPN (server ↔ server). Nên màn này không đọc
 * gì từ URL ngoài mã đơn, và mã đơn cũng chỉ để đi hỏi backend.
 *
 * Vì sao phải gọi lặp: IPN của VNPay đi đường riêng và có thể tới sau cú
 * chuyển hướng vài giây. Hiện "thất bại" ngay lúc vừa về là nói sai với người
 * vừa trả tiền thật.
 */
@Component({
  selector: 'app-payment-result',
  standalone: true,
  imports: [CommonModule, TranslateModule, MenuComponent],
  templateUrl: './payment-result.component.html',
  styleUrl: './payment-result.component.scss'
})
export class PaymentResultComponent implements OnInit, OnDestroy {

  code: string = '';
  order: PaymentOrder | null = null;

  loading: boolean = true;
  /** Không có mã đơn trên URL — không có gì để tra. */
  noCode: boolean = false;
  failed: boolean = false;

  /** Đã gọi lặp hết số lần cho phép mà đơn vẫn chưa ngã ngũ. */
  gaveUp: boolean = false;
  private tries: number = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private alive: boolean = true;

  /** Đang chạy nốt việc dở (đăng tin / đẩy nổi bật) sau khi mua xong. */
  busy: boolean = false;
  /** Đang bấm nút giả lập của đơn MOCK. */
  mocking: boolean = false;

  constructor(private http: HttpClient,
              private route: ActivatedRoute,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  paymentService: PaymentService = new PaymentService(this.http);
  postService: PostService = new PostService(this.http);

  ngOnInit(): void {
    // `code` là tên tham số backend dùng. Nhận thêm vnp_TxnRef phòng khi rơi
    // thẳng từ VNPay về đây mà không qua backend — mã đơn cũng chính là mã
    // giao dịch gửi sang cổng.
    const params = this.route.snapshot.queryParamMap;
    this.code = (params.get('code') ?? params.get('vnp_TxnRef') ?? '').trim();

    if (!this.code) {
      this.loading = false;
      this.noCode = true;
      return;
    }
    this.poll();
  }

  ngOnDestroy(): void {
    this.alive = false;
    this.stopTimer();
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /* ---------- Gọi lặp ---------- */

  private poll(): void {
    this.tries++;

    this.paymentService.getOrder(this.code).subscribe({
      next: (response: ResponseBackend) => {
        if (!this.alive) {
          return;
        }
        this.loading = false;
        if (!response.success || !response.data) {
          this.failed = true;
          this.toast.error(response.message);
          return;
        }
        this.order = response.data as PaymentOrder;

        // Đơn đã ngã ngũ thì thôi, không hỏi nữa.
        if (this.order.status !== 'PENDING') {
          return;
        }
        if (this.tries >= POLL_LIMIT) {
          this.gaveUp = true;
          return;
        }
        this.timer = setTimeout(() => this.poll(), POLL_EVERY);
      },
      error: (error: HttpErrorResponse) => {
        if (!this.alive) {
          return;
        }
        this.loading = false;
        this.failed = true;
        this.toast.error(errorMessage(error) || this.translate.instant('pay.loadFailed'));
      }
    });
  }

  /** Hỏi lại ngay, bắt đầu lại bộ đếm. Dùng cho nút "Kiểm tra lại". */
  checkAgain(): void {
    if (this.busy) {
      return;
    }
    this.stopTimer();
    this.tries = 0;
    this.gaveUp = false;
    this.failed = false;
    this.loading = true;
    this.poll();
  }

  /* ---------- Trạng thái để vẽ ---------- */

  get status(): string {
    return this.order?.status ?? '';
  }

  /** Chờ thanh toán / chờ VNPay xác nhận, vẫn đang hỏi lại. */
  get waiting(): boolean {
    return this.status === 'PENDING' && !this.gaveUp;
  }

  /**
   * Hết thời gian thanh toán.
   *
   * Nhận biết bằng ĐƠN KHÔNG CÒN paymentUrl và chưa có mã trả về của cổng —
   * tức khách chưa từng trả. Không chờ trạng thái EXPIRED: QueryDR của VNPay
   * sandbox luôn lỗi nên trên sandbox đơn bỏ dở nằm mãi ở PENDING.
   */
  get timedOut(): boolean {
    return this.status === 'PENDING' && !this.order?.paymentUrl && !this.order?.responseCode;
  }

  /** Đã trả tiền và gói đã kích hoạt. */
  get activated(): boolean {
    return this.status === 'SUCCESS' && !!this.order?.subscriptionId;
  }

  /** Đã nhận tiền nhưng chưa gắn được vào gói nào — ca phải nhờ hỗ trợ. */
  get needsSupport(): boolean {
    return (this.status === 'SUCCESS' && !this.order?.subscriptionId)
      || this.status === 'REVIEW_REQUIRED';
  }

  /** Khách tự bấm huỷ ở trang VNPay, khác hẳn thẻ bị từ chối. */
  get userCancelled(): boolean {
    return this.status === 'FAILED' && this.order?.responseCode === VNPAY_USER_CANCELLED;
  }

  /** Đơn giả lập còn chờ: chỉ có ở môi trường dev bật giả lập. */
  get canMock(): boolean {
    return this.order?.gateway === 'MOCK' && this.status === 'PENDING';
  }

  /* ---------- Việc còn dở ---------- */

  /** Việc người dùng đang làm trước khi bị chặn, do backend trả lại. */
  get action(): string {
    return this.activated ? (this.order?.returnContext?.action ?? '') : '';
  }

  /**
   * Chạy nốt việc đang dở.
   *
   * Backend KHÔNG tự làm việc này dù nó giữ returnContext — nó chỉ nhớ hộ. Nên
   * phải gọi lại đúng lệnh cũ, và phải gọi từ đây chứ không phải từ trang gói:
   * chỉ ở đây mới chắc chắn tiền đã vào và gói đã chạy.
   */
  continueWork(): void {
    const work = this.order?.returnContext;
    if (!work || this.busy) {
      return;
    }

    if (work.action === 'SCHEDULE_INTERVIEW' && work.applicationId) {
      this.router.navigate(['/applications', work.applicationId]);
      return;
    }
    if (!work.postId) {
      return;
    }

    this.busy = true;
    const postId = work.postId;
    const call = work.action === 'FEATURE_POST'
      ? this.postService.featurePost(postId)
      : this.postService.updateStatus(postId, 'ACTIVE');

    call.subscribe({
      next: (response: ResponseBackend) => {
        this.busy = false;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.toast.success(response.message);
        this.router.navigate(['/posts', postId]);
      },
      error: (error: HttpErrorResponse) => {
        this.busy = false;
        // Vẫn hỏng sau khi đã mua xong thì đừng giữ người dùng lại ở đây: đưa
        // về đúng tin đó để họ tự xử lý, kèm câu báo lỗi của backend.
        this.toast.error(errorMessage(error) || this.translate.instant('pay.continueFailed'));
        this.router.navigate(['/posts', postId]);
      }
    });
  }

  /* ---------- Giả lập (chỉ môi trường dev) ---------- */

  completeMock(success: boolean): void {
    if (!this.canMock || this.mocking) {
      return;
    }
    this.mocking = true;

    this.paymentService.completeMock(this.code, success).subscribe({
      next: () => {
        this.mocking = false;
        this.checkAgain();
      },
      error: (error: HttpErrorResponse) => {
        this.mocking = false;
        // 404 = máy chủ này tắt giả lập. Đó là cấu hình, không phải lỗi người
        // dùng, nên nói đúng như vậy.
        this.toast.error(error.status === 404
          ? this.translate.instant('pay.mockOff')
          : errorMessage(error) || this.translate.instant('pay.mockFailed'));
      }
    });
  }

  /* ---------- Đi tiếp ---------- */

  goSubscription(): void {
    this.router.navigate(['/subscription']);
  }

  goOrders(): void {
    this.router.navigate(['/payments']);
  }

  /** Mở lại trang thanh toán của chính đơn này, khi nó còn hiệu lực. */
  payAgain(): void {
    const url = this.order?.paymentUrl;
    if (url) {
      window.location.href = url;
    }
  }

  money(amount?: number | null): string {
    if (amount == null) {
      return '';
    }
    return amount.toLocaleString(this.locale()) + 'đ';
  }

  timeText(value?: string): string {
    if (!value) {
      return '';
    }
    const time = new Date(value);
    return isNaN(time.getTime())
      ? ''
      : time.toLocaleString(this.locale(), {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
  }

  private locale(): string {
    return (this.translate.currentLang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN';
  }
}
