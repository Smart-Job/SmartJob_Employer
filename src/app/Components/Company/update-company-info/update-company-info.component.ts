import { CommonModule } from '@angular/common';
import { HttpClient, HttpClientModule, HttpErrorResponse } from '@angular/common/http';
import { Component, Input } from '@angular/core';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { EndPageComponent } from '../../Share/end-page/end-page.component';
import { MenuComponent } from '../../Share/menu/menu.component';
import { CompanyService } from '../../../Services/companyService';
import { Router } from '@angular/router';
import { ToastService } from '../../../Services/toastService';

@Component({
  selector: 'app-update-company-info',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, HttpClientModule, CommonModule, TranslateModule, MenuComponent, EndPageComponent],
  templateUrl: './update-company-info.component.html',
  styleUrl: './update-company-info.component.scss'
})
export class UpdateCompanyInfoComponent {
  constructor(private http: HttpClient,
    private router: Router,
    private translate: TranslateService,
    private toast: ToastService) {
  }

  code: number = 0;
  message: string = '';
  data: any = null;

  @Input() companyName: string = '';
  @Input() companyType: string = '';
  @Input() taxCode: string = '';
  @Input() name: string = '';
  @Input() tradeName: string = '';
  @Input() tradeNameSameAsRegisteredName: boolean = false;
  @Input() tradeLicenseUrl: string = '';
  @Input() website: string = '';
  @Input() noWebsite: boolean = false;
  @Input() activityFieldCodes: string[] = [];
  @Input() mainActivityCode: string = '';
  @Input() market: string = '';
  @Input() targetCustomers: string = '';
  @Input() phone: string = '';
  @Input() address: {
    id: number | null;
    detailAddress: string;
    provinceCode: number | null;
    wardCode: number | null;
    longitude: number | null;
    latitude: number | null;
  } = {
      id: null,
      detailAddress: '',
      provinceCode: null,
      wardCode: null,
      longitude: null,
      latitude: null,
    };
  @Input() logoUrl: string = '';
  @Input() noLogo: boolean = false;
  @Input() description: string = '';
  @Input() employeeBenefits: string = '';
  @Input() imageUrls: string[] = [];
  companyService: CompanyService = new CompanyService(this.http);

  // activityFieldCodes la mang, ma o nhap text chi tra ve chuoi. Cap
  // getter/setter nay lam cau noi: hien thi thi noi bang dau phay, go xong thi
  // tach lai thanh mang. Bo di khi co API danh muc nganh nghe va thay o nhap
  // bang mot control chon nhieu.
  get activityFieldCodesText(): string {
    return this.activityFieldCodes.join(', ');
  }

  set activityFieldCodesText(value: string) {
    this.activityFieldCodes = value
      .split(',')
      .map(code => code.trim())
      .filter(code => code.length > 0);
  }

  /* ---------- Tải ảnh lên ---------- */

  // Ảnh được mã hoá base64 rồi nhét thẳng vào chính các trường chuỗi của
  // payload (logoUrl / tradeLicenseUrl / imageUrls), nên KHÔNG đổi gì trong
  // UpdateCompanyRequest. Đổi lại là mỗi tệp phình thêm khoảng một phần ba khi
  // chuyển sang base64, vì vậy phải chặn dung lượng ngay từ đây.
  private readonly MAX_FILE_SIZE = 5 * 1024 * 1024;

  // Tên tệp giấy phép, chỉ để hiện ra màn hình. Chuỗi base64 không mang tên
  // tệp theo nên không lấy lại được sau khi mã hoá.
  tradeLicenseName: string = '';

  async onLogoSelected(event: Event): Promise<void> {
    const file = this.takeFile(event);
    if (file && this.isValid(file, true)) {
      this.logoUrl = await this.toBase64(file);
    }
  }

  async onLicenseSelected(event: Event): Promise<void> {
    const file = this.takeFile(event);
    if (file && this.isValid(file, false)) {
      this.tradeLicenseUrl = await this.toBase64(file);
      this.tradeLicenseName = file.name;
    }
  }

  async onImagesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';

    for (const file of files) {
      if (this.isValid(file, true)) {
        this.imageUrls = [...this.imageUrls, await this.toBase64(file)];
      }
    }
  }

  clearLogo(): void {
    this.logoUrl = '';
  }

  clearLicense(): void {
    this.tradeLicenseUrl = '';
    this.tradeLicenseName = '';
  }

  removeImageUrl(index: number): void {
    this.imageUrls = this.imageUrls.filter((_, i) => i !== index);
  }

  trackByIndex(index: number): number {
    return index;
  }

  // Xoa value cua input sau khi lay tep ra, neu khong chon lai dung tep vua
  // roi se khong ban su kien change nen man hinh dung yen.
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
    if (file.size > this.MAX_FILE_SIZE) {
      this.toast.error(this.translate.instant('company.fileTooLarge', {name: file.name}));
      return false;
    }
    return true;
  }

  private toBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  OnSubmit() {
    const updateCompanyRequest = {
      companyType: this.companyType,
      taxCode: this.taxCode,
      name: this.name,
      tradeName: this.tradeName,
      tradeNameSameAsRegisteredName: this.tradeNameSameAsRegisteredName,
      tradeLicenseUrl: this.tradeLicenseUrl,
      website: this.website,
      noWebsite: this.noWebsite,
      activityFieldCodes: this.activityFieldCodes,
      mainActivityCode: this.mainActivityCode,
      market: this.market,
      targetCustomers: this.targetCustomers,
      phone: this.phone,
      address: this.address,
      logoUrl: this.logoUrl,
      noLogo: this.noLogo,
      description: this.description,
      employeeBenefits: this.employeeBenefits,
      imageUrls: this.imageUrls
    };
    this.companyService.updateCompanyInfo(updateCompanyRequest).subscribe(
      (response: any) => {
        this.message = response.message;
        this.code = response.statusCode;
        if (response.success) {
          this.toast.success(response.message);
          // Chua co man hinh nao de di tiep sau khi luu, nen o lai day.
          // Trang home da bi xoa, dung tro lai route do nua.
        } else {
          this.toast.error(response.message);
        }
      },
      (error: HttpErrorResponse) => {
        this.toast.error(
          error.error?.message ?? this.translate.instant('login.failed')
        );
      }
    )
  }
}
