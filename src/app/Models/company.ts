// Hồ sơ doanh nghiệp — employer/company.
//
// Tên trường lấy từ OpenAPI (CompanyResponse / UpdateCompanyRequest), không
// phải suy đoán. Bản cũ của màn này gửi `logoUrl`, `imageUrls` và
// `tradeLicenseUrl` — KHÔNG trường nào trong ba có thật trong schema, nên ảnh
// gửi lên bị backend bỏ đi mà màn hình vẫn báo lưu thành công.
//
// Hai điều phải nhớ:
//   1. ĐỌC và GHI khác hình dạng nhau. Đọc về thì ảnh là `logoUrl`/`imageUrls`
//      (đường dẫn để hiện ra), địa chỉ là `province`/`ward` lồng nhau; ghi lên
//      thì ảnh là `logoFileId`/`imageFileIds` (mã tệp) và địa chỉ là
//      `provinceCode`/`wardCode` phẳng. Đừng gửi thẳng thứ vừa đọc về.
//   2. PUT THAY CẢ BẢN GHI, không vá từng trường. Thiếu trường nào là trường
//      đó mất. Vì vậy màn hình BẮT BUỘC đọc bản hiện có trước khi cho sửa.

import {PostAddressResponse} from './post';

/** Loại hình doanh nghiệp. Danh mục chữ hiển thị lấy từ lookups/COMPANY_TYPE. */
export type CompanyType =
  | 'ENTERPRISE'
  | 'LIMITED_LIABILITY_COMPANY'
  | 'SINGLE_MEMBER_LLC'
  | 'MULTI_MEMBER_LLC'
  | 'JOINT_STOCK_COMPANY'
  | 'PARTNERSHIP_COMPANY'
  | 'PRIVATE_ENTERPRISE'
  | 'BUSINESS_HOUSEHOLD'
  | 'COOPERATIVE';

/** Tình trạng xác minh giấy phép kinh doanh. */
export type VerificationStatus = 'NOT_SUBMITTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';

/** Tình trạng của một lần nộp giấy phép. */
export type VerificationRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

/** Một lần nộp giấy phép kinh doanh để xác minh. */
export interface CompanyVerificationRequest {
  id?: number;
  companyId?: number;
  businessRegistrationDocumentFileId?: number;
  businessRegistrationDocumentUrl?: string;
  status?: VerificationRequestStatus;
  submittedAt?: string;
  reviewedAt?: string;
  /** Quản trị viên từ chối vì lý do gì. Phải hiện ra để còn nộp lại cho đúng. */
  rejectionReason?: string;
  reviewerUserId?: number;
  reviewerName?: string;
  note?: string;
}

/** Hồ sơ doanh nghiệp ĐỌC VỀ từ GET employer/company. */
export interface Company {
  id?: number;
  ownerUserId?: number;

  companyType?: CompanyType;
  taxCode?: string;
  name?: string;
  tradeName?: string;
  tradeNameSameAsRegisteredName?: boolean;

  website?: string;
  noWebsite?: boolean;

  activityFieldCodes?: string[];
  mainActivityCode?: string;
  market?: string;
  targetCustomers?: string;

  phone?: string;
  /** Tỉnh và phường lồng trong đây; lúc ghi lên lại phải tách thành mã phẳng. */
  address?: PostAddressResponse;

  /** Mã tệp để gửi lại khi lưu. */
  logoFileId?: number;
  /** Đường dẫn để hiện ra màn hình. KHÔNG gửi trường này lên. */
  logoUrl?: string;
  noLogo?: boolean;

  description?: string;
  employeeBenefits?: string;

  imageFileIds?: number[];
  /** Đường dẫn để hiện ra màn hình. KHÔNG gửi trường này lên. */
  imageUrls?: string[];

  verificationStatus?: VerificationStatus;
  latestVerificationRequest?: CompanyVerificationRequest;
}

/**
 * Thân gửi lên PUT employer/company.
 *
 * Mười trường backend bắt buộc: companyType, taxCode, name, phone, market,
 * targetCustomers, mainActivityCode, activityFieldCodes, description, address.
 * Thiếu một trong mười là 400, kể cả khi chỉ định sửa mỗi số điện thoại.
 */
export interface UpdateCompany {
  companyType: string;
  taxCode: string;
  name: string;
  tradeName?: string;
  tradeNameSameAsRegisteredName?: boolean;

  website?: string;
  noWebsite?: boolean;

  activityFieldCodes: string[];
  mainActivityCode: string;
  market: string;
  targetCustomers: string;

  phone: string;
  address: {
    id?: number | null;
    detailAddress: string;
    provinceCode: number | null;
    wardCode: number | null;
    longitude?: number | null;
    latitude?: number | null;
  };

  logoFileId?: number | null;
  noLogo?: boolean;

  description: string;
  employeeBenefits?: string;

  imageFileIds?: number[];
}

/** Tệp đã tải lên, trả về từ POST files/upload. */
export interface UploadedFile {
  id: number;
  filePath?: string;
  type?: string;
  fileName?: string;
  key?: string;
}

/** Giới hạn tệp của backend, từ GET files/limits. */
export interface FileLimits {
  maxFileSize?: number;
  maxFiles?: number;
  allowedTypes?: string[];
}
