// Gói dịch vụ và hạn mức còn lại — GET employer/subscription (API đã có).
//
// Hai điều dễ sai, đọc từ SubscriptionOverviewResponse.Quota của BE:
//   - limit = null là KHÔNG GIỚI HẠN; khi đó remaining bị lược khỏi JSON
//     (@JsonInclude NON_NULL). Không được đọc thành 0.
//   - remaining đã trừ cả used lẫn reserved (phút đang giữ cho cuộc gọi). FE
//     hiện thẳng remaining, KHÔNG trừ reserved thêm lần nữa. reserved = 0 thì
//     BE cũng lược khỏi JSON.
// Công ty chưa mua gói vẫn có bản trả về: gói Miễn phí, không có endsAt.

import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {ResponseBackend} from '../../../Models/response';
import {Quota, SubscriptionOverview} from '../../../Models/subscription';
import {SubscriptionService} from '../../../Services/subscriptionService';
import {numText, sectionErrorKey, vnDate} from '../dash-format';

export type QuotaKey = 'posts' | 'featured' | 'interviewMinutes';

export interface QuotaLine {
  key: QuotaKey;
  unlimited: boolean;
  used: number;
  /** null khi không giới hạn, hoặc khi BE không trả (thì không đoán). */
  remaining: number | null;
  limit: number | null;
  /** Chỉ có khi BE trả reserved > 0. */
  reserved: number | null;
}

export function quotaLine(key: QuotaKey, quota: Quota | undefined): QuotaLine | null {
  if (!quota) {
    return null;
  }
  const unlimited = quota.limit === null || quota.limit === undefined;
  return {
    key: key,
    unlimited: unlimited,
    used: quota.used ?? 0,
    remaining: unlimited ? null : quota.remaining ?? null,
    limit: unlimited ? null : quota.limit as number,
    reserved: quota.reserved ? quota.reserved : null
  };
}

@Component({
  selector: 'app-dash-plan',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule],
  templateUrl: './dash-plan.component.html',
  styleUrl: './dash-plan.component.scss'
})
export class DashPlanComponent implements OnInit {

  readonly keys: QuotaKey[] = ['posts', 'featured', 'interviewMinutes'];

  subscription: SubscriptionOverview | null = null;
  loading: boolean = true;
  errorKey: string = '';

  constructor(private http: HttpClient, private translate: TranslateService) {
  }

  subscriptionService: SubscriptionService = new SubscriptionService(this.http);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorKey = '';
    this.subscriptionService.getOverview().subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (!response?.success || !response.data) {
          this.subscription = null;
          this.errorKey = 'dash.err.failed';
          return;
        }
        this.subscription = response.data as SubscriptionOverview;
      },
      error: (error: unknown) => {
        this.loading = false;
        this.subscription = null;
        this.errorKey = sectionErrorKey(error);
      }
    });
  }

  get lines(): QuotaLine[] {
    const plan = this.subscription;
    return plan
      ? this.keys.map(key => quotaLine(key, plan[key])).filter((line): line is QuotaLine => line !== null)
      : [];
  }

  num(value: number | null | undefined): string {
    return numText(value, this.translate.currentLang);
  }

  date(iso: string | null | undefined): string {
    return vnDate(iso, this.translate.currentLang);
  }
}
