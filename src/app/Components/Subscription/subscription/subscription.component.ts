import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {MenuComponent} from '../../Share/menu/menu.component';
import {DateRangeFilterComponent} from '../../Share/date-range-filter/date-range-filter.component';
import {DayRange, dayRangeFrom} from '../../Share/date-range-filter/date-range';
import {CreateOrderRequest, PaymentOrder, ReturnContext} from '../../../Models/payment';
import {ResponseBackend} from '../../../Models/response';
import {
  CompanySubscription,
  PlanPrice,
  Quota,
  SubscriptionOverview,
  SubscriptionPlan,
  SubscriptionQuote
} from '../../../Models/subscription';
import {errorCode, errorMessage, quoteFrom} from '../../../Services/apiError';
import {forgetWork, rememberedWork} from '../../../Services/pendingWork';
import {SubscriptionService} from '../../../Services/subscriptionService';
import {ToastService} from '../../../Services/toastService';

/**
 * Gói dịch vụ — /subscription.
 *
 * Ba việc trên một màn: xem gói đang dùng còn bao nhiêu hạn mức, chọn mua gói,
 * và xem đã mua những gì.
 *
 * Bốn điều buộc phải làm đúng, mỗi cái đều có thể lấy tiền của người dùng sai:
 *
 *   1. SỐ TIỀN LẤY TỪ BÁO GIÁ, không lấy từ bảng gói. Bảng gói chỉ có giá niêm
 *      yết; nâng cấp còn được trừ giá trị còn lại của gói cũ. Nên nút "Nâng
 *      cấp" không mua ngay mà đi hỏi giá trước rồi mới hiện hộp xác nhận.
 *   2. Giá đổi giữa lúc xem và lúc bấm thì backend trả BÁO GIÁ MỚI. Phải hiện
 *      lại cho người ta đồng ý lần nữa, không được tự gửi lại con số mới.
 *   3. `limit = null` là KHÔNG GIỚI HẠN, không phải 0.
 *   4. Nhớ việc đang làm dở (returnContext) để mua xong còn quay lại được.
 */
@Component({
  selector: 'app-subscription',
  standalone: true,
  imports: [CommonModule, TranslateModule, MenuComponent, DateRangeFilterComponent],
  templateUrl: './subscription.component.html',
  styleUrl: './subscription.component.scss'
})
export class SubscriptionComponent implements OnInit {

  /* ---------- Gói hiện tại ---------- */

  overview: SubscriptionOverview | null = null;
  loading: boolean = true;
  failed: boolean = false;

  /* ---------- Bảng gói ---------- */

  plans: SubscriptionPlan[] = [];
  plansFailed: boolean = false;
  /** Số tháng đang chọn của từng gói, theo mã gói. */
  private monthsByPlan: Record<string, number> = {};

  /* ---------- Lịch sử ---------- */

  history: CompanySubscription[] = [];
  historyOpen: boolean = false;
  historyLoaded: boolean = false;
  /** Khoảng ngày tạo dòng gói, 'yyyy-MM-dd'; service đổi sang createdFrom/createdTo. */
  historyFrom: string = '';
  historyTo: string = '';
  /** Đánh số lần tải để kết quả của khoảng cũ về muộn không đè lên khoảng mới. */
  private historyToken: number = 0;

  /* ---------- Hộp xác nhận mua ---------- */

  quote: SubscriptionQuote | null = null;
  quoting: boolean = false;
  paying: boolean = false;
  /** Backend vừa trả báo giá khác với số đang hiện — phải nói rõ. */
  priceChanged: boolean = false;

  /** Việc đang làm dở, nhớ từ lúc bị chặn vì hết hạn mức. */
  work: ReturnContext | null = null;

