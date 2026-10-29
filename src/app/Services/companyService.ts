// Hồ sơ doanh nghiệp — employer/company.
//
// CẢNH BÁO về PUT: lệnh này THAY CẢ BẢN GHI chứ không vá từng trường. Trường
// nào không gửi là trường đó mất. Cho nên màn hình phải gọi getCompany() trước
// rồi gửi lại trọn vẹn những gì đọc được, kể cả phần người dùng không đụng tới.

import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.config';
import {UpdateCompany} from '../Models/company';
import {ResponseBackend} from '../Models/response';
import {buildHeaders} from './apiHeader';
import {TokenService} from './tokenService';

export class CompanyService {
  constructor(private http: HttpClient) {
  }

  apiUrl: string | undefined;
  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  /**
   * Hồ sơ doanh nghiệp của tài khoản đang đăng nhập. Trả về `Company`.
   *
   * Tài khoản chưa khai gì thì backend vẫn trả bản ghi rỗng chứ không trả 404,
   * nên không cần bắt riêng trường hợp "chưa có hồ sơ".
   */
  getCompany(): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/company';
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }

  /** Lưu hồ sơ. Thân phải đầy đủ — xem cảnh báo ở đầu tệp. */
  updateCompanyInfo(request: UpdateCompany): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/company';
    this.idToken = this.tokenService.getToken();
    return this.http.put<ResponseBackend>(this.apiUrl, request, {headers: buildHeaders(this.idToken)});
  }

  /**
   * Nộp giấy phép kinh doanh để quản trị viên xác minh.
   *
   * Chỉ nhận MÃ TỆP, nên phải tải tệp lên bằng fileService.upload() trước rồi
   * lấy `id` trong bản trả về đưa vào đây.
   *
   * Đây là một lệnh RIÊNG, không nằm trong PUT employer/company — lưu hồ sơ
   * không đụng gì tới tình trạng xác minh và ngược lại.
   */
  submitBusinessRegistration(fileId: number): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/company/business-registration';
    this.idToken = this.tokenService.getToken();
    return this.http.post<ResponseBackend>(this.apiUrl,
      {businessRegistrationDocumentFileId: fileId},
      {headers: buildHeaders(this.idToken)});
  }
}
