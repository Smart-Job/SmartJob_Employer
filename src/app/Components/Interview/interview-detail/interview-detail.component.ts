// Chi tiết một buổi phỏng vấn — ghép chín lệnh:
//   GET  employer/interviews/{id}                            đọc buổi
//   PUT  employer/interviews/{id}                            sửa / dời giờ
//   POST employer/interviews/{id}/cancel                     huỷ
//   POST employer/interviews/{id}/reschedule-request/accept  nhận giờ ứng viên đề xuất
//   POST employer/interviews/{id}/reschedule-request/reject   giữ giờ cũ
//   POST employer/interviews/{id}/complete                   đã diễn ra
//   POST employer/interviews/{id}/no-show                    ứng viên không tới
//   PUT  employer/interviews/{id}/feedback                   đánh giá
//   POST employer/interviews/{id}/join                       vào phòng trực tuyến
//
// BA chỗ dễ sai, đã xử lý riêng:
//
//   1. Cửa vào phòng mở theo GIỜ MÁY CHỦ, không theo đồng hồ máy người dùng.
//      Xem ServerClock. `canJoin` trong bản trả về chỉ đúng tại giây nó được
//      sinh ra, nên không dùng làm nguồn sống — dùng cặp joinOpensAt/ClosesAt.
//
//   2. Đổi giờ là thương lượng hai chiều. Ứng viên đề xuất mấy mốc, mình chọn
//      ĐÚNG MỘT mốc trong đó. Muốn giờ khác hẳn thì phải dùng đường sửa lịch,
//      không phải đường đồng ý.
//
//   3. Lưu đánh giá CÓ THỂ tự đẩy trạng thái đơn ứng tuyển. Bản trả về nói rõ
//      bằng `applicationUpdated`; phải báo lại cho người dùng, không thì họ
//      thấy đơn nhảy trạng thái mà không hiểu vì sao.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, HostListener, OnDestroy, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {
  CLOSED_STATUSES,
  FeedbackNextStep,
  FeedbackResult,
  Interview,
  InterviewRequest,
  JoinRoom,
  NEXT_STEPS,
  RescheduleRequest
} from '../../../Models/interview';
import {ResponseBackend} from '../../../Models/response';
import {InterviewService} from '../../../Services/interviewService';
import {ServerClock} from '../../../Services/serverClock';
import {ToastService} from '../../../Services/toastService';
import {TokenService} from '../../../Services/tokenService';
import {roomUrl} from '../../../Services/videoRoom';
import {QuotaExceeded} from '../../../Models/payment';
import {quotaFrom} from '../../../Services/apiError';
import {QuotaDialogComponent} from '../../Share/quota-dialog/quota-dialog.component';
import {MenuComponent} from '../../Share/menu/menu.component';
import {InterviewFormComponent} from '../interview-form/interview-form.component';
import {ComboboxComponent, ComboOption} from '../../Share/combobox/combobox.component';
import {ComboOptionsCache, lookupOptions} from '../../Share/combobox/combo-options';
import {clockText, dateTimeText, weekdayText} from '../../../Services/dateText';

/** Thang điểm đánh giá, theo range 1..5 của backend. */
const SCORES = [1, 2, 3, 4, 5];

/** Việc đang chờ một hộp xác nhận. */
type Pending = 'cancel' | 'complete' | 'noShow' | 'rejectReschedule' | null;

/** Cửa vào phòng trực tuyến. */
type JoinState = 'none' | 'early' | 'open' | 'closed';

@Component({
  selector: 'app-interview-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, ComboboxComponent,
    MenuComponent, InterviewFormComponent, QuotaDialogComponent],
  templateUrl: './interview-detail.component.html',
  styleUrl: './interview-detail.component.scss'
})
export class InterviewDetailComponent implements OnInit, OnDestroy {

  readonly scores: readonly number[] = SCORES;
  readonly nextSteps: readonly FeedbackNextStep[] = NEXT_STEPS;

  interviewId: number | null = null;
  interview: Interview | null = null;

  loading: boolean = true;
  failed: boolean = false;
  /** Lệnh ghi đang chạy; khoá mọi nút để không bấm chồng. */
  busy: boolean = false;

