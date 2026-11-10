// Màn "Tin nhắn": bên trái hộp thư, bên phải hội thoại đang chọn (?c=<id>).
// Hẹp hơn 760px thì một khung: chọn hội thoại là sang khung chat, có nút quay lại.
//
// Toàn bộ dữ liệu và socket nằm ở ChatService (singleton). Màn này chỉ lo:
// cuộn, giữ vị trí khi tải tin cũ, và quyết định KHI NÀO người dùng thật sự
// thấy tin để đánh dấu đã đọc (đang mở + tab đang hiện + cuộn gần đáy).

import {CommonModule} from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  signal,
  ViewChild
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';
import {Subscription} from 'rxjs';

import {ChatConversation, ChatItem} from '../../../Models/chat';
import {lastSentSequence} from '../../../Services/chatMerge';
import {CHAT_MAX_LENGTH, ChatService} from '../../../Services/chatService';
import {dateTimeText} from '../../../Services/dateText';
import {MenuComponent} from '../../Share/menu/menu.component';

const ZONE = 'Asia/Ho_Chi_Minh';
/** Cách đáy dưới mức này coi là "đang xem tin mới nhất". */
const NEAR_BOTTOM_PX = 80;
/** Cách đỉnh dưới mức này thì tải tin cũ hơn. */
const NEAR_TOP_PX = 60;

@Component({
  selector: 'app-messages',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslateModule, MenuComponent],
  templateUrl: './messages.component.html',
  styleUrl: './messages.component.scss'
})
export class MessagesComponent implements OnInit, OnDestroy {

  readonly maxLength = CHAT_MAX_LENGTH;

  readonly selectedId = signal<number | null>(null);

  readonly selected = computed<ChatConversation | null>(() => {
    const id = this.selectedId();
    return id === null ? null : this.chat.conversations().find(c => c.id === id) ?? null;
  });

  readonly thread = computed(() => {
    const id = this.selectedId();
    return id === null ? null : this.chat.threads()[id] ?? null;
  });

  /** Tin của chính mình mới nhất đã lưu, và tin mới nhất đối tác đã đọc. */
  readonly receipts = computed(() => {
    const items = this.thread()?.items ?? [];
    const peerRead = this.selected()?.peerReadSequence ?? 0;
    const me = this.chat.userId;
    let lastOwn: ChatItem | null = null;
    let lastReadOwn: ChatItem | null = null;
    for (const item of items) {
      if (item.status !== 'sent' || item.senderId !== me || item.sequence === null) {
        continue;
      }
      lastOwn = item;
      if (item.sequence <= peerRead) {
        lastReadOwn = item;
      }
    }
    return {lastOwn: lastOwn?.key ?? null, lastReadOwn: lastReadOwn?.key ?? null};
  });

  draft: string = '';
  /** Câu đọc to cho trình đọc màn hình khi có tin mới. */
  liveText: string = '';

  @ViewChild('scroller') scroller?: ElementRef<HTMLElement>;
  @ViewChild('composer') composer?: ElementRef<HTMLTextAreaElement>;
  @ViewChild('threadTitle') threadTitle?: ElementRef<HTMLElement>;

  private sub?: Subscription;
  /** Vừa đổi hội thoại: lần vẽ kế tiếp phải cuộn xuống đáy. */
  private stickToBottom: boolean = true;
  private renderQueued: boolean = false;
  private lastCount: number = 0;
  private lastSeenIncoming: number | null = null;

  constructor(public chat: ChatService,
              private route: ActivatedRoute,
              private router: Router,
              private translate: TranslateService,
              private cdr: ChangeDetectorRef) {
    // Danh sách tin đổi (tải xong, tin mới, tin cũ): vẽ xong thì cuộn / đánh dấu đọc.
    effect(() => {
      const count = this.thread()?.items.length ?? 0;
      this.selected();
      this.queueAfterRender(count);
    });

    effect(() => {
      const fresh = this.chat.lastIncoming();
      if (!fresh || fresh.id === this.lastSeenIncoming) {
        return;
      }
      this.lastSeenIncoming = fresh.id;
      if (fresh.conversationId !== this.selectedId()) {
        return;
      }
      const name = this.selected()?.peerName || this.translate.instant('chat.candidate');
      this.liveText = this.translate.instant('chat.liveNew', {name, content: fresh.content});
    });
  }

