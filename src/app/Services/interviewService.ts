// Lịch phỏng vấn, phía nhà tuyển dụng — employer/interviews/* và
// employer/applications/{id}/interviews.
//
// Vỏ phân trang là items/totalItems, GIỐNG hồ sơ ứng tuyển và KHÁC tin đăng.
// Dùng lại `PageEnvelope` trong Models/application.ts, đừng dùng `PageResult`.
//
// Lưu ý về đường dẫn: nhánh không có tiền tố `employer/` (ví dụ
// `interviews/{id}/confirm`, `interviews/{id}/reschedule-request`) là của ỨNG
// VIÊN. Nhà tuyển dụng không gọi mấy lệnh đó — bên mình trả lời yêu cầu đổi giờ
// bằng accept/reject, chứ không tự xin đổi.

import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.config';
import {FeedbackRequest, InterviewFilter, InterviewRequest, RescheduleAccept} from '../Models/interview';
import {ResponseBackend} from '../Models/response';
import {buildHeaders} from './apiHeader';
import {TokenService} from './tokenService';

export class InterviewService {
  constructor(private http: HttpClient) {
  }

  apiUrl: string | undefined;
  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  private base(id: number): string {
    return API_URL + 'employer/interviews/' + id;
  }

  private get token(): string {
    this.idToken = this.tokenService.getToken();
    return this.idToken;
  }

  /**
   * Danh sách buổi phỏng vấn. Trả về `PageEnvelope<Interview>` trong `data`.
   *
   * Trường nào không lọc thì LOẠI khỏi thân chứ không gửi null: `needsAction`
   * và `upcoming` là ba trạng thái chứ không phải hai — không gửi là "lấy hết",
   * gửi false là "chỉ lấy những buổi KHÔNG cần xử lý", hai thứ khác hẳn nhau.
   */
  searchInterviews(filter: InterviewFilter): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/interviews/search';

    const body: Record<string, unknown> = {page: filter.page, size: filter.size};
    if (filter.keyword) {
      body['keyword'] = filter.keyword;
    }
    if (filter.statuses?.length) {
      body['statuses'] = filter.statuses;
    }
    if (filter.needsAction === true || filter.needsAction === false) {
      body['needsAction'] = filter.needsAction;
    }
    if (filter.upcoming === true || filter.upcoming === false) {
      body['upcoming'] = filter.upcoming;
    }
    if (filter.postId) {
      body['postId'] = filter.postId;
      // "Đợt 2" của tin khác nhau không phải cùng một đợt: không có tin thì
      // không gửi đợt. Bỏ trường là mọi đợt.
      if (filter.recruitmentRound) {
        body['recruitmentRound'] = filter.recruitmentRound;
      }
    }
    if (filter.applicationId) {
      body['applicationId'] = filter.applicationId;
    }
    if (filter.from) {
      body['from'] = filter.from;
    }
    if (filter.to) {
      body['to'] = filter.to;
    }

