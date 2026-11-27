// Hiệu quả từng tin và đợt — GET employer/dashboard/posts?page=0&size=20.
//
// Mỗi bài một dòng, mặc định là đợt MỚI NHẤT. Số hồ sơ / đã tuyển là của CẢ
// đợt, không theo khoảng ngày của biểu đồ — bảng ghi 5 mà biểu đồ tuần này ghi
// 2 thì cả hai đều đúng.
//
// Xem đợt cũ: ô chọn đợt ngay trong dòng, gọi lại cùng API với
// ?postId=&recruitmentRound= và chỉ thay đúng dòng đó. Đợt đánh số liên tiếp từ
// 1 tới đợt mới nhất nên dựng danh sách đợt từ chính số đợt của dòng, khỏi gọi
// recruitment-rounds cho từng bài; lỡ đợt không còn thì BE trả 404 và dòng báo lỗi.

import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {PageEnvelope} from '../../../Models/application';
import {DashboardPostPerformance} from '../../../Models/dashboard';
import {ResponseBackend} from '../../../Models/response';
import {DashboardService, POST_PAGE_SIZE} from '../../../Services/dashboardService';
import {numText, sectionErrorKey, vnDate} from '../dash-format';
import {ComboboxComponent, ComboOption} from '../../Share/combobox/combobox.component';
import {ComboOptionsCache, lookupOptions} from '../../Share/combobox/combo-options';

/** Một dòng đang xem đợt cũ thay cho đợt mới nhất. */
interface RoundView {
  round: number;
  loading: boolean;
  errorKey: string;
  item: DashboardPostPerformance | null;
}

/** Tình trạng đợt thành một khoá dịch kèm tham số. */
export interface RoundState {
  key: string;
  date?: string;
  reason?: string;
}

/**
 * Đọc tình trạng đợt từ acceptingApplications / closedAt / closeReason / current.
 * Đợt legacy có thể thiếu closedAt — khi đó chỉ nói "đã kết thúc", không bịa ngày.
 */
export function roundState(row: DashboardPostPerformance): RoundState {
  if (!row.round) {
    return {key: 'postList.status.' + row.postStatus};
  }
  if (row.acceptingApplications) {
    return {key: row.expiresAt ? 'dash.perf.acceptingUntil' : 'dash.perf.accepting', date: row.expiresAt ?? undefined};
  }
  if (row.round.closedAt || !row.round.current) {
    return {
      key: row.round.closedAt ? 'dash.perf.closedAt' : 'dash.perf.closed',
      date: row.round.closedAt ?? undefined,
      reason: row.round.closeReason ?? undefined
    };
  }
  return {key: 'dash.perf.notAccepting'};
}

@Component({
  selector: 'app-dash-posts',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule, ComboboxComponent],
  templateUrl: './dash-posts.component.html',
  styleUrl: './dash-posts.component.scss'
})
export class DashPostsComponent implements OnInit {

  items: DashboardPostPerformance[] = [];
  page: number = 0;
  totalPages: number = 0;
  totalItems: number = 0;
  loading: boolean = true;
  errorKey: string = '';

  /** postId → đợt cũ đang xem ở dòng đó. */
  views: Partial<Record<number, RoundView>> = {};

  /** Giữ nguyên mảng mục chọn của các combobox giữa các lượt kiểm tra thay đổi. */
  private combos = new ComboOptionsCache();


  private token: number = 0;

  constructor(private http: HttpClient, private translate: TranslateService) {
  }

  dashboardService: DashboardService = new DashboardService(this.http);

  ngOnInit(): void {
    this.load(0);
  }

  load(page: number = this.page): void {
    const token = ++this.token;
    this.loading = true;
    this.errorKey = '';
    this.dashboardService.getPosts(page, POST_PAGE_SIZE).subscribe({
      next: (response: ResponseBackend) => {
        if (token !== this.token) {
          return;
        }
        this.loading = false;
        if (!response?.success || !response.data) {
          this.items = [];
          this.errorKey = 'dash.err.failed';
          return;
        }
        const data = response.data as Partial<PageEnvelope<DashboardPostPerformance>>;
        this.items = Array.isArray(data.items) ? data.items : [];
        this.page = data.page ?? page;
        this.totalPages = data.totalPages ?? 0;
        this.totalItems = data.totalItems ?? 0;
        this.views = {};
      },
      error: (error: unknown) => {
        if (token !== this.token) {
          return;
        }
        this.loading = false;
        this.items = [];
        this.errorKey = sectionErrorKey(error);
      }
    });
  }

  /** Các đợt chọn được của một dòng: từ đợt mới nhất lùi về đợt 1. */
  roundsOf(row: DashboardPostPerformance): number[] {
    const latest = row.round?.number ?? 0;
    return Array.from({length: latest}, (_, index) => latest - index);
  }

  /** Mục chọn đợt của một dòng: đợt mới nhất đứng đầu, kèm chữ "mới nhất". */
  roundOptions(row: DashboardPostPerformance): ComboOption[] {
    const latest = row.round?.number ?? 0;
    const latestText = this.translate.instant('dash.perf.latest');
    return this.combos.get('round-' + row.postId, [latest, latestText, this.translate.currentLang],
      () => this.roundsOf(row).map((no, index) => ({
        value: no,
        label: this.translate.instant('dash.round', {no}) + (index === 0 ? ' · ' + latestText : '')
      })));
  }

  /** Dòng đang hiện: đợt cũ đã nạp xong, hoặc đợt mới nhất. */
  shown(row: DashboardPostPerformance): DashboardPostPerformance {
    return this.views[row.postId]?.item ?? row;
  }

  pickRound(row: DashboardPostPerformance, value: unknown): void {
    const round = Number(value);
    if (!Number.isInteger(round) || round < 1 || round === row.round?.number) {
      delete this.views[row.postId];
      return;
    }
    const view: RoundView = {round: round, loading: true, errorKey: '', item: null};
    this.views[row.postId] = view;
    this.dashboardService.getPosts(0, POST_PAGE_SIZE, row.postId, round).subscribe({
      next: (response: ResponseBackend) => {
        // Người dùng đã chọn đợt khác trong lúc chờ thì bỏ bản này.
        if (this.views[row.postId] !== view) {
          return;
        }
        view.loading = false;
        const item = ((response?.data as {items?: unknown[]} | null)?.items ?? [])[0] as DashboardPostPerformance | undefined;
        view.item = response?.success && item ? item : null;
        view.errorKey = view.item ? '' : 'dash.err.failed';
      },
      error: (error: unknown) => {
        if (this.views[row.postId] !== view) {
          return;
        }
        view.loading = false;
        view.errorKey = sectionErrorKey(error, true);
      }
    });
  }

  state(row: DashboardPostPerformance): RoundState {
    return roundState(row);
  }

  num(value: number | null | undefined): string {
    return numText(value, this.translate.currentLang);
  }

  date(iso: string | null | undefined): string {
    return vnDate(iso, this.translate.currentLang);
  }
}
