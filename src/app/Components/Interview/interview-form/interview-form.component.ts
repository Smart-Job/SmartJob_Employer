// Biểu mẫu đặt / dời lịch phỏng vấn, dùng chung cho hai nơi:
//   - màn chi tiết hồ sơ ứng tuyển, để đặt buổi đầu tiên hoặc vòng tiếp theo
//   - màn chi tiết buổi phỏng vấn, để sửa hoặc dời giờ
//
// Cùng một thân `InterviewRequest`, nên tách ra đây thay vì chép hai bản — nhất
// là phần địa chỉ tỉnh/phường, thứ không ai muốn giữ đồng bộ ở hai chỗ.
//
// Component này KHÔNG tự gọi API: nó dựng xong thân rồi bắn ra ngoài. Hai nơi
// gọi hai lệnh khác nhau (POST tạo mới, PUT sửa) và xử lý lỗi theo cách khác
// nhau, nên việc gọi để bên gọi lo.

import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {Interview, InterviewRequest, InterviewType} from '../../../Models/interview';
import {Province, Ward} from '../../../Models/lookup';
import {ResponseBackend} from '../../../Models/response';
import {LookupService} from '../../../Services/lookupService';
import {ToastService} from '../../../Services/toastService';
import {DatePickerComponent} from '../../Share/date-picker/date-picker.component';
import {ComboboxComponent, ComboOption} from '../../Share/combobox/combobox.component';
import {ComboOptionsCache, lookupOptions} from '../../Share/combobox/combo-options';

/** Thời lượng hay dùng. Backend nhận 15..240 nên vẫn cho gõ số bất kỳ. */
const COMMON_DURATIONS = [30, 45, 60, 90];

@Component({
  selector: 'app-interview-form',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, DatePickerComponent, ComboboxComponent],
  templateUrl: './interview-form.component.html',
  styleUrl: './interview-form.component.scss'
})
export class InterviewFormComponent implements OnInit {

  /** Có buổi là đang sửa, không có là đặt mới. */
  @Input() interview: Interview | null = null;

  /** Đang có lệnh gửi đi — bên gọi bật cờ này để khoá nút. */
  @Input() saving: boolean = false;

  /**
   * Backend báo giờ này trùng buổi khác. Bên gọi bật lên khi nhận 409, lúc đó
   * biểu mẫu hiện thêm một nút "vẫn đặt giờ này".
   */
  @Input() conflict: boolean = false;

  @Output() save = new EventEmitter<InterviewRequest>();
  @Output() cancel = new EventEmitter<void>();

  readonly durations: readonly number[] = COMMON_DURATIONS;

  type: InterviewType = 'ONLINE';
  roundTitle: string = '';
  /** Chuỗi của <input type="datetime-local">, giờ địa phương không kèm múi giờ. */
  startsAt: string = '';
  durationMinutes: number = 60;
  contactInfo: string = '';
  noteForCandidate: string = '';

  detailAddress: string = '';
  provinceCode: number | null = null;
  wardCode: number | null = null;
  private addressId: number | null = null;

  provinces: Province[] = [];
  wards: Ward[] = [];

  /** Giữ nguyên mảng mục chọn của các combobox giữa các lượt kiểm tra thay đổi. */
  private combos = new ComboOptionsCache();

  get provinceOptions(): ComboOption[] {
    const choose = this.translate.instant('ivForm.choose');
    return this.combos.get('province', [this.provinces, choose],
      () => lookupOptions(this.provinces, {value: null, label: choose}));
  }

  get wardOptions(): ComboOption[] {
    const first = this.translate.instant(this.loadingWards ? 'common.loading' : 'ivForm.choose');
    return this.combos.get('ward', [this.wards, first],
      () => lookupOptions(this.wards, {value: null, label: first}));
  }
  loadingWards: boolean = false;

