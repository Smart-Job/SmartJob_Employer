// Màn tổng quan: việc đang chờ doanh nghiệp xử lý, hồ sơ theo thời gian, hiệu
// quả từng tin, gói dịch vụ, và số tin, số hồ sơ theo trạng thái.
//
// overview nạp trước vì nó cho biết tài khoản đã có công ty chưa. Chưa có thì
// chỉ hiện hướng dẫn khởi đầu; có rồi thì bốn phần con tự nạp song song.
// Dải ba con số cũ (đọc từ overview) đã nhường chỗ cho phần việc cần xử lý,
// vốn đếm đúng phạm vi công ty và có danh sách để bấm thẳng vào từng việc.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {STATUS_TABS} from '../../../Models/application';
import {EmployerOverview} from '../../../Models/dashboard';
import {POST_STATUSES} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {DashboardService} from '../../../Services/dashboardService';
import {ToastService} from '../../../Services/toastService';
import {MenuComponent} from '../../Share/menu/menu.component';
import {ViewTab, ViewTabsComponent} from '../../Share/view-tabs/view-tabs.component';
import {DashFunnelComponent} from '../dash-funnel/dash-funnel.component';
import {DashOnboardingComponent, onboardingNeeded} from '../dash-onboarding/dash-onboarding.component';
import {DashPlanComponent} from '../dash-plan/dash-plan.component';
import {DashPostsComponent} from '../dash-posts/dash-posts.component';
import {DashTasksComponent} from '../dash-tasks/dash-tasks.component';
import {DashTrendComponent} from '../dash-trend/dash-trend.component';

/** Các tab của màn, theo thứ tự hiện. Tab đầu là mặc định, không ghi lên địa chỉ. */
export const DASH_TABS = ['tasks', 'applications', 'posts', 'plan'] as const;
export type DashTab = typeof DASH_TABS[number];

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule, MenuComponent, DashFunnelComponent,
    DashOnboardingComponent, DashTasksComponent, DashTrendComponent, DashPostsComponent, DashPlanComponent,
    ViewTabsComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit {

  readonly applicationStatuses = STATUS_TABS;
  readonly postStatuses = POST_STATUSES;

  overview: EmployerOverview | null = null;
  loading: boolean = true;
  failed: boolean = false;
  /** Tab đang mở, đọc từ `?tab=` để gửi link hay tải lại trang vẫn đúng chỗ. */
  tab: DashTab = 'tasks';

  constructor(private http: HttpClient,
              private router: Router,
              private route: ActivatedRoute,
              private toast: ToastService,
              private translate: TranslateService) {
  }

  dashboardService: DashboardService = new DashboardService(this.http);

  ngOnInit(): void {
    const wanted = this.route.snapshot.queryParamMap.get('tab') ?? '';
    // Giá trị lạ trên địa chỉ thì về tab đầu, không để màn trống.
    this.tab = (DASH_TABS as readonly string[]).includes(wanted) ? wanted as DashTab : 'tasks';
    this.load();
  }

  /**
   * Mảng tab giữ nguyên giữa các lần soát thay đổi, chỉ dựng lại khi đổi ngôn
   * ngữ (hoặc khi bản dịch vừa nạp xong). Rê chuột qua biểu đồ là soát liên tục.
   */
  get tabs(): ViewTab[] {
    const first = this.translate.instant('dash.tabs.' + DASH_TABS[0]);
    if (!this.tabCache || this.tabCacheKey !== this.translate.currentLang + first) {
      this.tabCacheKey = this.translate.currentLang + first;
      this.tabCache = DASH_TABS.map(key => ({key, label: this.translate.instant('dash.tabs.' + key)}));
    }
    return this.tabCache;
  }

  private tabCache: ViewTab[] | null = null;
  private tabCacheKey: string = '';

  setTab(key: string): void {
    this.tab = key as DashTab;
    // replaceUrl: đổi tab không phải sang trang mới, nút Back nên rời màn.
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {tab: key === DASH_TABS[0] ? null : key},
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }

  load(): void {
    this.loading = true;
    this.failed = false;

    this.dashboardService.getOverview().subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (!response.success || !response.data) {
          this.failed = true;
          this.toast.error(response.message);
          return;
        }
        this.overview = response.data as EmployerOverview;
      },
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.failed = true;
        this.toast.error(error.error?.message ?? this.translate.instant('common.systemError'));
      }
    });
  }

  /**
   * Còn bước khởi đầu nào chưa xong (xác minh công ty, đăng tin đầu tiên).
   * Lời nhắc xác minh giờ nằm ở bước đầu của danh sách đó.
   */
  get needsOnboarding(): boolean {
    return onboardingNeeded(this.overview);
  }

  /** companyId null là chưa tạo công ty — các API chi tiết và API gói sẽ từ chối. */
  get hasCompany(): boolean {
    return this.overview?.companyId != null;
  }

  applicationCount(status: string): number {
    return (this.overview?.applicationsByStatus as Record<string, number> | undefined)?.[status] ?? 0;
  }

  postCount(status: string): number {
    return (this.overview?.postsByStatus as Record<string, number> | undefined)?.[status] ?? 0;
  }
}
