// Gọi API lookups/{type} lấy danh mục để đổ vào combobox.
// Kèm luôn danh mục hành chính (tỉnh / phường) — cũng là dữ liệu để đổ vào
// combobox, tuy nó nằm ở nhánh addresses/... chứ không phải lookups/...

import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.constants';
import {LookupType} from '../Models/lookup';
import {ResponseBackend} from '../Models/response';
import {authHeaders} from './apiHeader';

export class LookupService {
  constructor(private http: HttpClient) {
  }

  /** Trả về mảng `Lookup`. Endpoint này không bắt buộc đăng nhập. */
  getLookup(lookupType: LookupType): Observable<ResponseBackend> {
    return this.http.get<ResponseBackend>(API_URL + 'lookups/' + lookupType, {headers: authHeaders()});
  }

  /** Trả về mảng `Province`, hiện có 34 tỉnh/thành. Cần đăng nhập. */
  getProvinces(): Observable<ResponseBackend> {
    return this.http.get<ResponseBackend>(API_URL + 'addresses/provinces', {headers: authHeaders()});
  }

  /**
   * Trả về mảng `Ward` của một tỉnh. Cần đăng nhập.
   *
   * Chỉ gọi khi đã có `provinceCode` thật: truyền mã không tồn tại thì backend
   * trả 400 'Province is invalid' chứ không trả mảng rỗng.
   */
  getWards(provinceCode: number): Observable<ResponseBackend> {
    return this.http.get<ResponseBackend>(API_URL + 'addresses/provinces/' + provinceCode + '/wards', {headers: authHeaders()});
  }
}
