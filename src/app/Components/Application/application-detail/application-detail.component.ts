// Chi tiết một hồ sơ ứng tuyển — ghép chín API:
//   GET    employer/applications/{id}                   đơn, kèm quyền và số bản
//   GET    employer/applications/{id}/resume            CV đúng như lúc nộp
//   GET    employer/applications/{id}/histories         dòng thời gian xử lý
//   PATCH  employer/applications/{id}/status            đổi trạng thái
//   PUT    employer/applications/{id}/offer             gửi / gửi lại đề nghị
//   GET    employer/applications/{id}/notes             ghi chú nội bộ
//   POST   employer/applications/{id}/notes             thêm ghi chú
//   PUT    employer/applications/{id}/notes/{noteId}    sửa ghi chú
//   DELETE employer/applications/{id}/notes/{noteId}    xoá ghi chú
//
// Vì sao gọi /histories riêng dù bản chi tiết đã kèm `histories`: sau khi đổi
// trạng thái BẮT BUỘC phải đọc lại đơn để lấy `version` và `allowedNextStatuses`
// mới, nhưng KHÔNG nên tải lại CV — tờ CV nặng và việc nó nháy trắng rồi vẽ lại
// giữa lúc đang đọc là vô cớ. Tách lịch sử ra một lệnh riêng thì làm mới được
// đúng hai thứ cần làm mới.
//
// Ghi chú KHÔNG có `version`: backend không khoá lạc quan trên chúng, nên hai
// người sửa cùng một ghi chú thì người sau ghi đè người trước mà không ai biết.
// Không bù được ở FE — bù lại mỗi ghi chú mang tên người viết và dấu "đã sửa",
// và mọi lệnh hỏng đều đọc lại cả danh sách.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, effect, ElementRef, HostListener, OnDestroy, OnInit, ViewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {DomSanitizer, SafeHtml} from '@angular/platform-browser';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {
  Application,
  ApplicationHistory,
  ApplicationNote,
  ApplicationOffer,
  ApplicationStatus,
  ResumeSourceFile,
  STATUS_TRACK
} from '../../../Models/application';
import {CvSourceFileComponent, isPdfFile} from '../cv-source-file/cv-source-file.component';
import {AiAssessmentComponent} from '../ai-assessment/ai-assessment.component';
import {InterviewRequest} from '../../../Models/interview';
import {Lookup} from '../../../Models/lookup';
import {QuotaExceeded} from '../../../Models/payment';
import {ResponseBackend} from '../../../Models/response';
import {quotaFrom} from '../../../Services/apiError';
import {ApplicationService} from '../../../Services/applicationService';
import {ChatService} from '../../../Services/chatService';
import {NotificationHub} from '../../../Services/notificationHub';
import {InterviewService} from '../../../Services/interviewService';
import {LookupService} from '../../../Services/lookupService';
import {renderResume, ResumeData} from '../../../Services/resumeRenderer';
import {ToastService} from '../../../Services/toastService';
import {InterviewFormComponent} from '../../Interview/interview-form/interview-form.component';
import {QuotaDialogComponent} from '../../Share/quota-dialog/quota-dialog.component';
import {MenuComponent} from '../../Share/menu/menu.component';
import {dateText, dateTimeText} from '../../../Services/dateText';
import {DatePickerComponent} from '../../Share/date-picker/date-picker.component';
import {ComboboxComponent, ComboOption} from '../../Share/combobox/combobox.component';
import {ComboOptionsCache, lookupOptions} from '../../Share/combobox/combo-options';

/** Khổ A4 ở 96dpi, đúng khổ mà mẫu CV của backend dựng theo. */
const PAGE_W = 794;
const PAGE_H = 1123;

/** Bản lưu đã là một trang hoàn chỉnh hay chỉ là mảnh HTML trần. */
const SHEET_DOC = /<html|<style/i;

type SheetState = 'loading' | 'ready' | 'none';

/** Độ dài tối đa của một ghi chú, theo schema ApplicationNoteRequest. */
const NOTE_MAX = 2000;

/**
 * Còn dưới mức này thì mới hiện số ký tự còn lại.
 *
 * maxlength chặn gõ thêm thì người gõ thấy ngay, nhưng DÁN một đoạn dài thì
 * trình duyệt lặng lẽ cắt cụt — nên phải báo trước khi tới gần vạch.
 */
const NOTE_WARN = 200;

/** Lệch dưới mức này coi như cùng một lúc, không phải một lần sửa. */
const SAME_MOMENT = 1000;

/** Độ dài tối đa của vị trí và ghi chú trong lời đề nghị, theo schema backend. */
const OFFER_POSITION_MAX = 200;
const OFFER_NOTE_MAX = 2000;

/** Ngày bắt đầu gợi ý: một tháng nữa. Hạn trả lời gợi ý: ba ngày nữa. */
const OFFER_START_DAYS = 30;
const OFFER_EXPIRES_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Hai chữ số, cho mấy ô ngày giờ của HTML. */
function pad(value: number): string {
  return value < 10 ? '0' + value : String(value);
}

/**
 * yyyy-MM-dd theo lịch tại MÁY người dùng, không phải theo UTC.
 *
 * toISOString() không dùng được ở đây: ở múi giờ Việt Nam (UTC+7) nó trả về
 * ngày hôm trước suốt bảy tiếng đầu mỗi ngày, nên "hôm nay" của ô chọn ngày sẽ
 * lệch một ngày và backend từ chối với lỗi ngày bắt đầu ở quá khứ.
 */
function dayValue(time: Date): string {
  return time.getFullYear() + '-' + pad(time.getMonth() + 1) + '-' + pad(time.getDate());
}

/** yyyy-MM-ddTHH:mm, đúng dạng mà <input type="datetime-local"> nhận. */
function momentValue(time: Date): string {
  return dayValue(time) + 'T' + pad(time.getHours()) + ':' + pad(time.getMinutes());
}

/** Đổi mốc thời gian sang số để so sánh; đọc không ra thì coi như xa xưa nhất. */
function stamp(value?: string): number {
  const time = value ? Date.parse(value) : NaN;
  return isNaN(time) ? 0 : time;
}

