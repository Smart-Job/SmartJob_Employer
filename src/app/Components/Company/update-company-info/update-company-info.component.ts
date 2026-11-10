// Hồ sơ doanh nghiệp — ghép bốn API:
//   GET  employer/company                        đọc bản hiện có
//   PUT  employer/company                        lưu lại
//   POST files/upload                            tải logo / ảnh / giấy phép
//   POST employer/company/business-registration  nộp giấy phép để xác minh
//
// BA LỖI của bản trước, ghi lại để đừng ai làm lại:
//
//   1. Không hề đọc bản hiện có. Mà PUT thì THAY CẢ BẢN GHI, nên mỗi lần lưu là
//      xoá sạch mọi thứ không có trên biểu mẫu lúc đó. Mở trang, sửa mỗi số
//      điện thoại, bấm lưu — mất hết phần còn lại.
//
//   2. Gửi `logoUrl`, `imageUrls`, `tradeLicenseUrl` dưới dạng chuỗi base64.
//      KHÔNG trường nào trong ba có thật trong UpdateCompanyRequest. Backend bỏ
//      qua, màn hình vẫn báo lưu thành công, ảnh thì không bao giờ lên tới nơi.
//      Thật ra phải tải tệp qua files/upload rồi gửi `logoFileId` /
//      `imageFileIds`, còn giấy phép đi đường riêng của nó.
//
//   3. Loại hình, ngành nghề, thị trường, tỉnh, phường đều để ô nhập chữ tự do
//      kèm ghi chú "tạm nhập tay, đổi khi backend có API danh mục". Các danh mục
//      đó đã có sẵn từ đầu ở lookups/{type} và addresses/provinces.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {FormsModule, ReactiveFormsModule} from '@angular/forms';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {
  Company,
  CompanyVerificationRequest,
  UpdateCompany,
  UploadedFile,
  VerificationStatus
} from '../../../Models/company';
import {Lookup, Province, Ward} from '../../../Models/lookup';
import {ResponseBackend} from '../../../Models/response';
import {CompanyService} from '../../../Services/companyService';
import {FileKind, FileService} from '../../../Services/fileService';
import {LookupService} from '../../../Services/lookupService';
import {ToastService} from '../../../Services/toastService';
import {EndPageComponent} from '../../Share/end-page/end-page.component';
import {MenuComponent} from '../../Share/menu/menu.component';
import {dateTimeText} from '../../../Services/dateText';
import {ComboboxComponent, ComboOption} from '../../Share/combobox/combobox.component';
import {ComboOptionsCache, lookupOptions} from '../../Share/combobox/combo-options';

/** Giới hạn của backend là 5 MB, chặn luôn ở đây cho khỏi tải lên rồi mới hỏng. */
const MAX_FILE_SIZE = 5 * 1024 * 1024;

/** Nhiều nhất 10 ảnh giới thiệu, theo maxItems của imageFileIds. */
const MAX_IMAGES = 10;

/** Nhiều nhất 20 ngành nghề, theo maxItems của activityFieldCodes. */
const MAX_ACTIVITY_FIELDS = 20;

/** Một ảnh giới thiệu: giữ cả mã để gửi lên lẫn đường dẫn để hiện ra. */
interface CompanyImage {
  fileId: number;
  url: string;
}

@Component({
  selector: 'app-update-company-info',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, CommonModule, TranslateModule,
    MenuComponent, EndPageComponent, ComboboxComponent],
  templateUrl: './update-company-info.component.html',
  styleUrl: './update-company-info.component.scss'
})
export class UpdateCompanyInfoComponent implements OnInit {

  loading: boolean = true;
  failed: boolean = false;
  saving: boolean = false;

  /* ---------- Danh mục ---------- */

  companyTypes: Lookup[] = [];
  activities: Lookup[] = [];
  markets: Lookup[] = [];
  targetCustomerOptions: Lookup[] = [];
  provinces: Province[] = [];
  wards: Ward[] = [];
  loadingWards: boolean = false;

  /* ---------- Biểu mẫu ---------- */

  companyType: string = '';
  taxCode: string = '';
  name: string = '';
  tradeName: string = '';
  tradeNameSameAsRegisteredName: boolean = false;

  website: string = '';
  noWebsite: boolean = false;

  activityFieldCodes: string[] = [];
  mainActivityCode: string = '';
  market: string = '';
  targetCustomers: string = '';

