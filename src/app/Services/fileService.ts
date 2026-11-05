// Tải tệp lên — files/*.
//
// Backend lưu tệp rồi trả về một `FileResponse` có `id`. Chính cái `id` đó là
// thứ các API khác nhận (logoFileId, imageFileIds,
// businessRegistrationDocumentFileId...), KHÔNG phải đường dẫn và càng không
// phải chuỗi base64.

import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.config';
import {ResponseBackend} from '../Models/response';
import {buildHeaders} from './apiHeader';
import {TokenService} from './tokenService';

/**
 * Nhóm tệp, đi kèm mỗi lần tải lên.
 *
 * Backend khai `type` là chuỗi tự do chứ không phải enum, nên đây là quy ước
 * của phía mình để về sau còn lọc được tệp theo nhóm.
 */
/**
 * Loại tệp gửi kèm khi tải lên. Backend phân loại theo đúng mấy chuỗi này.
 *
 * Ảnh môi trường làm việc là COMPANY_COVER, KHÔNG phải COMPANY_IMAGE — tên cũ
 * backend không còn nhận (đổi 05/11/2026).
 */
export type FileKind = 'COMPANY_LOGO' | 'COMPANY_COVER' | 'BUSINESS_REGISTRATION';

export class FileService {
  constructor(private http: HttpClient) {
  }

  apiUrl: string | undefined;
  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  /**
   * Tải một tệp lên, trả về `UploadedFile` trong `data`.
   *
   * Thân là multipart nên PHẢI để trình duyệt tự đặt Content-Type: nó còn phải
   * chèn thêm chuỗi `boundary` sinh ngẫu nhiên vào, mà buildHeaders() thì không
   * biết chuỗi đó. Tự đặt 'multipart/form-data' là hỏng — server không tách nổi
   * các phần và trả 400.
   */
  upload(file: File, kind: FileKind): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'files/upload';
    this.idToken = this.tokenService.getToken();

    const body = new FormData();
    body.append('file', file);
    body.append('type', kind);

    return this.http.post<ResponseBackend>(this.apiUrl, body, {headers: buildHeaders(this.idToken)});
  }

  /** Giới hạn dung lượng và kiểu tệp do backend đặt. */
  getLimits(): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'files/limits';
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }
}