/**
 * Bọc mảnh HTML trần thành một tờ giấy đọc được.
 *
 * CV nộp từ màn soạn mang theo cả khung mẫu lẫn thẻ style của nó; nhưng CV nào
 * được đổ thẳng vào cơ sở dữ liệu thì phần html chỉ là mấy thẻ section không có
 * lấy một dòng style — để nguyên thì nhà tuyển dụng nhìn thấy một mớ chữ Times
 * dính sát mép giấy. Lớp bọc này không đụng tới CV đã đủ khung.
 */
function wrapSheet(fragment: string): string {
  return '<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>'
    + 'body{margin:0;padding:48px 56px;font:14px/1.6 "Segoe UI",Arial,sans-serif;color:#0F172A}'
    + 'h1{font-size:24px;margin-bottom:4px}'
    + 'h2{font-size:14px;margin:22px 0 6px;padding-bottom:4px;'
    + 'border-bottom:1px solid #E2E8F0;color:#1D4ED8;text-transform:uppercase;letter-spacing:.06em}'
    + 'p{margin:3px 0}'
    + '</style></head><body>' + fragment + '</body></html>';
}

/** Hỏi lại đánh giá AI khi còn PENDING: thưa vì máy chủ yếu, có trần để không hỏi mãi. */
const AI_POLL_MS = 10000;
const AI_POLL_LIMIT = 60;

@Component({
  selector: 'app-application-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, DatePickerComponent, ComboboxComponent,
    MenuComponent, InterviewFormComponent, QuotaDialogComponent, AiAssessmentComponent,
    CvSourceFileComponent],
  templateUrl: './application-detail.component.html',
  styleUrl: './application-detail.component.scss'
})
export class ApplicationDetailComponent implements OnInit, OnDestroy {

  readonly track: readonly ApplicationStatus[] = STATUS_TRACK;

  applicationId: number | null = null;
  app: Application | null = null;
  histories: ApplicationHistory[] = [];

  loading: boolean = true;
  failed: boolean = false;

  /* ---------- Tờ CV ---------- */

  cvHtml: SafeHtml | null = null;
  cvState: SheetState = 'loading';
  /** Tệp gốc của đơn dùng CV tải lên. Đơn khác, kể cả đơn nộp trước đây, là null. */
  cvFile: ResumeSourceFile | null = null;
  cvFileFailed: boolean = false;
  /** Tỉ lệ thu tờ A4 cho vừa bề ngang khung, đo bằng mã chứ không đặt cứng. */
  cvScale: number = 1;
  sheetHeight: number = 0;
  private fitQueued: boolean = false;

  @ViewChild('sheetBox') sheetBox?: ElementRef<HTMLElement>;

  /* ---------- Đổi trạng thái ---------- */

  /** Trạng thái đang chờ xác nhận. Khác null là hộp thoại đang mở. */
  pendingStatus: ApplicationStatus | null = null;
  saving: boolean = false;

  rejectReasonCode: string = '';
  rejectNote: string = '';
  shareReason: boolean = true;

  /** Danh mục lý do từ chối, lấy từ lookups/APPLICATION_REJECTION_REASON. */
  reasons: Lookup[] = [];

  /** Giữ nguyên mảng mục chọn của các combobox giữa các lượt kiểm tra thay đổi. */
  private combos = new ComboOptionsCache();

  get reasonOptions(): ComboOption[] {
    const choose = this.translate.instant('appDetail.chooseReason');
    return this.combos.get('reason', [this.reasons, choose],
      () => lookupOptions(this.reasons, {value: '', label: choose}));
  }

  /* ---------- Ghi chú nội bộ ---------- */

  readonly noteMax: number = NOTE_MAX;

  notes: ApplicationNote[] = [];
  notesState: 'loading' | 'ready' | 'failed' = 'loading';

  /** Chữ đang gõ trong ô thêm mới. */
  newNote: string = '';

  /** Mã ghi chú đang sửa tại chỗ; null là không sửa cái nào. Mỗi lúc một cái. */
  editingId: number | null = null;
  editNote: string = '';

  /** Ghi chú đang chờ xác nhận xoá. Khác null là hộp thoại đang mở. */
  removing: ApplicationNote | null = null;

  /**
   * Lệnh ghi chú đang gửi đi. Giữ cả loại việc chứ không chỉ true/false, để
   * nhãn nút nói đúng việc đang chạy — một cờ chung sẽ làm nút "Thêm ghi chú"
   * đổi thành "Đang lưu..." trong lúc thứ đang chạy thật ra là lệnh xoá.
   */
  noteBusy: 'add' | 'edit' | 'remove' | null = null;

  /* ---------- Đề nghị làm việc ---------- */

  readonly offerPositionMax: number = OFFER_POSITION_MAX;
  readonly offerNoteMax: number = OFFER_NOTE_MAX;

  /** true là biểu mẫu gửi đề nghị đang mở. */
  offerOpen: boolean = false;
  offerSaving: boolean = false;

  offerPosition: string = '';
  /** Giữ dạng chuỗi: ô số trống trả về '' chứ không phải 0, và 0 là lương hợp lệ về kiểu. */
  offerSalary: string = '';
  offerStartDate: string = '';
  /** yyyy-MM-ddTHH:mm giờ máy người dùng; đổi sang ISO lúc gửi. */
  offerExpiresAt: string = '';
  offerNote: string = '';

  /* ---------- Đặt lịch phỏng vấn ---------- */

  scheduleOpen: boolean = false;
  scheduling: boolean = false;
  /** Giờ vừa chọn trùng một buổi phỏng vấn khác. */
  scheduleConflict: boolean = false;

  /** Khác null là hộp "hết phút phỏng vấn" đang mở. */
  quota: QuotaExceeded | null = null;

  constructor(private http: HttpClient,
              private route: ActivatedRoute,
              private router: Router,
              private sanitizer: DomSanitizer,
              private translate: TranslateService,
              private toast: ToastService,
              private hub: NotificationHub,
              private chat: ChatService) {
    // Ứng viên chấp nhận hay từ chối đề nghị ở phía họ, không qua màn này: nếu
    // không nghe dòng realtime thì nhà tuyển dụng ngồi trước một trang nói
    // "đang chờ trả lời" trong lúc câu trả lời đã có từ lâu. Thông báo nào trỏ
    // đúng đơn đang mở thì đọc lại đơn và lịch sử.
    effect(() => {
      const fresh = this.hub.incoming();
      if (!fresh || this.applicationId === null) {
        return;
      }
      if (fresh.targetType !== 'APPLICATION' || fresh.targetId !== this.applicationId) {
        return;
      }
      if (!fresh.type.startsWith('OFFER_') && !fresh.type.startsWith('APPLICATION_')) {
        return;
      }
      this.load();
      this.loadHistories();
    });
  }

