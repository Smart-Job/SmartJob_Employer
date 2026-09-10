import {Injectable, signal} from '@angular/core';
import {Toast, ToastType} from '../Models/toast';

// Lỗi cần đọc kỹ hơn nên để lâu hơn thông báo thành công.
const DEFAULT_DURATION: Record<ToastType, number> = {
  success: 4000,
  info: 4000,
  warning: 6000,
  error: 6000
};

// Phải khớp với thời lượng animation .toast--leaving trong toast.component.scss.
const EXIT_MS = 220;

/**
 * Thông báo dùng chung cho toàn ứng dụng, thay cho alert().
 *
 * Phải là service singleton (providedIn: 'root') chứ không phải class tự new
 * như UserService: mọi màn hình đẩy thông báo vào CÙNG một danh sách, và chỉ
 * có duy nhất một <app-toast> trong app.component đọc danh sách đó ra.
 *
 * Cách dùng trong component:
 *   constructor(private toast: ToastService) {}
 *
 *   this.toast.success('Đăng ký thành công');
 *   this.toast.error('Dữ liệu không hợp lệ', ['Mật khẩu phải từ 8 ký tự']);
 *   this.toast.info('Đang xử lý...', [], 0);   // 0 = không tự tắt
 */
@Injectable({providedIn: 'root'})
export class ToastService {
  private nextId = 1;
  private timers = new Map<number, ReturnType<typeof setTimeout>>();
  // Thời gian còn lại và mốc bắt đầu, để rê chuột vào thì dừng đếm ngược
  // rồi chạy tiếp đúng chỗ đã dừng khi bỏ chuột ra.
  private remaining = new Map<number, number>();
  private startedAt = new Map<number, number>();

  /** Component thông báo đọc signal này để vẽ ra màn hình. */
  readonly toasts = signal<Toast[]>([]);

  success(message: string, details: string[] = [], duration?: number): number {
    return this.show('success', message, details, duration);
  }

  error(message: string, details: string[] = [], duration?: number): number {
    return this.show('error', message, details, duration);
  }

  warning(message: string, details: string[] = [], duration?: number): number {
    return this.show('warning', message, details, duration);
  }

  info(message: string, details: string[] = [], duration?: number): number {
    return this.show('info', message, details, duration);
  }

  /** Trả về id để gọi dismiss() thủ công nếu cần. */
  show(type: ToastType, message: string, details: string[] = [], duration?: number): number {
    const id = this.nextId++;
    const toast: Toast = {
      id,
      type,
      message,
      details,
      duration: duration ?? DEFAULT_DURATION[type],
      leaving: false
    };

    this.toasts.update(list => [...list, toast]);
    this.startTimer(id, toast.duration);
    return id;
  }

  /** Rê chuột vào: dừng đếm ngược để người dùng kịp đọc. */
  pause(id: number): void {
    const timer = this.timers.get(id);
    if (!timer) {
      return;
    }
    clearTimeout(timer);
    this.timers.delete(id);

    const started = this.startedAt.get(id) ?? Date.now();
    const left = (this.remaining.get(id) ?? 0) - (Date.now() - started);
    this.remaining.set(id, Math.max(left, 0));
  }

  /** Bỏ chuột ra: chạy tiếp phần thời gian còn lại, không đếm lại từ đầu. */
  resume(id: number): void {
    if (this.timers.has(id)) {
      return;
    }
    const left = this.remaining.get(id) ?? 0;
    if (left > 0) {
      this.startTimer(id, left);
    }
  }

  dismiss(id: number): void {
    this.clearTimer(id);

    const toast = this.toasts().find(item => item.id === id);
    if (!toast || toast.leaving) {
      // Đã đang biến mất rồi thì bỏ qua, tránh hẹn giờ gỡ hai lần.
      return;
    }

    // Bật cờ trước để chạy animation biến mất, gỡ khỏi danh sách sau.
    this.toasts.update(list =>
      list.map(item => (item.id === id ? {...item, leaving: true} : item)));

    setTimeout(() => {
      this.toasts.update(list => list.filter(item => item.id !== id));
    }, EXIT_MS);
  }

  clear(): void {
    this.toasts().forEach(toast => this.clearTimer(toast.id));
    this.toasts.set([]);
  }

  private startTimer(id: number, ms: number): void {
    if (ms <= 0) {
      return;
    }
    this.remaining.set(id, ms);
    this.startedAt.set(id, Date.now());
    this.timers.set(id, setTimeout(() => this.dismiss(id), ms));
  }

  private clearTimer(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
    }
    this.timers.delete(id);
    this.remaining.delete(id);
    this.startedAt.delete(id);
  }
}
