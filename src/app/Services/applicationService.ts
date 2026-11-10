// Hồ sơ ứng tuyển nhận được, phía nhà tuyển dụng — employer/applications/*.
//
// Mọi lệnh đều bắt buộc đăng nhập.
//
// Hai điều khác với postService, đừng nhầm:
//   1. Vỏ phân trang là items/totalItems, KHÔNG phải content/totalElements.
//      Xem PageEnvelope trong Models/application.ts.
//   2. Lệnh đổi trạng thái dùng khoá lạc quan: phải gửi kèm `version` đọc được
//      gần nhất. Hỏng vì version cũ thì phải đọc lại đơn rồi làm lại, bấm lại
//      cũng hỏng tiếp.

import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.config';
import {ApplicationFilter, SendOffer, UpdateApplicationStatus} from '../Models/application';
import {ResponseBackend} from '../Models/response';
import {buildHeaders} from './apiHeader';
import {TokenService} from './tokenService';

export class ApplicationService {
  constructor(private http: HttpClient) {
  }

  apiUrl: string | undefined;
  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  /**
   * Danh sách hồ sơ nhận được. Trả về `PageEnvelope<Application>` trong `data`.
   *
   * Trường nào không lọc thì LOẠI khỏi thân chứ không gửi null hay chuỗi rỗng:
   * backend đọc `statuses` thành mảng enum và `appliedFrom` thành ngày giờ, gửi
   * giá trị rỗng là 'Invalid request body' chứ không phải "lấy hết".
   */
  searchApplications(filter: ApplicationFilter): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/search';
    this.idToken = this.tokenService.getToken();

    const body: Record<string, unknown> = {
      page: filter.page,
      size: filter.size
    };
    if (filter.keyword) {
      body['keyword'] = filter.keyword;
    }
    if (filter.postId) {
      body['postId'] = filter.postId;
    }
    // Bỏ trường là lấy mọi đợt — đây là cách nói "tất cả đợt", không gửi 0.
    if (filter.recruitmentRound) {
      body['recruitmentRound'] = filter.recruitmentRound;
    }
    if (filter.statuses?.length) {
      body['statuses'] = filter.statuses;
    }
    if (filter.appliedFrom) {
      body['appliedFrom'] = filter.appliedFrom;
    }
    if (filter.appliedTo) {
      body['appliedTo'] = filter.appliedTo;
    }