  applicationService: ApplicationService = new ApplicationService(this.http);
  lookupService: LookupService = new LookupService(this.http);
  interviewService: InterviewService = new InterviewService(this.http);

  /**
   * Vừa tới từ màn đánh giá phỏng vấn với ?offer=1: mở luôn biểu mẫu gửi đề
   * nghị khi đơn đã đọc xong. Đọc một lần rồi tắt — không để F5 mở lại mãi.
   */
  private wantOffer: boolean = false;

  ngOnInit(): void {
    this.wantOffer = this.route.snapshot.queryParamMap.get('offer') === '1';

    // Một route, nhiều bản ghi: /applications/1 sang /applications/2 dùng LẠI đúng
    // thành phần này, ngOnInit không chạy lần nữa. Đọc ảnh chụp một lần thì
    // bấm cái thứ hai là đường dẫn đổi mà màn hình đứng yên — bảng thông báo
    // bày nhiều mục cùng loại nên bấm liên tiếp là chuyện thường.
    // Dòng tham số phát ngay giá trị hiện tại nên kiêm luôn lần nạp đầu.
    this.route.paramMap.subscribe(params => {
      const raw = params.get('id');
      const id = Number(raw);
      if (!raw || !Number.isInteger(id) || id <= 0) {
        // Đường dẫn bịa tay. Không gọi API với mã rác, về danh sách luôn.
        this.router.navigate(['/applications']);
        return;
      }
      if (id === this.applicationId) {
        return;
      }
      const first = !this.applicationId;
      this.applicationId = id;
      this.loadReasons();
      this.load();
      this.loadResume();
      this.loadHistories();
      this.loadNotes();
      if (!first) {
        window.scrollTo({top: 0, behavior: 'smooth'});
      }
    });
  }

  ngOnDestroy(): void {
    this.stopAiPoll();
  }

  /* ---------- Chờ AI chấm xong ---------- */

  private aiPollTimer: ReturnType<typeof setTimeout> | null = null;
  private aiPollsLeft: number = AI_POLL_LIMIT;

  private stopAiPoll(): void {
    if (this.aiPollTimer !== null) {
      clearTimeout(this.aiPollTimer);
      this.aiPollTimer = null;
    }
  }

  private scheduleAiPoll(): void {
    this.stopAiPoll();
    if (this.aiPollsLeft <= 0 || this.app?.aiAssessment?.status !== 'PENDING') {
      return;
    }
    this.aiPollTimer = setTimeout(() => this.pollAi(), AI_POLL_MS);
  }

  /**
   * Đơn đã mở rồi nên hỏi lại API chi tiết không gây thêm tác dụng phụ. Chỉ lấy
   * đúng khối đánh giá: giữ nguyên `version` và phần còn lại để không làm lệch
   * thao tác đổi trạng thái hay hộp thoại đang mở.
   */
  private pollAi(): void {
    this.aiPollTimer = null;
    if (document.hidden) {
      this.scheduleAiPoll();
      return;
    }
    this.aiPollsLeft--;
    const id = this.applicationId;
    if (id === null) {
      return;
    }

    this.applicationService.getApplication(id).subscribe({
      next: (response: ResponseBackend) => {
        if (id !== this.applicationId || !this.app) {
          return;
        }
        if (response.success && response.data) {
          this.app = {...this.app, aiAssessment: (response.data as Application).aiAssessment};
        }
        this.scheduleAiPoll();
      },
      error: () => {
        if (id === this.applicationId) {
          this.scheduleAiPoll();
        }
      }
    });
  }

  // Khung hẹp lại thì tờ CV phải thu theo.
  @HostListener('window:resize')
  onResize(): void {
    this.scheduleFit();
  }

