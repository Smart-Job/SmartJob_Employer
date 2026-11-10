import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {FormsModule, ReactiveFormsModule} from '@angular/forms';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {CreatePostRequest} from '../../../DTO/Request/createPostRequest';
import {Lookup, Province, Ward} from '../../../Models/lookup';
import {QuotaExceeded} from '../../../Models/payment';
import {PostStatus, PostSummary, SalaryMode, SalaryTarget} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {quotaFrom} from '../../../Services/apiError';
import {LookupService} from '../../../Services/lookupService';
import {PostService} from '../../../Services/postService';
import {ToastService} from '../../../Services/toastService';
import {DatePickerComponent} from '../../Share/date-picker/date-picker.component';
import {MenuComponent} from '../../Share/menu/menu.component';
import {QuotaDialogComponent} from '../../Share/quota-dialog/quota-dialog.component';
import {ComboboxComponent, ComboOption} from '../../Share/combobox/combobox.component';
import {ComboOptionsCache, lookupOptions} from '../../Share/combobox/combo-options';

/**
 * Một biểu mẫu, hai chế độ:
 *   /create-post       → tạo mới      (POST employer/posts)
 *   /posts/{id}/edit   → sửa bài cũ   (GET rồi PUT employer/posts/{id})
 *
 * Dùng chung chứ không tách thành hai component, vì trong OpenAPI của backend
 * UpdateEmployerPostRequest giống CreateEmployerPostRequest từng trường một.
 * Tách ra là hai bản form sớm muộn lệch nhau.
 *
 * workTypes / jobTypes / salaryPeriods dưới đây VẪN LÀ danh sách cứng chưa đủ:
 * trong spec ba trường đó là chuỗi tự do (max 50/50/30 ký tự) chứ không phải
 * enum, và lookups/{type} cũng không đổ ra (đã thử POST_WORK_TYPE, JOB_TYPE,
 * SALARY_PERIOD... đều trả mảng rỗng). Xin danh mục đầy đủ rồi thêm vào đúng
 * mảng, kèm một key i18n 'post.opt.<MÃ>' cho nhãn.
 */
@Component({
  selector: 'app-create-post',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, CommonModule, TranslateModule,
    MenuComponent, DatePickerComponent, QuotaDialogComponent, ComboboxComponent],
  templateUrl: './create-post.component.html',
  styleUrl: './create-post.component.scss'
})
export class CreatePostComponent implements OnInit {

  /* ---------- Danh mục cứng, chờ backend bổ sung ---------- */

  readonly workTypes: string[] = ['ONSITE'];
  readonly jobTypes: string[] = ['FULL_TIME'];
  readonly salaryPeriods: string[] = ['MONTH'];

  /* ---------- Danh mục chốt theo OpenAPI, đã đủ ---------- */

  readonly salaryModes: SalaryMode[] = ['NEGOTIABLE', 'RANGE', 'FIXED'];
  readonly salaryTargets: SalaryTarget[] = ['PERSON', 'GROUP'];

  /* ---------- Danh mục lấy từ API ---------- */

  jobPositions: Lookup[] = [];
  experienceLevels: Lookup[] = [];
  skills: Lookup[] = [];
  benefits: Lookup[] = [];
  provinces: Province[] = [];
  wards: Ward[] = [];

  /** Giữ nguyên mảng mục chọn của các combobox giữa các lượt kiểm tra thay đổi. */
  private combos = new ComboOptionsCache();

  /** Danh mục cứng: nhãn lấy từ post.opt.<mã>. */
  private enumOptions(key: string, codes: readonly string[]): ComboOption[] {
    const labels = codes.map(code => this.translate.instant('post.opt.' + code) as string);
    return this.combos.get(key, [codes, labels.join('\u0001')],
      () => codes.map((code, i) => ({value: code, label: labels[i]})));
  }

  get workTypeOptions(): ComboOption[] {
    return this.enumOptions('workType', this.workTypes);
  }

  get jobTypeOptions(): ComboOption[] {
    return this.enumOptions('jobType', this.jobTypes);
  }

  get salaryModeOptions(): ComboOption[] {
    return this.enumOptions('salaryMode', this.salaryModes);
  }

  get salaryTargetOptions(): ComboOption[] {
    return this.enumOptions('salaryTarget', this.salaryTargets);
  }

  get salaryPeriodOptions(): ComboOption[] {
    return this.enumOptions('salaryPeriod', this.salaryPeriods);
  }

  get jobPositionOptions(): ComboOption[] {
    const choose = this.translate.instant('post.choose');
    return this.combos.get('jobPosition', [this.jobPositions, choose],
      () => lookupOptions(this.jobPositions, {value: '', label: choose}));
  }