    return this.http.post<ResponseBackend>(this.apiUrl, body, {headers: buildHeaders(this.idToken)});
  }

  /** Một đơn đầy đủ: có thêm `histories` và `previousApplications`. */
  getApplication(applicationId: number): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/' + applicationId;
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }

  /**
   * Bản CV đúng như lúc ứng viên nộp, không phải CV hiện tại trong tài khoản họ
   * — ứng viên sửa CV sau khi nộp cũng không làm đổi thứ mình đang đọc.
   *
   * Trả về `ResumeContentResponse`: có `html` dựng sẵn, và nếu không có thì có
   * `templateHtml` cộng dữ liệu từng mục để tự dựng lại.
   */
  getApplicationResume(applicationId: number): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/' + applicationId + '/resume';
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }

  /** Lịch sử của một đơn, khi cần đọc riêng mà không tải lại cả đơn. */
  getHistories(applicationId: number): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/' + applicationId + '/histories';
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }

  /**
   * Số đơn theo từng trạng thái, cho dãy đếm trên đầu trang.
   *
   * Có `postId` thì đếm trong phạm vi một tin, không có thì đếm cả tài khoản.
   * `recruitmentRound` phải là CÙNG số đang lọc danh sách, không thì số đếm và
   * danh sách nói hai chuyện khác nhau. Bỏ trống là gộp mọi đợt.
   * `extra` là từ khoá và khoảng ngày nộp — cũng phải trùng với thân search.
   * KHÔNG có `statuses`: overview tự trả số của mọi trạng thái.
   * Đây là tham số truy vấn chứ không phải thân yêu cầu — lệnh này là GET.
   */
  getOverview(postId?: number | null, recruitmentRound?: number | null,
              extra: {keyword?: string | null; appliedFrom?: string | null; appliedTo?: string | null} = {}
  ): Observable<ResponseBackend> {
    const query: string[] = [];
    if (postId) {
      query.push('postId=' + postId);
    }
    if (recruitmentRound) {
      query.push('recruitmentRound=' + recruitmentRound);
    }
    if (extra.keyword) {
      query.push('keyword=' + encodeURIComponent(extra.keyword));
    }
    if (extra.appliedFrom) {
      query.push('appliedFrom=' + encodeURIComponent(extra.appliedFrom));
    }
    if (extra.appliedTo) {
      query.push('appliedTo=' + encodeURIComponent(extra.appliedTo));
    }
    this.apiUrl = API_URL + 'employer/applications/overview' + (query.length ? '?' + query.join('&') : '');
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }

  /**
   * Đổi trạng thái đơn.
   *
   * `version` bắt buộc và phải là số đọc được ở lần tải gần nhất. Ba trường lý
   * do chỉ gửi khi `toStatus` là REJECTED; gửi kèm ở trạng thái khác chỉ để lại
   * dữ liệu thừa trong hồ sơ của đơn.
   *
   * Chỉ truyền trạng thái nằm trong `allowedNextStatuses` của chính đơn đó.
   */
  updateStatus(applicationId: number, request: UpdateApplicationStatus): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/' + applicationId + '/status';
    this.idToken = this.tokenService.getToken();

    const body: Record<string, unknown> = {
      toStatus: request.toStatus,
      version: request.version
    };
    if (request.toStatus === 'REJECTED') {
      if (request.rejectionReasonCode) {
        body['rejectionReasonCode'] = request.rejectionReasonCode;
      }
      if (request.rejectionNote) {
        body['rejectionNote'] = request.rejectionNote;
      }
      body['shareReasonWithCandidate'] = !!request.shareReasonWithCandidate;
    }

    return this.http.patch<ResponseBackend>(this.apiUrl, body, {headers: buildHeaders(this.idToken)});
  }

  /* ---------- Đề nghị làm việc ---------- */

  /**
   * Gửi hoặc gửi lại lời đề nghị làm việc.
   *
   * MỘT lệnh làm hai việc: đơn đang INTERVIEW thì nó vừa chuyển đơn sang OFFER
   * vừa tạo nội dung đề nghị, nên KHÔNG gọi PATCH .../status với OFFER trước —
   * làm vậy thì ứng viên thấy trạng thái đổi mà không có nội dung nào.
   *
   * Đơn đã OFFER và ứng viên chưa trả lời thì lệnh này ghi đè đề nghị cũ: sửa
   * lương, đổi ngày, hoặc gia hạn khi đề nghị đã hết hạn. Ứng viên nhận lại
   * thông báo.
   *
   * `version` là số bản của ĐƠN. Bản trả về là đơn chi tiết đã cập nhật — lấy
   * `version` mới từ đó, đừng tự cộng một.
   *
   * `note` rỗng thì không gửi trường đó đi, để không ghi một ô trống vào đề nghị.
   */
  sendOffer(applicationId: number, request: SendOffer): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/' + applicationId + '/offer';
    this.idToken = this.tokenService.getToken();

    const body: Record<string, unknown> = {
      position: request.position,
      salary: request.salary,
      startDate: request.startDate,
      expiresAt: request.expiresAt,
      version: request.version
    };
    if (request.note) {
      body['note'] = request.note;
    }

    return this.http.put<ResponseBackend>(this.apiUrl, body, {headers: buildHeaders(this.idToken)});
  }

  /* ---------- Ghi chú nội bộ ---------- */

  /** Ghi chú của nhà tuyển dụng về một đơn. Ứng viên KHÔNG đọc được. */
  getNotes(applicationId: number): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/' + applicationId + '/notes';
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }

  /** Thêm ghi chú. Nội dung tối đa 2000 ký tự. */
  addNote(applicationId: number, content: string): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/' + applicationId + '/notes';
    this.idToken = this.tokenService.getToken();
    return this.http.post<ResponseBackend>(this.apiUrl, {content: content}, {headers: buildHeaders(this.idToken)});
  }

  updateNote(applicationId: number, noteId: number, content: string): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/' + applicationId + '/notes/' + noteId;
    this.idToken = this.tokenService.getToken();
    return this.http.put<ResponseBackend>(this.apiUrl, {content: content}, {headers: buildHeaders(this.idToken)});
  }

  /** Xoá hẳn một ghi chú, không có đường hoàn tác — màn hình phải hỏi lại. */
  deleteNote(applicationId: number, noteId: number): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/' + applicationId + '/notes/' + noteId;
    this.idToken = this.tokenService.getToken();
    return this.http.delete<ResponseBackend>(this.apiUrl, {headers: buildHeaders(this.idToken)});
  }
}
