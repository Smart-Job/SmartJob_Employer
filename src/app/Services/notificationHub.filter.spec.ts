// Bộ lọc hộp thư: unreadOnly/targetType chỉ có mặt trong thân khi thật sự lọc,
// đổi bộ lọc thì lấy lại từ trang đầu, và kết quả của bộ lọc cũ về muộn không
// được đè lên danh sách mới.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {NotificationHub} from './notificationHub';

const OK = {success: true, statusCode: 200, message: ''};

describe('NotificationHub — bộ lọc', () => {

  let hub: NotificationHub;
  let http: HttpTestingController;

  const isSearch = (url: string) => url.endsWith('/notifications/search');

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    hub = TestBed.inject(NotificationHub);
  });

  function flushCounts(): void {
    http.match(request => request.url.endsWith('/notifications/unread-count'))
      .forEach(request => request.flush({...OK, data: {unreadCount: 0}}));
  }

  function search(): TestRequest {
    return http.expectOne(request => isSearch(request.url));
  }

  afterEach(() => http.verify());

  it('không lọc thì thân chỉ có page/size', () => {
    hub.reload();
    const request = search();
    expect(request.request.body).toEqual({page: 0, size: 10});
    request.flush({...OK, data: {items: [], last: true}});
    flushCounts();
  });

  it('lọc chưa đọc + một loại: cả hai trường đi lên, về trang 0', () => {
    hub.setFilter(true, 'INTERVIEW');
    const request = search();
    expect(request.request.body).toEqual({page: 0, size: 10, unreadOnly: true, targetType: 'INTERVIEW'});
    request.flush({...OK, data: {items: [], last: true}});
    flushCounts();
  });

  it('chỉ lọc loại thì không gửi unreadOnly: false', () => {
    hub.setFilter(false, 'POST');
    const request = search();
    expect('unreadOnly' in request.request.body).toBeFalse();
    expect(request.request.body.targetType).toBe('POST');
    request.flush({...OK, data: {items: [], last: true}});
    flushCounts();
  });

  it('kết quả của bộ lọc cũ về muộn thì bỏ đi', () => {
    hub.reload();
    const old = search();
    hub.setFilter(true, null);
    const fresh = search();
    fresh.flush({...OK, data: {items: [{id: 2, read: false, targetType: 'POST'}], last: true}});
    old.flush({...OK, data: {items: [{id: 1, read: true, targetType: 'POST'}], last: true}});
    flushCounts();
    expect(hub.items().map(row => row.id)).toEqual([2]);
  });
});