  clock: ServerClock = new ServerClock();
  /** Nhịp đập mỗi giây, chỉ để template tính lại đồng hồ đếm ngược. */
  tick: number = 0;
  private ticker: ReturnType<typeof setInterval> | null = null;

  /* ---------- Hộp xác nhận ---------- */

  pending: Pending = null;
  cancelReason: string = '';
  rejectNote: string = '';

  /* ---------- Sửa / dời lịch ---------- */

  formOpen: boolean = false;
  formConflict: boolean = false;

  /* ---------- Đổi giờ ---------- */

  /** Mốc giờ đang chọn trong số ứng viên đề xuất. */
  selectedTime: string = '';
  /** Giờ ứng viên đề xuất cũng trùng buổi khác. */
  acceptConflict: boolean = false;

  /** Khác null là hộp "hết phút phỏng vấn" đang mở. */
  quota: QuotaExceeded | null = null;

  /* ---------- Đánh giá ---------- */

  feedbackOpen: boolean = false;
  technicalScore: number = 0;
  communicationScore: number = 0;
  englishScore: number = 0;
  comment: string = '';
  result: FeedbackResult | '' = '';
  nextStep: FeedbackNextStep | '' = '';

  /** Giữ nguyên mảng mục chọn của các combobox giữa các lượt kiểm tra thay đổi. */
  private combos = new ComboOptionsCache();

  get nextStepOptions(): ComboOption[] {
    const choose = this.translate.instant('ivDetail.chooseNextStep');
    const labels = this.nextSteps.map(step => this.translate.instant('ivDetail.nextStep.' + step) as string);
    return this.combos.get('nextStep', [choose, labels.join('\u0001')], () => [
      {value: '', label: choose},
      ...this.nextSteps.map((step, i) => ({value: step, label: labels[i]}))
    ]);
  }
  shareResult: boolean = false;

