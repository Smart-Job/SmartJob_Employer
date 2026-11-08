import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {MenuComponent} from '../../Share/menu/menu.component';
import {DateRangeFilterComponent} from '../../Share/date-range-filter/date-range-filter.component';
import {DayRange, endOfDay, startOfDay} from '../../Share/date-range-filter/date-range';
import {PaymentOrder, PaymentPage, PaymentStatus} from '../../../Models/payment';
import {ResponseBackend} from '../../../Models/response';
import {errorMessage} from '../../../Services/apiError';
import {PaymentService} from '../../../Services/paymentService';
import {ToastService} from '../../../Services/toastService';

const PAGE_SIZE = 20;

/** Dãy lọc trạng thái. '' là tất cả. */
const TABS: (PaymentStatus | '')[] = ['', 'PENDING', 'SUCCESS', 'FAILED', 'EXPIRED', 'REVIEW_REQUIRED'];

/**
 * Đơn thanh toán — /payments.
 *
 * Chỉ liệt kê và xin huỷ. Xem chi tiết một đơn thì sang /payment/result?code=
 * — màn đó đã biết đọc đủ sáu trạng thái và biết chờ đơn chưa ngã ngũ, nên
 * dựng thêm một màn chi tiết nữa chỉ là chép lại cùng một thứ ở hai nơi rồi để
 * chúng lệch nhau.
 */
@Component({
  selector: 'app-payment-list',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, MenuComponent, DateRangeFilterComponent],
  templateUrl: './payment-list.component.html',
  styleUrl: './payment-list.component.scss'
})
export class PaymentListComponent implements OnInit {

  orders: PaymentOrder[] = [];
  loading: boolean = true;
  failed: boolean = false;

  page: number = 0;
  totalItems: number = 0;
  totalPages: number = 0;

  tabs = TABS;
  status: PaymentStatus | '' = '';
  keyword: string = '';
  /** Khoảng ngày tạo đơn, dạng 'yyyy-MM-dd'; rỗng là không chặn đầu đó. */
  from: string = '';
  to: string = '';

  /** Đơn đang hỏi có chắc xin huỷ không. */
  cancelling: PaymentOrder | null = null;
  busy: boolean = false;

  constructor(private http: HttpClient,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  paymentService: PaymentService = new PaymentService(this.http);

  ngOnInit(): void {
    this.load();
  }

  /* ---------- Đọc ---------- */

  load(): void {
    this.loading = true;
    this.failed = false;

    this.paymentService.searchOrders({
      page: this.page,
      size: PAGE_SIZE,
      status: this.status || null,
      code: this.keyword,
      // Backend đọc from/to thành Instant; "đến ngày" phải phủ trọn ngày đó
      // (backend so `createdAt < to`, nên 23:59:59.999 vẫn lấy đủ cả ngày).
      from: startOfDay(this.from),
      to: endOfDay(this.to)
    }).subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (!response.success) {
          this.failed = true;
          this.toast.error(response.message);
          return;
        }
        const data = (response.data ?? {}) as PaymentPage;
        this.orders = data.items ?? [];
        this.totalItems = data.totalItems ?? 0;
        this.totalPages = data.totalPages ?? 0;
      },
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.failed = true;
        this.toast.error(errorMessage(error) || this.translate.instant('payList.loadFailed'));
      }
    });
  }

  setStatus(value: PaymentStatus | ''): void {
    if (this.status === value) {
      return;
    }
    this.status = value;
    this.page = 0;
    this.load();
  }

  onSearch(): void {
    this.page = 0;
    this.load();
  }

  /** Đổi khoảng ngày tạo đơn thì tìm lại từ trang đầu. */
  onDateRange(range: DayRange): void {
    this.from = range.from;
    this.to = range.to;
    this.onSearch();
  }

  goPage(step: number): void {
    const next = this.page + step;
    if (next < 0 || next >= this.totalPages) {
      return;
    }
    this.page = next;
    this.load();
  }

  /* ---------- Thao tác ---------- */

  openOrder(order: PaymentOrder): void {
    this.router.navigate(['/payment/result'], {queryParams: {code: order.code}});
  }

  /** Còn trả tiền được: đơn chờ, chưa xin huỷ, chưa quá hạn. */
  canPay(order: PaymentOrder): boolean {
    return !!order.paymentUrl && order.status === 'PENDING';
  }

  payNow(order: PaymentOrder): void {
    if (order.paymentUrl) {
      window.location.href = order.paymentUrl;
    }
  }

  canCancel(order: PaymentOrder): boolean {
    return order.status === 'PENDING' && !order.cancelRequestedAt;
  }

  askCancel(order: PaymentOrder): void {
    this.cancelling = order;
  }

  closeCancel(): void {
    if (!this.busy) {
      this.cancelling = null;
    }
  }

  /**
   * Xin huỷ đơn.
   *
   * CHỈ LÀ MỘT YÊU CẦU: đơn vẫn ở trạng thái chờ, chỉ mất đường thanh toán.
   * Nếu người dùng đã trả tiền ở VNPay trước đó thì đơn vẫn thành công và gói
   * vẫn chạy — nên câu thông báo không được nói "đã huỷ đơn".
   */
  confirmCancel(): void {
    const order = this.cancelling;
    if (!order || this.busy) {
      return;
    }
    this.busy = true;

    this.paymentService.cancelOrder(order.code).subscribe({
      next: (response: ResponseBackend) => {
        this.busy = false;
        this.cancelling = null;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.toast.success(this.translate.instant('payList.cancelDone'));
        // Backend trả về bản mới của chính đơn này: vá tại chỗ, không đọc lại
        // cả trang để người dùng khỏi mất chỗ đang xem.
        const fresh = response.data as PaymentOrder;
        const at = this.orders.findIndex(row => row.code === order.code);
        if (fresh && at >= 0) {
          this.orders[at] = fresh;
        }
      },
      error: (error: HttpErrorResponse) => {
        this.busy = false;
        this.cancelling = null;
        this.toast.error(errorMessage(error) || this.translate.instant('payList.cancelFailed'));
      }
    });
  }

  /* ---------- Hiển thị ---------- */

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
