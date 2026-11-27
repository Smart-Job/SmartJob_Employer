// Kiểu trả về chuẩn của backend, giữ nguyên như dự án cũ.
export interface ResponseBackend<T = unknown> {
  data: T;
  statusCode: number;
  message: string;
  success: boolean;
}
