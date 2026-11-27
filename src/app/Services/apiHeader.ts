import {HttpHeaders} from '@angular/common/http';
import {DEFAULT_LANGUAGE} from '../app.constants';
import {LANGUAGE_STORAGE_KEY} from './languageService';
import {TokenService} from './tokenService';

export function buildHeaders(idToken?: string): HttpHeaders {
  const language = localStorage.getItem(LANGUAGE_STORAGE_KEY)?.trim() || DEFAULT_LANGUAGE;

  let headers = new HttpHeaders()
    .set('Accept-Language', language)
    // .set('ngrok-skip-browser-warning', 'true');

  if (idToken) {
    headers = headers.set('Authorization', `Bearer ${idToken}`);
  }

  return headers;
}

/**
 * Header kèm token của phiên đang lưu, đọc ngay lúc gọi — thay cho cặp
 * `tokenService.getToken()` rồi `buildHeaders(token)` mà service nào cũng viết lại.
 * Chưa đăng nhập thì token rỗng và header không có Authorization, như buildHeaders.
 */
export function authHeaders(): HttpHeaders {
  return buildHeaders(new TokenService().getToken());
}