  get experienceLevelOptions(): ComboOption[] {
    const choose = this.translate.instant('post.choose');
    return this.combos.get('experienceLevel', [this.experienceLevels, choose],
      () => lookupOptions(this.experienceLevels, {value: '', label: choose}));
  }

  get provinceOptions(): ComboOption[] {
    const choose = this.translate.instant('post.choose');
    return this.combos.get('province', [this.provinces, choose],
      () => lookupOptions(this.provinces, {value: null, label: choose}));
  }

  get wardOptions(): ComboOption[] {
    const choose = this.translate.instant('post.choose');
    return this.combos.get('ward', [this.wards, choose],
      () => lookupOptions(this.wards, {value: null, label: choose}));
  }

  /* ---------- Chế độ ---------- */

  /** Khác null là đang sửa bài cũ; null là đang tạo mới. */
  postId: number | null = null;
  /** Chỉ bật khi đang sửa: còn chờ GET trả bài về. */
  loading: boolean = false;
  loadFailed: boolean = false;

  /* ---------- Dữ liệu trên form ---------- */

  title: string = '';
  jobPositionCode: string = '';
  workType: string = 'ONSITE';
  jobType: string = 'FULL_TIME';
  description: string = '';

  salaryMode: SalaryMode = 'RANGE';
  salaryMin: number | null = null;
  salaryMax: number | null = null;
  salaryAmount: number | null = null;
  currency: string = 'VND';
  salaryPeriod: string = 'MONTH';
  salaryTarget: SalaryTarget = 'PERSON';
  positions: number | null = null;

  experienceLevelCode: string = '';
  minExperience: number | null = null;
  maxExperience: number | null = null;
  skillCodes: string[] = [];
  benefitCodes: string[] = [];

  provinceCode: number | null = null;
  wardCode: number | null = null;
  detailAddress: string = '';
  // Biểu mẫu KHÔNG còn ô nhập toạ độ, nhưng hai trường này phải ở lại:
  // chúng nhận giá trị máy chủ trả về rồi gửi lại nguyên vẹn. Bỏ đi là mỗi
  // lần lưu gửi null, tức xoá sạch toạ độ đã có — mà app ứng viên dùng toạ
  // độ để dựng link chỉ đường tới buổi phỏng vấn.
  longitude: number | null = null;
  latitude: number | null = null;

  /**
   * Trạng thái bài đăng. Khi tạo mới luôn là DRAFT. Khi sửa thì phải GIỮ NGUYÊN
   * trạng thái đang có: PUT là thay cả bản ghi, hard-code DRAFT ở đây là mỗi lần
   * sửa tiêu đề lại biến một tin đang đăng thành bản nháp.
   */
  status: PostStatus = 'DRAFT';

  /** Nơi lưu bài vừa tải về, để biết id địa chỉ cũ mà gửi lại cho đúng. */
  private locationId: number | null = null;

  /**
   * Hạn nộp không thể là ngày đã qua.
   *
   * Ghép tay theo giờ máy chứ KHÔNG dùng toISOString().slice(0, 10):
   * toISOString đổi sang UTC, nên ở múi giờ dương thì buổi tối nó trả ra ngày
   * hôm trước và ô lịch sẽ cho chọn nhầm một ngày quá khứ.
   */
  readonly today: string = [
    new Date().getFullYear(),
    String(new Date().getMonth() + 1).padStart(2, '0'),
    String(new Date().getDate()).padStart(2, '0')
  ].join('-');

  /** Ngày dạng yyyy-MM-dd, chưa phải thứ gửi đi — xem toExpireIso(). */
  expireDate: string = '';
  receiveNotifyNewApplication: boolean = true;
  showContactInformation: boolean = true;

  loadingWards: boolean = false;
  saving: boolean = false;

  /** Khác null là hộp "hết lượt đăng tin" đang mở. */
  quota: QuotaExceeded | null = null;

