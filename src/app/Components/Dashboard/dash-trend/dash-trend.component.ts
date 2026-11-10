// Hồ sơ nhận được theo thời gian — GET employer/dashboard/applications.
//
// Phần DUY NHẤT của màn tổng quan dùng khoảng ngày. Con số là LƯỢT ứng tuyển
// chứ không phải số người: một người nộp ở hai đợt là hai lượt, đơn đã rút hay
// bị từ chối vẫn được đếm theo lúc nộp. Nhãn phải nói đúng như thế.
//
// Mặc định chỉ gửi groupBy=DAY để BE tự lấy 30 ngày gần nhất theo lịch Việt
// Nam — FE không tự tính "30 ngày trước" kẻo lệch múi giờ với BE.
//
// Hai ô ngày là bản NHÁP: chỉ khi bấm Áp dụng (hoặc chọn mốc nhanh) mới kiểm
// và gửi đi. Áp dụng phải chọn đủ hai ô; "Xoá ngày" bỏ cả hai và vẫn gửi
// groupBy. Đổi cách gom, đổi tin hay đợt thì gửi ngay với khoảng ĐÃ áp dụng.
//
// Mỗi lần đổi bộ lọc là một lần nạp mới qua switchMap: request cũ bị huỷ, bản
// trả về muộn không bao giờ đè lên biểu đồ của lần chọn mới nhất.

import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, OnDestroy, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslateModule, TranslateService} from '@ngx-translate/core';
import {Observable, Subject, Subscription, catchError, map, of, switchMap} from 'rxjs';

import {DashboardApplications, DashboardApplicationsFilter, DashboardGroupBy} from '../../../Models/dashboard';
import {PageResult, PostSummary, RecruitmentRound} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {DashboardService} from '../../../Services/dashboardService';
import {PostService} from '../../../Services/postService';
import {DateRangeFilterComponent} from '../../Share/date-range-filter/date-range-filter.component';
import {DayRange} from '../../Share/date-range-filter/date-range';
import {ComboboxComponent, ComboOption} from '../../Share/combobox/combobox.component';
import {ComboOptionsCache, lookupOptions} from '../../Share/combobox/combo-options';
import {
  MAX_RANGE_DAYS,
  QUICK_RANGES,
  QuickRange,
  applyRangeError,
  dayText,
  localeOf,
  numText,
  quickRange,
  sectionErrorKey,
  todayVn
} from '../dash-format';

/** Kết quả một lần nạp: kèm bộ lọc đã gửi để đọc lỗi 404 cho đúng. */
interface TrendResult {
  filter: DashboardApplicationsFilter;
  response: ResponseBackend | null;
  error: unknown;
}

/** Số tin nạp vào ô chọn tin, cùng mức với danh sách hồ sơ. */
const POST_LIMIT = 100;

export interface TrendBar {
  label: string;
  count: number;
  /** Phần trăm chiều cao so với đỉnh trục dọc (không phải so với cột cao nhất). */
  height: number;
}

/** Một mốc trên trục ngang: nhãn và vị trí giữa cột, tính theo % bề ngang. */
export interface AxisTick {
  label: string;
  left: number;
  /** Mốc sát hai mép thì canh theo mép để chữ không tràn ra ngoài khung. */
  edge: 'start' | 'end' | '';
}

/** Số nhãn tối đa trên trục ngang — vừa 360px mà không chồng chữ. */
const MAX_X_LABELS = 6;

/**
 * Đỉnh trục dọc "tròn" và các vạch chia, để đọc được giá trị của cột bằng mắt.
 * Bước chia là 1, 2, 5 nhân lũy thừa của 10 — luôn là số nguyên vì đếm lượt.
 * Tối đa 4 khoảng chia (5 vạch kể cả 0).
 */
export function yScale(max: number): {top: number; ticks: number[]} {
  if (max <= 0) {
    return {top: 0, ticks: []};
  }
  const rough = max / 4;
  const power = Math.pow(10, Math.floor(Math.log10(Math.max(rough, 1))));
  const step = [1, 2, 5, 10].map(m => m * power).find(candidate => candidate >= rough) ?? power * 10;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= top; value += step) {
    ticks.push(value);
  }
  return {top, ticks};
}

/** Vị trí các nhãn trục ngang: chia đều, luôn có cột đầu và cột cuối. */
export function xTicks(labels: string[], max: number = MAX_X_LABELS): AxisTick[] {
  const n = labels.length;
  if (!n) {
    return [];
  }
  const step = Math.max(1, Math.ceil((n - 1) / (max - 1)));
  const picked: number[] = [];
  for (let i = 0; i < n; i += step) {
    picked.push(i);
  }
  const last = n - 1;
  if (picked[picked.length - 1] !== last) {
    // Cột cuối sát nhãn trước quá thì bỏ nhãn trước, giữ cột cuối (ngày gần nhất).
    if (picked.length > 1 && last - picked[picked.length - 1] < step / 2) {
      picked.pop();
    }
    picked.push(last);
  }
  return picked.map(i => ({
    label: labels[i],
    left: (i + .5) / n * 100,
    edge: n > 1 && i === 0 ? 'start' : n > 1 && i === last ? 'end' : ''
  }));
}