  phone: string = '';
  detailAddress: string = '';
  provinceCode: number | null = null;
  wardCode: number | null = null;
  // Biểu mẫu KHÔNG còn ô nhập toạ độ, nhưng hai trường này phải ở lại:
  // chúng nhận giá trị máy chủ trả về rồi gửi lại nguyên vẹn. Bỏ đi là mỗi
  // lần lưu gửi null, tức xoá sạch toạ độ đã có — mà app ứng viên dùng toạ
  // độ để dựng link chỉ đường tới buổi phỏng vấn.
  longitude: number | null = null;
  latitude: number | null = null;

  /**
   * Mã địa chỉ đã lưu. Gửi lại để backend sửa đúng bản ghi địa chỉ cũ thay vì
   * tạo thêm một bản mới mỗi lần lưu.
   */
  private addressId: number | null = null;

  logoFileId: number | null = null;
  logoUrl: string = '';
  noLogo: boolean = false;

  description: string = '';
  employeeBenefits: string = '';

  images: CompanyImage[] = [];

  /** Đang tải tệp nào lên. null là không có lệnh nào chạy. */
  uploading: FileKind | null = null;

  /* ---------- Xác minh giấy phép ---------- */

  company: Company | null = null;
  licenseFile: File | null = null;
  licenseName: string = '';
  submittingLicense: boolean = false;

