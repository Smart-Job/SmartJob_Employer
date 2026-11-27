// Gọi nhóm lệnh notifications: hộp thư thông báo trong ứng dụng.
//
// Cả nhóm bắt buộc token và chỉ trả về đồ của chính người gọi — đánh dấu đã
// đọc hay xoá thông báo của người khác thì backend trả 404.
//
// Dòng realtime (SSE) không nằm ở đây mà ở NotificationHub: nó không đi qua
// HttpClient, và nó là một thứ sống dai cần được quản vòng đời.

import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {API_URL} from '../app.constants';
import {NotificationFilter, NotificationTargetType} from '../Models/notification';
import {ResponseBackend} from '../Models/response';
import {authHeaders} from './apiHeader';

export class NotificationService {
  constructor(private http: HttpClient) {
  }

  /** Mới nhất trước. */
  search(page: number, size: number, unreadOnly: boolean = false,
         targetType: NotificationTargetType | null = null): Observable<ResponseBackend> {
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
    return this.http.post<ResponseBackend>(API_URL + 'notifications/search', filter, {headers: authHeaders()});
  }

  getUnreadCount(): Observable<ResponseBackend> {
    return this.http.get<ResponseBackend>(API_URL + 'notifications/unread-count', {headers: authHeaders()});
  }

  markRead(id: number): Observable<ResponseBackend> {
    return this.http.put<ResponseBackend>(API_URL + 'notifications/' + id + '/read', {}, {headers: authHeaders()});
  }

  markAllRead(): Observable<ResponseBackend> {
    return this.http.put<ResponseBackend>(API_URL + 'notifications/read-all', {}, {headers: authHeaders()});
  }

  remove(id: number): Observable<ResponseBackend> {
    return this.http.delete<ResponseBackend>(API_URL + 'notifications/' + id, {headers: authHeaders()});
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
