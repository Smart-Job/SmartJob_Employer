// Việc cần xử lý hiện tại — GET employer/dashboard/tasks?previewLimit=5.
//
// Thay cho dải ba con số cũ (đọc từ overview): API này đếm đúng phạm vi công
// ty, kèm danh sách xem trước để bấm thẳng vào từng việc. Không theo khoảng
// ngày của biểu đồ — đây là việc đang chờ NGAY BÂY GIỜ, kể cả đơn của đợt cũ.
//
// Tự nạp và tự giữ trạng thái lỗi: một phần hỏng (ví dụ BE chưa triển khai,
// trả 404) chỉ báo lỗi ở đúng phần này, không bao giờ hiện thành số 0.

import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {DashboardTasks} from '../../../Models/dashboard';
import {ResponseBackend} from '../../../Models/response';
import {DashboardService, TASK_PREVIEW_LIMIT} from '../../../Services/dashboardService';
import {numText, sectionErrorKey, timeLeft, TimeLeft, vnDateTime, vnTime} from '../dash-format';

@Component({
  selector: 'app-dash-tasks',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule],
  templateUrl: './dash-tasks.component.html',
  styleUrl: './dash-tasks.component.scss'
})
export class DashTasksComponent implements OnInit {

  tasks: DashboardTasks | null = null;
  loading: boolean = true;
  /** Khoá dịch của lỗi; rỗng là không lỗi. */
  errorKey: string = '';

  /**
   * Danh sách hồ sơ mở với APPLIED và KHÔNG kèm ngày hay đợt: application-list
   * chỉ tự chọn đợt hiện tại khi có ?postId, nên không cần ?round=all ở đây.
   */
  readonly applicationsQuery = {status: 'APPLIED'};

  constructor(private http: HttpClient, private translate: TranslateService) {
  }

  dashboardService: DashboardService = new DashboardService(this.http);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorKey = '';
    this.dashboardService.getTasks(TASK_PREVIEW_LIMIT).subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (!response?.success || !response.data) {
          this.tasks = null;
          this.errorKey = 'dash.err.failed';
          return;
        }
        this.tasks = response.data as DashboardTasks;
      },
      error: (error: unknown) => {
        this.loading = false;
        this.tasks = null;
        this.errorKey = sectionErrorKey(error);
      }
    });
  }

  num(value: number | null | undefined): string {
    return numText(value, this.translate.currentLang);
  }

  when(iso: string | null | undefined): string {
    return vnDateTime(iso, this.translate.currentLang);
  }

  until(iso: string | null | undefined): string {
    return vnTime(iso, this.translate.currentLang);
  }

  left(expiresAt: string | null | undefined): TimeLeft | null {
    return timeLeft(expiresAt, this.tasks?.generatedAt);
  }
}