@Component({
  selector: 'app-dash-trend',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, DateRangeFilterComponent, ComboboxComponent],
  templateUrl: './dash-trend.component.html',
  styleUrl: './dash-trend.component.scss'
})
export class DashTrendComponent implements OnInit, OnDestroy {

  readonly groups: DashboardGroupBy[] = ['DAY', 'MONTH'];
  readonly quickRanges = QUICK_RANGES;
  readonly maxDays = MAX_RANGE_DAYS;

  /** Bộ lọc ĐÃ áp dụng — đúng những gì đã gửi lên BE. */
  filter: DashboardApplicationsFilter = {from: '', to: '', groupBy: 'DAY', postId: null, recruitmentRound: null};
  /** Hai ô ngày đang chọn, chưa gửi cho tới khi bấm Áp dụng. */
  draft: DayRange = {from: '', to: ''};

  posts: PostSummary[] = [];
  rounds: RecruitmentRound[] = [];

  /** Giữ nguyên mảng mục chọn của các combobox giữa các lượt kiểm tra thay đổi. */
  private combos = new ComboOptionsCache();

  get postOptions(): ComboOption[] {
    const all = this.translate.instant('dash.trend.allPosts');
    const untitled = this.translate.instant('dash.untitled');
    return this.combos.get('post', [this.posts, all, untitled], () => [
      {value: null, label: all},
      ...this.posts.map(post => ({value: post.id, label: post.title || untitled}))
    ]);
  }

  get roundOptions(): ComboOption[] {
    const all = this.translate.instant('dash.trend.allRounds');
    return this.combos.get('round', [this.rounds, all, this.translate.currentLang], () => [
      {value: null, label: all},
      ...this.rounds.map(row => ({value: row.number,
        label: this.translate.instant('dash.round', {no: row.number}) as string}))
    ]);
  }
  /** Lỗi khi nạp danh sách đợt của tin đã chọn (404: tin không thuộc tài khoản). */
  roundsErrorKey: string = '';

  data: DashboardApplications | null = null;
  bars: TrendBar[] = [];
  /** Vạch chia trục dọc, từ trên xuống. */
  yTicks: number[] = [];
  yTop: number = 0;
  ticks: AxisTick[] = [];
  /** Cột cao nhất (lần đầu xuất hiện) và trung bình mỗi cột, tính từ chính series. */
  peak: TrendBar | null = null;
  average: number = 0;
  /** Cột đang rê chuột, để hiện ô giá trị. */
  hover: number | null = null;
  loading: boolean = true;
  errorKey: string = '';
  /** Lỗi khoảng ngày bắt được ở FE khi bấm Áp dụng; có lỗi thì không gửi đi. */
  rangeKey: string = '';

  private requests = new Subject<DashboardApplicationsFilter>();
  private subscription: Subscription | null = null;
  private roundsToken: number = 0;

  constructor(private http: HttpClient, private translate: TranslateService) {
  }

  dashboardService: DashboardService = new DashboardService(this.http);
  postService: PostService = new PostService(this.http);