  constructor(private http: HttpClient,
              private route: ActivatedRoute,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  interviewService: InterviewService = new InterviewService(this.http);
  tokenService: TokenService = new TokenService();

  ngOnInit(): void {
    // Một route, nhiều bản ghi: /interviews/1 sang /interviews/2 dùng LẠI đúng
    // thành phần này, ngOnInit không chạy lần nữa. Đọc ảnh chụp một lần thì
    // bấm cái thứ hai là đường dẫn đổi mà màn hình đứng yên — bảng thông báo
    // bày nhiều mục cùng loại nên bấm liên tiếp là chuyện thường.
    // Dòng tham số phát ngay giá trị hiện tại nên kiêm luôn lần nạp đầu.
    this.route.paramMap.subscribe(params => {
      const raw = params.get('id');
      const id = Number(raw);
      if (!raw || !Number.isInteger(id) || id <= 0) {
        // Đường dẫn bịa tay. Không gọi API với mã rác, về danh sách luôn.
        this.router.navigate(['/interviews']);
        return;
      }
      if (id === this.interviewId) {
        return;
      }
      const first = !this.interviewId;
      this.interviewId = id;
      this.load();
      if (!first) {
        window.scrollTo({top: 0, behavior: 'smooth'});
      }
    });
  }

  ngOnDestroy(): void {
    this.stopTicker();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeConfirm();
  }

  /* ---------- Đọc ---------- */

  load(): void {
    if (this.interviewId === null) {
      return;
    }
    this.loading = true;
    this.failed = false;

    this.interviewService.getInterview(this.interviewId).subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (!response.success || !response.data) {
          this.failed = true;
          this.toast.error(response.message);
          return;
        }
        this.apply(response.data as Interview);
      },
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.failed = true;
        this.toast.error(error.error?.message ?? this.translate.instant('ivDetail.loadFailed'));
      }
    });
  }

  /** Nhận một bản buổi phỏng vấn mới: chỉnh đồng hồ, đổ lại biểu mẫu đánh giá. */
  private apply(interview: Interview): void {
    this.interview = interview;
    // Chỉnh đồng hồ NGAY khi bản trả về tới, trước mọi tính toán thời gian.
    this.clock.sync(interview.serverTime);
    this.fillFeedback(interview);
    this.syncTicker();
  }

  /**
   * Nhịp đập chỉ chạy khi có cái để đếm: buổi trực tuyến còn chưa khép lại.
   * Buổi tại chỗ hay buổi đã xong thì không có đồng hồ nào trên màn hình, chạy
   * nhịp mỗi giây chỉ tốn công dựng lại giao diện.
   */
  private syncTicker(): void {
    const live = this.interview?.type === 'ONLINE' && !this.isClosed;
    if (live && !this.ticker) {
      this.ticker = setInterval(() => (this.tick = Date.now()), 1000);
    } else if (!live) {
      this.stopTicker();
    }
  }

  private stopTicker(): void {
    if (this.ticker) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
  }

  /* ---------- Trạng thái ---------- */

  get isClosed(): boolean {
    const status = this.interview?.status;
    return !!status && CLOSED_STATUSES.includes(status);
  }

  /** Buổi đã tới giờ bắt đầu. Dùng giờ máy chủ, không dùng đồng hồ máy. */
  get hasStarted(): boolean {
    return this.clock.isPast(this.interview?.scheduledAt);
  }

  /** Còn sửa được lịch: chưa khép lại. */
  get canEdit(): boolean {
    return !!this.interview && !this.isClosed;
  }

  /**
   * Chốt kết quả buổi (đã diễn ra / vắng mặt) chỉ hiện SAU giờ hẹn. Trước giờ
   * thì chưa có gì để chốt, mà hai nút đó lại không hoàn tác được.
   */
  get canCloseOut(): boolean {
    return this.canEdit && this.hasStarted;
  }

  get pendingReschedule(): RescheduleRequest | null {
    const request = this.interview?.pendingRescheduleRequest;
    return request && request.status === 'PENDING' ? request : null;
  }

  /* ---------- Cửa vào phòng ---------- */

  /**
   * Cửa vào phòng, tính lại mỗi giây theo giờ máy chủ.
   *
   * KHÔNG đọc `canJoin` làm nguồn chính: nó là phán quyết tại giây bản trả về
   * được sinh ra, mà trang này mở hàng chục phút trước buổi phỏng vấn — lúc đó
   * nó luôn là false. Chỉ mượn nó khi backend không gửi mốc giờ nào.
   */
  get joinState(): JoinState {
    const interview = this.interview;
    if (!interview || interview.type !== 'ONLINE' || this.isClosed) {
      return 'none';
    }
    if (!interview.joinOpensAt || !interview.joinClosesAt) {
      return interview.canJoin ? 'open' : 'none';
    }
    if (!this.clock.isPast(interview.joinOpensAt)) {
      return 'early';
    }
    return this.clock.isPast(interview.joinClosesAt) ? 'closed' : 'open';
  }

  /** Còn bao lâu nữa cửa mở, dạng chữ. Rỗng khi không còn đếm gì. */
  get joinCountdown(): string {
    const left = this.clock.until(this.interview?.joinOpensAt);
    if (left === null || left <= 0) {
      return '';
    }
    return this.spanText(left);
  }

  /** Cửa còn mở bao lâu nữa. */
  get joinClosesIn(): string {
    const left = this.clock.until(this.interview?.joinClosesAt);
    if (left === null || left <= 0) {
      return '';
    }
    return this.spanText(left);
  }

  private spanText(ms: number): string {
    const totalMinutes = Math.floor(ms / 60000);
    const days = Math.floor(totalMinutes / 1440);
    if (days >= 1) {
      return this.translate.instant('ivDetail.inDays', {n: days});
    }
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours >= 1) {
      return this.translate.instant('ivDetail.inHours', {h: hours, m: minutes});
    }
    if (totalMinutes >= 1) {
      return this.translate.instant('ivDetail.inMinutes', {m: totalMinutes});
    }
    return this.translate.instant('ivDetail.inSeconds', {s: Math.max(1, Math.floor(ms / 1000))});
  }

  /**
   * Xin giấy vào phòng rồi mở phòng họp ở TAB MỚI.
   *
   * Xin ngay lúc bấm chứ không xin sẵn từ lúc mở trang: giấy có hạn và gắn với
   * một người cụ thể, xin sớm thì tới lúc bấm đã hết hạn.
   *
   * Tab mới chứ không chuyển tab hiện tại: trang này là chỗ người phỏng vấn tra
   * lịch, xem hồ sơ và chấm điểm ngay sau buổi — kéo nó đi theo phòng họp thì
   * mất hết, mà quay về bằng nút "Lùi" của trình duyệt thì phải tải lại.
   *
   * Mở tab TRƯỚC khi gọi API, lúc còn đang trong cú bấm chuột. Gọi window.open
   * trong hàm trả về của lệnh mạng thì nhiều trình duyệt coi là cửa sổ tự bật
   * và chặn. Có tab rồi mới trỏ nó sang phòng họp lúc giấy về.
   */
  join(): void {
    if (this.interviewId === null || this.busy || this.joinState !== 'open') {
      return;
    }

    const tab = window.open('', '_blank');
    if (tab) {
      // Cắt window.opener NGAY, lúc tab còn là about:blank nên còn cùng nguồn
      // gốc và còn sửa được. Để nguyên thì trang phòng họp — của VideoSDK, không
      // phải của mình — nắm được tab này và điều hướng nó đi đâu cũng được, mà
      // người dùng đang họp thì không nhìn sang để thấy.
      try {
        tab.opener = null;
      } catch {
        // Trình duyệt không cho gán thì bỏ qua: mất một lớp chắn, không mất phòng.
      }
      // Tab trống trắng trơn trong lúc chờ giấy nhìn như lỗi. textContent chứ
      // không phải innerHTML — chuỗi dịch không bao giờ thành thẻ.
      try {
        tab.document.body.textContent = this.translate.instant('ivDetail.joining');
      } catch {
        // Như trên: chỉ là chữ chờ.
      }
    }

    this.busy = true;

    this.interviewService.joinInterview(this.interviewId).subscribe({
      next: (response: ResponseBackend) => {
        this.busy = false;
        if (!response.success || !response.data) {
          tab?.close();
          this.toast.error(response.message);
          return;
        }
        // MỘT tầng data, không phải hai: HttpClient trả về thẳng thân phản hồi,
        // mà thân phản hồi là bao thư {data, message, statusCode, success} của
        // backend. Nên giấy vào phòng nằm ở response.data. Đào tiếp xuống
        // response.data.data là chạm đáy: displayName hoá undefined, URL thiếu
        // tham số name, và VideoSDK gãy ngay bước bắt tay với mã 4001.
        const room = response.data as JoinRoom;
        if (!room.roomId || !room.token) {
          tab?.close();
          this.toast.error(this.translate.instant('ivDetail.joinFailed'));
          return;
        }
        // Rời phòng thì VideoSDK đưa về đúng trang này, không phải về trang chủ.
        const back = window.location.href;
        const language = (this.translate.currentLang ?? 'vi').startsWith('en') ? 'en' : 'vi';
        const url = roomUrl(room, back, language, this.myName());

        if (tab) {
          // replace chứ không gán: tab mới không nên có about:blank trong lịch
          // sử, bấm "Lùi" trong phòng họp phải là không đi đâu cả.
          tab.location.replace(url);
          return;
        }

        // Không mở được tab (bị chặn, hoặc hết bộ nhớ tab). Giấy vào phòng chỉ
        // sống được vài phút nên không thể dừng lại chờ người dùng bỏ chặn rồi
        // bấm lại: mở ngay tại tab này và nói rõ vì sao.
        this.toast.info(this.translate.instant('ivDetail.popupBlocked'));
        window.location.href = url;
      },
      error: (error: HttpErrorResponse) => {
        this.busy = false;
        tab?.close();
        this.toast.error(error.error?.message ?? this.translate.instant('ivDetail.joinFailed'));
      }
    });
  }

  /**
   * Tên hiện trong phòng họp khi giấy vào phòng không kèm tên.
   *
   * Lấy tên người đang đăng nhập — ứng viên nhìn vào khung hình phải biết mình
   * đang nói với ai. Chưa đọc được thì lấy nhãn chung "Nhà tuyển dụng": không
   * chính xác nhưng vẫn vào họp được, mà tên rỗng thì không.
   */
  private myName(): string {
    const stored = (this.tokenService.getUser()?.fullName ?? '').trim();
    return stored || this.translate.instant('ivDetail.roomGuestName');
  }

  /* ---------- Sửa / dời lịch ---------- */

  openForm(): void {
    if (!this.canEdit || this.busy) {
      return;
    }
    this.formConflict = false;
    this.formOpen = true;
  }

  closeForm(): void {
    if (!this.busy) {
      this.formOpen = false;
      this.formConflict = false;
    }
  }

  onFormSave(request: InterviewRequest): void {
    if (this.interviewId === null || this.busy) {
      return;
    }
    this.busy = true;

    this.interviewService.updateInterview(this.interviewId, request).subscribe({
      next: (response: ResponseBackend) => {
        this.busy = false;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.formOpen = false;
        this.formConflict = false;
        this.toast.success(response.message);
        this.afterWrite(response.data);
      },
      error: (error: HttpErrorResponse) => {
        this.busy = false;
        if (this.isConflict(error)) {
          // Giữ hộp thoại mở và bật lời hỏi lại — người đặt lịch quyết định có
          // chồng lịch hay không, màn hình không tự gửi đè.
          this.formConflict = true;
          return;
        }
        // Dời buổi trực tuyến sang giờ khác hoặc kéo dài thêm cũng tiêu phút
        // của gói. Đóng hộp sửa lịch trước rồi mới mở hộp hết hạn mức.
        const quota = quotaFrom(error);
        if (quota) {
          this.formOpen = false;
          this.quota = quota;
          return;
        }
        this.toast.error(error.error?.message ?? this.translate.instant('ivDetail.saveFailed'));
      }
    });
  }

  /**
   * Lỗi này có phải "giờ đó trùng buổi khác" không.
   *
   * Nhận biết bằng mã 409 — mã chuẩn cho xung đột, và nhánh hồ sơ ứng tuyển đã
   * dùng 400 cho lỗi trạng thái nên 409 không lẫn với thứ khác. GIẢ THIẾT này
   * chưa thử được với backend thật; nếu hoá ra backend trả mã khác thì nút
   * "vẫn đặt giờ này" không hiện ra, người dùng chỉ thấy lời báo lỗi thường —
   * hỏng theo chiều thiếu một lối tắt, không phải chiều mời bấm nhầm.
   */
  private isConflict(error: HttpErrorResponse): boolean {
    return error.status === 409;
  }

  /* ---------- Đổi giờ: đồng ý hoặc giữ giờ cũ ---------- */

  pickTime(time: string): void {
    this.selectedTime = time;
    this.acceptConflict = false;
  }

  acceptReschedule(force: boolean = false): void {
    if (this.interviewId === null || this.busy || !this.selectedTime) {
      return;
    }
    this.busy = true;

    this.interviewService.acceptReschedule(this.interviewId, {
      selectedTime: this.selectedTime,
      confirmConflict: force
    }).subscribe({
      next: (response: ResponseBackend) => {
        this.busy = false;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.selectedTime = '';
        this.acceptConflict = false;
        this.toast.success(response.message);
        this.afterWrite(response.data);
      },
      error: (error: HttpErrorResponse) => {
        this.busy = false;
        if (this.isConflict(error)) {
          this.acceptConflict = true;
          return;
        }
        const quota = quotaFrom(error);
        if (quota) {
          this.quota = quota;
          return;
        }
        this.toast.error(error.error?.message ?? this.translate.instant('ivDetail.saveFailed'));
      }
    });
  }

  // Giữ giờ cũ KHÔNG có hàm riêng ở đây: nó đi qua hộp xác nhận như huỷ buổi và
  // chốt kết quả, nên nằm chung trong confirmPending() bên dưới. Viết thêm một
  // hàm nữa thì có hai đường cùng gọi một lệnh, rồi lệch nhau lúc sửa.

  /* ---------- Huỷ / chốt kết quả ---------- */

  ask(what: Pending): void {
    if (this.busy) {
      return;
    }
    if (what === 'cancel') {
      this.cancelReason = '';
    }
    if (what === 'rejectReschedule') {
      this.rejectNote = '';
    }
    this.pending = what;
  }

  closeConfirm(): void {
    if (!this.busy) {
      this.pending = null;
    }
  }

  /** Huỷ buổi phải có lý do — ứng viên đọc được nó. */
  get canConfirm(): boolean {
    if (this.pending === 'cancel') {
      return !!this.cancelReason.trim();
    }
    return true;
  }

  confirmPending(): void {
    if (this.interviewId === null || this.busy || !this.canConfirm) {
      return;
    }
    const what = this.pending;
    if (!what) {
      return;
    }
    this.busy = true;

    const call = what === 'cancel'
      ? this.interviewService.cancelInterview(this.interviewId, this.cancelReason.trim())
      : what === 'complete'
        ? this.interviewService.completeInterview(this.interviewId)
        : what === 'noShow'
          ? this.interviewService.markNoShow(this.interviewId)
          : this.interviewService.rejectReschedule(this.interviewId, this.rejectNote.trim());

    call.subscribe({
      next: (response: ResponseBackend) => this.afterSimpleWrite(response),
      error: (error: HttpErrorResponse) => this.onWriteError(error)
    });
  }

  private afterSimpleWrite(response: ResponseBackend): void {
    this.busy = false;
    if (!response.success) {
      this.toast.error(response.message);
      return;
    }
    this.pending = null;
    this.toast.success(response.message);
    this.afterWrite(response.data);
  }

  /**
   * Mọi lệnh ghi đều trả về buổi đã cập nhật — dùng luôn, khỏi gọi lại GET.
   * Không có thì mới đọc lại, đừng đoán trạng thái mới.
   */
  private afterWrite(data: unknown): void {
    if (data) {
      this.apply(data as Interview);
    } else {
      this.load();
    }
  }

  /**
   * Lệnh ghi hỏng. Hay gặp nhất là buổi đã đổi ở nơi khác kể từ lần đọc này —
   * ứng viên vừa từ chối, hoặc đồng nghiệp vừa huỷ — nên đọc lại cho chắc.
   */
  private onWriteError(error: HttpErrorResponse): void {
    this.busy = false;
    this.toast.error(error.error?.message ?? this.translate.instant('ivDetail.saveFailed'));
    this.pending = null;
    this.load();
  }

  /* ---------- Đánh giá sau phỏng vấn ---------- */

  private fillFeedback(interview: Interview): void {
    const feedback = interview.feedback;
    if (!feedback) {
      return;
    }
    this.technicalScore = feedback.technicalScore ?? 0;
    this.communicationScore = feedback.communicationScore ?? 0;
    this.englishScore = feedback.englishScore ?? 0;
    this.comment = feedback.comment ?? '';
    this.result = feedback.result ?? '';
    this.nextStep = feedback.nextStep ?? '';
    this.shareResult = feedback.shareResultWithCandidate ?? false;
  }

  /** Chỉ chốt được kết quả khi buổi đã xong. */
  get canGiveFeedback(): boolean {
    return this.interview?.status === 'COMPLETED';
  }

  openFeedback(): void {
    this.feedbackOpen = true;
  }

  closeFeedback(): void {
    if (this.busy) {
      return;
    }
    this.feedbackOpen = false;
    // Bỏ dở thì trả biểu mẫu về đúng bản đã lưu, đừng giữ chữ nửa vời.
    if (this.interview) {
      this.fillFeedback(this.interview);
    }
  }

  setScore(which: 'technical' | 'communication' | 'english', value: number): void {
    if (which === 'technical') {
      // Bấm lại đúng điểm đang chọn thì bỏ chọn — chỉ có nghĩa với điểm tiếng
      // Anh (không bắt buộc), nhưng để đồng nhất thì cả ba cùng hành xử vậy.
      this.technicalScore = this.technicalScore === value ? 0 : value;
      return;
    }
    if (which === 'communication') {
      this.communicationScore = this.communicationScore === value ? 0 : value;
      return;
    }
    this.englishScore = this.englishScore === value ? 0 : value;
  }

  get canSaveFeedback(): boolean {
    return !!this.technicalScore && !!this.communicationScore && !!this.result && !!this.nextStep;
  }

  saveFeedback(): void {
    if (this.interviewId === null || this.busy || !this.canSaveFeedback) {
      return;
    }
    this.busy = true;

    this.interviewService.saveFeedback(this.interviewId, {
      technicalScore: this.technicalScore,
      communicationScore: this.communicationScore,
      englishScore: this.englishScore || null,
      comment: this.comment.trim(),
      result: this.result as FeedbackResult,
      nextStep: this.nextStep as FeedbackNextStep,
      shareResultWithCandidate: this.shareResult
    }).subscribe({
      next: (response: ResponseBackend) => {
        this.busy = false;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.feedbackOpen = false;
        this.toast.success(response.message);

        // Đánh giá có thể tự đẩy trạng thái đơn ứng tuyển. Nói ra bằng một lời
        // báo riêng: người dùng vừa chấm điểm một buổi phỏng vấn, họ không chờ
        // đợi một cái đơn ở màn khác cũng đổi theo.
        const saved = response.data as {applicationUpdated?: boolean; applicationStatus?: string} | undefined;
        if (saved?.applicationUpdated && saved.applicationStatus) {
          this.toast.success(this.translate.instant('ivDetail.applicationMoved', {
            status: this.translate.instant('appList.status.' + saved.applicationStatus)
          }));
        }

        // Đánh giá Đạt với bước sau là OFFER chỉ ĐẨY ĐƠN sang bước đề nghị, nó
        // KHÔNG tạo nội dung đề nghị nào. Dừng ở đây thì ứng viên nhận một thông báo
        // rỗng: trạng thái đổi mà không có lương, ngày bắt đầu hay hạn trả lời. Đưa
        // người dùng sang đúng biểu mẫu gửi đề nghị, mở sẵn bằng ?offer=1.
        if (saved?.applicationUpdated && saved.applicationStatus === 'OFFER'
          && this.interview?.applicationId) {
          this.router.navigate(['/applications', this.interview.applicationId],
            {queryParams: {offer: 1}});
          return;
        }

        // Đọc lại cả buổi: bản trả về chỉ là phần đánh giá, không phải cả buổi.
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        this.busy = false;
        this.toast.error(error.error?.message ?? this.translate.instant('ivDetail.saveFailed'));
      }
    });
  }

  /* ---------- Điều hướng ---------- */

  goToList(): void {
    this.router.navigate(['/interviews']);
  }

  goToApplication(): void {
    if (this.interview?.applicationId) {
      this.router.navigate(['/applications', this.interview.applicationId]);
    }
  }

  goToPost(): void {
    if (this.interview?.post?.id) {
      this.router.navigate(['/posts', this.interview.post.id]);
    }
  }

  /* ---------- Đổi dữ liệu thành chữ đọc được ---------- */

  get initials(): string {
    const parts = (this.interview?.candidate?.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return '?';
    }
    const first = parts[0].charAt(0);
    const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }

  /** Địa chỉ gộp thành một dòng: số nhà, phường, tỉnh. */
  get addressText(): string {
    const address = this.interview?.address;
    if (!address) {
      return '';
    }
    return [address.detailAddress, address.ward?.name, address.province?.name]
      .filter(part => !!part).join(', ');
  }

  /** Ngày giờ đầy đủ kèm thứ. */
  whenText(value?: string): string {
    if (!value) {
      return '';
    }
    const date = dateTimeText(value);
    return date ? weekdayText(value, this.translate.currentLang) + ', ' + date : '';
  }

  /** Chỉ giờ phút, dùng cho mốc kết thúc đứng cạnh mốc bắt đầu. */
  timeOnly(value?: string): string {
    if (!value) {
      return '';
    }
    return clockText(value);
  }

  /** Ngày giờ ngắn, dùng trong nhật ký và lịch sử đổi giờ. */
  stampText(value?: string): string {
    if (!value) {
      return '';
    }
    return dateTimeText(value);
  }

  /** Số giây thành "12 phút 30 giây". */
  durationText(seconds?: number): string {
    if (!seconds || seconds < 0) {
      return '';
    }
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    if (!minutes) {
      return this.translate.instant('ivDetail.seconds', {s: rest});
    }
    return this.translate.instant('ivDetail.minutesSeconds', {m: minutes, s: rest});
  }

  private locale(): string {
    return (this.translate.currentLang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN';
  }
}
