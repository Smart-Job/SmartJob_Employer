// Bài đăng tuyển dụng của doanh nghiệp.

import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';

import {API_URL} from '../app.constants';
import {createdRange} from '../Components/Share/date-range-filter/date-range';
import {CreatePostRequest, UpdatePostRequest} from '../DTO/Request/createPostRequest';
import {SearchPostRequest} from '../DTO/Request/searchPostRequest';
import {PostStatus} from '../Models/post';
import {ResponseBackend} from '../Models/response';
import {authHeaders} from './apiHeader';

export class PostService {
  constructor(private http: HttpClient) {
  }

  createPost(request: CreatePostRequest): Observable<ResponseBackend> {
    return this.http.post<ResponseBackend>(API_URL + 'employer/posts', request, {headers: authHeaders()});
  }

  /**
   * Danh sách bài đăng của chính tài khoản đang đăng nhập.
   *
   * Trạng thái rỗng bị LOẠI khỏi body chứ không gửi đi: backend đọc nó thành
   * enum nên chuỗi rỗng sẽ trả 'Invalid request body' thay vì hiểu là lấy hết.
   */
  searchPosts(request: SearchPostRequest): Observable<ResponseBackend> {
    // companyId/employerId trong Swagger KHÔNG gửi: backend ghi đè companyId
    // bằng công ty của người đang đăng nhập, và mỗi công ty chỉ có một tài
    // khoản nhà tuyển dụng (owner) nên lọc theo employerId không thu hẹp gì.
    const body: Record<string, unknown> = {
      page: request.page,
      size: request.size
    };
    // Từ khoá rỗng cũng bỏ đi như các màn khác, cho thân yêu cầu chỉ nói đúng
    // những gì đang lọc.
    if (request.keyword?.trim()) {
      body['keyword'] = request.keyword.trim();
    }
    if (request.status) {
      body['status'] = request.status;
    }
    // Khoảng ngày tạo là khoảng MỚI của BaseFilter: Đến loại trừ, nên phải đổi
    // bằng createdRange chứ không phải endOfDay như appliedTo. Đầu trống thì bỏ.
    Object.assign(body, createdRange({from: request.createdFrom ?? '', to: request.createdTo ?? ''}));

    return this.http.post<ResponseBackend>(API_URL + 'employer/posts/search', body, {headers: authHeaders()});
  }

  /** Một bài đăng kèm đầy đủ chi tiết — dùng cho màn xem/sửa. */
  getPost(postId: number): Observable<ResponseBackend> {
    return this.http.get<ResponseBackend>(API_URL + 'employer/posts/' + postId, {headers: authHeaders()});
  }

  /**
   * Cập nhật bài đăng. Là PUT nên body phải ĐẦY ĐỦ như lúc tạo — gửi thiếu
   * trường nào thì backend hiểu là xoá giá trị cũ của trường đó, không phải giữ
   * nguyên. Vì vậy màn sửa luôn phải tải bài về trước rồi mới cho sửa.
   */
  updatePost(postId: number, request: UpdatePostRequest): Observable<ResponseBackend> {
    return this.http.put<ResponseBackend>(API_URL + 'employer/posts/' + postId, request, {headers: authHeaders()});
  }

  /**
   * Chuyển trạng thái bài đăng (PATCH .../status).
   *
   * Đây là cách "hạ" một bài mà vẫn giữ nguyên dữ liệu: đặt CLOSED thì bài
   * không còn hiển thị với người tìm việc nhưng vẫn nằm trong danh sách và
   * bật lại ACTIVE được. Khác hẳn deletePost() — cái đó xoá hẳn.
   *
   * CÓ THỂ TỐN MỘT LƯỢT ĐĂNG TIN khi bật sang ACTIVE: tốn nếu `paidUntil` của
   * tin đã qua (hoặc tin chưa từng đăng), miễn phí nếu còn ở tương lai (đóng
   * rồi mở lại trong thời hạn hiển thị). Hết lượt thì trả 400
   * SUBSCRIPTION_QUOTA_EXCEEDED và tin KHÔNG đổi trạng thái.
   */
  updateStatus(postId: number, status: PostStatus): Observable<ResponseBackend> {
    return this.http.patch<ResponseBackend>(API_URL + 'employer/posts/' + postId + '/status', {status: status}, {headers: authHeaders()});
  }

  /**
   * Xoá hẳn một bài đăng.
   *
   * Backend KHÔNG xoá mềm: enum trạng thái không có giá trị 'DELETED' nào và
   * không có API nào liệt kê bài đã xoá, nên bản ghi mất là mất, không lấy lại
   * được. Vì vậy màn hình buộc phải hỏi lại trước khi gọi, và nếu người dùng
   * chỉ muốn ngừng tuyển thì nên dùng updateStatus(id, 'CLOSED').
   */
  deletePost(postId: number): Observable<ResponseBackend> {
    return this.http.delete<ResponseBackend>(API_URL + 'employer/posts/' + postId, {headers: authHeaders()});
  }

  /**
   * Đẩy tin lên nổi bật. Không có thân. Trả về `PostFeatureResult`.
   *
   * Tốn một lượt nổi bật của chu kỳ. Tin được nổi bật `featuredDays` ngày
   * (mặc định 7), NỐI TIẾP nếu đang nổi bật, và không bao giờ vượt quá
   * `paidUntil` — nên tin còn ít ngày hiển thị hơn số ngày nổi bật sẽ bị từ
   * chối (FEATURED_EXCEEDS_PUBLICATION), không phải cắt ngắn.
   */
  featurePost(postId: number): Observable<ResponseBackend> {
    return this.http.post<ResponseBackend>(API_URL + 'employer/posts/' + postId + '/feature', {}, {headers: authHeaders()});
  }

  /**
   * Hiệu quả tin theo ngày. Trả về `PostStats`.
   *
   * Tách sẵn trung bình ngày nổi bật và ngày thường để so được hai bên; nhóm
   * nào chưa có ngày nào thì trung bình của nhóm đó là null, KHÔNG phải 0.
   */
  /**
   * Các đợt tuyển của một tin, đợt mới nhất trước. Trả `RecruitmentRound[]`;
   * tin chưa từng đăng trả mảng rỗng.
   */
  getRecruitmentRounds(postId: number): Observable<ResponseBackend> {
    return this.http.get<ResponseBackend>(API_URL + 'employer/posts/' + postId + '/recruitment-rounds', {headers: authHeaders()});
  }

  getStats(postId: number): Observable<ResponseBackend> {
    return this.http.get<ResponseBackend>(API_URL + 'employer/posts/' + postId + '/stats', {headers: authHeaders()});
  }
}
