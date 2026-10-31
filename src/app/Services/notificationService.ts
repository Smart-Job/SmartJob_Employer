// Gọi nhóm lệnh notifications: hộp thư thông báo trong ứng dụng.
//
// Cả nhóm bắt buộc token và chỉ trả về đồ của chính người gọi — đánh dấu đã
// đọc hay xoá thông báo của người khác thì backend trả 404.
//
// Dòng realtime (SSE) không nằm ở đây mà ở NotificationHub: nó không đi qua
// HttpClient, và nó là một thứ sống dai cần được quản vòng đời.

import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {API_URL} from '../app.config';
import {NotificationFilter, NotificationTargetType} from '../Models/notification';
import {ResponseBackend} from '../Models/response';
import {buildHeaders} from './apiHeader';
import {TokenService} from './tokenService';

export class NotificationService {
  constructor(private http: HttpClient) {
  }

  apiUrl: string | undefined;
  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  /** Mới nhất trước. */
  search(page: number, size: number, unreadOnly: boolean = false,
         targetType: NotificationTargetType | null = null): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'notifications/search';
    this.idToken = this.tokenService.getToken();
    const filter: NotificationFilter = {
      page: page,
      size: size
    };
    // Chỉ gửi khi thật sự lọc: gửi unreadOnly: false là nói một điều vô nghĩa,
    // còn targetType: null thì backend phải tự bỏ qua.
    if (unreadOnly) {
      filter.unreadOnly = true;
    }
    if (targetType) {
      filter.targetType = targetType;
    }
    return this.http.post<ResponseBackend>(this.apiUrl, filter, {headers: buildHeaders(this.idToken)});
  }

  getUnreadCount(): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'notifications/unread-count';
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }

  markRead(id: number): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'notifications/' + id + '/read';
    this.idToken = this.tokenService.getToken();
    return this.http.put<ResponseBackend>(this.apiUrl, {}, {headers: buildHeaders(this.idToken)});
  }

  markAllRead(): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'notifications/read-all';
    this.idToken = this.tokenService.getToken();
    return this.http.put<ResponseBackend>(this.apiUrl, {}, {headers: buildHeaders(this.idToken)});
  }

  remove(id: number): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'notifications/' + id;
    this.idToken = this.tokenService.getToken();
    return this.http.delete<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }

  /**
   * Địa chỉ dòng realtime, kèm token trong chuỗi truy vấn.
   *
   * EventSource của trình duyệt KHÔNG gửi được header, nên backend mở riêng
   * đường nhận token bằng query cho đúng một lệnh này. Đổi lại, token lọt vào
   * log truy cập của nginx — biết và chấp nhận, chứ không phải không thấy.
   */
  streamUrl(token: string): string {
    return API_URL + 'notifications/stream?access_token=' + encodeURIComponent(token);
  }
}