  ngOnInit(): void {
    this.chat.start();
    this.sub = this.route.queryParamMap.subscribe(params => {
      const raw = params.get('c');
      const id = raw ? Number(raw) : NaN;
      this.select(Number.isInteger(id) && id > 0 ? id : null);
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.chat.setActive(null);
  }

  private select(id: number | null): void {
    if (id === this.selectedId()) {
      return;
    }
    const previous = this.selectedId();
    this.selectedId.set(id);
    this.chat.setActive(id);
    this.stickToBottom = true;
    this.lastCount = 0;
    this.draft = '';
    this.liveText = '';
    // Chuyển focus theo nội dung vừa mở: vào tiêu đề hội thoại, hoặc về
    // đúng dòng vừa rời khi quay lại danh sách (màn hẹp).
    setTimeout(() => {
      if (id !== null) {
        this.threadTitle?.nativeElement.focus();
      } else if (previous !== null) {
        (document.getElementById('conv-' + previous) as HTMLElement | null)?.focus();
      }
    });
  }

  back(): void {
    this.router.navigate(['/messages']);
  }

  // ---------- Cuộn ----------

  private queueAfterRender(count: number): void {
    if (this.renderQueued) {
      return;
    }
    this.renderQueued = true;
    setTimeout(() => {
      this.renderQueued = false;
      this.afterRender(count);
    });
  }

  private afterRender(count: number): void {
    const el = this.scroller?.nativeElement;
    if (!el) {
      return;
    }
    const grew = count > this.lastCount;
    this.lastCount = count;
    if (this.stickToBottom && count > 0) {
      el.scrollTop = el.scrollHeight;
      this.stickToBottom = false;
    } else if (grew && this.isNearBottom(el, NEAR_BOTTOM_PX * 3)) {
      // Đang xem đáy thì theo tin mới; đang đọc tin cũ thì đứng yên.
      el.scrollTop = el.scrollHeight;
    }
    this.maybeMarkRead();
  }

  private isNearBottom(el: HTMLElement, gap: number = NEAR_BOTTOM_PX): boolean {
    return el.scrollHeight - el.scrollTop - el.clientHeight < gap;
  }

  onScroll(): void {
    const el = this.scroller?.nativeElement;
    if (!el) {
      return;
    }
    if (el.scrollTop < NEAR_TOP_PX) {
      this.loadOlder();
    }
    this.maybeMarkRead();
  }

  /** Tải tin cũ hơn và giữ nguyên chỗ đang đọc (không nhảy). */
  loadOlder(): void {
    const id = this.selectedId();
    const el = this.scroller?.nativeElement;
    const t = this.thread();
    if (id === null || !el || !t?.hasMoreBefore || t.loadingOlder) {
      return;
    }
    const height = el.scrollHeight;
    const top = el.scrollTop;
    this.chat.loadOlder(id).then(added => {
      if (!added || id !== this.selectedId()) {
        return;
      }
      this.lastCount = this.thread()?.items.length ?? 0;
      this.cdr.detectChanges();
      el.scrollTop = el.scrollHeight - height + top;
    });
  }

  // ---------- Đã đọc ----------

  @HostListener('document:visibilitychange')
  @HostListener('window:focus')
  maybeMarkRead(): void {
    const id = this.selectedId();
    const el = this.scroller?.nativeElement;
    const t = this.thread();
    if (id === null || !el || !t?.loaded || document.visibilityState !== 'visible') {
      return;
    }
    if (!this.isNearBottom(el)) {
      return;
    }
    const through = lastSentSequence(t.items);
    if (through > 0) {
      this.chat.markRead(id, through);
    }
  }

  // ---------- Soạn tin ----------

  get canSend(): boolean {
    const text = this.draft.trim();
    return !!text && text.length <= this.maxLength && this.selectedId() !== null;
  }

  onKeydown(event: KeyboardEvent): void {
    // Enter gửi, Shift+Enter xuống dòng. Đang gõ bộ gõ tiếng Việt (IME) thì để yên.
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  send(): void {
    const id = this.selectedId();
    if (id === null || !this.canSend) {
      return;
    }
    if (this.chat.send(id, this.draft)) {
      this.draft = '';
      this.stickToBottom = true;
      this.composer?.nativeElement.focus();
    }
  }

  retry(item: ChatItem): void {
    this.chat.retry(item.conversationId, item.key);
  }

  discard(item: ChatItem): void {
    this.chat.discard(item.conversationId, item.key);
    this.composer?.nativeElement.focus();
  }

  // ---------- Hiển thị ----------

  isMine(item: ChatItem): boolean {
    return item.senderId === this.chat.userId;
  }

  timeText(value: string | null | undefined): string {
    return dateTimeText(value, ZONE);
  }

  initials(name: string | null | undefined): string {
    const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      return '?';
    }
    const first = words[0].charAt(0);
    const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }

  preview(conv: ChatConversation): string {
    const last = conv.lastMessage;
    if (!last) {
      return this.translate.instant('chat.noMessageYet');
    }
    return last.senderId === this.chat.userId
      ? this.translate.instant('chat.youPrefix', {content: last.content})
      : last.content;
  }

  trackConv(_: number, conv: ChatConversation): number {
    return conv.id;
  }

  trackItem(_: number, item: ChatItem): string {
    return item.key;
  }
}
