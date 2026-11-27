// Chat nhà tuyển dụng – ứng viên: MỘT bản cho cả ứng dụng, MỘT WebSocket mỗi tab.
//
// PHẢI LÀ SINGLETON (providedIn: 'root') như NotificationHub: socket sống ở cấp
// ứng dụng sau khi đăng nhập, chuyển màn hay đổi hội thoại vẫn dùng kết nối
// đang có. Backend chỉ cho tối đa 5 kết nối chat mỗi tài khoản.
//
// HAI ĐƯỜNG, MỘT SỰ THẬT. Tin nằm trong DB; REST là nguồn để phục hồi, WS chỉ
// là đường nhanh. Socket ngắt thì KHÔNG xoá gì đang hiện — nối lại xong thì
// tải lại hộp thư và tải bù hội thoại đang mở theo afterSequence.
//
// Vòng đời socket (tài liệu FE mục 4 + 6, ChatRealtime.java):
//   open  -> gửi {type:'AUTH', token} (token KHÔNG nằm trong URL)
//   ready -> PING mỗi heartbeatSeconds, tải lại hộp thư, tải bù
//   close -> dọn interval, nối lại có backoff 1s → 2s → 5s → 10s
//   1008 TOKEN_EXPIRED           làm mới token bằng luồng sẵn có rồi mở socket MỚI
//   1008 ACCOUNT_UNAVAILABLE     dừng hẳn
//   1008 TOO_MANY_CONNECTIONS    dừng hẳn
//   1008 INVALID_AUTH_OR_FRAME / AUTH_REQUIRED  làm mới một lần; sai tiếp thì dừng,
//        chỉ thử lại khi token trong máy đã khác (đăng nhập lại / tab khác làm mới)

import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Inject, Injectable, InjectionToken, OnDestroy, signal} from '@angular/core';
import {timeout} from 'rxjs';

import {API_URL} from '../app.constants';
import {
  ChatConnection,
  ChatConversation,
  ChatFrame,
  ChatInbox,
  ChatItem,
  ChatMessage,
  ChatMessagePage,
  ChatReadReceipt,
  ChatThread
} from '../Models/chat';
import {ResponseBackend} from '../Models/response';
import {refreshAccessToken} from './authInterceptor';
import {ChatApi} from './chatApi';
import {chatSocketUrl, contiguousThrough, firstSentSequence, lastSentSequence, mergeMessages, newClientMessageId} from './chatMerge';
import {TokenService} from './tokenService';

/** Phần WebSocket mà service dùng — đủ để thay bằng bản giả trong bài kiểm. */
export interface ChatSocket {
  readyState: number;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  onerror: ((event: Event) => void) | null;

  send(data: string): void;

  close(code?: number, reason?: string): void;
}

export const CHAT_SOCKET_FACTORY = new InjectionToken<(url: string) => ChatSocket>('CHAT_SOCKET_FACTORY', {
  providedIn: 'root',
  factory: () => (url: string) => new WebSocket(url) as unknown as ChatSocket
});

/** Địa chỉ socket, tính lại mỗi lần nối (API_URL được điền lúc container khởi động). */
export const CHAT_SOCKET_URL = new InjectionToken<() => string>('CHAT_SOCKET_URL', {
  providedIn: 'root',
  factory: () => () => chatSocketUrl(API_URL)
});

export const CHAT_MAX_LENGTH = 4000;
export const CHAT_PAGE_SIZE = 50;
/** Hộp thư lấy một trang lớn (tối đa backend cho phép) để tổng và danh sách đi cùng nhau. */
export const CHAT_INBOX_SIZE = 100;
export const CHAT_BACKOFF_MS = [1000, 2000, 5000, 10000];
export const CHAT_SEND_TIMEOUT_MS = 15000;
const INBOX_DEBOUNCE_MS = 600;
const OPEN = 1;
/** Số lần xác thực hỏng liên tiếp trước khi dừng hẳn. */
const AUTH_FAILURE_LIMIT = 2;

function emptyThread(): ChatThread {
  return {
    items: [], loaded: false, loading: false, error: false,
    hasMoreBefore: false, nextBeforeSequence: null, loadingOlder: false, olderError: false,
    syncedThrough: 0, stale: false
  };
}

@Injectable({providedIn: 'root'})
export class ChatService implements OnDestroy {

  readonly connection = signal<ChatConnection>('idle');
  /** Lý do dừng hẳn (close reason của BE hoặc SESSION_EXPIRED), null khi không dừng. */
  readonly stopReason = signal<string | null>(null);

