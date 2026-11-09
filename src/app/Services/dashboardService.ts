// Số liệu tổng quan của doanh nghiệp — employer/dashboard/*.
//
// Ba API tasks / applications / posts mới có ở nhánh dev của BE (chưa lên máy
// chủ thật). Trước khi BE triển khai, chúng trả 404 — màn tổng quan phải coi đó
// là lỗi của riêng từng phần, không được làm hỏng phần overview đang chạy.

import {HttpClient, HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.config';
import {DashboardApplicationsFilter} from '../Models/dashboard';
import {ResponseBackend} from '../Models/response';
import {buildHeaders} from './apiHeader';
import {TokenService} from './tokenService';

/** Số dòng xem trước của mỗi danh sách việc cần xử lý (BE nhận 1..20). */
export const TASK_PREVIEW_LIMIT = 5;
/** Cỡ trang của bảng hiệu quả tin (BE nhận 1..100). */
export const POST_PAGE_SIZE = 20;

/**
 * Tham số của biểu đồ hồ sơ. Chỉ gửi những gì người dùng đã chọn: bỏ trống
 * from/to thì BE tự lấy 30 ngày gần nhất, nên mặc định chỉ có groupBy=DAY.
 * Đợt chỉ đi kèm bài — BE trả 400 khi có recruitmentRound mà thiếu postId.
 */
export function applicationsParams(filter: DashboardApplicationsFilter): HttpParams {
  let params = new HttpParams();
  if (filter.from) {
    params = params.set('from', filter.from);
  }
  if (filter.to) {
    params = params.set('to', filter.to);
  }
  params = params.set('groupBy', filter.groupBy);
  if (filter.postId) {
    params = params.set('postId', filter.postId);
    if (filter.recruitmentRound) {
      params = params.set('recruitmentRound', filter.recruitmentRound);
    }
  }
  return params;
}

export class DashboardService {
  constructor(private http: HttpClient) {
  }

  apiUrl: string | undefined;
  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  private get headers() {
    this.idToken = this.tokenService.getToken();
    return buildHeaders(this.idToken);
  }

  getOverview(): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/dashboard/overview';
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: this.headers});
  }

  /** Việc cần xử lý hiện tại. Trả `DashboardTasks`. */
  getTasks(previewLimit: number = TASK_PREVIEW_LIMIT): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/dashboard/tasks';
    return this.http.get<ResponseBackend>(this.apiUrl,
      {headers: this.headers, params: new HttpParams().set('previewLimit', previewLimit)});
  }

  /** Lượt ứng tuyển theo ngày/tháng. Trả `DashboardApplications`. */
  getApplications(filter: DashboardApplicationsFilter): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/dashboard/applications';
    return this.http.get<ResponseBackend>(this.apiUrl,
      {headers: this.headers, params: applicationsParams(filter)});
  }

  /**
   * Hiệu quả từng tin. Trả PageResponse `DashboardPostPerformance`. Mặc định
   * mỗi bài một dòng với đợt mới nhất; truyền postId + recruitmentRound để xem
   * một đợt cũ của đúng bài đó.
   */
  getPosts(page: number, size: number = POST_PAGE_SIZE,
           postId: number | null = null, recruitmentRound: number | null = null): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/dashboard/posts';
    let params = new HttpParams();
    if (postId) {
      params = params.set('postId', postId);
      if (recruitmentRound) {
        params = params.set('recruitmentRound', recruitmentRound);
      }
    }
    params = params.set('page', page).set('size', size);
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: this.headers, params: params});
  }
}
