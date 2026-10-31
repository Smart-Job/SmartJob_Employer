// Đơn thanh toán — employer/payments/*.
//
// Chỉ đọc và xin huỷ. Việc xác nhận một đơn là chuyện giữa VNPay và backend
// (IPN, server ↔ server); trình duyệt không bao giờ là nguồn quyết định, kể cả
// khi VNPay vừa chuyển nó về trang kết quả.

import {HttpClient, HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.config';
import {PaymentOrderFilter} from '../Models/payment';
import {ResponseBackend} from '../Models/response';
import {buildHeaders} from './apiHeader';
import {TokenService} from './tokenService';

export class PaymentService {
  constructor(private http: HttpClient) {
  }

  apiUrl: string | undefined;
  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  private get token(): string {
    this.idToken = this.tokenService.getToken();
    return this.idToken;
  }

  /** Danh sách đơn của công ty mình, mới nhất trước. Trả `PaymentPage`. */
  searchOrders(filter: PaymentOrderFilter): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/payments/orders/search';

    const body: Record<string, unknown> = {page: filter.page, size: filter.size};
    if (filter.status) {
      body['status'] = filter.status;
    }
    if (filter.gateway) {
      body['gateway'] = filter.gateway;
    }
    if (filter.code?.trim()) {
      body['code'] = filter.code.trim();
    }
    if (filter.from) {
      body['from'] = filter.from;
    }
    if (filter.to) {
      body['to'] = filter.to;
    }

    return this.http.post<ResponseBackend>(this.apiUrl, body, {headers: buildHeaders(this.token)});
  }

  /**
   * Một đơn theo mã. Trang kết quả thanh toán gọi lặp lệnh này.
   *
   * Mã đơn của công ty khác cũng trả PAYMENT_ORDER_NOT_FOUND, nên không dò
   * được đơn người khác bằng cách đoán mã.
   */
  getOrder(code: string): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/payments/orders/' + encodeURIComponent(code);
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.token)});
  }

  /**
   * Xin huỷ một đơn đang chờ. Không có thân.
   *
   * CHỈ GHI NHẬN yêu cầu: đơn vẫn PENDING, chỉ thêm `cancelRequestedAt` và mất
   * `paymentUrl`. Nếu khách đã trả tiền ở VNPay trước đó thì đơn vẫn thành công
   * và gói vẫn được kích hoạt — nên đừng hứa với người dùng là "đã huỷ".
   */
  cancelOrder(code: string): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/payments/orders/' + encodeURIComponent(code) + '/cancel';
    return this.http.post<ResponseBackend>(this.apiUrl, {}, {headers: buildHeaders(this.token)});
  }

  /**
   * Hoàn tất một đơn giả lập. CHỈ CÓ Ở MÔI TRƯỜNG DEV.
   *
   * Server thật tắt cờ PAYMENT_MOCK_ENABLED nên lệnh này trả 404 — màn hình
   * phải coi 404 là "không có giả lập ở đây", không phải là lỗi của người dùng.
   * Đơn cũng phải được tạo với gateway MOCK thì mới dùng được.
   */
  completeMock(code: string, success: boolean): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/payments/mock/' + encodeURIComponent(code) + '/complete';
    const params = new HttpParams().set('success', success);
    return this.http.post<ResponseBackend>(this.apiUrl, {},
      {headers: buildHeaders(this.token), params: params});
  }
}
