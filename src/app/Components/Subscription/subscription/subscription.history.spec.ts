// Lịch sử mua gói: khoảng ngày tạo đi lên thành createdFrom/createdTo trên
// query string (Đến loại trừ, '+' của độ lệch giờ phải được mã hoá), đọc từ
// ?from=&to= và tự mở phần lịch sử khi link đã có sẵn khoảng ngày.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {SubscriptionComponent} from './subscription.component';
import {dayEndExclusiveLocal, dayStartLocal} from '../../Share/date-range-filter/date-range';

const OK = {success: true, statusCode: 200, message: ''};

describe('SubscriptionComponent — lọc lịch sử theo ngày', () => {

  let fixture: ComponentFixture<SubscriptionComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  const isHistory = (url: string) => url.includes('/employer/subscription/history');

  function setup(query: Record<string, string>): void {
    TestBed.configureTestingModule({
      imports: [SubscriptionComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap(query)}}}
      ]
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(SubscriptionComponent);
    fixture.detectChanges();
    // Gói hiện tại và bảng gói không phải việc của spec này — trả rỗng cho xong.
    http.match(request => !isHistory(request.url)).forEach(request => request.flush({...OK, data: null}));
  }

  function history(): TestRequest {
    const request = http.expectOne(row => isHistory(row.url));
    request.flush({...OK, data: []});
    return request;
  }

  afterEach(() => http.verify());

  it('không có khoảng ngày: lịch sử đóng, mở ra thì gọi không kèm tham số', () => {
    setup({});
    const page = fixture.componentInstance;
    expect(page.historyOpen).toBeFalse();
    http.expectNone(row => isHistory(row.url));
    page.toggleHistory();
    expect(history().request.url).toMatch(/\/employer\/subscription\/history$/);
  });

  it('link có ?from/?to: tự mở lịch sử, Đến là 00:00 ngày sau, "+" được mã hoá', () => {
    setup({from: '2026-11-01', to: '2026-11-08'});
    expect(fixture.componentInstance.historyOpen).toBeTrue();
    const url = history().request.url;
    expect(url).toContain('createdFrom=' + encodeURIComponent(dayStartLocal('2026-11-01')!));
    expect(url).toContain('createdTo=' + encodeURIComponent(dayEndExclusiveLocal('2026-11-08')!));
    expect(url).not.toContain('+');
  });

  it('đổi khoảng ngày: tải lại lịch sử và ghi ?from=&to= lên đường dẫn', () => {
    setup({});
    const page = fixture.componentInstance;
    page.toggleHistory();
    history();
    page.onHistoryRange({from: '', to: '2026-11-08'});
    const url = history().request.url;
    expect(url).toContain('createdTo=');
    expect(url).not.toContain('createdFrom');
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({from: null, to: '2026-11-08'});
  });
});
