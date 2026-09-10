// Kiểu trả về chuẩn của backend, giữ nguyên như dự án cũ.
export interface ResponseBackend {
  data: any;
  statusCode: number;
  message: string;
  success: boolean;
}
