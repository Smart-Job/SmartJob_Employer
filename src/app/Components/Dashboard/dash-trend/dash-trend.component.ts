// Hồ sơ nhận được theo thời gian — GET employer/dashboard/applications.
//
// Phần DUY NHẤT của màn tổng quan dùng khoảng ngày. Con số là LƯỢT ứng tuyển
// chứ không phải số người: một người nộp ở hai đợt là hai lượt, đơn đã rút hay
// bị từ chối vẫn được đếm theo lúc nộp. Nhãn phải nói đúng như thế.
//
// Mặc định chỉ gửi groupBy=DAY để BE tự lấy 30 ngày gần nhất theo lịch Việt
// Nam — FE không tự tính "30 ngày trước" kẻo lệch múi giờ với BE.
//
// Mỗi lần đổi bộ lọc là một lần nạp mới; bản trả về muộn của lần trước bị bỏ
// qua (đánh số lần nạp), không thì biểu đồ nhảy về bộ lọc cũ.

import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {DashboardApplications, DashboardApplicationsFilter, DashboardGroupBy} from '../../../Models/dashboard';
import {PageResult, PostSummary, RecruitmentRound} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {DashboardService} from '../../../Services/dashboardService';
import {PostService} from '../../../Services/postService';
import {DateRangeFilterComponent} from '../../Share/date-range-filter/date-range-filter.component';
import {DayRange} from '../../Share/date-range-filter/date-range';
import {dayText, numText, rangeError, sectionErrorKey, todayVn} from '../dash-format';

/** Số tin nạp vào ô chọn tin, cùng mức với danh sách hồ sơ. */
const POST_LIMIT = 100;

export interface TrendBar {
  label: string;
  count: number;
  /** Phần trăm chiều cao so với cột cao nhất. */
  height: number;
}

@Component({
  selector: 'app-dash-trend',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, DateRangeFilterComponent],
  templateUrl: './dash-trend.component.html',
  styleUrl: './dash-trend.component.scss'
})
export class DashTrendComponent implements OnInit {

  readonly groups: DashboardGroupBy[] = ['DAY', 'MONTH'];

  filter: DashboardApplicationsFilter = {from: '', to: '', groupBy: 'DAY', postId: null, recruitmentRound: null};

  posts: PostSummary[] = [];
  rounds: RecruitmentRound[] = [];

  data: DashboardApplications | null = null;
  bars: TrendBar[] = [];
  loading: boolean = true;
  errorKey: string = '';
  /** Lỗi khoảng ngày bắt được ở FE; có lỗi thì không gửi đi. */
  rangeKey: string = '';

  private token: number = 0;
  private roundsToken: number = 0;

  constructor(private http: HttpClient, private translate: TranslateService) {
  }

  dashboardService: DashboardService = new DashboardService(this.http);
  postService: PostService = new PostService(this.http);

  ngOnInit(): void {
    this.loadPosts();
    this.load();
  }

  load(): void {
    this.rangeKey = rangeError(this.filter.from, this.filter.to, todayVn());
    if (this.rangeKey) {
      // Huỷ lần nạp đang chạy để nó không đè lên lời báo khoảng ngày sai.
      this.token++;
      this.loading = false;
      return;
    }
    const token = ++this.token;
    const filtered = !!this.filter.postId;
    this.loading = true;
    this.errorKey = '';
    this.dashboardService.getApplications({...this.filter}).subscribe({
      next: (response: ResponseBackend) => {
        if (token !== this.token) {
          return;
        }
        this.loading = false;
        if (!response?.success || !response.data) {
          this.show(null);
          this.errorKey = 'dash.err.failed';
          return;
        }
        this.show(response.data as DashboardApplications);
      },
      error: (error: unknown) => {
        if (token !== this.token) {
          return;
        }
        this.loading = false;
        this.show(null);
        this.errorKey = sectionErrorKey(error, filtered);
      }
    });
  }

  private show(data: DashboardApplications | null): void {
    this.data = data;
    const series = data?.series ?? [];
    const max = series.reduce((top, point) => Math.max(top, point.count), 0);
    const month = data?.period?.groupBy === 'MONTH';
    this.bars = series.map(point => ({
      label: dayText(point.bucketStart, month),
      count: point.count,
      height: max > 0 ? Math.round(point.count / max * 100) : 0
    }));
  }

  /* ---------- Bộ lọc ---------- */

  setRange(range: DayRange): void {
    this.filter = {...this.filter, from: range.from, to: range.to};
    this.load();
  }

  setGroup(group: DashboardGroupBy): void {
    if (group === this.filter.groupBy) {
      return;
    }
    this.filter = {...this.filter, groupBy: group};
    this.load();
  }

  /** Đổi tin thì xoá đợt cũ: số đợt của tin trước không có nghĩa gì ở tin này. */
  setPost(value: number | string | null): void {
    const id = Number(value);
    const postId = Number.isInteger(id) && id > 0 ? id : null;
    this.filter = {...this.filter, postId: postId, recruitmentRound: null};
    this.rounds = [];
    this.roundsToken++;
    if (postId) {
      this.loadRounds(postId);
    }
    this.load();
  }

  setRound(value: number | string | null): void {
    const no = Number(value);
    // Đợt chỉ có nghĩa khi đã chọn tin — BE trả 400 nếu thiếu postId.
    this.filter = {...this.filter, recruitmentRound: this.filter.postId && Number.isInteger(no) && no > 0 ? no : null};
    this.load();
  }

  private loadPosts(): void {
    this.postService.searchPosts({keyword: '', status: '', page: 0, size: POST_LIMIT}).subscribe({
      next: (response: ResponseBackend) => {
        const page = (response?.data ?? {}) as Partial<PageResult<PostSummary>>;
        this.posts = Array.isArray(page.content) ? page.content : [];
      },
      error: () => {
        // Không có danh sách tin thì vẫn xem được biểu đồ mọi tin.
        this.posts = [];
      }
    });
  }

  private loadRounds(postId: number): void {
    const token = ++this.roundsToken;
    this.postService.getRecruitmentRounds(postId).subscribe({
      next: (response: ResponseBackend) => {
        if (token === this.roundsToken) {
          this.rounds = Array.isArray(response?.data) ? response.data as RecruitmentRound[] : [];
        }
      },
      error: () => {
        if (token === this.roundsToken) {
          this.rounds = [];
        }
      }
    });
  }

  num(value: number | null | undefined): string {
    return numText(value, this.translate.currentLang);
  }

  day(value: string | null | undefined): string {
    return dayText(value);
  }

  /** Nhãn trục ngang: đầu, giữa, cuối — đủ để đọc mốc mà không chồng chữ. */
  showLabel(index: number): boolean {
    const last = this.bars.length - 1;
    return this.bars.length <= 12 || index === 0 || index === last || index === Math.floor(last / 2);
  }
}
