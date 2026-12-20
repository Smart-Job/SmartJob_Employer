// Danh sách việc cần làm cho công ty mới: xác minh công ty → đăng tin đầu tiên
// → chọn gói. Thay cho dòng nhắc xác minh cũ của màn tổng quan, vì một danh
// sách có thứ tự trả lời luôn câu "làm gì tiếp" chứ không chỉ "còn thiếu gì".
//
// Hai bước đầu đọc thẳng từ employer/dashboard/overview màn cha đã nạp. Bước
// gói cần employer/subscription; nạp hỏng thì bỏ bước đó đi chứ không đoán.
//
// KHI NÀO ẨN: khi đã xác minh VÀ đã đăng ít nhất một tin. Bước gói không giữ
// danh sách ở lại — gói Miễn phí là lựa chọn hợp lệ, công ty dùng nó mãi cũng
// không phải việc dở dang. Nó chỉ hiện kèm khi hai bước kia còn chưa xong.

import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, Input, OnChanges, OnInit} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {EmployerOverview} from '../../../Models/dashboard';
import {ResponseBackend} from '../../../Models/response';
import {SubscriptionOverview} from '../../../Models/subscription';
import {SubscriptionService} from '../../../Services/subscriptionService';

/** Tin đã từng lên sóng. Tin nháp chưa ai thấy nên chưa tính là "đã đăng". */
export function publishedPosts(overview: EmployerOverview | null | undefined): number {
  const by = overview?.postsByStatus ?? {};
  return (by.ACTIVE ?? 0) + (by.CLOSED ?? 0) + (by.EXPIRED ?? 0);
}

/** Màn cha dùng để quyết định có dựng danh sách này hay không. */
export function onboardingNeeded(overview: EmployerOverview | null | undefined): boolean {
  if (!overview) {
    return false;
  }
  return overview.companyVerificationStatus !== 'VERIFIED' || publishedPosts(overview) === 0;
}

export interface OnboardingStep {
  key: 'verify' | 'post' | 'plan';
  done: boolean;
  /** Khoá dịch của dòng giải thích dưới tên bước. */
  detail: string;
  /** Nơi làm bước này; vắng là không có gì để bấm (ví dụ đang chờ duyệt). */
  link?: string;
  query?: Record<string, string>;
}

export function onboardingSteps(overview: EmployerOverview,
                                subscription: SubscriptionOverview | null): OnboardingStep[] {
  const status = overview.companyVerificationStatus ?? 'NOT_SUBMITTED';
  const steps: OnboardingStep[] = [];

  if (status === 'VERIFIED') {
    steps.push({key: 'verify', done: true, detail: 'dash.start.verifyDone'});
  } else if (status === 'PENDING') {
    // Đã nộp, đang chờ quản trị viên: không còn gì để bấm, chỉ cần đợi.
    steps.push({key: 'verify', done: false, detail: 'dash.start.verifyPending'});
  } else {
    // Dùng lại đúng câu nhắc cũ — nó nói rõ phải nộp lần đầu hay nộp lại.
    steps.push({key: 'verify', done: false, detail: 'dash.notice.' + status, link: '/update-company-info'});
  }

  if (publishedPosts(overview) > 0) {
    steps.push({key: 'post', done: true, detail: 'dash.start.postDone'});
  } else if ((overview.postsByStatus?.DRAFT ?? 0) > 0) {
    // Có tin nháp rồi thì việc tiếp theo là đăng nó, không phải viết tin mới.
    steps.push({key: 'post', done: false, detail: 'dash.start.postDraft', link: '/posts', query: {status: 'DRAFT'}});
  } else {
    steps.push({key: 'post', done: false, detail: 'dash.start.postNone', link: '/create-post'});
  }

  if (subscription) {
    steps.push(subscription.free === false
      ? {key: 'plan', done: true, detail: 'dash.start.planDone'}
      : {key: 'plan', done: false, detail: 'dash.start.planFree', link: '/subscription'});
  }
  return steps;
}

@Component({
  selector: 'app-dash-onboarding',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule],
  templateUrl: './dash-onboarding.component.html',
  styleUrl: './dash-onboarding.component.scss'
})
export class DashOnboardingComponent implements OnInit, OnChanges {

  @Input() overview: EmployerOverview | null = null;

  /** null là chưa nạp được — bước gói chưa hiện. */
  subscription: SubscriptionOverview | null = null;

  constructor(private http: HttpClient) {
  }

  subscriptionService: SubscriptionService = new SubscriptionService(this.http);

  ngOnInit(): void {
    this.subscriptionService.getOverview().subscribe({
      next: (response: ResponseBackend) => {
        this.subscription = response.success && response.data ? response.data as SubscriptionOverview : null;
        this.rebuild();
      },
      error: () => {
        // Im lặng: thiếu bước gói thì danh sách vẫn đúng với hai bước còn lại.
        this.subscription = null;
        this.rebuild();
      }
    });
  }

  /**
   * Danh sách bước, dựng lại CHỈ khi overview hoặc gói đổi.
   *
   * Trước đây là getter: mỗi vòng soát thay đổi (rê chuột là có) trả một mảng
   * mới, *ngFor xoá và vẽ lại cả danh sách, link bị thay giữa lúc nhấn và lúc
   * thả chuột nên trình duyệt bỏ cú click — bấm "Đăng tin"... không đi đâu cả.
   */
  steps: OnboardingStep[] = [];
  doneCount: number = 0;

  ngOnChanges(): void {
    this.rebuild();
  }

  private rebuild(): void {
    this.steps = this.overview ? onboardingSteps(this.overview, this.subscription) : [];
    this.doneCount = this.steps.filter(step => step.done).length;
  }

  /** Giữ nguyên thẻ của từng bước theo key, kể cả khi danh sách được dựng lại. */
  byKey(_: number, step: OnboardingStep): string {
    return step.key;
  }
}
