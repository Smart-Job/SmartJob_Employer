// Chat giữa nhà tuyển dụng và ứng viên — đúng hình dạng record của module BE
// org.backend.chat (ChatModels.java). Năm API REST trả nội dung ở response.data.

export interface ChatMessage {
  id: number;
  conversationId: number;
  sequence: number;
  senderId: number;
  clientMessageId: string | null;
  content: string;
  /** UTC ISO-8601. */
  createdAt: string;
}

export interface ChatConversation {
  id: number;
  companyId: number;
  companyName: string;
  sourceApplicationId: number;
  peerId: number;
  peerName: string;
  peerRole: string;
  peerAvatarFileId: number | null;
  peerOnline: boolean;
  lastSequence: number;
  myReadSequence: number;
  peerReadSequence: number;
  unreadCount: number;
  /** Hội thoại mới mở có thể null hoặc thiếu hẳn trường này. */
  lastMessage?: ChatMessage | null;
  createdAt: string;
  updatedAt: string;
}

/** KHÔNG phải Spring Page: dùng items, không có content. */
export interface ChatInbox {
  items: ChatConversation[];
  page: number;
  size: number;
  totalItems: number;
  unreadMessages: number;
  unreadConversations: number;
}

export interface ChatMessagePage {
  /** Luôn cũ đến mới. */
  items: ChatMessage[];
  hasMore: boolean;
  nextBeforeSequence: number | null;
  nextAfterSequence: number | null;
}

export interface ChatReadReceipt {
  conversationId: number;
  readerId: number;
  throughSequence: number;
  /** Số chưa đọc của readerId, không phải luôn của người nhận sự kiện. */
  unreadCount: number;
}

/**
 * Trạng thái một bong bóng ở phía FE.
 *   sent     đã lưu trên server (có id + sequence)
 *   pending  đang gửi
 *   failed   timeout / mất mạng / 5xx — thử lại được, CÙNG uuid và nội dung
 *   rejected server từ chối hẳn (400/403/404/409) — không tự gửi lại
 */
export type ChatItemStatus = 'sent' | 'pending' | 'failed' | 'rejected';

export interface ChatItem {
  /** Khoá ổn định cho trackBy: 'm<id>' khi đã lưu, 'c<uuid>' khi còn tạm. */
  key: string;
  id: number | null;
  sequence: number | null;
  conversationId: number;
  senderId: number;
  clientMessageId: string | null;
  content: string;
  createdAt: string;
  status: ChatItemStatus;
  /** Key i18n giải thích vì sao rejected/failed. */
  errorKey?: string;
}

export interface ChatThread {
  items: ChatItem[];
  /** Lần tải đầu (50 tin mới nhất) đã xong chưa. */
  loaded: boolean;
  loading: boolean;
  error: boolean;
  hasMoreBefore: boolean;
  nextBeforeSequence: number | null;
  loadingOlder: boolean;
  olderError: boolean;
  /** Đã có đủ mọi tin từ đầu khối đang giữ tới sequence này, không lỗ hổng. */
  syncedThrough: number;
  /** Socket vừa nối lại khi hội thoại này không mở: lần mở sau phải tải bù. */
  stale: boolean;
}

/**
 *   idle         chưa đăng nhập / đã đăng xuất
 *   connecting   đang mở socket hoặc chờ ready
 *   open         đã ready
 *   reconnecting mất kết nối, đang chờ backoff
 *   stopped      dừng hẳn (tài khoản không hợp lệ, quá nhiều kết nối, token sai)
 */
export type ChatConnection = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'stopped';

export interface ChatFrame {
  type: string;
  data?: unknown;
}
