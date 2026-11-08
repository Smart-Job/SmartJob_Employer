// Gói dịch vụ — employer/subscription/*.
//
// Thứ tự bắt buộc khi mua: quote TRƯỚC, order SAU. Tạo đơn phải gửi
// `expectedAmount` lấy từ báo giá; backend tính lại và từ chối nếu lệch, nên
// không có đường tắt nào bỏ qua bước báo giá.

import {HttpClient, HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.config';
import {DayRange, createdRange} from '../Components/Share/date-range-filter/date-range';
import {CreateOrderRequest} from '../Models/payment';
import {ResponseBackend} from '../Models/response';
import {buildHeaders} from './apiHeader';
import {TokenService} from './tokenService';

export class SubscriptionService {
  constructor(private http: HttpClient) {
  }

  apiUrl: string | undefined;
  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  private get token(): string {
    this.idToken = this.tokenService.getToken();
    return this.idToken;
  }

  /**
   * Gói hiện tại và hạn mức. Trả về `SubscriptionOverview`.
   *
   * Luôn có bản trả về: chưa mua gì thì là gói Miễn phí, không phải 404.
   */
  getOverview(): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/subscription';
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.token)});
  }

  /** Bảng gói. Trả về mảng `SubscriptionPlan`, đã đánh dấu gói đang dùng. */
  getPlans(): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/subscription/plans';
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.token)});
  }

  /**
   * Báo giá cho một gói và một số tháng. Trả về `SubscriptionQuote`.
   *
   * Đây là nơi DUY NHẤT biết số tiền thật: bảng gói chỉ có giá niêm yết, chưa
   * trừ giá trị còn lại của gói cũ khi nâng cấp.
   */
  getQuote(planCode: string, months: number): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/subscription/quote';
    const params = new HttpParams().set('planCode', planCode).set('months', months);
    return this.http.get<ResponseBackend>(this.apiUrl,
      {headers: buildHeaders(this.token), params: params});
  }

  /**
   * Tạo đơn mua gói. Trả về `PaymentOrder` kèm `paymentUrl`.
   *
   * Lỗi 400 PAYMENT_PRICE_CHANGED mang BÁO GIÁ MỚI trong `data`: giá đổi giữa
   * lúc xem và lúc bấm. Phải hiện lại hộp xác nhận với số mới cho người ta
   * đồng ý lần nữa, tuyệt đối không tự gửi lại với số vừa nhận.
   */
  createOrder(request: CreateOrderRequest): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/subscription/orders';

    const body: Record<string, unknown> = {
      planCode: request.planCode,
      months: request.months,
      expectedAmount: request.expectedAmount
    };
    if (request.gateway) {
      body['gateway'] = request.gateway;
    }
    if (request.bankCode) {
      body['bankCode'] = request.bankCode;
    }
    // Chỉ gửi khi có việc đang làm dở. Gửi một object rỗng thì backend coi là
    // returnContext sai và trả PAYMENT_RETURN_CONTEXT_INVALID.
    if (request.returnContext?.action) {
      body['returnContext'] = request.returnContext;
    }

    return this.http.post<ResponseBackend>(this.apiUrl, body, {headers: buildHeaders(this.token)});
  }

  /**
   * Lịch sử gói đã mua. Trả về MẢNG `CompanySubscription`, không phân trang.
   *
   * Gia hạn cùng gói kéo dài chính dòng đang chạy (cộng dồn số tháng và số
   * tiền) chứ không thêm dòng mới — đừng đếm số dòng ra số lần mua.
   */
  getHistory(range: DayRange = {from: '', to: ''}): Observable<ResponseBackend> {
    // Khoảng ngày tạo dòng gói (createdFrom bao gồm, createdTo loại trừ). Tự
    // ghép chuỗi bằng encodeURIComponent thay vì HttpParams: HttpParams để
    // nguyên dấu '+' của '+07:00', mà trên query string '+' bị đọc thành dấu
    // cách và backend không đọc được mốc giờ. Đầu trống thì không có tham số.
    const query = Object.entries(createdRange(range))
      .map(([key, value]) => key + '=' + encodeURIComponent(value as string));
    this.apiUrl = API_URL + 'employer/subscription/history' + (query.length ? '?' + query.join('&') : '');
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.token)});
  }
}