  /** Hộp thư, mới cập nhật trước. */
  readonly conversations = signal<ChatConversation[]>([]);
  readonly inboxLoaded = signal<boolean>(false);
  readonly inboxLoading = signal<boolean>(false);
  /** Lần tải gần nhất hỏng. Danh sách cũ VẪN GIỮ, chỉ hiện báo lỗi + thử lại. */
  readonly inboxError = signal<boolean>(false);
  readonly unreadMessages = signal<number>(0);
  readonly unreadConversations = signal<number>(0);

  /** Tin của từng hội thoại, theo conversationId. */
  readonly threads = signal<Record<number, ChatThread>>({});
  /** Tin mới nhất của đối tác vừa tới qua socket — cho vùng aria-live. */
  readonly lastIncoming = signal<ChatMessage | null>(null);

  private api: ChatApi;
  private tokens = new TokenService();

  private socket: ChatSocket | null = null;
  private socketToken: string = '';
  private authed: boolean = false;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private inboxTimer: ReturnType<typeof setTimeout> | null = null;
  private attempt: number = 0;
  private authFailures: number = 0;
  private failedToken: string | null = null;
  private refreshing: boolean = false;

  /** Tài khoản đang chạy; null là đã dừng. Khác tài khoản thì dọn sạch rồi chạy lại. */
  private identity: string | null = null;
  private myUserId: number | null = null;
  /** Tăng mỗi lần dừng: kết quả REST của phiên cũ về muộn thì bỏ. */
  private generation: number = 0;

  private activeId: number | null = null;
  private inboxBusy: boolean = false;
  private inboxAgain: boolean = false;
  /** throughSequence lớn nhất đã gửi đi, để không gửi trùng / lùi. */
  private readSent = new Map<number, number>();
  private catching = new Set<number>();
  private catchAgain = new Set<number>();

