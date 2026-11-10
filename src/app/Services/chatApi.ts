// Năm API REST của chat nhà tuyển dụng – ứng viên (module BE org.backend.chat).
//
//   POST  chat/conversations                     mở / lấy lại hội thoại theo applicationId
//   GET   chat/conversations?page&size           hộp thư + tổng chưa đọc
//   GET   chat/conversations/{id}/messages       lịch sử theo con trỏ sequence
//   POST  chat/conversations/{id}/messages       gửi tin chữ (clientMessageId để chống trùng)
//   PATCH chat/conversations/{id}/read           đánh dấu đã đọc tới throughSequence
//
// API_URL đã gồm /api/v1/, nên ở đây không thêm prefix đó lần nữa. Gửi tin và
// đánh dấu đọc CHỈ đi qua REST; WebSocket chỉ để nhận sự kiện và AUTH/PING.

import {HttpClient, HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.config';
import {ResponseBackend} from '../Models/response';
import {buildHeaders} from './apiHeader';
import {TokenService} from './tokenService';

export class ChatApi {
  constructor(private http: HttpClient) {
  }

  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  private get token(): string {
    this.idToken = this.tokenService.getToken();
    return this.idToken;
  }

  private base(): string {
    return API_URL + 'chat/conversations';
  }

  /** Body là MÃ HỒ SƠ ỨNG TUYỂN, không phải mã bài đăng. 404 khi đơn không thuộc mình. */
  open(applicationId: number): Observable<ResponseBackend> {
    return this.http.post<ResponseBackend>(this.base(), {applicationId},
      {headers: buildHeaders(this.token)});
  }

  inbox(page: number, size: number): Observable<ResponseBackend> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<ResponseBackend>(this.base(), {headers: buildHeaders(this.token), params});
  }

  /** Chỉ một trong hai con trỏ; không truyền gì là lấy `size` tin mới nhất. */
  messages(conversationId: number, cursor: {beforeSequence?: number; afterSequence?: number},
           size: number): Observable<ResponseBackend> {
    let params = new HttpParams().set('size', size);
    if (cursor.beforeSequence !== undefined) {
      params = params.set('beforeSequence', cursor.beforeSequence);
    } else if (cursor.afterSequence !== undefined) {
      params = params.set('afterSequence', cursor.afterSequence);
    }
    return this.http.get<ResponseBackend>(this.base() + '/' + conversationId + '/messages',
      {headers: buildHeaders(this.token), params});
  }

  send(conversationId: number, clientMessageId: string, content: string): Observable<ResponseBackend> {
    return this.http.post<ResponseBackend>(this.base() + '/' + conversationId + '/messages',
      {clientMessageId, content}, {headers: buildHeaders(this.token)});
  }

  read(conversationId: number, throughSequence: number): Observable<ResponseBackend> {
    return this.http.patch<ResponseBackend>(this.base() + '/' + conversationId + '/read',
      {throughSequence}, {headers: buildHeaders(this.token)});
  }
}