  /**
   * Esc đóng hộp xác nhận đang mở, nhưng không chạm tới lệnh đã gửi đi.
   *
   * CỐ Ý không huỷ luôn ô sửa ghi chú: ô đó nằm ngay trong trang chứ không che
   * mất gì, mà một phím Esc bấm vì lý do khác lại xoá sạch đoạn vừa gõ thì quá
   * đắt. Muốn bỏ thì có nút Huỷ ngay bên cạnh.
   */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cancelStatus();
    this.cancelRemove();
    this.closeOffer();
  }

  /* ---------- Bốn lệnh gọi ---------- */

  load(): void {
    if (this.applicationId === null) {
      return;
    }
    this.loading = true;
    this.failed = false;
    this.stopAiPoll();
    this.aiPollsLeft = AI_POLL_LIMIT;

    this.applicationService.getApplication(this.applicationId).subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (response.success && response.data) {
          this.app = response.data as Application;
          this.scheduleAiPoll();
          this.scheduleFit();
          this.openOfferIfAsked();
        } else {
          this.failed = true;
          this.toast.error(response.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.failed = true;
        this.toast.error(error.error?.message ?? this.translate.instant('appDetail.loadFailed'));
      }
    });
  }

  /**
   * Bản CV đúng như lúc nộp — ứng viên sửa CV sau đó cũng không làm đổi thứ
   * mình đang đọc.
   *
   * bypassSecurityTrust là bắt buộc: bộ lọc của Angular cắt mất thẻ <style> của
   * mẫu, mà toàn bộ bố cục tờ CV nằm ở đó. Bù lại iframe để sandbox rỗng nên
   * nội dung chạy ở origin riêng và không có quyền chạy script.
   *
   * Bản nào không có `html` dựng sẵn thì sheetHtml() tự dựng từ `templateHtml`
   * cộng dữ liệu từng mục; chữ của ứng viên vào tờ CV qua textContent nên không
   * bao giờ thành thẻ HTML.
   */
  private loadResume(): void {
    if (this.applicationId === null) {
      return;
    }
    const applicationId = this.applicationId;
    this.cvHtml = null;
    this.cvState = 'loading';
    this.cvFile = null;
    this.cvFileFailed = false;

    this.applicationService.getApplicationResume(applicationId).subscribe({
      next: (response: ResponseBackend) => {
        // Đã chuyển sang đơn khác thì bỏ, không để tệp của ứng viên này hiện ở đơn kia.
        if (applicationId !== this.applicationId) {
          return;
        }
        const data = response.data;
        this.cvFile = response.success && data?.resumeSource === 'UPLOADED' && data.sourceFile?.filePath
          ? data.sourceFile as ResumeSourceFile
          : null;
        const html = this.sheetHtml(data);
        if (!response.success || !html) {
          this.cvState = 'none';
          return;
        }
        this.cvHtml = this.sanitizer.bypassSecurityTrustHtml(html);
        this.cvState = 'ready';
        this.scheduleFit();
      },
      error: () => {
        if (applicationId === this.applicationId) {
          this.cvState = 'none';
        }
      }
    });
  }

  get showCvFile(): boolean {
    return !!this.cvFile && !this.cvFileFailed;
  }

  /** PDF xem được tại chỗ nên thay hẳn tờ HTML; DOCX thì tờ HTML vẫn là thứ đọc được. */
  get showSheet(): boolean {
    return this.cvState === 'ready' && !(this.showCvFile && isPdfFile(this.cvFile));
  }

  /** Tờ HTML đang đứng thay tệp gốc: phải nói rõ nó có thể khác tệp ứng viên đã nộp. */
  get sheetIsFallback(): boolean {
    return !!this.cvFile && this.showSheet;
  }

  onCvFileFailed(): void {
    this.cvFileFailed = true;
    // Khung tờ CV vừa ẩn nên chưa đo được bề ngang.
    this.scheduleFit();
  }

  retryCvFile(): void {
    this.cvFileFailed = false;
  }

  /**
   * Dòng thời gian xử lý đơn. Gọi riêng để sau khi đổi trạng thái làm mới được
   * nó mà không phải tải lại tờ CV.
   *
   * Hỏng thì im lặng: lịch sử là thông tin phụ, phần còn lại của trang vẫn đọc
   * được bình thường.
   */
  private loadHistories(): void {
    if (this.applicationId === null) {
      return;
    }
    this.applicationService.getHistories(this.applicationId).subscribe({
      next: (response: ResponseBackend) => {
        this.histories = response.success && Array.isArray(response.data) ? response.data : [];
      },
      error: () => {
        this.histories = [];
      }
    });
  }

  private loadReasons(): void {
    this.lookupService.getLookup('APPLICATION_REJECTION_REASON').subscribe({
      next: (response: ResponseBackend) => {
        this.reasons = response.success && Array.isArray(response.data) ? response.data : [];
      },
      error: () => {
        this.reasons = [];
      }
    });
  }

  /* ---------- Đổi trạng thái ---------- */

  /**
   * Những trạng thái chuyển tới được. ĐỌC TỪ BACKEND, không tự dựng bảng ở FE:
   * luật còn phụ thuộc tin đã tuyển đủ người hay chưa, thứ màn hình không suy ra được.
   *
   * Lọc đi hai mã, dù backend có trả về hay không:
   *
   *   HIRED — nay chỉ ứng viên chấp nhận đề nghị mới đưa đơn sang đó được, gọi
   *   PATCH .../status với nó luôn trả 400. Một nút chắc chắn lỗi thì tệ hơn là
   *   không có nút.
   *
   *   OFFER — chuyển trạng thái trần được nhưng ứng viên chỉ thấy cái tên trạng
   *   thái, không có lương, ngày bắt đầu hay hạn trả lời. Việc đó có đường
   *   riêng: thẻ "Đề nghị làm việc" ngay bên dưới, gọi PUT .../offer.
   */
  get nextStatuses(): ApplicationStatus[] {
    return (this.app?.allowedNextStatuses ?? [])
      .filter(status => status !== 'HIRED' && status !== 'OFFER');
  }

  pickStatus(status: ApplicationStatus): void {
    if (this.saving) {
      return;
    }
    this.pendingStatus = status;
    // Mở lại hộp từ chối thì xoá chữ của lần trước, đừng để sót lý do cũ.
    if (status === 'REJECTED') {
      this.rejectReasonCode = '';
      this.rejectNote = '';
      this.shareReason = true;
    }
  }

  cancelStatus(): void {
    if (!this.saving) {
      this.pendingStatus = null;
    }
  }

  confirmStatus(): void {
    const row = this.app;
    const status = this.pendingStatus;
    if (!row || !status || this.saving || this.applicationId === null) {
      return;
    }
    if (row.version == null) {
      // Không có số bản thì không gửi được lệnh ghi; đọc lại đơn rồi làm lại.
      this.toast.error(this.translate.instant('appDetail.staleVersion'));
      this.pendingStatus = null;
      this.load();
      return;
    }
    this.saving = true;

    this.applicationService.updateStatus(this.applicationId, {
      toStatus: status,
      version: row.version,
      rejectionReasonCode: this.rejectReasonCode,
      rejectionNote: this.rejectNote.trim(),
      shareReasonWithCandidate: this.shareReason
    }).subscribe({
      next: (response: ResponseBackend) => {
        this.saving = false;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.pendingStatus = null;
        this.toast.success(response.message);
        // Lệnh trả về đơn đã cập nhật, dùng luôn thay vì gọi lại GET.
        if (response.data) {
          this.app = response.data as Application;
        } else {
          this.load();
        }
        // Lịch sử vừa có thêm một mốc; CV không đổi nên để nguyên.
        this.loadHistories();
      },
      error: (error: HttpErrorResponse) => {
        this.saving = false;
        this.onWriteError(error);
      }
    });
  }

  /**
   * Lệnh ghi hỏng. Gần như lần nào cũng vì đơn đã đổi ở nơi khác kể từ lần đọc
   * này — đồng nghiệp xử lý trước, hoặc ứng viên vừa rút đơn — nên số bản trong
   * tay đã cũ và bấm lại cũng hỏng tiếp.
   *
   * Đọc lại đơn ngay. KHÔNG lọc theo mã lỗi: đơn đã khép lại thì backend trả
   * 400 chứ không phải 409, lọc theo mã là bỏ sót đúng trường hợp hay gặp nhất.
   */
  private onWriteError(error: HttpErrorResponse): void {
    this.toast.error(error.error?.message ?? this.translate.instant('appDetail.statusFailed'));
    this.pendingStatus = null;
    this.load();
    this.loadHistories();
  }

  /** Từ chối phải chọn lý do; các trạng thái khác bấm là đi luôn. */
  get canConfirm(): boolean {
    if (this.pendingStatus !== 'REJECTED') {
      return true;
    }
    return !!this.rejectReasonCode;
  }

  /* ---------- Ghi chú nội bộ ---------- */

  /**
   * Ghi chú của công ty về đơn này. Lệnh trả về một MẢNG THẲNG, không phân
   * trang và không có vỏ items/totalItems như các lệnh danh sách khác.
   *
   * Hỏng thì hiện khối "thử lại" ngay trong thẻ chứ không im lặng như lịch sử:
   * một danh sách ghi chú trống trơn vì lỗi mạng trông y hệt một đơn chưa ai
   * ghi gì, và nhầm hai thứ đó thì người ta ghi lại từ đầu thứ đã có.
   */
  loadNotes(): void {
    if (this.applicationId === null) {
      return;
    }
    this.notesState = 'loading';

    this.applicationService.getNotes(this.applicationId).subscribe({
      next: (response: ResponseBackend) => {
        if (!response.success || !Array.isArray(response.data)) {
          this.notes = [];
          this.notesState = 'failed';
          return;
        }
        this.notes = this.sortNotes(response.data as ApplicationNote[]);
        this.notesState = 'ready';
      },
      error: () => {
        this.notes = [];
        this.notesState = 'failed';
      }
    });
  }

  /**
   * Mới nhất lên đầu. Tự sắp chứ không tin thứ tự backend trả về — spec không
   * nói gì về thứ tự, mà ô thêm mới nằm trên đầu thẻ nên danh sách phải xuôi
   * theo nó, không thì ghi chú vừa viết lại nhảy xuống tận cuối.
   */
  private sortNotes(rows: ApplicationNote[]): ApplicationNote[] {
    return rows.slice().sort((left, right) => stamp(right.createdAt) - stamp(left.createdAt));
  }

  get canAddNote(): boolean {
    return !!this.newNote.trim();
  }

  addNote(): void {
    const content = this.newNote.trim();
    if (!content || this.noteBusy || this.applicationId === null) {
      return;
    }
    this.noteBusy = 'add';

    this.applicationService.addNote(this.applicationId, content).subscribe({
      next: (response: ResponseBackend) => {
        this.noteBusy = null;
        if (!response.success || !response.data) {
          this.toast.error(response.message);
          return;
        }
        // Lệnh trả về đúng ghi chú vừa tạo nên chèn thẳng lên đầu, khỏi gọi lại
        // cả danh sách. Đồng nghiệp vừa thêm gì thì lần mở sau mới thấy —
        // không đáng một lượt gọi nữa chỉ để biết điều đó ngay lúc này.
        this.notes = [response.data as ApplicationNote, ...this.notes];
        this.notesState = 'ready';
        this.newNote = '';
        this.toast.success(response.message);
      },
      error: (error: HttpErrorResponse) => {
        this.noteBusy = null;
        this.toast.error(error.error?.message ?? this.translate.instant('appDetail.noteFailed'));
      }
    });
  }

  /** Mở ô sửa tại chỗ. Đang sửa cái khác thì chuyển sang cái này. */
  startEditNote(note: ApplicationNote): void {
    if (this.noteBusy) {
      return;
    }
    this.editingId = note.id;
    this.editNote = note.content ?? '';
  }

  cancelEditNote(): void {
    if (this.noteBusy) {
      return;
    }
    this.editingId = null;
    this.editNote = '';
  }

  get canSaveNote(): boolean {
    return !!this.editNote.trim();
  }

  saveEditNote(): void {
    const content = this.editNote.trim();
    const noteId = this.editingId;
    if (!content || noteId === null || this.noteBusy || this.applicationId === null) {
      return;
    }
    this.noteBusy = 'edit';

    this.applicationService.updateNote(this.applicationId, noteId, content).subscribe({
      next: (response: ResponseBackend) => {
        this.noteBusy = null;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.editingId = null;
        this.editNote = '';
        this.toast.success(response.message);
        // Thay đúng một dòng để chỗ cuộn và các ghi chú khác không nhảy.
        // Không có bản trả về thì đọc lại cả danh sách, đừng đoán lastModifiedAt.
        const updated = response.data as ApplicationNote | undefined;
        if (!updated) {
          this.loadNotes();
          return;
        }
        this.notes = this.notes.map(row => row.id === noteId ? updated : row);
      },
      error: (error: HttpErrorResponse) => {
        this.noteBusy = null;
        this.onNoteError(error);
      }
    });
  }

  askRemoveNote(note: ApplicationNote): void {
    if (this.noteBusy) {
      return;
    }
    this.removing = note;
  }

  cancelRemove(): void {
    if (this.noteBusy !== 'remove') {
      this.removing = null;
    }
  }

  /** Xoá hẳn, không có đường hoàn tác — nên mới phải hỏi lại trước khi gọi. */
  confirmRemoveNote(): void {
    const note = this.removing;
    if (!note || this.noteBusy || this.applicationId === null) {
      return;
    }
    this.noteBusy = 'remove';

    this.applicationService.deleteNote(this.applicationId, note.id).subscribe({
      next: (response: ResponseBackend) => {
        this.noteBusy = null;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.removing = null;
        this.notes = this.notes.filter(row => row.id !== note.id);
        // Đang sửa đúng cái vừa xoá thì đóng ô sửa lại, không để nó treo lơ lửng.
        if (this.editingId === note.id) {
          this.editingId = null;
          this.editNote = '';
        }
        this.toast.success(response.message);
      },
      error: (error: HttpErrorResponse) => {
        this.noteBusy = null;
        this.onNoteError(error);
      }
    });
  }

  /**
   * Lệnh sửa hay xoá ghi chú hỏng. Hay gặp nhất là ghi chú đã bị người khác xoá
   * từ lúc mình mở trang, lúc đó bấm lại cũng hỏng tiếp — nên đọc lại cả danh
   * sách rồi đóng mọi ô đang mở, để thứ trên màn hình đúng là thứ còn tồn tại.
   */
  private onNoteError(error: HttpErrorResponse): void {
    this.toast.error(error.error?.message ?? this.translate.instant('appDetail.noteFailed'));
    this.removing = null;
    this.editingId = null;
    this.editNote = '';
    this.loadNotes();
  }

  /** Đã sửa sau khi tạo. Backend đặt lastModifiedAt ngay lúc tạo nên phải so lệch. */
  isNoteEdited(note: ApplicationNote): boolean {
    if (!note.createdAt || !note.lastModifiedAt) {
      return false;
    }
    return stamp(note.lastModifiedAt) - stamp(note.createdAt) > SAME_MOMENT;
  }

  /** Số ký tự còn lại, chỉ khi đã gần hết. null là chưa cần nói gì. */
  private noteLeft(text: string): number | null {
    const left = NOTE_MAX - text.length;
    return left <= NOTE_WARN ? left : null;
  }

  get newNoteLeft(): number | null {
    return this.noteLeft(this.newNote);
  }

  get editNoteLeft(): number | null {
    return this.noteLeft(this.editNote);
  }

  /* ---------- Đề nghị làm việc ---------- */

  /** Nội dung đề nghị đã gửi, hoặc null khi chưa gửi lần nào. */
  get offer(): ApplicationOffer | null {
    return this.app?.offer ?? null;
  }

  /**
   * Đơn đã sang OFFER mà chưa có nội dung đề nghị.
   *
   * Xảy ra khi đánh giá phỏng vấn với nextStep = OFFER: backend đẩy đơn đi
   * trước, nội dung tới sau. Ứng viên đang nhìn một trạng thái trống rỗng, nên
   * màn này phải nhắc.
   */
  get offerMissing(): boolean {
    return this.app?.status === 'OFFER' && !this.offer;
  }

  /** Đề nghị đang chờ ứng viên trả lời (kể cả khi đã quá hạn). */
  get offerPending(): boolean {
    return this.offer?.status === 'SENT';
  }

  /**
   * Vì sao chưa gửi được đề nghị. Chỉ nói khi đơn đang ở vòng phỏng vấn —
   * những trạng thái khác thì thẻ đề nghị không hiện, không có gì phải giải thích.
   *
   * Backend không trả lý do, nhưng hai trường hợp phân biệt được: còn một buổi
   * đang mở thì interviewSummary.openInterviewId khác null.
   */
  get offerBlockedWhy(): string {
    if (this.app?.status !== 'INTERVIEW' || this.app?.canSendOffer) {
      return '';
    }
    return this.translate.instant(this.app?.interviewSummary?.openInterviewId
      ? 'appDetail.offer.blockedOpen'
      : 'appDetail.offer.blockedNoPass');
  }

  private openOfferIfAsked(): void {
    if (!this.wantOffer) {
      return;
    }
    this.wantOffer = false;
    if (this.app?.canSendOffer) {
      this.openOffer();
    }
  }

  /**
   * Mở biểu mẫu gửi đề nghị.
   *
   * Đã có đề nghị chờ trả lời thì điền lại đúng nội dung cũ — đây là màn "sửa /
   * gửi lại", người dùng chỉ muốn đổi một con số chứ không muốn gõ lại cả tờ.
   * Chưa có thì gợi ý: vị trí lấy tên tin, ngày bắt đầu một tháng nữa, hạn trả
   * lời ba ngày nữa.
   *
   * Hạn cũ đã trôi qua thì KHÔNG điền lại nó: điền lại một mốc quá khứ rồi để
   * backend trả 400 là bắt người dùng tự đoán ra điều mình đã biết.
   */
  openOffer(): void {
    if (this.offerSaving) {
      return;
    }
    const now = new Date();
    const current = this.offer;

    this.offerPosition = current?.position ?? this.app?.postTitle ?? '';
    this.offerSalary = current?.salary != null ? String(current.salary) : '';
    this.offerNote = current?.note ?? '';

    this.offerStartDate = current?.startDate && current.startDate >= dayValue(now)
      ? current.startDate
      : dayValue(new Date(now.getTime() + OFFER_START_DAYS * DAY_MS));

    const keepOld = current?.expiresAt && !current.expired
      ? momentValue(new Date(current.expiresAt))
      : '';
    this.offerExpiresAt = keepOld
      || this.clampExpires(momentValue(new Date(now.getTime() + OFFER_EXPIRES_DAYS * DAY_MS)));

    this.offerOpen = true;
  }

  closeOffer(): void {
    if (!this.offerSaving) {
      this.offerOpen = false;
    }
  }

  /** Hôm nay, làm `min` cho ô ngày bắt đầu. */
  get offerStartMin(): string {
    return dayValue(new Date());
  }

  /** Bây giờ, làm `min` cho ô hạn trả lời. */
  get offerExpiresMin(): string {
    return momentValue(new Date());
  }

  /**
   * Cuối ngày bắt đầu, làm `max` cho ô hạn trả lời: backend không nhận hạn trả
   * lời muộn hơn 23:59 ngày bắt đầu. Chưa chọn ngày bắt đầu thì chưa có trần.
   */
  get offerExpiresMax(): string {
    return this.offerStartDate ? this.offerStartDate + 'T23:59' : '';
  }

  /** Kéo hạn trả lời về trong trần, dùng khi đổi ngày bắt đầu sang sớm hơn. */
  private clampExpires(value: string): string {
    const max = this.offerExpiresMax;
    return max && value > max ? max : value;
  }

  /**
   * Đổi ngày bắt đầu sang sớm hơn hạn trả lời thì hạn đó thành không hợp lệ.
   * Kéo nó theo thay vì để người dùng bấm gửi rồi đọc một lỗi 400.
   */
  onOfferStartChange(): void {
    if (this.offerExpiresAt) {
      this.offerExpiresAt = this.clampExpires(this.offerExpiresAt);
    }
  }

  /**
   * Lương đã gõ, đổi sang số nguyên; không đọc ra số dương thì trả 0.
   *
   * String() chứ không gọi thẳng .replace(): getter này chạy trong mỗi vòng
   * change detection, nên ném lỗi ở đây là đứng cả hộp thoại — nút Gửi kẹt
   * nguyên ở trạng thái khoá dù người dùng đã điền đủ. Ô nhập đang là
   * type="text" nên giá trị luôn là chuỗi, nhưng đổi một chữ trong template
   * là nó thành số, và không đáng để một chữ đó làm hỏng cả màn hình.
   */
  private get offerSalaryNumber(): number {
    const digits = String(this.offerSalary ?? '').replace(/[^0-9]/g, '');
    const value = Number(digits);
    return digits !== '' && Number.isSafeInteger(value) && value > 0 ? value : 0;
  }

  /**
   * Đủ điều kiện bấm gửi hay chưa.
   *
   * Kiểm cả ở đây dù ô nhập đã có min/max: trình duyệt cũ bỏ qua chúng, và dán
   * một chuỗi vào ô ngày thì không phải lúc nào cũng bị chặn.
   *
   * So sánh chuỗi được vì cả hai dạng (yyyy-MM-dd và yyyy-MM-ddTHH:mm) đều xếp
   * theo thứ tự chữ đúng bằng thứ tự thời gian.
   */
  get canSubmitOffer(): boolean {
    if (!this.offerPosition.trim() || !this.offerSalaryNumber) {
      return false;
    }
    if (!this.offerStartDate || this.offerStartDate < this.offerStartMin) {
      return false;
    }
    if (!this.offerExpiresAt || this.offerExpiresAt <= this.offerExpiresMin) {
      return false;
    }
    return this.offerExpiresAt <= this.offerExpiresMax;
  }

  /** Số ký tự còn lại của ghi chú, chỉ hiện khi đã tới gần vạch. */
  get offerNoteLeft(): number | null {
    const left = OFFER_NOTE_MAX - this.offerNote.length;
    return left <= NOTE_WARN ? left : null;
  }

  /**
   * Gửi hoặc gửi lại đề nghị.
   *
   * `version` là số bản của ĐƠN, không phải của offer — gửi sai thì backend trả
   * 409 chứ không ghi đè. Bản trả về là đơn chi tiết đã cập nhật, dùng luôn.
   *
   * expiresAt gửi đi ở dạng ISO: ô datetime-local cho ra giờ máy người dùng,
   * new Date() đọc nó theo đúng múi giờ đó rồi toISOString() đổi sang UTC.
   */
  submitOffer(): void {
    const row = this.app;
    if (!row || this.offerSaving || this.applicationId === null || !this.canSubmitOffer) {
      return;
    }
    if (row.version == null) {
      this.toast.error(this.translate.instant('appDetail.staleVersion'));
      this.offerOpen = false;
      this.load();
      return;
    }
    this.offerSaving = true;

    this.applicationService.sendOffer(this.applicationId, {
      position: this.offerPosition.trim(),
      salary: this.offerSalaryNumber,
      startDate: this.offerStartDate,
      expiresAt: new Date(this.offerExpiresAt).toISOString(),
      note: this.offerNote.trim(),
      version: row.version
    }).subscribe({
      next: (response: ResponseBackend) => {
        this.offerSaving = false;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.offerOpen = false;
        this.toast.success(response.message);
        if (response.data) {
          this.app = response.data as Application;
        } else {
          this.load();
        }
        // Vừa thêm một hoặc hai mốc (OFFER_SENT, và STATUS_CHANGED nếu đơn
        // đang ở vòng phỏng vấn). CV không đổi nên để nguyên.
        this.loadHistories();
      },
      error: (error: HttpErrorResponse) => {
        this.offerSaving = false;
        // Giữ biểu mẫu mở: lỗi hay gặp là ngày tháng không hợp lệ, đóng đi thì
        // mất cả tờ vừa điền. Đơn vẫn đọc lại để số bản không bị cũ.
        this.toast.error(error.error?.message ?? this.translate.instant('appDetail.offer.failed'));
        this.load();
        this.loadHistories();
      }
    });
  }

  /** Lương đã định dạng, ví dụ 20.000.000 d. */
  moneyText(value?: number): string {
    if (value == null) {
      return '';
    }
    return value.toLocaleString(this.locale()) + ' ₫';
  }

  /**
   * Ngày không giờ.
   *
   * startDate là yyyy-MM-dd trần, KHÔNG có múi giờ: đẩy qua new Date(chuỗi) thì
   * trình duyệt đọc nó là nửa đêm UTC, và ở múi giờ âm nó lùi một ngày. Tách
   * tay rồi dựng theo lịch máy nên ngày hiện ra luôn đúng ngày backend gửi.
   */
  dayText(value?: string): string {
    if (!value) {
      return '';
    }
    return dateText(value) || value;
  }

  /* ---------- Đặt lịch phỏng vấn ---------- */

  openSchedule(): void {
    if (this.scheduling) {
      return;
    }
    this.scheduleConflict = false;
    this.scheduleOpen = true;
  }

  closeSchedule(): void {
    if (!this.scheduling) {
      this.scheduleOpen = false;
      this.scheduleConflict = false;
    }
  }

  /**
   * Tạo buổi phỏng vấn cho đơn này. Vòng thứ mấy do backend tự đánh số.
   *
   * Đặt lịch có thể kéo trạng thái đơn sang INTERVIEW, nên đọc lại đơn sau khi
   * xong — nếu không thì dãy nút chuyển trạng thái ở trên vẫn là dãy cũ.
   */
  onScheduleSave(request: InterviewRequest): void {
    if (this.applicationId === null || this.scheduling) {
      return;
    }
    this.scheduling = true;

    this.interviewService.createInterview(this.applicationId, request).subscribe({
      next: (response: ResponseBackend) => {
        this.scheduling = false;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.scheduleOpen = false;
        this.scheduleConflict = false;
        this.toast.success(response.message);
        this.load();
        this.loadHistories();
      },
      error: (error: HttpErrorResponse) => {
        this.scheduling = false;
        // 409 là trùng giờ buổi khác: giữ hộp thoại mở để người dùng tự quyết
        // có chồng lịch hay không. Xem ghi chú ở interview-detail.
        if (error.status === 409) {
          this.scheduleConflict = true;
          return;
        }
        // Buổi TRỰC TUYẾN giữ sẵn số phút của gói ngay lúc đặt lịch, nên hết
        // phút là bị chặn ở đây. Đóng hộp đặt lịch rồi mới mở hộp hết hạn mức:
        // hai hộp chồng nhau thì không bấm được cái nào.
        const quota = quotaFrom(error);
        if (quota) {
          this.scheduleOpen = false;
          this.quota = quota;
          return;
        }
        this.toast.error(error.error?.message ?? this.translate.instant('appDetail.scheduleFailed'));
      }
    });
  }

  goToInterview(): void {
    const id = this.app?.interviewSummary?.latestInterviewId;
    if (id) {
      this.router.navigate(['/interviews', id]);
    }
  }

  /* ---------- Vạch tiến trình ---------- */

  /** Đơn đã dừng hẳn: bị từ chối hoặc ứng viên tự rút. */
  get isClosed(): boolean {
    return this.app?.status === 'REJECTED' || this.app?.status === 'WITHDRAWN';
  }

  /**
   * Bước hiện tại trên vạch. Đơn đã dừng thì không còn đứng ở bước nào — vạch
   * dừng tại bước xa nhất nó từng đi qua, lấy từ lịch sử; không có lịch sử thì
   * coi như mới dừng ở bước nộp.
   */
  get trackIndex(): number {
    const row = this.app;
    if (!row) {
      return -1;
    }
    if (!this.isClosed) {
      return STATUS_TRACK.indexOf(row.status as ApplicationStatus);
    }
    let reached = 0;
    for (const step of this.histories) {
      const at = step.toStatus ? STATUS_TRACK.indexOf(step.toStatus) : -1;
      if (at > reached) {
        reached = at;
      }
    }
    return reached;
  }

  stepState(index: number): string {
    const now = this.trackIndex;
    if (index < now) {
      return 'done';
    }
    if (index === now) {
      return this.isClosed ? 'stop' : 'now';
    }
    return 'next';
  }

  /* ---------- Tờ CV ---------- */

  /**
   * Lấy HTML tờ CV từ bản trả về.
   *
   * Hai đường. Phần lớn CV đã có `html` dựng sẵn từ lúc nộp — dùng thẳng. Bản
   * nào chỉ có `templateHtml` kèm dữ liệu rời thì tự dựng lại bằng
   * resumeRenderer, đó là lý do bộ dựng được mang từ web ứng viên sang.
   *
   * Dựng hỏng thì trả rỗng để màn hình báo "không hiển thị được CV", chứ không
   * để lỗi nổ ra làm trắng cả trang — phần còn lại của hồ sơ vẫn đọc được.
   */
  private sheetHtml(data: any): string {
    const content = data ?? {};
    const saved = (content.html ?? '').trim();
    if (saved) {
      return SHEET_DOC.test(saved) ? saved : wrapSheet(saved);
    }

    const template = (content.templateHtml ?? '').trim();
    if (!template) {
      return '';
    }
    try {
      const built = renderResume(template, content as ResumeData).trim();
      if (!built) {
        return '';
      }
      return SHEET_DOC.test(built) ? built : wrapSheet(built);
    } catch {
      return '';
    }
  }

  /**
   * Thu tờ A4 cho vừa bề ngang khung. CSS không chia được độ dài cho độ dài nên
   * tỉ lệ phải đo bằng mã; đo một lần mỗi khung hình để kéo cỡ cửa sổ không
   * chạy hàng trăm lần.
   */
  private scheduleFit(): void {
    if (this.fitQueued) {
      return;
    }
    this.fitQueued = true;
    requestAnimationFrame(() => {
      this.fitQueued = false;
      this.fit();
    });
  }

  private fit(): void {
    const width = this.sheetBox?.nativeElement.clientWidth;
    if (!width) {
      return;
    }
    this.cvScale = Math.min(1, width / PAGE_W);
    // transform: scale không lấy lại chỗ thừa, nên chiều cao chỗ chứa phải tự đặt.
    this.sheetHeight = Math.round(PAGE_H * this.cvScale);
  }

  /* ---------- Điều hướng ---------- */

  /**
   * Về danh sách. Mở từ danh sách thì danh sách gửi kèm đường dẫn của nó
   * (history.state.listUrl) — quay lại đúng tin/đợt/bộ lọc đang xem. Chỉ nhận
   * đường dẫn của chính màn danh sách, không đi theo thứ gì khác trong state.
   */
  goToList(): void {
    const back = typeof history !== 'undefined' ? history.state?.listUrl : null;
    if (typeof back === 'string' && /^\/applications(\?|$)/.test(back)) {
      this.router.navigateByUrl(back);
      return;
    }
    this.router.navigate(['/applications']);
  }

  /* ---------- Nhắn tin ứng viên ---------- */

  /** Đang mở hội thoại: chặn bấm lần hai. */
  chatOpening: boolean = false;

  /**
   * POST chat/conversations với MÃ ĐƠN này, rồi sang màn tin nhắn với hội thoại
   * vừa lấy. Gọi lại nhiều lần vẫn ra đúng một hội thoại cho cặp tài khoản.
   * 404: đơn không thuộc tin của mình; 403: tài khoản/công ty không được phép.
   */
  openChat(): void {
    if (this.applicationId === null || this.chatOpening) {
      return;
    }
    this.chatOpening = true;
    this.chat.openForApplication(this.applicationId).then(conv => {
      this.chatOpening = false;
      this.router.navigate(['/messages'], {queryParams: {c: conv.id}});
    }, (error: unknown) => {
      this.chatOpening = false;
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      const key = status === 404 ? 'chat.err.openNotFound'
        : status === 403 ? 'chat.err.openForbidden'
          : 'chat.err.openFailed';
      this.toast.error(this.translate.instant(key));
    });
  }

  goToPost(): void {
    if (this.app?.postId) {
      this.router.navigate(['/posts', this.app.postId]);
    }
  }

  /* ---------- Đổi dữ liệu thành chữ đọc được ---------- */

  /** Hai chữ cái đầu của tên ứng viên, dùng làm ảnh đại diện thay thế. */
  get initials(): string {
    const parts = (this.app?.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return '?';
    }
    const first = parts[0].charAt(0);
    const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }

  /** Lý do từ chối: đổi mã sang chữ bằng danh mục, mã lạ thì hiện nguyên mã. */
  reasonText(code?: string): string {
    if (!code) {
      return '';
    }
    return this.reasons.find(row => row.code === code)?.name ?? code;
  }

  historyText(step: ApplicationHistory): string {
    if (step.action === 'STATUS_CHANGED' && step.toStatus) {
      return this.translate.instant('appDetail.history.STATUS_CHANGED', {
        status: this.translate.instant('appList.status.' + step.toStatus)
      });
    }
    const key = 'appDetail.history.' + step.action;
    const text = this.translate.instant(key);
    return text === key ? (step.action ?? '') : text;
  }

  actorText(step: ApplicationHistory): string {
    if (step.actorName) {
      return step.actorName;
    }
    const key = 'appDetail.actor.' + (step.actorType ?? '');
    const text = this.translate.instant(key);
    return text === key ? '' : text;
  }

  timeText(value?: string): string {
    if (!value) {
      return '';
    }
    return dateTimeText(value);
  }

  private locale(): string {
    return (this.translate.currentLang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN';
  }
}
