// Danh mục dùng chung lấy từ API lookups/{type}.

export interface Lookup {
  id: number;
  type: string;
  code: string;
  name: string;
  description: string | null;
  displayOrder: number;
}

export type LookupType =
  | 'COMPANY_ACTIVITY'
  | 'COMPANY_TYPE'
  | 'COMPANY_MARKET'
  | 'COMPANY_TARGET_CUSTOMER'
  | 'POST_SKILL'
  | 'POST_BENEFIT'
  | 'POST_JOB_POSITION'
  | 'POST_EXPERIENCE_LEVEL'
  /** Lý do từ chối hồ sơ ứng tuyển. */
  | 'APPLICATION_REJECTION_REASON';

/* ---------- Đơn vị hành chính: addresses/provinces và .../wards ---------- */

// Hai API này KHÔNG đi qua lookups/{type} nên hình dạng khác hẳn Lookup: khoá
// là `code` kiểu số chứ không phải `code` kiểu chuỗi, và không có `id`.
export interface AdministrativeUnit {
  code: number;
  name: string;
  /** Backend đang trả chuỗi rỗng cho mọi bản ghi — đừng hiển thị trường này. */
  nameEn: string;
  /** Ví dụ: 'Tỉnh', 'Thành phố Trung ương', 'Phường'. */
  divisionType: string;
}

export type Province = AdministrativeUnit;

export interface Ward extends AdministrativeUnit {
  provinceCode: number;
}
