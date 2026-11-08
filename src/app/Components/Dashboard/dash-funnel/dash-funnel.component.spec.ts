// Phễu dựng từ ảnh chụp trạng thái: "đã tới bước k" là tổng các đơn đang ở
// bước k trở về sau; đơn bị từ chối / tự rút chỉ tính ở bước đầu.

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {TranslateModule} from '@ngx-translate/core';

import {DashFunnelComponent, funnelSteps} from './dash-funnel.component';

describe('funnelSteps', () => {

  it('cộng dồn từ bước sau về trước, bước đầu là mọi đơn', () => {
    const steps = funnelSteps(20, {APPLIED: 6, REVIEWING: 4, INTERVIEW: 3, OFFER: 1, HIRED: 2, REJECTED: 3, WITHDRAWN: 1});
    expect(steps.map(step => step.status)).toEqual(['APPLIED', 'REVIEWING', 'INTERVIEW', 'OFFER', 'HIRED']);
    expect(steps.map(step => step.reached)).toEqual([20, 10, 6, 3, 2]);
  });

  it('tỉ lệ chuyển là so với bước ngay trước, bước đầu không có', () => {
    const steps = funnelSteps(20, {REVIEWING: 4, INTERVIEW: 3, OFFER: 1, HIRED: 2});
    expect(steps.map(step => step.rate)).toEqual([null, 50, 60, 50, 67]);
    expect(steps.map(step => step.width)).toEqual([100, 50, 30, 15, 10]);
  });

  it('bước trước bằng 0 thì không chia, trạng thái vắng tính là 0', () => {
    const steps = funnelSteps(3, {APPLIED: 3});
    expect(steps.map(step => step.reached)).toEqual([3, 0, 0, 0, 0]);
    expect(steps.map(step => step.rate)).toEqual([null, 0, null, null, null]);
  });
});

describe('DashFunnelComponent', () => {

  let fixture: ComponentFixture<DashFunnelComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({imports: [DashFunnelComponent, TranslateModule.forRoot()]});
    fixture = TestBed.createComponent(DashFunnelComponent);
  });

  it('chưa có đơn nào thì không vẽ phễu', () => {
    fixture.componentRef.setInput('total', 0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.fn')).toBeNull();
  });

  it('vẽ năm bước kèm con số', () => {
    fixture.componentRef.setInput('total', 5);
    fixture.componentRef.setInput('byStatus', {APPLIED: 3, HIRED: 2});
    fixture.detectChanges();
    const counts = Array.from(fixture.nativeElement.querySelectorAll('.fn-count')).map((node: any) => node.textContent);
    expect(counts).toEqual(['5', '2', '2', '2', '2']);
  });
});
