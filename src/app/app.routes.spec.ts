import {TestBed} from '@angular/core/testing';
import {ActivatedRouteSnapshot, Router, UrlTree, provideRouter} from '@angular/router';

import {fromIndexHtml, routes} from './app.routes';

describe('app.routes — /index.html và địa chỉ lạ', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideRouter([])]});
  });

  function run(queryParams: Record<string, string>): string {
    const snapshot = {queryParams} as unknown as ActivatedRouteSnapshot;
    const tree = TestBed.runInInjectionContext(() => fromIndexHtml(snapshot)) as UrlTree;
    return TestBed.inject(Router).serializeUrl(tree);
  }

  it('đưa /index.html?code= sang màn kết quả thanh toán, giữ nguyên query', () => {
    expect(run({code: 'PAY123', invalid: '1'})).toBe('/payment/result?code=PAY123&invalid=1');
  });

  it('nhận cả vnp_TxnRef khi về thẳng từ VNPay', () => {
    expect(run({vnp_TxnRef: 'PAY9'})).toBe('/payment/result?vnp_TxnRef=PAY9');
  });

  it('không có mã đơn thì về tổng quan', () => {
    expect(run({})).toBe('/dashboard');
  });

  it('có route index.html và route ** ở cuối để không còn trang trắng', () => {
    expect(routes.some(r => r.path === 'index.html')).toBeTrue();
    expect(routes[routes.length - 1].path).toBe('**');
  });
});