  constructor(private http: HttpClient,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  lookupService: LookupService = new LookupService(this.http);

  ngOnInit(): void {
    this.loadProvinces();
    if (this.interview) {
      this.fill(this.interview);
    }
  }

  private fill(interview: Interview): void {
    this.type = interview.type ?? 'ONLINE';
    this.roundTitle = interview.roundTitle ?? '';
    this.startsAt = toLocalInput(interview.scheduledAt);
    this.durationMinutes = interview.durationMinutes ?? 60;
    this.contactInfo = interview.contactInfo ?? '';
    this.noteForCandidate = interview.noteForCandidate ?? '';

    const address = interview.address;
    this.addressId = address?.id ?? null;
    this.detailAddress = address?.detailAddress ?? '';
    this.provinceCode = address?.province?.code ?? null;

    // Phường phụ thuộc tỉnh: nạp danh sách TRƯỚC rồi mới gán mã đã lưu.
    if (this.provinceCode) {
      this.fetchWards(this.provinceCode, () => {
        this.wardCode = address?.ward?.code ?? null;
      });
    }
  }

  private loadProvinces(): void {
    this.lookupService.getProvinces().subscribe({
      next: (response: ResponseBackend) => {
        this.provinces = response.success ? (response.data ?? []) : [];
      },
      error: () => {
        this.provinces = [];
      }
    });
  }

  onProvinceChange(): void {
    this.wardCode = null;
    this.wards = [];
    if (this.provinceCode) {
      this.fetchWards(this.provinceCode);
    }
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
        this.toast.error(this.translate.instant('ivForm.loadWardsFailed'));
      }
    });
  }

  /** Chuyển sang trực tuyến thì phần địa chỉ không còn nghĩa gì, nhưng GIỮ chữ
   *  đã gõ: đổi nhầm rồi đổi lại mà mất sạch địa chỉ thì rất bực. Lúc gửi đi
   *  thì interviewService tự bỏ address cho buổi ONLINE. */
  pickType(type: InterviewType): void {
    this.type = type;
  }

  /** Buổi đầu tiên không nên đặt vào quá khứ. Chặn ngay ở ô nhập. */
  get minStart(): string {
    return toLocalInput(new Date().toISOString());
  }

  get isEdit(): boolean {
    return !!this.interview;
  }

  /**
   * Trường bắt buộc đầu tiên còn thiếu, hoặc rỗng nếu đã đủ.
   *
   * Kiểm ở đây vì ô chọn tỉnh/phường không phải ô nhập chữ nên `required` của
   * trình duyệt không với tới, mà thiếu chúng thì backend trả 400.
   */
  private firstMissing(): string {
    if (!this.startsAt) {
      return 'startsAt';
    }
    if (!this.durationMinutes || this.durationMinutes < 15 || this.durationMinutes > 240) {
      return 'duration';
    }
    if (this.type === 'ONSITE') {
      if (!this.provinceCode) {
        return 'province';
      }
      if (!this.wardCode) {
        return 'ward';
      }
      if (!this.detailAddress.trim()) {
        return 'detailAddress';
      }
    }
    return '';
  }

  onSubmit(force: boolean = false): void {
    if (this.saving) {
      return;
    }
    const missing = this.firstMissing();
    if (missing) {
      this.toast.error(this.translate.instant('ivForm.required', {
        field: this.translate.instant('ivForm.' + missing)
      }));
      return;
    }

    // datetime-local cho ra giờ ĐỊA PHƯƠNG không kèm múi giờ. new Date() đọc nó
    // theo múi giờ máy, rồi toISOString() đổi sang UTC — đúng thứ backend chờ.
    // Ghép chuỗi thủ công rồi gắn 'Z' vào là sai lệch đúng bằng múi giờ.
    const when = new Date(this.startsAt);
    if (isNaN(when.getTime())) {
      this.toast.error(this.translate.instant('ivForm.badTime'));
      return;
    }

    this.save.emit({
      type: this.type,
      scheduledAt: when.toISOString(),
      durationMinutes: Number(this.durationMinutes),
      roundTitle: this.roundTitle.trim(),
      address: this.type === 'ONSITE' ? {
        id: this.addressId,
        detailAddress: this.detailAddress.trim(),
        provinceCode: this.provinceCode,
        wardCode: this.wardCode
      } : null,
      contactInfo: this.contactInfo.trim(),
      noteForCandidate: this.noteForCandidate.trim(),
      confirmConflict: force
    });
  }

  onCancel(): void {
    if (!this.saving) {
      this.cancel.emit();
    }
  }
}

/**
 * Đổi mốc ISO sang chuỗi mà <input type="datetime-local"> hiểu.
 *
 * KHÔNG cắt chuỗi từ toISOString(): chuỗi đó là giờ UTC, nhét thẳng vào ô nhập
 * thì người dùng thấy lệch đúng bằng múi giờ của họ (Việt Nam là 7 tiếng). Phải
 * đọc từng phần theo giờ địa phương.
 */
function toLocalInput(value?: string): string {
  if (!value) {
    return '';
  }
  const time = new Date(value);
  if (isNaN(time.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return time.getFullYear() + '-' + pad(time.getMonth() + 1) + '-' + pad(time.getDate())
    + 'T' + pad(time.getHours()) + ':' + pad(time.getMinutes());
}
