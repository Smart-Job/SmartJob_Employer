// Bảng đơn thanh toán từng bị vỡ vì `display: flex` đặt thẳng lên một <td>.
//
// Ô mang display khác table-cell thì RỜI khỏi mô hình hộp của bảng: trình
// duyệt sinh một ô vô danh bọc quanh nó, nên ô ấy không còn tham gia thuật
// toán chia cột. Lỗi này không có cách nào bắt bằng cách đọc chuỗi HTML — phải
// ĐO trong trình duyệt thật. Các bài dưới đây đo bằng getBoundingClientRect.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {PaymentListComponent} from './payment-list.component';

/** Hai đơn: một đơn còn trả được (có nút), một đơn đã xong (không nút). */
const ORDERS = [
  {
    id: 1, code: 'ORD00000001', planCode: 'PRO', planName: 'Gói chuyên nghiệp',
    months: 12, amount: 1990000, status: 'PENDING', gateway: 'VNPAY',
    createdAt: '2026-11-01T10:00:00Z'
  },
  {
    id: 2, code: 'ORD00000002', planCode: 'BASIC', planName: 'Gói cơ bản',
    months: 1, amount: 299000, status: 'SUCCESS', gateway: 'VNPAY',
    createdAt: '2026-10-02T10:00:00Z'
  }
];

describe('PaymentListComponent — bảng không vỡ', () => {

  let fixture: ComponentFixture<PaymentListComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PaymentListComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });

    fixture = TestBed.createComponent(PaymentListComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    http.expectOne(request => request.url.endsWith('/employer/payments/orders/search'))
      .flush({
        success: true, statusCode: 200, message: '',
        data: {items: ORDERS, totalItems: 2, totalPages: 1, page: 0}
      });
    fixture.detectChanges();

    // Bảng phải nằm trong tài liệu thật thì phép đo mới có nghĩa. Ghim bề
    // ngang cỡ màn làm việc: cửa sổ Karma hẹp hơn nhiều, mà bảng này có nhiều
    // cột nowrap nên ở bề ngang ấy nó cuộn ngang (đúng thiết kế, .po-table đã
    // khai overflow-x: auto) — đo ở đó thì phép đo nói về cửa sổ Karma chứ
    // không nói về giao diện.
    host.style.width = '1200px';
    document.body.appendChild(host);
  });

  afterEach(() => {
    host.remove();
  });

  function cellsOf(selector: string): HTMLElement[] {
    return Array.from(host.querySelectorAll<HTMLElement>(selector));
  }

  it('dựng được bảng với đủ số hàng', () => {
    expect(cellsOf('tbody tr').length).toBe(2);
    expect(cellsOf('thead th').length).toBe(5);
  });

  it('mọi ô vẫn là table-cell — không ô nào bị cho display khác', () => {
    cellsOf('tbody td').forEach(cell => {
      expect(getComputedStyle(cell).display)
        .withContext('ô ' + cell.className)
        .toBe('table-cell');
    });
  });

  it('cột của thead thẳng hàng với cột của tbody', () => {
    const heads = cellsOf('thead th');
    const firstRow = cellsOf('tbody tr:first-child td');
    expect(firstRow.length).toBe(heads.length);

    heads.forEach((head, index) => {
      const gap = Math.abs(head.getBoundingClientRect().left
        - firstRow[index].getBoundingClientRect().left);
      // Cho phép lệch 1px cho sai số làm tròn của trình duyệt.
      expect(gap).withContext('cột ' + index).toBeLessThanOrEqual(1);
    });
  });

  it('các ô trong cùng một hàng cao bằng nhau, mép dải không bị hụt', () => {
    const row = cellsOf('tbody tr:first-child td');
    const heights = row.map(cell => Math.round(cell.getBoundingClientRect().height));
    heights.forEach((height, index) => {
      expect(Math.abs(height - heights[0])).withContext('ô ' + index).toBeLessThanOrEqual(1);
    });
  });

  it('ở bề ngang màn làm việc, bảng không tràn ra ngoài thẻ bọc', () => {
    const table = host.querySelector<HTMLElement>('.po-table table')!;
    const card = host.querySelector<HTMLElement>('.po-table')!;
    expect(table.getBoundingClientRect().width)
      .toBeLessThanOrEqual(card.getBoundingClientRect().width + 1);
  });
});