  ngOnInit(): void {
    this.subscription = this.requests.pipe(
      switchMap(filter => this.fetch(filter))
    ).subscribe(result => this.receive(result));
    this.loadPosts();
    this.load();
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  /** Nạp lại theo bộ lọc đã áp dụng (cũng là nút Thử lại). */
  load(): void {
    this.loading = true;
    this.errorKey = '';
    this.requests.next({...this.filter});
  }

  /** Lỗi gói vào kết quả, để một lần lỗi không làm đứt luồng switchMap. */
  private fetch(filter: DashboardApplicationsFilter): Observable<TrendResult> {
    return this.dashboardService.getApplications(filter).pipe(
      map((response: ResponseBackend): TrendResult => ({filter, response, error: null})),
      catchError((error: unknown) => of<TrendResult>({filter, response: null, error}))
    );
  }

  private receive(result: TrendResult): void {
    this.loading = false;
    if (result.error) {
      // Lỗi mạng / máy chủ: báo lỗi, KHÔNG hiện thành số 0.
      this.show(null);
      this.errorKey = sectionErrorKey(result.error, !!result.filter.postId);
      return;
    }
    const response = result.response;
    if (!response?.success || !response.data) {
      this.show(null);
      this.errorKey = 'dash.err.failed';
      return;
    }
    this.show(response.data as DashboardApplications);
  }

  private show(data: DashboardApplications | null): void {
    this.data = data;
    // Giữ nguyên các điểm 0 BE trả về để trục thời gian liền mạch.
    const series = data?.series ?? [];
    const max = series.reduce((top, point) => Math.max(top, point.count), 0);
    const month = data?.period?.groupBy === 'MONTH';
    const scale = yScale(max);
    this.yTop = scale.top;
    this.yTicks = [...scale.ticks].reverse();
    this.bars = series.map(point => ({
      label: dayText(point.bucketStart, month),
      count: point.count,
      height: scale.top > 0 ? point.count / scale.top * 100 : 0
    }));
    this.ticks = xTicks(this.bars.map(bar => bar.label));
    this.peak = max > 0 ? this.bars.find(bar => bar.count === max) ?? null : null;
    const sum = series.reduce((total, point) => total + point.count, 0);
    this.average = series.length ? Math.round(sum / series.length * 10) / 10 : 0;
    this.hover = null;
  }

  /** Theo tháng hay theo ngày, theo khoảng BE thực sự áp dụng. */
  get monthly(): boolean {
    return this.data?.period?.groupBy === 'MONTH';
  }

  /** Vị trí ô giá trị khi rê chuột: giữa cột, kẹp trong khung. */
  tipLeft(index: number): number {
    const center = (index + .5) / Math.max(this.bars.length, 1) * 100;
    return Math.min(Math.max(center, 10), 90);
  }

  /* ---------- Bộ lọc ngày ---------- */

  /** Người dùng sửa ô ngày: chỉ ghi vào bản nháp, chưa gửi. */
  setRange(range: DayRange): void {
    this.draft = {from: range.from, to: range.to};
    this.rangeKey = '';
  }

  /** Bấm Áp dụng: kiểm bản nháp theo luật BE rồi mới gửi. Sai thì giữ nguyên để sửa. */
  apply(): void {
    this.rangeKey = applyRangeError(this.draft.from, this.draft.to, todayVn());
    if (this.rangeKey) {
      return;
    }
    this.filter = {...this.filter, from: this.draft.from, to: this.draft.to};
    this.load();
  }

  /** Bỏ cả hai ngày: BE quay về 30 ngày gần nhất, vẫn gửi groupBy. */
  clearRange(): void {
    this.draft = {from: '', to: ''};
    this.rangeKey = '';
    this.filter = {...this.filter, from: '', to: ''};
    this.load();
  }

  /** Mốc nhanh tính theo ngày Việt Nam, điền vào hai ô và áp dụng luôn. */
  setQuick(key: QuickRange): void {
    this.draft = quickRange(key, todayVn());
    this.apply();
  }

  quickOn(key: QuickRange): boolean {
    const range = quickRange(key, todayVn());
    return this.filter.from === range.from && this.filter.to === range.to;
  }

  /** Hôm nay theo giờ Việt Nam: ô ngày không cho chọn sau mốc này (BE từ chối ngày tương lai). */
  get today(): string {
    return todayVn();
  }

  get hasRange(): boolean {
    return !!(this.filter.from || this.filter.to || this.draft.from || this.draft.to);
  }

  /** Đổi cách gom không đổi khoảng ngày đã áp dụng. */
  setGroup(group: DashboardGroupBy): void {
    if (group === this.filter.groupBy) {
      return;
    }
    this.filter = {...this.filter, groupBy: group};
    this.load();
  }

  /* ---------- Bộ lọc tin / đợt ---------- */

  /**
   * Đổi tin thì xoá đợt cũ: số đợt của tin trước không có nghĩa gì ở tin này.
   * Khoảng ngày đã áp dụng vẫn giữ nguyên.
   */
  setPost(value: number | string | null): void {
    const id = Number(value);
    const postId = Number.isInteger(id) && id > 0 ? id : null;
    this.filter = {...this.filter, postId: postId, recruitmentRound: null};
    this.rounds = [];
    this.roundsErrorKey = '';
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
      error: (error: unknown) => {
        if (token === this.roundsToken) {
          this.rounds = [];
          // 404: tin không thuộc tài khoản này hoặc đã bị xoá.
          this.roundsErrorKey = sectionErrorKey(error, true);
        }
      }
    });
  }

  num(value: number | null | undefined): string {
    return numText(value, this.translate.currentLang);
  }

  /** Số có thể lẻ (trung bình), tối đa một chữ số thập phân theo ngôn ngữ. */
  decimal(value: number): string {
    return value.toLocaleString(localeOf(this.translate.currentLang), {maximumFractionDigits: 1});
  }

  day(value: string | null | undefined): string {
    return dayText(value);
  }
}