  constructor(private http: HttpClient,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  companyService: CompanyService = new CompanyService(this.http);
  lookupService: LookupService = new LookupService(this.http);
  fileService: FileService = new FileService(this.http);

  ngOnInit(): void {
    this.loadLookups();
    this.load();
  }

  /* ---------- Đọc ---------- */

  /**
   * Đọc hồ sơ hiện có. BẮT BUỘC chạy xong trước khi cho lưu — xem lỗi số 1 ở
   * đầu tệp. Hỏng thì chặn hẳn biểu mẫu lại chứ không cho sửa trên nền trống:
   * lưu lúc đó là xoá sạch hồ sơ thật.
   */
  load(): void {
    this.loading = true;
    this.failed = false;

    this.companyService.getCompany().subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (!response.success) {
          this.failed = true;
          this.toast.error(response.message);
          return;
        }
        this.fill((response.data ?? {}) as Company);
      },
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.failed = true;
        this.toast.error(error.error?.message ?? this.translate.instant('company.loadFailed'));
      }
    });
  }

  private fill(company: Company): void {
    this.company = company;

    this.companyType = company.companyType ?? '';
    this.taxCode = company.taxCode ?? '';
    this.name = company.name ?? '';
    this.tradeName = company.tradeName ?? '';
    this.tradeNameSameAsRegisteredName = company.tradeNameSameAsRegisteredName ?? false;

    this.website = company.website ?? '';
    this.noWebsite = company.noWebsite ?? false;

    this.activityFieldCodes = [...(company.activityFieldCodes ?? [])];
    this.mainActivityCode = company.mainActivityCode ?? '';
    this.market = company.market ?? '';
    this.targetCustomers = company.targetCustomers ?? '';

    this.phone = company.phone ?? '';

    const address = company.address;
    this.addressId = address?.id ?? null;
    this.detailAddress = address?.detailAddress ?? '';
    this.longitude = address?.longitude ?? null;
    this.latitude = address?.latitude ?? null;
    this.provinceCode = address?.province?.code ?? null;

    // Phường phụ thuộc tỉnh nên phải nạp danh sách TRƯỚC rồi mới gán mã đã lưu.
    // Gọi onProvinceChange() ở đây là sai: hàm đó xoá wardCode để phục vụ lúc
    // người dùng tự đổi tỉnh.
    if (this.provinceCode) {
      this.fetchWards(this.provinceCode, () => {
        this.wardCode = address?.ward?.code ?? null;
      });
    }

    this.logoFileId = company.logoFileId ?? null;
    this.logoUrl = company.logoUrl ?? '';
    this.noLogo = company.noLogo ?? false;

    this.description = company.description ?? '';
    this.employeeBenefits = company.employeeBenefits ?? '';

    // Hai mảng đi song song: mã để gửi lên, đường dẫn để hiện ra. Ghép lại thành
    // một để xoá một ảnh không làm hai mảng lệch nhau.
    const ids = company.imageFileIds ?? [];
    const urls = company.imageUrls ?? [];
    this.images = ids.map((fileId, at) => ({fileId: fileId, url: urls[at] ?? ''}));
  }

  private loadLookups(): void {
    this.fetchLookup('COMPANY_TYPE', list => (this.companyTypes = list));
    this.fetchLookup('COMPANY_ACTIVITY', list => (this.activities = list));
    this.fetchLookup('COMPANY_MARKET', list => (this.markets = list));
    this.fetchLookup('COMPANY_TARGET_CUSTOMER', list => (this.targetCustomerOptions = list));

    this.lookupService.getProvinces().subscribe({
      next: (response: ResponseBackend) => {
        this.provinces = response.success ? (response.data ?? []) : [];
      },
      error: () => {
        this.provinces = [];
      }
    });
  }

  private fetchLookup(type: 'COMPANY_TYPE' | 'COMPANY_ACTIVITY' | 'COMPANY_MARKET' | 'COMPANY_TARGET_CUSTOMER',
                      assign: (list: Lookup[]) => void): void {
    this.lookupService.getLookup(type).subscribe({
      next: (response: ResponseBackend) => assign(response.success ? (response.data ?? []) : []),
      error: () => assign([])
    });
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
        this.toast.error(this.translate.instant('company.loadWardsFailed'));
      }
    });
  }

  /* ---------- Ngành nghề: chọn nhiều ---------- */

  isActivityPicked(code: string): boolean {
    return this.activityFieldCodes.includes(code);
  }

  toggleActivity(code: string): void {
    const at = this.activityFieldCodes.indexOf(code);
    if (at >= 0) {
      this.activityFieldCodes.splice(at, 1);
      // Bỏ đúng cái đang là ngành chính thì phải gỡ luôn, không để trỏ vào thứ
      // không còn được chọn nữa.
      if (this.mainActivityCode === code) {
        this.mainActivityCode = '';
      }
      return;
    }
    if (this.activityFieldCodes.length >= MAX_ACTIVITY_FIELDS) {
      this.toast.error(this.translate.instant('company.tooManyActivities', {max: MAX_ACTIVITY_FIELDS}));
      return;
    }
    this.activityFieldCodes.push(code);
  }

  /** Giữ nguyên mảng mục chọn của các combobox giữa các lượt kiểm tra thay đổi. */
  private combos = new ComboOptionsCache();

  private chooseOption(): ComboOption {
    return {value: '', label: this.translate.instant('company.choose')};
  }

  get companyTypeOptions(): ComboOption[] {
    const first = this.chooseOption();
    return this.combos.get('companyType', [this.companyTypes, first.label],
      () => lookupOptions(this.companyTypes, first));
  }

  get provinceOptions(): ComboOption[] {
    const choose = this.translate.instant('company.choose');
    return this.combos.get('province', [this.provinces, choose],
      () => lookupOptions(this.provinces, {value: null, label: choose}));
  }

  get wardOptions(): ComboOption[] {
    const first = this.translate.instant(this.loadingWards ? 'common.loading' : 'company.choose');
    return this.combos.get('ward', [this.wards, first],
      () => lookupOptions(this.wards, {value: null, label: first}));
  }

  /** Theo các ngành đã đánh dấu: mảng mã bị push/splice tại chỗ nên so bằng chuỗi ghép. */
  get mainActivityOptions(): ComboOption[] {
    const first = this.chooseOption();
    return this.combos.get('mainActivity', [this.activities, this.activityFieldCodes.join('\u0001'), first.label],
      () => lookupOptions(this.pickedActivities, first));
  }

  get marketOptions(): ComboOption[] {
    const first = this.chooseOption();
    return this.combos.get('market', [this.markets, first.label], () => lookupOptions(this.markets, first));
  }

  get targetCustomerComboOptions(): ComboOption[] {
    const first = this.chooseOption();
    return this.combos.get('targetCustomers', [this.targetCustomerOptions, first.label],
      () => lookupOptions(this.targetCustomerOptions, first));
  }

  /** Ngành chính chỉ chọn trong số ngành đã đánh dấu, không phải cả danh mục. */
  get pickedActivities(): Lookup[] {
    return this.activities.filter(row => this.activityFieldCodes.includes(row.code));
  }

  /* ---------- Tải tệp ---------- */

  /**
   * Logo: tải lên ngay lúc chọn, giữ lại `id`.
   *
   * Tải ngay chứ không gom tới lúc bấm Lưu, vì nếu để dồn thì một tệp hỏng sẽ
   * làm hỏng cả lượt lưu, mà lúc đó người dùng đã gõ xong cả biểu mẫu dài.
   */
  onLogoSelected(event: Event): void {
    const file = this.takeFile(event);
    if (!file || !this.isValid(file, true)) {
      return;
    }
    this.uploading = 'COMPANY_LOGO';
    this.fileService.upload(file, 'COMPANY_LOGO').subscribe({
      next: (response: ResponseBackend) => {
        this.uploading = null;
        const uploaded = this.readFile(response);
        if (!uploaded) {
          return;
        }
        this.logoFileId = uploaded.id;
        // Backend chỉ trả filePath; dựng tạm đường dẫn xem trước từ chính tệp
        // vừa chọn để khỏi phải tải lại ảnh mình vừa gửi đi.
        this.logoUrl = URL.createObjectURL(file);
      },
      error: (error: HttpErrorResponse) => this.uploadFailed(error)
    });
  }

  onImagesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';

    const room = MAX_IMAGES - this.images.length;
    if (room <= 0) {
      this.toast.error(this.translate.instant('company.tooManyImages', {max: MAX_IMAGES}));
      return;
    }
    // Cắt bớt chứ không bỏ cả lượt: chọn 12 ảnh thì nhận 10 cái đầu và nói rõ,
    // tốt hơn là từ chối sạch rồi bắt chọn lại.
    if (files.length > room) {
      this.toast.error(this.translate.instant('company.tooManyImages', {max: MAX_IMAGES}));
    }

    for (const file of files.slice(0, room)) {
      if (!this.isValid(file, true)) {
        continue;
      }
      this.uploading = 'COMPANY_COVER';
      this.fileService.upload(file, 'COMPANY_COVER').subscribe({
        next: (response: ResponseBackend) => {
          this.uploading = null;
          const uploaded = this.readFile(response);
          if (uploaded) {
            this.images = [...this.images, {fileId: uploaded.id, url: URL.createObjectURL(file)}];
          }
        },
        error: (error: HttpErrorResponse) => this.uploadFailed(error)
      });
    }
  }

  clearLogo(): void {
    this.logoFileId = null;
    this.logoUrl = '';
  }

  removeImage(index: number): void {
    this.images = this.images.filter((_, at) => at !== index);
  }

  trackByIndex(index: number): number {
    return index;
  }

  private readFile(response: ResponseBackend): UploadedFile | null {
    if (!response.success || !response.data) {
      this.toast.error(response.message);
      return null;
    }
    return response.data as UploadedFile;
  }

  private uploadFailed(error: HttpErrorResponse): void {
    this.uploading = null;
    this.toast.error(error.error?.message ?? this.translate.instant('company.uploadFailed'));
  }

  // Xoá value của input sau khi lấy tệp ra, nếu không chọn lại đúng tệp vừa rồi
  // sẽ không bắn sự kiện change nên màn hình đứng yên.
  private takeFile(event: Event): File | null {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    return file;
  }

  private isValid(file: File, imageOnly: boolean): boolean {
    const isImage = file.type.startsWith('image/');
    if (imageOnly ? !isImage : !isImage && file.type !== 'application/pdf') {
      this.toast.error(this.translate.instant(
        imageOnly ? 'company.fileNotImage' : 'company.fileNotAllowed'));
      return false;
    }
    if (file.size > MAX_FILE_SIZE) {
      this.toast.error(this.translate.instant('company.fileTooLarge', {name: file.name}));
      return false;
    }
    return true;
  }

  /* ---------- Xác minh giấy phép kinh doanh ---------- */

  get verificationStatus(): VerificationStatus {
    return this.company?.verificationStatus ?? 'NOT_SUBMITTED';
  }

  /**
   * Đang chờ duyệt thì không cho nộp chồng. Đã duyệt rồi cũng thôi — nộp lại
   * chỉ làm hồ sơ quay về trạng thái chờ.
   */
  get canSubmitLicense(): boolean {
    return this.verificationStatus === 'NOT_SUBMITTED' || this.verificationStatus === 'REJECTED';
  }

  /**
   * Trường còn thiếu trên BẢN ĐÃ LƯU, hoặc '' nếu đã đủ.
   *
   * Backend trả 400 "Company profile is incomplete" khi nộp giấy phép mà hồ sơ
   * chưa đủ, và nó xét BẢN ĐÃ LƯU chứ không xét những gì đang gõ trên biểu mẫu
   * bên dưới. Nên ở đây KHÔNG dùng firstMissing(): biểu mẫu điền kín mà chưa
   * bấm lưu thì backend vẫn từ chối, trong khi màn hình lại bảo là đủ rồi.
   */
  get savedMissing(): string {
    const saved = this.company;
    if (!saved?.companyType) {
      return 'companyType';
    }
    if (!saved.taxCode) {
      return 'taxCode';
    }
    if (!saved.name) {
      return 'name';
    }
    if (!saved.phone) {
      return 'phone';
    }
    if (!saved.activityFieldCodes?.length) {
      return 'activityFields';
    }
    if (!saved.mainActivityCode) {
      return 'mainActivity';
    }
    if (!saved.market) {
      return 'market';
    }
    if (!saved.targetCustomers) {
      return 'targetCustomers';
    }
    if (!saved.description) {
      return 'description';
    }
    if (!saved.address?.province?.code) {
      return 'province';
    }
    if (!saved.address?.ward?.code) {
      return 'ward';
    }
    if (!saved.address?.detailAddress) {
      return 'detailAddress';
    }
    return '';
  }

  onLicenseSelected(event: Event): void {
    const file = this.takeFile(event);
    if (!file || !this.isValid(file, false)) {
      return;
    }
    // Giữ nguyên tệp, chưa tải lên vội: nộp giấy phép là hai lệnh nối nhau
    // (upload rồi submit) và nó phải bắt đầu bằng một cú bấm rõ ràng, không
    // phải bằng việc lỡ tay chọn nhầm tệp.
    this.licenseFile = file;
    this.licenseName = file.name;
  }

  clearLicense(): void {
    this.licenseFile = null;
    this.licenseName = '';
  }

  /** Tải tệp lên trước, lấy mã, rồi mới nộp. Hỏng ở bước nào thì dừng ở đó. */
  submitLicense(): void {
    const file = this.licenseFile;
    if (!file || this.submittingLicense) {
      return;
    }
    // Hồ sơ chưa đủ thì backend từ chối (400). Chặn NGAY TẠI ĐÂY, trước bước
    // tải tệp lên: tải trước rồi mới biết là để lại trên máy chủ một tệp giấy
    // phép chẳng gắn vào đâu, mà người dùng thì vẫn phải chọn lại tệp từ đầu.
    const missing = this.savedMissing;
    if (missing) {
      this.toast.error(this.translate.instant('company.verifyNeedsProfile', {
        field: this.translate.instant('company.' + missing)
      }));
      return;
    }
    this.submittingLicense = true;

    this.fileService.upload(file, 'BUSINESS_REGISTRATION').subscribe({
      next: (response: ResponseBackend) => {
        const uploaded = this.readFile(response);
        if (!uploaded) {
          this.submittingLicense = false;
          return;
        }
        this.sendLicense(uploaded.id);
      },
      error: (error: HttpErrorResponse) => {
        this.submittingLicense = false;
        this.toast.error(error.error?.message ?? this.translate.instant('company.uploadFailed'));
      }
    });
  }

  private sendLicense(fileId: number): void {
    this.companyService.submitBusinessRegistration(fileId).subscribe({
      next: (response: ResponseBackend) => {
        this.submittingLicense = false;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.toast.success(response.message);
        this.clearLicense();
        // KHÔNG gọi load() ở đây. load() nạp lại cả biểu mẫu từ máy chủ, nên ai
        // đang sửa hồ sơ dở mà nộp giấy phép sẽ mất sạch những gì vừa gõ — mà
        // thẻ xác minh nằm NGAY TRÊN biểu mẫu nên chuyện đó rất dễ xảy ra. Bản
        // trả về đã mang đủ lần nộp vừa rồi; chỉ vá vào đúng chỗ cần.
        this.applyVerification(response.data as CompanyVerificationRequest);
      },
      error: (error: HttpErrorResponse) => {
        this.submittingLicense = false;

        // 409: đã có một lần nộp đang chờ duyệt — tức tình trạng trên màn hình
        // đã cũ (nộp ở tab khác, hoặc để trang mở quá lâu). Sửa lại cho đúng
        // chứ không chỉ báo lỗi rồi để nguyên nút "Nộp" mời bấm tiếp.
        if (error.status === 409) {
          this.clearLicense();
          if (this.company) {
            this.company.verificationStatus = 'PENDING';
          }
          this.toast.error(error.error?.message
            ?? this.translate.instant('company.verifyAlreadyPending'));
          return;
        }
        this.toast.error(error.error?.message ?? this.translate.instant('company.submitFailed'));
      }
    });
  }

  /**
   * Vá kết quả một lần nộp vào hồ sơ đang giữ trong màn hình.
   *
   * Tình trạng của DOANH NGHIỆP và tình trạng của LẦN NỘP là hai thang khác
   * nhau: lần nộp có APPROVED, còn doanh nghiệp thì là VERIFIED. Nộp xong gần
   * như luôn là chờ duyệt, nhưng cứ suy từ bản trả về chứ không ghim cứng
   * PENDING — ngày nào backend tự duyệt được thì màn hình không nói sai.
   */
  private applyVerification(request: CompanyVerificationRequest | null): void {
    if (!this.company) {
      return;
    }
    if (request) {
      this.company.latestVerificationRequest = request;
    }
    if (request?.status === 'APPROVED') {
      this.company.verificationStatus = 'VERIFIED';
    } else if (request?.status === 'REJECTED') {
      this.company.verificationStatus = 'REJECTED';
    } else {
      this.company.verificationStatus = 'PENDING';
    }
  }

  /* ---------- Lưu ---------- */

  OnSubmit(): void {
    // Chưa đọc được bản hiện có thì KHÔNG cho gửi: PUT thay cả bản ghi, gửi lúc
    // này là lấy biểu mẫu trống đè lên hồ sơ thật.
    if (this.loading || this.failed || this.saving) {
      return;
    }
    const missing = this.firstMissing();
    if (missing) {
      this.toast.error(this.translate.instant('company.required', {
        field: this.translate.instant('company.' + missing)
      }));
      return;
    }
    this.saving = true;

    const request: UpdateCompany = {
      companyType: this.companyType,
      taxCode: this.taxCode.trim(),
      name: this.name.trim(),
      tradeName: this.tradeNameSameAsRegisteredName ? this.name.trim() : this.tradeName.trim(),
      tradeNameSameAsRegisteredName: this.tradeNameSameAsRegisteredName,
      website: this.noWebsite ? '' : this.website.trim(),
      noWebsite: this.noWebsite,
      activityFieldCodes: this.activityFieldCodes,
      mainActivityCode: this.mainActivityCode,
      market: this.market,
      targetCustomers: this.targetCustomers,
      phone: this.phone.trim(),
      address: {
        id: this.addressId,
        detailAddress: this.detailAddress.trim(),
        provinceCode: this.provinceCode,
        wardCode: this.wardCode,
        longitude: this.longitude,
        latitude: this.latitude
      },
      logoFileId: this.noLogo ? null : this.logoFileId,
      noLogo: this.noLogo,
      description: this.description.trim(),
      employeeBenefits: this.employeeBenefits.trim(),
      imageFileIds: this.images.map(image => image.fileId)
    };

    this.companyService.updateCompanyInfo(request).subscribe({
      next: (response: ResponseBackend) => {
        this.saving = false;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.toast.success(response.message);
        // Lệnh trả về bản vừa lưu; nạp lại để mã tệp và mã địa chỉ backend sinh
        // ra có mặt trong biểu mẫu, nếu không lần lưu sau lại tạo thêm bản mới.
        if (response.data) {
          this.fill(response.data as Company);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.saving = false;
        this.toast.error(error.error?.message ?? this.translate.instant('company.saveFailed'));
      }
    });
  }

  /**
   * Trường bắt buộc đầu tiên còn trống, hoặc chuỗi rỗng nếu đã đủ.
   *
   * Kiểm ở đây chứ không chỉ dựa vào `required` của trình duyệt: ngành nghề,
   * tỉnh và phường không phải ô nhập chữ nên `required` không với tới, mà thiếu
   * chúng thì backend trả 400 với một câu tiếng Anh chung chung.
   */
  private firstMissing(): string {
    if (!this.companyType) {
      return 'companyType';
    }
    if (!this.taxCode.trim()) {
      return 'taxCode';
    }
    if (!this.name.trim()) {
      return 'name';
    }
    if (!this.phone.trim()) {
      return 'phone';
    }
    if (!this.activityFieldCodes.length) {
      return 'activityFields';
    }
    if (!this.mainActivityCode) {
      return 'mainActivity';
    }
    if (!this.market) {
      return 'market';
    }
    if (!this.targetCustomers) {
      return 'targetCustomers';
    }
    if (!this.provinceCode) {
      return 'province';
    }
    if (!this.wardCode) {
      return 'ward';
    }
    if (!this.detailAddress.trim()) {
      return 'detailAddress';
    }
    if (!this.description.trim()) {
      return 'description';
    }
    return '';
  }

  /* ---------- Đổi dữ liệu thành chữ đọc được ---------- */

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
