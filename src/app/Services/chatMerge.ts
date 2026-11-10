// Các hàm thuần của chat: dựng địa chỉ WebSocket, sinh UUID, gộp tin nhắn.
// Tách khỏi ChatService để kiểm được mà không cần socket hay HttpClient.

import {ChatItem, ChatMessage} from '../Models/chat';

/**
 * Địa chỉ WebSocket suy ra LÚC CHẠY từ API_URL.
 *
 * Không đặt cứng host: Dockerfile thay API_URL bằng chỗ giữ chỗ lúc build và
 * docker-entrypoint.sh điền host thật lúc container khởi động, nên chỉ có
 * API_URL mới biết backend đang ở đâu.
 *
 *   https://api.phhjob.click/api/v1/  ->  wss://api.phhjob.click/ws/chat
 *   http://localhost:8080/api/v1/     ->  ws://localhost:8080/ws/chat
 *
 * Đường dẫn là /ws/chat, KHÔNG có /api/v1. API_URL dạng tương đối thì lấy
 * theo trang đang mở.
 */
export function chatSocketUrl(apiUrl: string, base?: string): string {
  const fallback = base ?? (typeof location !== 'undefined' ? location.href : 'http://localhost/');
  const url = new URL(apiUrl, fallback);
  const protocol = url.protocol === 'https:' ? 'wss:' : url.protocol === 'http:' ? 'ws:' : url.protocol;
  const path = url.pathname.replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
  return protocol + '//' + url.host + path + '/ws/chat';
}

/** UUID v4 cho clientMessageId. randomUUID chỉ có trên HTTPS/localhost. */
export function newClientMessageId(): string {
  const c: Crypto | undefined = typeof crypto !== 'undefined' ? crypto : undefined;
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-'
    + hex.slice(16, 20) + '-' + hex.slice(20);
}

function sameKey(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}

export function itemFromMessage(message: ChatMessage): ChatItem {
  return {
    key: 'm' + message.id,
    id: message.id,
    sequence: message.sequence,
    conversationId: message.conversationId,
    senderId: message.senderId,
    clientMessageId: message.clientMessageId ?? null,
    content: message.content,
    createdAt: message.createdAt,
    status: 'sent'
  };
}

/**
 * Tin đã lưu xếp theo sequence; tin còn tạm (pending/failed/rejected) đứng
 * sau cùng, giữ thứ tự lúc người dùng bấm gửi.
 */
export function sortItems(items: ChatItem[]): ChatItem[] {
  const sent = items.filter(item => item.status === 'sent')
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
  const local = items.filter(item => item.status !== 'sent');
  return [...sent, ...local];
}

/**
 * Gộp tin từ REST hoặc WebSocket vào danh sách đang hiện.
 *
 *   - Trùng id: thay bản cũ, không thêm dòng mới.
 *   - Chưa có id nhưng khớp clientMessageId của một bong bóng tạm: bong bóng
 *     đó trở thành tin đã lưu (cùng một tin, POST và WS chỉ hiện MỘT lần).
 *   - Còn lại: thêm vào.
 *
 * Không bao giờ bỏ tin đang có: socket ngắt hay REST lỗi không được xoá lịch sử.
 */
export function mergeMessages(items: ChatItem[], incoming: ChatMessage[]): ChatItem[] {
  if (!incoming.length) {
    return items;
  }
  const next = [...items];
  for (const message of incoming) {
    if (!message || typeof message.id !== 'number') {
      continue;
    }
    const fresh = itemFromMessage(message);
    let at = next.findIndex(item => item.id === message.id);
    if (at < 0) {
      at = next.findIndex(item => item.status !== 'sent' && sameKey(item.clientMessageId, message.clientMessageId));
    }
    if (at >= 0) {
      next[at] = fresh;
    } else {
      next.push(fresh);
    }
  }
  return sortItems(next);
}

/**
 * Tiến con trỏ "đã đồng bộ liền mạch" từ `from` lên chừng nào còn gặp
 * sequence kế tiếp. Gặp lỗ hổng thì dừng — chỗ đó phải tải bù bằng REST.
 */
export function contiguousThrough(items: ChatItem[], from: number): number {
  const have = new Set<number>();
  for (const item of items) {
    if (item.status === 'sent' && item.sequence !== null) {
      have.add(item.sequence);
    }
  }
  let through = from;
  while (have.has(through + 1)) {
    through++;
  }
  return through;
}

/** Sequence lớn nhất đang hiện, 0 nếu chưa có tin nào đã lưu. */
export function lastSentSequence(items: ChatItem[]): number {
  let max = 0;
  for (const item of items) {
    if (item.status === 'sent' && item.sequence !== null && item.sequence > max) {
      max = item.sequence;
    }
  }
  return max;
}

/** Sequence nhỏ nhất đang hiện, null nếu chưa có. */
export function firstSentSequence(items: ChatItem[]): number | null {
  let min: number | null = null;
  for (const item of items) {
    if (item.status === 'sent' && item.sequence !== null && (min === null || item.sequence < min)) {
      min = item.sequence;
    }
  }
  return min;
}