    return this.http.post<ResponseBackend>(this.apiUrl, body, {headers: buildHeaders(this.token)});
  }

  getInterview(interviewId: number): Observable<ResponseBackend> {
    return this.http.get<ResponseBackend>(this.base(interviewId), {headers: buildHeaders(this.token)});
  }

  /**
   * Đặt lịch phỏng vấn cho một hồ sơ. Vòng thứ mấy do backend tự đánh số.
   *
   * Đường dẫn treo dưới HỒ SƠ chứ không dưới nhánh interviews — một buổi phỏng
   * vấn luôn thuộc về một đơn ứng tuyển cụ thể.
   */
  createInterview(applicationId: number, request: InterviewRequest): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'employer/applications/' + applicationId + '/interviews';
    return this.http.post<ResponseBackend>(this.apiUrl, this.cleanRequest(request),
      {headers: buildHeaders(this.token)});
  }

  /** Sửa hoặc dời lịch. Thân giống hệt lúc tạo. */
  updateInterview(interviewId: number, request: InterviewRequest): Observable<ResponseBackend> {
    return this.http.put<ResponseBackend>(this.base(interviewId), this.cleanRequest(request),
      {headers: buildHeaders(this.token)});
  }

  /**
   * Bỏ `address` khi buổi là trực tuyến.
   *
   * Gửi kèm một địa chỉ rỗng cho buổi ONLINE thì backend vẫn nhận nhưng hồ sơ
   * buổi phỏng vấn mang theo một địa chỉ vô nghĩa, và màn chi tiết sẽ bày ra
   * một dòng "Địa điểm: " trống trơn.
   */
  private cleanRequest(request: InterviewRequest): Record<string, unknown> {
    const body: Record<string, unknown> = {
      type: request.type,
      scheduledAt: request.scheduledAt,
      durationMinutes: request.durationMinutes
    };
    if (request.roundTitle) {
      body['roundTitle'] = request.roundTitle;
    }
    if (request.type === 'ONSITE' && request.address) {
      body['address'] = request.address;
    }
    if (request.contactInfo) {
      body['contactInfo'] = request.contactInfo;
    }
    if (request.noteForCandidate) {
      body['noteForCandidate'] = request.noteForCandidate;
    }
    if (request.confirmConflict) {
      body['confirmConflict'] = true;
    }
    return body;
  }

  /** Huỷ buổi. Lý do BẮT BUỘC — ứng viên đọc được nó. */
  cancelInterview(interviewId: number, reason: string): Observable<ResponseBackend> {
    return this.http.post<ResponseBackend>(this.base(interviewId) + '/cancel', {reason: reason},
      {headers: buildHeaders(this.token)});
  }

  /**
   * Đồng ý một mốc giờ ứng viên đề xuất.
   *
   * `selectedTime` phải là một mốc CÓ TRONG `proposedTimes`, không phải giờ tự
   * nghĩ ra — muốn đặt giờ khác thì dùng updateInterview().
   */
  acceptReschedule(interviewId: number, request: RescheduleAccept): Observable<ResponseBackend> {
    const body: Record<string, unknown> = {selectedTime: request.selectedTime};
    if (request.confirmConflict) {
      body['confirmConflict'] = true;
    }
    return this.http.post<ResponseBackend>(this.base(interviewId) + '/reschedule-request/accept', body,
      {headers: buildHeaders(this.token)});
  }

  /** Từ chối đổi giờ, giữ nguyên giờ cũ. Ghi chú không bắt buộc. */
  rejectReschedule(interviewId: number, note: string): Observable<ResponseBackend> {
    return this.http.post<ResponseBackend>(this.base(interviewId) + '/reschedule-request/reject',
      note ? {note: note} : {}, {headers: buildHeaders(this.token)});
  }

  /** Đánh dấu buổi đã diễn ra xong. */
  completeInterview(interviewId: number): Observable<ResponseBackend> {
    return this.http.post<ResponseBackend>(this.base(interviewId) + '/complete', {},
      {headers: buildHeaders(this.token)});
  }

  /** Đánh dấu ứng viên không tới. */
  markNoShow(interviewId: number): Observable<ResponseBackend> {
    return this.http.post<ResponseBackend>(this.base(interviewId) + '/no-show', {},
      {headers: buildHeaders(this.token)});
  }

  /**
   * Ghi đánh giá sau phỏng vấn.
   *
   * CÓ TÁC DỤNG PHỤ: tuỳ `nextStep`, backend tự đẩy trạng thái đơn ứng tuyển.
   * Bản trả về mang `applicationUpdated` / `applicationStatus` / `nextRoundNo`
   * — màn hình phải nói lại cho người dùng biết.
   */
  saveFeedback(interviewId: number, request: FeedbackRequest): Observable<ResponseBackend> {
    const body: Record<string, unknown> = {
      technicalScore: request.technicalScore,
      communicationScore: request.communicationScore,
      result: request.result,
      nextStep: request.nextStep,
      shareResultWithCandidate: !!request.shareResultWithCandidate
    };
    // Điểm tiếng Anh không bắt buộc: vị trí không cần tiếng Anh thì bỏ trống,
    // đừng gửi 0 — thang điểm là 1..5 nên 0 là giá trị sai, không phải "bỏ qua".
    if (request.englishScore) {
      body['englishScore'] = request.englishScore;
    }
    if (request.comment) {
      body['comment'] = request.comment;
    }
    return this.http.put<ResponseBackend>(this.base(interviewId) + '/feedback', body,
      {headers: buildHeaders(this.token)});
  }

  /**
   * Xin giấy vào phòng họp trực tuyến. Trả về `JoinRoom`.
   *
   * Giấy này có hạn và gắn với một người cụ thể (`participantId`), nên xin ngay
   * lúc bấm chứ không xin sẵn từ lúc mở trang.
   */
  joinInterview(interviewId: number): Observable<ResponseBackend> {
    return this.http.post<ResponseBackend>(this.base(interviewId) + '/join', {},
      {headers: buildHeaders(this.token)});
  }
}
