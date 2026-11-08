// Bộ lọc của danh sách đơn thanh toán: khoảng ngày tạo đơn đi lên thành from/to
// dạng ISO; trường không lọc thì bỏ khỏi thân — backend đọc status/gateway
// thành enum và from/to thành Instant, chuỗi rỗng là 'Invalid request body'.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {PaymentListComponent} from './payment-list.component';

const OK = {success: true, statusCode: 200, message: ''};

describe('PaymentListComponent — bộ lọc gửi lên', () => {

  let fixture: ComponentFixture<PaymentListComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PaymentListComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PaymentListComponent);
    fixture.detectChanges();
  });

  function answer(): TestRequest {
    const search = http.expectOne(request => request.url.endsWith('/employer/payments/orders/search'));
    search.flush({...OK, data: {items: [], totalItems: 0, totalPages: 0, page: 0}});
    return search;
  }

  afterEach(() => http.verify());

  it('lần đầu chỉ có page/size — không from/to/status/gateway/code/reviewRequired', () => {
    const body = answer().request.body;
    expect(Object.keys(body).sort()).toEqual(['page', 'size']);
  });

  it('chọn khoảng ngày: from đầu ngày, to cuối ngày, về trang đầu', () => {
    answer();
    const list = fixture.componentInstance;
    list.page = 2;
    list.onDateRange({from: '2026-10-01', to: '2026-10-31'});
    const body = answer().request.body;
    expect(body.page).toBe(0);
    expect(body.from).toBe(new Date(2026, 9, 1).toISOString());
    expect(body.to).toBe(new Date(2026, 9, 31, 23, 59, 59, 999).toISOString());
  });

  it('chỉ chặn một đầu thì đầu kia vắng hẳn khỏi thân', () => {
    answer();
    fixture.componentInstance.onDateRange({from: '', to: '2026-10-31'});
    const body = answer().request.body;
    expect('from' in body).toBeFalse();
    expect(body.to).toBeDefined();
  });
});