  constructor(private http: HttpClient,
              private route: ActivatedRoute,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  lookupService: LookupService = new LookupService(this.http);
  postService: PostService = new PostService(this.http);

  get isEdit(): boolean {
    return this.postId !== null;
  }

  /**
   * Ngày sớm nhất ô lịch cho chọn.
   *
   * Bài cũ có thể đã quá hạn. Chặn cứng ở hôm nay thì ngày đang lưu nằm ngoài
   * vùng chọn được, người dùng mở lịch ra thấy ngày của chính mình bị làm mờ.
   * Nên khi sửa, lấy mốc sớm hơn giữa hôm nay và hạn đang lưu.
   */
  get expireMin(): string {
    if (this.expireDate && this.expireDate < this.today) {
      return this.expireDate;
    }
    return this.today;
  }

  ngOnInit(): void {
    this.loadLookup('POST_JOB_POSITION', list => (this.jobPositions = list));
    this.loadLookup('POST_EXPERIENCE_LEVEL', list => (this.experienceLevels = list));
    this.loadLookup('POST_SKILL', list => (this.skills = list));
    this.loadLookup('POST_BENEFIT', list => (this.benefits = list));

    this.lookupService.getProvinces().subscribe({
      next: (response: ResponseBackend) => {
        if (response.success) {
          this.provinces = response.data ?? [];
        }
      },
      error: () => this.toast.error(this.translate.instant('post.loadProvincesFailed'))
    });

    // Route sửa có tham số :id, route tạo mới thì không.
    const idParam = this.route.snapshot.paramMap.get('id');
    const id = Number(idParam);
    if (idParam && Number.isInteger(id) && id > 0) {
      this.postId = id;
      this.loadPost(id);
    }
  }

  /* ---------- Tải bài cũ về để sửa ---------- */

  loadPost(id: number): void {
    this.loading = true;
    this.loadFailed = false;

    this.postService.getPost(id).subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (response.success && response.data) {
          this.fill(response.data as PostSummary);
        } else {
          this.loadFailed = true;
          this.toast.error(response.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.loadFailed = true;
        this.toast.error(error.error?.message ?? this.translate.instant('post.loadFailed'));
      }
    });
  }

  /**
   * Đổ bài đã lưu vào form.
   *
   * Mỗi trường mã đọc từ `...Code` của response; nếu backend chỉ trả object
   * lookup thì lấy `code` trong đó. Riêng danh sách kỹ năng / phúc lợi ưu tiên
   * `skillCodes`, thiếu thì rút mã ra từ mảng object.
   */
  private fill(post: PostSummary): void {
    this.title = post.title ?? '';
    this.jobPositionCode = post.jobPositionCode ?? post.jobPosition?.code ?? '';
    this.workType = post.workType ?? this.workType;
    this.jobType = post.jobType ?? this.jobType;
    this.description = post.description ?? '';

    const salary = post.salary;
    this.salaryMode = salary?.salaryMode ?? 'RANGE';
    this.salaryTarget = salary?.salaryTarget ?? 'PERSON';
    this.salaryMin = salary?.min ?? null;
    this.salaryMax = salary?.max ?? null;
    this.salaryAmount = salary?.amount ?? null;
    // Chuỗi rỗng từ backend cũng coi như không có, giữ mặc định cho khỏi hiện ô trống.
    this.currency = salary?.currency || this.currency;
    this.salaryPeriod = salary?.period || this.salaryPeriod;

    this.positions = post.positions ?? null;
    this.experienceLevelCode = post.experienceLevelCode ?? post.experienceLevel?.code ?? '';
    this.minExperience = post.minExperience ?? null;
    this.maxExperience = post.maxExperience ?? null;
    this.skillCodes = post.skillCodes ?? (post.skills ?? []).map(item => item.code);
    this.benefitCodes = post.benefitCodes ?? (post.benefits ?? []).map(item => item.code);

    this.receiveNotifyNewApplication = post.receiveNotifyNewApplication ?? true;
    this.showContactInformation = post.showContactInformation ?? true;
    this.expireDate = this.toDateInput(post.expireDate);
    this.status = post.status ?? 'DRAFT';

    const location = post.location;
    this.locationId = location?.id ?? null;
    this.detailAddress = location?.detailAddress ?? '';
    this.longitude = location?.longitude ?? null;
    this.latitude = location?.latitude ?? null;
    this.provinceCode = location?.province?.code ?? null;

    // Phường phụ thuộc tỉnh nên phải nạp danh sách TRƯỚC rồi mới gán mã đã lưu.
    // Gọi onProvinceChange() ở đây là sai: hàm đó xoá wardCode đi để phục vụ lúc
    // người dùng tự đổi tỉnh.
    if (this.provinceCode) {
      this.fetchWards(this.provinceCode, () => {
        this.wardCode = location?.ward?.code ?? null;
      });
    }
  }

  /** Đổi tỉnh thì danh sách phường cũ không còn đúng nữa, phải xoá rồi nạp lại. */
  onProvinceChange(): void {
    this.wardCode = null;
    this.wards = [];

    if (!this.provinceCode) {
      return;
    }
    this.fetchWards(this.provinceCode);
  }

  private fetchWards(provinceCode: number, done?: () => void): void {
    this.loadingWards = true;
    this.lookupService.getWards(provinceCode).subscribe({
      next: (response: ResponseBackend) => {
        this.loadingWards = false;
        if (response.success) {
          this.wards = response.data ?? [];
          if (done) {
            done();
          }
        }
      },
      error: () => {
        this.loadingWards = false;
        this.toast.error(this.translate.instant('post.loadWardsFailed'));
      }
    });
  }

  /** Bật/tắt một mã trong danh sách nhiều lựa chọn (kỹ năng, phúc lợi). */
  toggleCode(list: string[], code: string): string[] {
    return list.includes(code) ? list.filter(item => item !== code) : [...list, code];
  }

