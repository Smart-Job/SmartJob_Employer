// Phễu tuyển dụng trên màn tổng quan: bao nhiêu đơn đã đi tới từng bước, và
// tỉ lệ chuyển từ bước trước sang.
//
// Dựng từ `applicationsByStatus` của employer/dashboard/overview — đó là ẢNH
// CHỤP trạng thái hiện tại, không phải lịch sử. Một đơn đang ở OFFER chắc chắn
// đã qua REVIEWING và INTERVIEW, nên "đã tới bước k" = tổng các đơn đang đứng ở
// bước k trở về sau. Riêng đơn REJECTED / WITHDRAWN thì số liệu không nói chúng
// dừng ở bước nào, nên chỉ được tính ở bước đầu (đã nộp) — tỉ lệ các bước sau
// vì thế là cận dưới, và màn hình phải nói rõ điều đó.

import {CommonModule} from '@angular/common';
import {Component, Input} from '@angular/core';
import {TranslateModule} from '@ngx-translate/core';

import {ApplicationStatus, STATUS_TRACK} from '../../../Models/application';

export interface FunnelStep {
  status: ApplicationStatus;
  /** Số đơn đã tới bước này (đang ở đây hoặc đã qua). */
  reached: number;
  /** Phần trăm so với tổng số đơn, để vẽ độ dài thanh. */
  width: number;
  /** Phần trăm chuyển từ bước trước; null ở bước đầu hoặc khi bước trước là 0. */
  rate: number | null;
}

export function funnelSteps(total: number,
                            byStatus: Partial<Record<ApplicationStatus, number>> | null | undefined): FunnelStep[] {
  const count = (status: ApplicationStatus) => byStatus?.[status] ?? 0;
  const steps: FunnelStep[] = [];
  STATUS_TRACK.forEach((status, index) => {
    // Bước đầu là MỌI đơn đã nộp, kể cả đơn đã bị từ chối hay tự rút.
    const reached = index === 0
      ? total
      : STATUS_TRACK.slice(index).reduce((sum, later) => sum + count(later), 0);
    const before = index ? steps[index - 1].reached : 0;
    steps.push({
      status: status,
      reached: reached,
      width: total > 0 ? Math.round(reached / total * 100) : 0,
      rate: index && before > 0 ? Math.round(reached / before * 100) : null
    });
  });
  return steps;
}

@Component({
  selector: 'app-dash-funnel',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './dash-funnel.component.html',
  styleUrl: './dash-funnel.component.scss'
})
export class DashFunnelComponent {

  @Input() total: number = 0;
  @Input() byStatus: Partial<Record<ApplicationStatus, number>> | null = null;

  get steps(): FunnelStep[] {
    return funnelSteps(this.total, this.byStatus);
  }
}
