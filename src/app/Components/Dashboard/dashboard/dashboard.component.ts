// Màn tổng quan: việc đang chờ doanh nghiệp xử lý, và số tin, số hồ sơ theo trạng thái.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {STATUS_TABS} from '../../../Models/application';
import {EmployerOverview} from '../../../Models/dashboard';
import {POST_STATUSES} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {DashboardService} from '../../../Services/dashboardService';
import {ToastService} from '../../../Services/toastService';
import {MenuComponent} from '../../Share/menu/menu.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule, MenuComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit {

  readonly applicationStatuses = STATUS_TABS;
  readonly postStatuses = POST_STATUSES;

  overview: EmployerOverview | null = null;
  loading: boolean = true;
  failed: boolean = false;

  constructor(private http: HttpClient,
              private toast: ToastService,
              private translate: TranslateService) {
  }

  dashboardService: DashboardService = new DashboardService(this.http);

  ngOnInit(): void {
    this.load();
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

  /** Chỉ hai trạng thái này là việc doanh nghiệp phải làm. Đang chờ duyệt thì chỉ cần đợi. */
  get verifyNeedsAction(): boolean {
    const status = this.overview?.companyVerificationStatus;
    return !status || status === 'NOT_SUBMITTED' || status === 'REJECTED';
  }

  get verifyNoticeKey(): string {
    return 'dash.notice.' + (this.overview?.companyVerificationStatus ?? 'NOT_SUBMITTED');
  }

  applicationCount(status: string): number {
    return (this.overview?.applicationsByStatus as Record<string, number> | undefined)?.[status] ?? 0;
  }

  postCount(status: string): number {
    return (this.overview?.postsByStatus as Record<string, number> | undefined)?.[status] ?? 0;
  }
}