  isChosen(list: string[], code: string): boolean {
    return list.includes(code);
  }

  OnSubmit(): void {
    if (this.saving || this.loading) {
      return;
    }
    this.saving = true;

    const request: CreatePostRequest = {
      title: this.title,
      workType: this.workType,
      jobType: this.jobType,
      description: this.description,
      salary: {
        // Mỗi kiểu lương chỉ dùng một nhóm ô; nhóm còn lại gửi null để backend
        // không giữ lại số cũ của kiểu vừa bỏ.
        min: this.salaryMode === 'RANGE' ? this.salaryMin : null,
        max: this.salaryMode === 'RANGE' ? this.salaryMax : null,
        amount: this.salaryMode === 'FIXED' ? this.salaryAmount : null,
        currency: this.currency,
        period: this.salaryPeriod,
        salaryMode: this.salaryMode,
        salaryTarget: this.salaryTarget
      },
      positions: this.positions,
      minExperience: this.minExperience,
      maxExperience: this.maxExperience,
      experienceLevelCode: this.experienceLevelCode,
      skillCodes: this.skillCodes,
      benefitCodes: this.benefitCodes,
      jobPositionCode: this.jobPositionCode,
      receiveNotifyNewApplication: this.receiveNotifyNewApplication,
      showContactInformation: this.showContactInformation,
      expireDate: this.toExpireIso(),
      location: {
        // Sửa bài thì gửi lại đúng id địa chỉ cũ, không thì backend tạo thêm một
        // bản ghi địa chỉ mới cho mỗi lần lưu.
        id: this.locationId,
        detailAddress: this.detailAddress,
        provinceCode: this.provinceCode,
        wardCode: this.wardCode,
        longitude: this.longitude,
        latitude: this.latitude
      },
      status: this.status
    };

    const save = this.isEdit
      ? this.postService.updatePost(this.postId as number, request)
      : this.postService.createPost(request);

    save.subscribe({
      next: (response: ResponseBackend) => {
        this.saving = false;
        if (response.success) {
          this.toast.success(response.message);
          // Lưu xong thì đưa về trang chi tiết để người dùng soi lại kết quả.
          // Tạo mới: lấy id trong response, không có thì về danh sách.
          const id = this.postId ?? (response.data as PostSummary | undefined)?.id ?? null;
          this.router.navigate(id ? ['/posts', id] : ['/posts']);
        } else {
          this.toast.error(response.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.saving = false;
        // Lưu tin ở trạng thái ACTIVE tiêu một lượt đăng của gói. Hết lượt thì
        // TIN KHÔNG ĐƯỢC TẠO — nên đừng rời biểu mẫu, người dùng còn cả bài
        // vừa gõ ở đây; mua gói xong quay lại là chuyện của returnContext.
        const quota = quotaFrom(error);
        if (quota) {
          this.quota = quota;
          return;
        }
        this.toast.error(error.error?.message ?? this.translate.instant('post.saveFailed'));
      }
    });
  }

  cancel(): void {
    this.router.navigate(this.isEdit ? ['/posts', this.postId] : ['/posts']);
  }

  /**
   * Ô chọn ngày trả về 'yyyy-MM-dd', còn backend nhận chuỗi ISO theo giờ UTC.
   * Lấy mốc cuối ngày theo giờ máy rồi đổi sang UTC — đúng như ví dụ backend
   * đưa: 31/12 cuối ngày ở múi +07 thành '2026-12-31T16:59:59Z'.
   */
  private toExpireIso(): string {
    if (!this.expireDate) {
      return '';
    }
    return new Date(this.expireDate + 'T23:59:59').toISOString();
  }

  /**
   * Chiều ngược lại: ISO từ backend về 'yyyy-MM-dd' cho ô chọn ngày.
   *
   * Đọc theo giờ MÁY (getFullYear/getMonth/getDate) chứ không cắt chuỗi ISO:
   * '2026-12-31T16:59:59Z' cắt ra là 2026-12-31, nhưng ở múi +07 mốc đó đã là
   * 1/1/2027 — cắt chuỗi thì ô lịch hiện lùi một ngày so với thứ đang lưu.
   */
  private toDateInput(value?: string): string {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    if (isNaN(date.getTime())) {
      return '';
    }
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
  }

  private loadLookup(type: 'POST_JOB_POSITION' | 'POST_EXPERIENCE_LEVEL' | 'POST_SKILL' | 'POST_BENEFIT',
                     assign: (list: Lookup[]) => void): void {
    this.lookupService.getLookup(type).subscribe({
      next: (response: ResponseBackend) => {
        if (response.success) {
          assign(response.data ?? []);
        }
      },
      error: () => this.toast.error(this.translate.instant('post.loadLookupFailed'))
    });
  }
}
