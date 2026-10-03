// Gọi API lookups/{type} lấy danh mục để đổ vào combobox.
// Kèm luôn danh mục hành chính (tỉnh / phường) — cũng là dữ liệu để đổ vào
// combobox, tuy nó nằm ở nhánh addresses/... chứ không phải lookups/...

import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.config';
import {LookupType} from '../Models/lookup';
import {ResponseBackend} from '../Models/response';
import {buildHeaders} from './apiHeader';
import {TokenService} from './tokenService';

export class LookupService {
  constructor(private http: HttpClient) {
  }

  apiUrl: string | undefined;
  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  /** Trả về mảng `Lookup`. Endpoint này không bắt buộc đăng nhập. */
  getLookup(lookupType: LookupType): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'lookups/' + lookupType;
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }

  /** Trả về mảng `Province`, hiện có 34 tỉnh/thành. Cần đăng nhập. */
  getProvinces(): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'addresses/provinces';
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }

  /**
   * Trả về mảng `Ward` của một tỉnh. Cần đăng nhập.
   *
   * Chỉ gọi khi đã có `provinceCode` thật: truyền mã không tồn tại thì backend
   * trả 400 'Province is invalid' chứ không trả mảng rỗng.
   */
  getWards(provinceCode: number): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'addresses/provinces/' + provinceCode + '/wards';
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }
}