  constructor(private http: HttpClient,
              private route: ActivatedRoute,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  subscriptionService: SubscriptionService = new SubscriptionService(this.http);

  ngOnInit(): void {
    this.work = rememberedWork();
    this.load();
    this.loadPlans();

    // Link có sẵn ?from/?to là người ta đang muốn xem lịch sử trong khoảng đó:
    // mở luôn phần lịch sử, đừng bắt bấm thêm mới thấy bộ lọc đã áp.
    const range = dayRangeFrom(this.route.snapshot.queryParamMap.get('from'),
      this.route.snapshot.queryParamMap.get('to'));
    this.historyFrom = range.from;
    this.historyTo = range.to;
    if (this.hasHistoryRange) {
      this.toggleHistory();
    }
  }

  /* ---------- Đọc ---------- */

  load(): void {
    this.loading = true;
    this.failed = false;

    this.subscriptionService.getOverview().subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (!response.success) {
          this.failed = true;
          this.toast.error(response.message);
          return;
        }
        this.overview = (response.data ?? {}) as SubscriptionOverview;
      },
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.failed = true;
        this.toast.error(errorMessage(error) || this.translate.instant('subs.loadFailed'));
      }
    });
  }

  loadPlans(): void {
    this.plansFailed = false;

    this.subscriptionService.getPlans().subscribe({
      next: (response: ResponseBackend) => {
        if (!response.success) {
          this.plansFailed = true;
          this.toast.error(response.message);
          return;
        }
        this.plans = (response.data ?? []) as SubscriptionPlan[];
        for (const plan of this.plans) {
          // Mặc định chọn kỳ ngắn nhất: người mua lần đầu thường muốn thử một
          // tháng, còn ai muốn mua dài thì tự bấm. Mặc định vào kỳ 12 tháng là
          // bày sẵn số tiền lớn nhất cho người chưa kịp đọc.
          const first = plan.prices?.[0]?.months;
          if (plan.code && first) {
            this.monthsByPlan[plan.code] = first;
          }
        }
      },
      error: (error: HttpErrorResponse) => {
        this.plansFailed = true;
        this.toast.error(errorMessage(error) || this.translate.instant('subs.plansFailed'));
      }
    });
  }

  toggleHistory(): void {
    this.historyOpen = !this.historyOpen;
    if (this.historyOpen && !this.historyLoaded) {
      this.loadHistory();
    }
  }

  get hasHistoryRange(): boolean {
    return !!this.historyFrom || !!this.historyTo;
  }

  /**
   * Đổi khoảng ngày của lịch sử. Ghi ?from=&to= lên đường dẫn như các màn danh
   * sách khác, để tải lại trang vẫn giữ bộ lọc.
   */
  onHistoryRange(range: DayRange): void {
    this.historyFrom = range.from;
    this.historyTo = range.to;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {from: range.from || null, to: range.to || null},
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
    this.loadHistory();
  }

  private loadHistory(): void {
    const token = ++this.historyToken;
    this.historyLoaded = false;
    this.subscriptionService.getHistory({from: this.historyFrom, to: this.historyTo}).subscribe({
      next: (response: ResponseBackend) => {
        if (token !== this.historyToken) {
          return;
        }
        this.historyLoaded = true;
        if (!response.success) {
          // Bỏ các dòng cũ: chúng thuộc khoảng ngày trước, để lại là nói sai.
          this.history = [];
          this.toast.error(response.message);
          return;
        }
        this.history = (response.data ?? []) as CompanySubscription[];
      },
      error: (error: HttpErrorResponse) => {
        if (token !== this.historyToken) {
          return;
        }
        this.historyLoaded = true;
        this.history = [];
        this.toast.error(errorMessage(error) || this.translate.instant('subs.historyFailed'));
      }
    });
  }

  /* ---------- Hạn mức ---------- */

  /**
   * Không giới hạn. PHẢI hỏi riêng chứ không gộp vào `limit ?? 0`: gói cao
   * nhất có limit null, mà 0 lại có nghĩa ngược hẳn là "không được dùng".
   */
  unlimited(quota?: Quota): boolean {
    return !!quota && (quota.limit === null || quota.limit === undefined);
  }

  /**
   * Phần trăm CÒN LẠI, 0..100. Chỉ gọi khi có giới hạn.
   *
   * Vẽ phần còn lại chứ không phải phần đã dùng, để thanh và con số bên cạnh
   * nói cùng một chuyện. Lúc đầu thanh vẽ phần đã dùng: hết sạch hạn mức thì
   * thanh ĐẦY kín nằm ngay cạnh chữ "Còn 0/20" — liếc qua tưởng còn nguyên.
   */
  leftPercent(quota?: Quota): number {
    const limit = quota?.limit ?? 0;
    if (limit <= 0) {
      return 0;
    }
    return Math.max(0, Math.min(100, Math.round(this.remaining(quota) / limit * 100)));
  }

  /** Sắp cạn: còn một phần tư hoặc ít hơn. Đổi màu thanh để nhìn là thấy. */
  lowOn(quota?: Quota): boolean {
    return !this.unlimited(quota) && this.leftPercent(quota) <= 25;
  }

  /** Còn lại. Phút phỏng vấn còn trừ thêm phần đang giữ cho buổi chưa diễn ra. */
  remaining(quota?: Quota): number {
    if (quota?.remaining != null) {
      return quota.remaining;
    }
    const limit = quota?.limit ?? 0;
    return Math.max(0, limit - (quota?.used ?? 0) - (quota?.reserved ?? 0));
  }

  /** Sắp hết hạn: còn 3 ngày hoặc ít hơn. Gói miễn phí không bao giờ hết hạn. */
  get expiringSoon(): boolean {
    if (!this.overview || this.overview.free || !this.overview.endsAt) {
      return false;
    }
    const ends = Date.parse(this.overview.endsAt);
    if (isNaN(ends)) {
      return false;
    }
    const left = ends - Date.now();
    return left > 0 && left <= 3 * 24 * 60 * 60 * 1000;
  }

  /* ---------- Bảng gói ---------- */

  monthsOf(plan: SubscriptionPlan): number {
    return this.monthsByPlan[plan.code] ?? plan.prices?.[0]?.months ?? 1;
  }

  setMonths(plan: SubscriptionPlan, months: number): void {
    this.monthsByPlan[plan.code] = months;
  }

  /** Mức giá ứng với số tháng đang chọn. */
  priceOf(plan: SubscriptionPlan): PlanPrice | null {
    const months = this.monthsOf(plan);
    return plan.prices?.find(price => price.months === months) ?? null;
  }

  /**
   * Mua được hay không. Thiếu `purchaseType` là không: gói Miễn phí, hoặc gói
   * thấp hơn gói đang chạy — backend không cho hạ gói giữa kỳ.
   */
  canBuy(plan: SubscriptionPlan): boolean {
    return !!plan.purchaseType && !!plan.prices?.length;
  }

  /** 'subs.buy' | 'subs.renew' | 'subs.upgrade' — chữ trên nút theo loại mua. */
  actionKey(plan: SubscriptionPlan): string {
    switch (plan.purchaseType) {
      case 'RENEW':
        return 'subs.renew';
      case 'UPGRADE':
        return 'subs.upgrade';
      default:
        return 'subs.buy';
    }
  }

  /* ---------- Mua ---------- */

  /**
   * Hỏi giá rồi mở hộp xác nhận.
   *
   * Không mua thẳng từ bảng giá: số trong bảng chưa trừ bù trừ nâng cấp, mà
   * chênh lệch đó có thể tới vài trăm nghìn.
   */
  askQuote(plan: SubscriptionPlan): void {
    if (!this.canBuy(plan) || this.quoting) {
      return;
    }
    this.quoting = true;
    this.priceChanged = false;

    this.subscriptionService.getQuote(plan.code, this.monthsOf(plan)).subscribe({
      next: (response: ResponseBackend) => {
        this.quoting = false;
        if (!response.success || !response.data) {
          this.toast.error(response.message);
          return;
        }
        this.quote = response.data as SubscriptionQuote;
      },
      error: (error: HttpErrorResponse) => {
        this.quoting = false;
        this.toast.error(errorMessage(error) || this.translate.instant('subs.quoteFailed'));
      }
    });
  }

  closeQuote(): void {
    if (this.paying) {
      return;
    }
    this.quote = null;
    this.priceChanged = false;
  }

  /**
   * Tạo đơn rồi sang trang thanh toán.
   *
   * Cùng tab, không mở tab mới: VNPay sẽ chuyển trình duyệt về
   * /payment/result?code=... sau khi xong, nên tab này chính là tab phải đi
   * tiếp. Mở tab mới thì cái tab cũ nằm lại với một trang gói đã cũ.
   */
  pay(): void {
    this.sendOrder(true);
  }

  /**
   * `withWork` false là gửi lại mà KHÔNG kèm việc đang làm dở — xem nhánh bắt
   * lỗi returnContext bên dưới.
   */
  private sendOrder(withWork: boolean): void {
    const quote = this.quote;
    if (!quote || this.paying) {
      return;
    }
    this.paying = true;

    const request: CreateOrderRequest = {
      planCode: quote.planCode,
      months: quote.months,
      // Gửi đúng số vừa hiện cho người dùng. Backend tính lại và so — đây là
      // cách nó biết người dùng đã nhìn thấy con số nào.
      expectedAmount: quote.amount,
      gateway: 'VNPAY',
      returnContext: (withWork ? this.work : null) ?? undefined
    };

    this.subscriptionService.createOrder(request).subscribe({
      next: (response: ResponseBackend) => {
        this.paying = false;
        if (!response.success || !response.data) {
          this.toast.error(response.message);
          return;
        }
        const order = response.data as PaymentOrder;
        // Đơn đã nhớ việc đang làm dở rồi, bộ nhớ tạm của màn hình hết việc.
        forgetWork();
        this.work = null;

        if (order.paymentUrl) {
          window.location.href = order.paymentUrl;
          return;
        }
        // Không có địa chỉ thanh toán (đơn giả lập chẳng hạn): đi thẳng sang
        // trang kết quả, nơi biết cách chờ và cách hỏi lại backend.
        this.quote = null;
        this.router.navigate(['/payment/result'], {queryParams: {code: order.code}});
      },
      error: (error: HttpErrorResponse) => {
        this.paying = false;

        // Giá đổi giữa lúc xem và lúc bấm: backend gửi kèm báo giá MỚI. Thay
        // số trong hộp và nói rõ, để người dùng đồng ý lần nữa — tự gửi lại
        // với số mới là trả tiền thay cho người ta.
        const fresh = quoteFrom(error);
        if (fresh) {
          this.quote = fresh;
          this.priceChanged = true;
          return;
        }

        // Việc đang nhớ đã cũ — tin bị xoá, hồ sơ chuyển sang công ty khác...
        // Backend từ chối CẢ ĐƠN vì returnContext không hợp lệ, tức là một mẩu
        // ghi chú cũ trong sessionStorage chặn hẳn đường mua gói. Bỏ nó đi rồi
        // gửi lại đúng một lần: mất cái nút "Tiếp tục", còn hơn không mua được.
        if (withWork && this.work && errorCode(error).includes('RETURN_CONTEXT')) {
          forgetWork();
          this.work = null;
          this.sendOrder(false);
          return;
        }
        this.toast.error(errorMessage(error) || this.translate.instant('subs.orderFailed'));
      }
    });
  }

  /* ---------- Hiển thị ---------- */

  /** Tiền VND. Backend trả số nguyên đồng, không có phần lẻ. */
  money(amount?: number | null): string {
    if (amount == null) {
      return '';
    }
    return amount.toLocaleString(this.locale()) + 'đ';
  }

  dateText(value?: string): string {
    if (!value) {
      return '';
    }
    const time = new Date(value);
    return isNaN(time.getTime())
      ? ''
      : time.toLocaleDateString(this.locale(), {day: '2-digit', month: '2-digit', year: 'numeric'});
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

  /** Hạn mức dạng chữ: số, hoặc "không giới hạn". */
  limitText(value?: number | null): string {
    return value == null ? this.translate.instant('subs.unlimited') : String(value);
  }

  goPayments(): void {
    this.router.navigate(['/payments']);
  }

  private locale(): string {
    return (this.translate.currentLang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN';
  }
}