  private readonly onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === 'user') {
      this.start();
    }
  };
  private readonly onOnline = () => {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
      this.connect();
    }
  };

  constructor(private http: HttpClient,
              @Inject(CHAT_SOCKET_FACTORY) private socketFactory: (url: string) => ChatSocket,
              @Inject(CHAT_SOCKET_URL) private socketUrl: () => string) {
    this.api = new ChatApi(http);
    if (typeof window !== 'undefined') {
      // Tab khác đăng xuất / đổi tài khoản / làm mới token: localStorage báo về đây.
      window.addEventListener('storage', this.onStorage);
      window.addEventListener('online', this.onOnline);
    }
  }

  ngOnDestroy(): void {
    this.stop();
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', this.onStorage);
      window.removeEventListener('online', this.onOnline);
    }
  }

  /** Id tài khoản đang đăng nhập (từ ready, hoặc từ phiên lưu trong máy). */
  get userId(): number | null {
    return this.myUserId;
  }

  // =====================================================================
  // Vòng đời
  // =====================================================================

  /**
   * Bật chat. Gọi bao nhiêu lần cũng được (khởi động app, sau đăng nhập, mỗi
   * lần dựng menu): không mở thêm socket nào, chỉ xử lý chuyện đổi tài khoản
   * và nối lại sau khi đã dừng vì token sai mà nay token đã khác.
   */
  start(): void {
    const user = this.tokens.getUser();
    if (!user || !this.tokens.isLoggedIn()) {
      if (this.identity !== null) {
        this.stop();
      }
      return;
    }
    const who = String(user.id ?? user.email ?? '');
    if (this.identity !== null && this.identity !== who) {
      this.stop();
    }
    if (this.identity === null) {
      this.identity = who;
      this.myUserId = typeof user.id === 'number' ? user.id : null;
      this.reloadInbox();
    }

    if (this.connection() === 'stopped') {
      // Chỉ dừng vì token mới được thử lại, và chỉ khi token đã thật sự đổi.
      const reason = this.stopReason();
      const authStop = reason === 'INVALID_AUTH_OR_FRAME' || reason === 'AUTH_REQUIRED' || reason === 'SESSION_EXPIRED';
      if (!authStop || this.tokens.getToken() === this.failedToken) {
        return;
      }
      this.authFailures = 0;
      this.failedToken = null;
      this.stopReason.set(null);
    }

    if (!this.socket && !this.reconnectTimer && !this.refreshing) {
      this.connect();
    }
  }

  /** Đăng xuất / đổi tài khoản: đóng socket, huỷ hẹn giờ và quên sạch dữ liệu. */
  stop(): void {
    this.generation++;
    this.identity = null;
    this.myUserId = null;
    this.closeSocket(1000, 'logout');
    this.clearTimers();
    this.attempt = 0;
    this.authFailures = 0;
    this.failedToken = null;
    this.refreshing = false;
    this.activeId = null;
    this.inboxBusy = false;
    this.inboxAgain = false;
    this.readSent.clear();
    this.catching.clear();
    this.catchAgain.clear();
    this.connection.set('idle');
    this.stopReason.set(null);
    this.conversations.set([]);
    this.inboxLoaded.set(false);
    this.inboxLoading.set(false);
    this.inboxError.set(false);
    this.unreadMessages.set(0);
    this.unreadConversations.set(0);
    this.threads.set({});
    this.lastIncoming.set(null);
  }

  /** Thử lại ngay (nút "Kết nối lại" trên màn tin nhắn). */
  reconnectNow(): void {
    if (this.identity === null) {
      this.start();
      return;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.connection() === 'stopped') {
      if (this.stopReason() === 'TOO_MANY_CONNECTIONS' || this.stopReason() === 'AUTH_CHECK_UNAVAILABLE') {
        this.stopReason.set(null);
        this.connection.set('idle');
      } else {
        this.start();
        return;
      }
    }
    if (!this.socket && !this.refreshing) {
      this.connect();
    }
  }

  private clearTimers(): void {
    this.clearHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.inboxTimer) {
      clearTimeout(this.inboxTimer);
      this.inboxTimer = null;
    }
  }

  private clearHeartbeat(): void {
    if (this.heartbeat !== null) {
      clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
  }

  private closeSocket(code: number, reason: string): void {
    const ws = this.socket;
    this.socket = null;
    this.authed = false;
    this.clearHeartbeat();
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      try {
        ws.close(code, reason);
      } catch {
        // đã đóng
      }
    }
  }

  private connect(): void {
    if (this.identity === null || this.socket) {
      return;
    }
    const token = this.tokens.getToken();
    if (!token) {
      this.stop();
      return;
    }
    if (this.tokens.isTokenExpired(token)) {
      this.refreshThenConnect();
      return;
    }

    this.connection.set(this.attempt > 0 ? 'reconnecting' : 'connecting');
    let ws: ChatSocket;
    try {
      ws = this.socketFactory(this.socketUrl());
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = ws;
    this.socketToken = token;
    this.authed = false;

    ws.onopen = () => {
      if (ws !== this.socket) {
        return;
      }
      ws.send(JSON.stringify({type: 'AUTH', token}));
    };
    ws.onmessage = (event: MessageEvent) => {
      if (ws !== this.socket) {
        return;
      }
      let frame: ChatFrame;
      try {
        frame = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (frame && typeof frame.type === 'string') {
        this.onFrame(frame);
      }
    };
    ws.onerror = () => {
      // close luôn theo sau error; xử lý một chỗ ở onclose.
    };
    ws.onclose = (event: CloseEvent) => {
      if (ws !== this.socket) {
        return;
      }
      const wasReady = this.authed;
      this.socket = null;
      this.authed = false;
      this.clearHeartbeat();
      this.onClosed(event?.code ?? 1006, event?.reason ?? '', wasReady);
    };
  }

  private onClosed(code: number, reason: string, wasReady: boolean): void {
    if (this.identity === null) {
      return;
    }
    if (code === 1008) {
      switch (reason) {
        case 'TOKEN_EXPIRED':
          this.authFailures++;
          if (this.authFailures > AUTH_FAILURE_LIMIT) {
            this.halt('INVALID_AUTH_OR_FRAME');
            return;
          }
          this.refreshThenConnect();
          return;
        case 'ACCOUNT_UNAVAILABLE':
        case 'TOO_MANY_CONNECTIONS':
          this.halt(reason);
          return;
        case 'INVALID_AUTH_OR_FRAME':
        case 'AUTH_REQUIRED':
          if (wasReady) {
            // Socket đã xác thực rồi mới bị từ chối một frame: nối lại thường.
            break;
          }
          this.authFailures++;
          if (this.authFailures >= AUTH_FAILURE_LIMIT) {
            // Cùng một token sai thì không thử nữa — tránh vòng lặp vô hạn.
            this.halt(reason);
            return;
          }
          // Token có thể đã hết hạn theo giờ server (đồng hồ máy lệch): làm mới một lần.
          this.refreshThenConnect();
          return;
      }
    }
    // HEARTBEAT_TIMEOUT, TRANSPORT_ERROR, CONNECTION_CLOSED, AUTH_CHECK_UNAVAILABLE,
    // mất mạng (1006)...: nối lại có backoff.
    this.scheduleReconnect();
  }

  private halt(reason: string): void {
    this.closeSocket(1000, 'stop');
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.failedToken = this.tokens.getToken();
    this.stopReason.set(reason);
    this.connection.set('stopped');
  }

  private scheduleReconnect(): void {
    if (this.identity === null || this.reconnectTimer) {
      return;
    }
    const delay = CHAT_BACKOFF_MS[Math.min(this.attempt, CHAT_BACKOFF_MS.length - 1)];
    this.attempt++;
    this.connection.set('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.tokens.isLoggedIn()) {
        this.stop();
        return;
      }
      this.connect();
    }, delay);
  }

  /** Dùng đúng luồng refresh của authInterceptor (chung một lệnh đang bay). */
  private refreshThenConnect(): void {
    const user = this.tokens.getUser();
    if (!user?.refreshToken || this.tokens.isTokenExpired(user.refreshToken)) {
      this.halt('SESSION_EXPIRED');
      return;
    }
    if (this.refreshing) {
      return;
    }
    this.refreshing = true;
    this.connection.set('reconnecting');
    const gen = this.generation;
    refreshAccessToken(this.http).subscribe({
      next: () => {
        if (gen !== this.generation) {
          return;
        }
        this.refreshing = false;
        this.connect();
      },
      error: (error: unknown) => {
        if (gen !== this.generation) {
          return;
        }
        this.refreshing = false;
        // Mất mạng thì chờ rồi thử; server từ chối refresh thì phiên đã chết.
        if (error instanceof HttpErrorResponse && error.status === 0) {
          this.scheduleReconnect();
        } else {
          this.halt('SESSION_EXPIRED');
        }
      }
    });
  }

  // =====================================================================
  // Sự kiện từ server
  // =====================================================================

  private onFrame(frame: ChatFrame): void {
    const data = frame.data;
    switch (frame.type) {
      case 'ready':
        this.onReady(data);
        break;
      case 'pong':
        // Kết nối đã sống qua một nhịp tim: bỏ đếm lỗi xác thực.
        this.authFailures = 0;
        break;
      case 'message.created':
        if (data) {
          this.applyMessage(data as ChatMessage, true);
        }
        break;
      case 'conversation.updated':
        this.scheduleInboxReload();
        break;
      case 'conversation.read':
        if (data) {
          this.applyReceipt(data as ChatReadReceipt);
        }
        break;
      case 'presence.changed':
        if (data && typeof (data as {userId?: unknown}).userId === 'number') {
          const presence = data as {userId: number; online?: unknown};
          this.applyPresence(presence.userId, !!presence.online);
        }
        break;
    }
  }

  private onReady(payload: unknown): void {
    const data = payload as {userId?: unknown; heartbeatSeconds?: unknown} | null | undefined;
    const ws = this.socket;
    this.authed = true;
    this.attempt = 0;
    this.failedToken = null;
    if (typeof data?.userId === 'number') {
      this.myUserId = data.userId;
    }
    this.clearHeartbeat();
    const seconds = Number(data?.heartbeatSeconds) > 0 ? Number(data?.heartbeatSeconds) : 20;
    this.heartbeat = setInterval(() => {
      if (ws && ws === this.socket && ws.readyState === OPEN) {
        ws.send(JSON.stringify({type: 'PING'}));
      }
    }, seconds * 1000);
    this.stopReason.set(null);
    this.connection.set('open');

    // Trong lúc chưa nối có thể đã có tin mới / đã đọc: đồng bộ lại bằng REST.
    this.scheduleInboxReload(0);
    const threads = this.threads();
    for (const key of Object.keys(threads)) {
      const id = Number(key);
      if (!threads[id].loaded) {
        continue;
      }
      if (id === this.activeId) {
        this.catchUp(id);
      } else {
        this.patchThread(id, t => ({...t, stale: true}));
      }
    }
  }

  /** Tin mới (WS) hoặc tin vừa gửi xong (POST). Gộp theo id, không đếm trùng. */
  private applyMessage(message: ChatMessage, fromSocket: boolean): void {
    if (typeof message.id !== 'number' || typeof message.conversationId !== 'number') {
      return;
    }
    const mine = this.myUserId !== null && message.senderId === this.myUserId;
    const list = this.conversations();
    const at = list.findIndex(c => c.id === message.conversationId);
    if (at < 0) {
      this.scheduleInboxReload();
    } else if (message.sequence > list[at].lastSequence) {
      const old = list[at];
      const counts = !mine && message.sequence > old.myReadSequence;
      const fresh: ChatConversation = {
        ...old,
        lastSequence: message.sequence,
        lastMessage: message,
        updatedAt: message.createdAt || old.updatedAt,
        unreadCount: counts ? old.unreadCount + 1 : old.unreadCount
      };
      this.conversations.set([fresh, ...list.filter((_, i) => i !== at)]);
      if (counts) {
        this.unreadMessages.update(n => n + 1);
        if (old.unreadCount === 0) {
          this.unreadConversations.update(n => n + 1);
        }
      }
    }

    const thread = this.threads()[message.conversationId];
    if (thread && (thread.loaded || thread.loading)) {
      this.patchThread(message.conversationId, t => this.withMerged(t, [message]));
      const after = this.threads()[message.conversationId];
      if (after.loaded && lastSentSequence(after.items) > after.syncedThrough) {
        // Thấy lỗ hổng sequence: tải bù trước khi coi là đã đủ.
        this.catchUp(message.conversationId);
      }
    }

    if (fromSocket) {
      if (!mine) {
        this.lastIncoming.set(message);
      }
      // Đối chiếu badge với server, gộp khi nhiều tin tới sát nhau.
      this.scheduleInboxReload();
    }
  }

  private applyReceipt(receipt: ChatReadReceipt): void {
    const list = this.conversations();
    const at = list.findIndex(c => c.id === receipt.conversationId);
    if (at < 0) {
      this.scheduleInboxReload();
      return;
    }
    const old = list[at];
    const isPeer = receipt.readerId === old.peerId;
    const isMe = !isPeer && (this.myUserId === null || receipt.readerId === this.myUserId);
    let fresh: ChatConversation;
    if (isPeer) {
      if (receipt.throughSequence <= old.peerReadSequence) {
        return;
      }
      fresh = {...old, peerReadSequence: receipt.throughSequence};
    } else if (isMe) {
      // Con trỏ chỉ tiến: biên nhận cũ về trễ không làm lùi trạng thái đã đọc.
      if (receipt.throughSequence < old.myReadSequence) {
        return;
      }
      const unread = Math.max(0, receipt.unreadCount);
      fresh = {...old, myReadSequence: receipt.throughSequence, unreadCount: unread};
      this.unreadMessages.update(n => Math.max(0, n + unread - old.unreadCount));
      if ((old.unreadCount > 0) !== (unread > 0)) {
        this.unreadConversations.update(n => Math.max(0, n + (unread > 0 ? 1 : -1)));
      }
      this.readSent.set(old.id, Math.max(this.readSent.get(old.id) ?? 0, receipt.throughSequence));
    } else {
      return;
    }
    this.conversations.set(list.map((c, i) => (i === at ? fresh : c)));
  }

  private applyPresence(userId: number, online: boolean): void {
    const list = this.conversations();
    if (!list.some(c => c.peerId === userId && c.peerOnline !== online)) {
      return;
    }
    this.conversations.set(list.map(c => (c.peerId === userId ? {...c, peerOnline: online} : c)));
  }

  // =====================================================================
  // Hộp thư
  // =====================================================================

  conversation(id: number): ChatConversation | null {
    return this.conversations().find(c => c.id === id) ?? null;
  }

  /** Gộp nhiều lần tải lại sát nhau thành một. */
  scheduleInboxReload(delay: number = INBOX_DEBOUNCE_MS): void {
    if (this.identity === null || this.inboxTimer) {
      return;
    }
    this.inboxTimer = setTimeout(() => {
      this.inboxTimer = null;
      this.reloadInbox();
    }, delay);
  }

  reloadInbox(): void {
    if (this.identity === null) {
      return;
    }
    if (this.inboxBusy) {
      this.inboxAgain = true;
      return;
    }
    this.inboxBusy = true;
    this.inboxLoading.set(true);
    const gen = this.generation;
    const done = () => {
      this.inboxBusy = false;
      this.inboxLoading.set(false);
      if (this.inboxAgain) {
        this.inboxAgain = false;
        this.reloadInbox();
      }
    };
    this.api.inbox(0, CHAT_INBOX_SIZE).subscribe({
      next: (response: ResponseBackend) => {
        if (gen !== this.generation) {
          return;
        }
        if (response?.success && response.data && Array.isArray((response.data as ChatInbox).items)) {
          this.applyInbox(response.data as ChatInbox);
          this.inboxError.set(false);
          this.inboxLoaded.set(true);
        } else {
          this.inboxError.set(true);
        }
        done();
      },
      error: () => {
        if (gen !== this.generation) {
          return;
        }
        // KHÔNG biến lỗi thành hộp thư rỗng: giữ danh sách đang có.
        this.inboxError.set(true);
        done();
      }
    });
  }

  private applyInbox(inbox: ChatInbox): void {
    const before = new Map(this.conversations().map(c => [c.id, c]));
    const items = inbox.items.map(fresh => this.mergeConversation(before.get(fresh.id), fresh));
    // Hội thoại đang mở nhưng không nằm trong trang đầu: giữ lại, đừng làm nó biến mất.
    if (this.activeId !== null && !items.some(c => c.id === this.activeId)) {
      const active = before.get(this.activeId);
      if (active) {
        items.push(active);
      }
    }
    this.conversations.set(items);
    this.unreadMessages.set(Math.max(0, Number(inbox.unreadMessages) || 0));
    this.unreadConversations.set(Math.max(0, Number(inbox.unreadConversations) || 0));
  }

  /** Bản server thắng, trừ con trỏ đọc: chỉ tiến, không lùi. */
  private mergeConversation(old: ChatConversation | undefined, fresh: ChatConversation): ChatConversation {
    const merged: ChatConversation = {...fresh, lastMessage: fresh.lastMessage ?? null};
    if (!old) {
      return merged;
    }
    merged.peerReadSequence = Math.max(old.peerReadSequence, fresh.peerReadSequence);
    if (old.myReadSequence > fresh.myReadSequence) {
      merged.myReadSequence = old.myReadSequence;
      merged.unreadCount = Math.min(old.unreadCount, fresh.unreadCount);
    }
    if (old.lastSequence > fresh.lastSequence) {
      merged.lastSequence = old.lastSequence;
      merged.lastMessage = old.lastMessage ?? merged.lastMessage;
      merged.updatedAt = old.updatedAt;
    }
    return merged;
  }

  /** Mở / lấy lại hội thoại theo hồ sơ ứng tuyển. Trả Conversation hoặc ném lỗi HTTP. */
  openForApplication(applicationId: number): Promise<ChatConversation> {
    return new Promise((resolve, reject) => {
      this.api.open(applicationId).subscribe({
        next: (response: ResponseBackend) => {
          if (response?.success && response.data && typeof (response.data as {id?: unknown}).id === 'number') {
            const conv = response.data as ChatConversation;
            this.upsertConversation(conv);
            resolve(conv);
          } else {
            reject(response);
          }
        },
        error: reject
      });
    });
  }

  private upsertConversation(conv: ChatConversation): void {
    if (this.identity === null) {
      return;
    }
    const list = this.conversations();
    const at = list.findIndex(c => c.id === conv.id);
    if (at >= 0) {
      this.conversations.set(list.map((c, i) => (i === at ? this.mergeConversation(c, conv) : c)));
    } else {
      this.conversations.set([{...conv, lastMessage: conv.lastMessage ?? null}, ...list]);
    }
  }

  // =====================================================================
  // Một hội thoại
  // =====================================================================

  /** Màn tin nhắn báo hội thoại nào đang mở (null khi không mở cái nào). */
  setActive(id: number | null): void {
    this.activeId = id;
    if (id !== null) {
      this.loadThread(id);
    }
  }

  private patchThread(id: number, change: (thread: ChatThread) => ChatThread): void {
    this.threads.update(all => ({...all, [id]: change(all[id] ?? emptyThread())}));
  }

  private withMerged(thread: ChatThread, messages: ChatMessage[]): ChatThread {
    const items = mergeMessages(thread.items, messages);
    if (!thread.loaded) {
      return {...thread, items};
    }
    return {...thread, items, syncedThrough: contiguousThrough(items, thread.syncedThrough)};
  }

  /** Lần đầu: 50 tin mới nhất. Đã có rồi: chỉ tải bù nếu socket vừa nối lại. */
  loadThread(id: number): void {
    const current = this.threads()[id];
    if (current?.loaded) {
      if (current.stale) {
        this.catchUp(id);
      }
      return;
    }
    if (current?.loading || this.identity === null) {
      return;
    }
    this.patchThread(id, t => ({...t, loading: true, error: false}));
    const gen = this.generation;
    this.api.messages(id, {}, CHAT_PAGE_SIZE).subscribe({
      next: (response: ResponseBackend) => {
        if (gen !== this.generation) {
          return;
        }
        const page = response?.data as ChatMessagePage | undefined;
        if (!response?.success || !page || !Array.isArray(page.items)) {
          this.patchThread(id, t => ({...t, loading: false, error: true}));
          return;
        }
        this.patchThread(id, t => {
          const items = mergeMessages(t.items, page.items);
          const first = firstSentSequence(items);
          return {
            ...t, items, loaded: true, loading: false, error: false, stale: false,
            hasMoreBefore: page.hasMore,
            nextBeforeSequence: page.nextBeforeSequence ?? first,
            syncedThrough: first === null ? 0 : contiguousThrough(items, first - 1)
          };
        });
        const after = this.threads()[id];
        if (lastSentSequence(after.items) > after.syncedThrough) {
          this.catchUp(id);
        }
      },
      error: () => {
        if (gen !== this.generation) {
          return;
        }
        // Giữ tin đang có (nếu có), chỉ báo lỗi.
        this.patchThread(id, t => ({...t, loading: false, error: true}));
      }
    });
  }

  /** Thử lại sau lỗi tải lịch sử. */
  retryThread(id: number): void {
    const current = this.threads()[id];
    if (current?.loaded) {
      this.catchUp(id);
    } else {
      this.loadThread(id);
    }
  }

  /**
   * Tải tin cũ hơn (cuộn lên). Promise trả true khi đã thêm tin, để màn hình
   * giữ nguyên vị trí cuộn sau khi vẽ lại.
   */
  loadOlder(id: number): Promise<boolean> {
    const t = this.threads()[id];
    if (!t?.loaded || !t.hasMoreBefore || t.loadingOlder) {
      return Promise.resolve(false);
    }
    const before = t.nextBeforeSequence ?? firstSentSequence(t.items);
    if (!before || before <= 1) {
      this.patchThread(id, x => ({...x, hasMoreBefore: false}));
      return Promise.resolve(false);
    }
    this.patchThread(id, x => ({...x, loadingOlder: true, olderError: false}));
    const gen = this.generation;
    return new Promise(resolve => {
      this.api.messages(id, {beforeSequence: before}, CHAT_PAGE_SIZE).subscribe({
        next: (response: ResponseBackend) => {
          if (gen !== this.generation) {
            resolve(false);
            return;
          }
          const page = response?.data as ChatMessagePage | undefined;
          if (!response?.success || !page || !Array.isArray(page.items)) {
            this.patchThread(id, x => ({...x, loadingOlder: false, olderError: true}));
            resolve(false);
            return;
          }
          this.patchThread(id, x => ({
            ...this.withMerged(x, page.items),
            loadingOlder: false,
            hasMoreBefore: page.hasMore,
            nextBeforeSequence: page.nextBeforeSequence ?? before
          }));
          resolve(page.items.length > 0);
        },
        error: () => {
          if (gen === this.generation) {
            this.patchThread(id, x => ({...x, loadingOlder: false, olderError: true}));
          }
          resolve(false);
        }
      });
    });
  }

  /**
   * Tải bù theo afterSequence từ con trỏ đã đồng bộ, lặp tới hasMore=false.
   * Con trỏ của vòng lặp là riêng, KHÔNG nhảy theo tin WS mới đến xa phía trước.
   */
  catchUp(id: number): void {
    const t = this.threads()[id];
    if (!t?.loaded || this.identity === null) {
      return;
    }
    if (this.catching.has(id)) {
      this.catchAgain.add(id);
      return;
    }
    this.catching.add(id);
    const gen = this.generation;
    let cursor = t.syncedThrough;
    const finish = (ok: boolean) => {
      this.catching.delete(id);
      if (!ok) {
        this.patchThread(id, x => ({...x, stale: true, error: true}));
        return;
      }
      if (this.catchAgain.delete(id)) {
        this.catchUp(id);
      }
    };
    const step = () => {
      this.api.messages(id, {afterSequence: cursor}, CHAT_PAGE_SIZE).subscribe({
        next: (response: ResponseBackend) => {
          if (gen !== this.generation) {
            return;
          }
          const page = response?.data as ChatMessagePage | undefined;
          if (!response?.success || !page || !Array.isArray(page.items)) {
            finish(false);
            return;
          }
          this.patchThread(id, x => {
            const items = mergeMessages(x.items, page.items);
            const synced = contiguousThrough(items, Math.max(x.syncedThrough, cursor));
            return {...x, items, syncedThrough: synced, stale: false, error: false};
          });
          for (const message of page.items) {
            this.bumpConversation(message);
          }
          const next = page.nextAfterSequence ?? cursor;
          if (page.hasMore && page.items.length && next > cursor) {
            cursor = next;
            step();
          } else {
            finish(true);
          }
        },
        error: () => {
          if (gen === this.generation) {
            finish(false);
          }
        }
      });
    };
    step();
  }

  /** Tin lấy qua REST mới hơn tin cuối đang biết: cập nhật dòng hộp thư (không đếm chưa đọc). */
  private bumpConversation(message: ChatMessage): void {
    const list = this.conversations();
    const at = list.findIndex(c => c.id === message.conversationId);
    if (at >= 0 && message.sequence > list[at].lastSequence) {
      this.conversations.set(list.map((c, i) => (i === at
        ? {...c, lastSequence: message.sequence, lastMessage: message, updatedAt: message.createdAt || c.updatedAt}
        : c)));
      this.scheduleInboxReload();
    }
  }

  // =====================================================================
  // Gửi tin
  // =====================================================================

  /** Gửi một tin mới. Trả false nếu nội dung không hợp lệ (trống / quá dài). */
  send(conversationId: number, text: string): boolean {
    const content = (text ?? '').trim();
    if (!content || content.length > CHAT_MAX_LENGTH || this.identity === null) {
      return false;
    }
    const clientMessageId = newClientMessageId();
    const item: ChatItem = {
      key: 'c' + clientMessageId,
      id: null,
      sequence: null,
      conversationId,
      senderId: this.myUserId ?? 0,
      clientMessageId,
      content,
      createdAt: new Date().toISOString(),
      status: 'pending'
    };
    this.patchThread(conversationId, t => ({...t, items: [...t.items, item]}));
    this.post(item);
    return true;
  }

  /** Thử lại một tin hỏng: CÙNG uuid, CÙNG nội dung, để server không tạo bản thứ hai. */
  retry(conversationId: number, key: string): void {
    const item = this.threads()[conversationId]?.items.find(x => x.key === key);
    if (!item || item.status !== 'failed') {
      return;
    }
    this.setItem(conversationId, key, {status: 'pending', errorKey: undefined});
    this.post({...item, status: 'pending'});
  }

  /** Bỏ một bong bóng chưa gửi được. */
  discard(conversationId: number, key: string): void {
    this.patchThread(conversationId, t => ({
      ...t, items: t.items.filter(x => !(x.key === key && x.status !== 'sent'))
    }));
  }

  private setItem(conversationId: number, key: string, change: Partial<ChatItem>): void {
    this.patchThread(conversationId, t => ({
      ...t, items: t.items.map(x => (x.key === key && x.status !== 'sent' ? {...x, ...change} : x))
    }));
  }

  private post(item: ChatItem): void {
    const gen = this.generation;
    this.api.send(item.conversationId, item.clientMessageId!, item.content)
      .pipe(timeout(CHAT_SEND_TIMEOUT_MS))
      .subscribe({
        next: (response: ResponseBackend) => {
          if (gen !== this.generation) {
            return;
          }
          if (response?.success && response.data && typeof (response.data as {id?: unknown}).id === 'number') {
            this.applyMessage(response.data as ChatMessage, false);
          } else {
            this.setItem(item.conversationId, item.key, {status: 'failed', errorKey: 'chat.err.sendFailed'});
          }
        },
        error: (error: unknown) => {
          if (gen !== this.generation) {
            return;
          }
          const status = error instanceof HttpErrorResponse ? error.status : 0;
          if (status === 409) {
            // UUID đã dùng cho nội dung khác: KHÔNG tự gửi lại bằng key đó.
            this.setItem(item.conversationId, item.key, {status: 'rejected', errorKey: 'chat.err.conflict'});
          } else if (status === 403) {
            this.setItem(item.conversationId, item.key, {status: 'rejected', errorKey: 'chat.err.forbidden'});
          } else if (status === 400 || status === 404) {
            this.setItem(item.conversationId, item.key, {status: 'rejected', errorKey: 'chat.err.invalid'});
          } else {
            // Timeout / mất mạng / 5xx: giữ bong bóng, cho thử lại.
            this.setItem(item.conversationId, item.key, {status: 'failed', errorKey: 'chat.err.sendFailed'});
          }
        }
      });
  }

  // =====================================================================
  // Đánh dấu đã đọc
  // =====================================================================

  /**
   * Gọi khi người dùng THẬT SỰ thấy tin (màn hình lo điều kiện: đang mở, tab
   * đang hiện, cuộn gần đáy). Con trỏ chỉ tiến; không gửi lại giá trị đã gửi.
   */
  markRead(conversationId: number, throughSequence: number): void {
    const conv = this.conversation(conversationId);
    if (!conv || this.identity === null || !(throughSequence > 0)) {
      return;
    }
    const already = Math.max(conv.myReadSequence, this.readSent.get(conversationId) ?? 0);
    if (throughSequence <= already || conv.unreadCount === 0) {
      return;
    }
    this.readSent.set(conversationId, throughSequence);
    const gen = this.generation;
    this.api.read(conversationId, throughSequence).subscribe({
      next: (response: ResponseBackend) => {
        if (gen !== this.generation) {
          return;
        }
        if (response?.success && response.data) {
          this.applyReceipt(response.data as ChatReadReceipt);
        }
      },
      error: () => {
        if (gen !== this.generation) {
          return;
        }
        // Cho phép thử lại lần sau, nhưng không lùi dưới con trỏ đã xác nhận.
        if (this.readSent.get(conversationId) === throughSequence) {
          this.readSent.set(conversationId, this.conversation(conversationId)?.myReadSequence ?? 0);
        }
      }
    });
  }
}
