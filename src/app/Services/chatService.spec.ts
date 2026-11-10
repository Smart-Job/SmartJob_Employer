// ChatService với WebSocket giả: AUTH, heartbeat, backoff, close reason 1008,
// gộp tin POST + WS, thử lại cùng UUID, con trỏ đã đọc chỉ tiến, tải bù.
// Không có token thật: JWT ở đây là chuỗi tự dựng, chỉ có claim exp.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting, TestRequest} from '@angular/common/http/testing';
import {discardPeriodicTasks, fakeAsync, flush, TestBed, tick} from '@angular/core/testing';

import {ChatConversation, ChatMessage} from '../Models/chat';
import {CHAT_SOCKET_FACTORY, CHAT_SOCKET_URL, ChatService, ChatSocket} from './chatService';

class FakeSocket implements ChatSocket {
  readyState = 0;
  sent: any[] = [];
  closedWith: {code?: number; reason?: string} | null = null;
  onopen: ((event: any) => void) | null = null;
  onmessage: ((event: any) => void) | null = null;
  onclose: ((event: any) => void) | null = null;
  onerror: ((event: any) => void) | null = null;

  constructor(public url: string) {
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }

  close(code?: number, reason?: string): void {
    this.readyState = 3;
    this.closedWith = {code, reason};
  }

  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }

  frame(type: string, data?: any): void {
    this.onmessage?.({data: JSON.stringify({type, data})});
  }

  ready(userId: number = 42, heartbeatSeconds: number = 20): void {
    this.open();
    this.frame('ready', {userId, heartbeatSeconds, timeoutSeconds: 60});
  }

  serverClose(code: number, reason: string = ''): void {
    this.readyState = 3;
    this.onclose?.({code, reason});
  }

  pings(): number {
    return this.sent.filter(f => f.type === 'PING').length;
  }
}

function b64url(value: object): string {
  return btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

/** JWT giả: chỉ có exp, không chữ ký thật. */
function fakeJwt(tag: string, expiresInSeconds: number = 3600): string {
  return b64url({alg: 'none'}) + '.' + b64url({tag, exp: Math.floor(Date.now() / 1000) + expiresInSeconds}) + '.x';
}

function login(accessToken: string, refreshToken: string = fakeJwt('refresh', 86400), id: number = 42): void {
  localStorage.setItem('user', JSON.stringify({id, email: 'e@example.test', accessToken, refreshToken}));
}

function conv(id: number, extra: Partial<ChatConversation> = {}): ChatConversation {
  return {
    id, companyId: 3, companyName: 'C', sourceApplicationId: 123, peerId: 9, peerName: 'Ứng viên A',
    peerRole: 'JOB_SEEKER', peerAvatarFileId: null, peerOnline: false, lastSequence: 0, myReadSequence: 0,
    peerReadSequence: 0, unreadCount: 0, lastMessage: null,
    createdAt: '2026-11-10T03:00:00Z', updatedAt: '2026-11-10T03:00:00Z', ...extra
  };
}

function message(id: number, sequence: number, extra: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id, conversationId: 7, sequence, senderId: 9, clientMessageId: null, content: 'tin ' + sequence,
    createdAt: '2026-11-10T03:01:00Z', ...extra
  };
}

function ok(data: any) {
  return {success: true, statusCode: 200, message: '', data};
}

describe('ChatService', () => {
  let service: ChatService;
  let http: HttpTestingController;
  let sockets: FakeSocket[];

  const last = () => sockets[sockets.length - 1];
  const isInbox = (r: {url: string; method: string}) => r.method === 'GET' && /chat\/conversations$/.test(r.url);
  const isMessages = (r: {url: string; method: string}) => r.method === 'GET' && /chat\/conversations\/7\/messages$/.test(r.url);

  function flushInbox(items: ChatConversation[] = [conv(7)], unreadMessages = 0, unreadConversations = 0): void {
    // Trả lời tới khi hết: trả lời một lệnh có thể kéo theo lệnh kế (gộp lần tải).
    let pending = http.match(isInbox);
    while (pending.length) {
      for (const req of pending) {
        req.flush(ok({items, page: 0, size: 100, totalItems: items.length, unreadMessages, unreadConversations}));
      }
      pending = http.match(isInbox);
    }
  }

  /** Bật service, socket ready, hộp thư có hội thoại 7. */
  function boot(items: ChatConversation[] = [conv(7)], unread = 0): FakeSocket {
    service.start();
    const ws = last();
    ws.ready();
    tick(0);
    flushInbox(items, unread, unread ? 1 : 0);
    return ws;
  }

  /** Mở hội thoại 7 với các tin cho sẵn (mới nhất). */
  function openThread(items: ChatMessage[], hasMore = false): void {
    service.setActive(7);
    http.expectOne(isMessages).flush(ok({
      items, hasMore,
      nextBeforeSequence: items.length ? items[0].sequence : null,
      nextAfterSequence: items.length ? items[items.length - 1].sequence : null
    }));
  }

  function end(): void {
    service.stop();
    flush();
    discardPeriodicTasks();
  }

  beforeEach(() => {
    localStorage.removeItem('user');
    sockets = [];
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        {provide: CHAT_SOCKET_FACTORY, useValue: (url: string) => {
          const ws = new FakeSocket(url);
          sockets.push(ws);
          return ws;
        }},
        {provide: CHAT_SOCKET_URL, useValue: () => 'wss://api.example.test/ws/chat'}
      ]
    });
    service = TestBed.inject(ChatService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.stop();
    localStorage.removeItem('user');
  });

  // ---------------------------------------------------------------- vòng đời

  it('chưa đăng nhập: không mở socket', () => {
    service.start();
    expect(sockets.length).toBe(0);
    expect(service.connection()).toBe('idle');
  });

  it('mở socket MỘT lần, gửi AUTH lúc open, token không nằm trong URL', fakeAsync(() => {
    const token = fakeJwt('a');
    login(token);
    service.start();
    service.start();
    expect(sockets.length).toBe(1);
    expect(last().url).toBe('wss://api.example.test/ws/chat');
    expect(last().url).not.toContain(token);

    last().open();
    expect(last().sent[0]).toEqual({type: 'AUTH', token});
    end();
  }));

  it('ready: PING theo heartbeatSeconds, tải lại hộp thư; đóng thì dọn interval, không chồng', fakeAsync(() => {
    login(fakeJwt('a'));
    service.start();
    http.match(isInbox).forEach(r => r.flush(ok({items: [], unreadMessages: 0, unreadConversations: 0})));
    const first = last();
    first.ready(42, 20);
    expect(service.connection()).toBe('open');
    tick(0);
    expect(http.match(isInbox).length).toBe(1);

    tick(20000);
    expect(first.pings()).toBe(1);
    tick(20000);
    expect(first.pings()).toBe(2);

    first.serverClose(1006);
    tick(1000);
    const second = last();
    expect(second).not.toBe(first);
    second.ready(42, 20);
    tick(0);
    http.match(isInbox);
    tick(20000);
    expect(first.pings()).withContext('interval cũ đã dọn').toBe(2);
    expect(second.pings()).withContext('chỉ một interval').toBe(1);
    end();
  }));

  it('nối lại với backoff 1s → 2s → 5s → 10s', fakeAsync(() => {
    login(fakeJwt('a'));
    service.start();
    http.match(isInbox);
    const waits = [1000, 2000, 5000, 10000, 10000];
    for (const wait of waits) {
      const count = sockets.length;
      last().serverClose(1006);
      expect(service.connection()).toBe('reconnecting');
      tick(wait - 1);
      expect(sockets.length).withContext('chưa tới giờ ' + wait).toBe(count);
      tick(1);
      expect(sockets.length).withContext('tới giờ ' + wait).toBe(count + 1);
    }
    end();
  }));

  it('1008 TOKEN_EXPIRED: làm mới token bằng luồng sẵn có rồi mở socket MỚI với token mới', fakeAsync(() => {
    login(fakeJwt('old'));
    boot();
    const first = last();
    first.serverClose(1008, 'TOKEN_EXPIRED');

    const refresh = http.expectOne(r => r.url.endsWith('auth/refresh-token'));
    const fresh = fakeJwt('new');
    refresh.flush(ok({accessToken: fresh, refreshToken: fakeJwt('refresh2', 86400)}));

    expect(sockets.length).toBe(2);
    last().open();
    expect(last().sent[0]).toEqual({type: 'AUTH', token: fresh});
    end();
  }));

  for (const reason of ['ACCOUNT_UNAVAILABLE', 'TOO_MANY_CONNECTIONS']) {
    it('1008 ' + reason + ': dừng hẳn, không nối lại', fakeAsync(() => {
      login(fakeJwt('a'));
      boot();
      last().serverClose(1008, reason);
      tick(60000);
      expect(sockets.length).toBe(1);
      expect(service.connection()).toBe('stopped');
      expect(service.stopReason()).toBe(reason);
      http.expectNone(r => r.url.endsWith('auth/refresh-token'));
      end();
    }));
  }

  it('1008 INVALID_AUTH_OR_FRAME với cùng token sai: thử làm mới MỘT lần rồi dừng, không lặp', fakeAsync(() => {
    login(fakeJwt('bad'));
    service.start();
    http.match(isInbox);
    last().open();
    last().serverClose(1008, 'INVALID_AUTH_OR_FRAME');

    const fresh = fakeJwt('still-bad');
    http.expectOne(r => r.url.endsWith('auth/refresh-token'))
      .flush(ok({accessToken: fresh, refreshToken: fakeJwt('refresh2', 86400)}));
    expect(sockets.length).toBe(2);
    last().open();
    last().serverClose(1008, 'INVALID_AUTH_OR_FRAME');

    tick(120000);
    expect(sockets.length).toBe(2);
    expect(service.connection()).toBe('stopped');
    http.expectNone(r => r.url.endsWith('auth/refresh-token'));

    // Gọi start() lại với CÙNG token: vẫn đứng yên.
    service.start();
    expect(sockets.length).toBe(2);
    // Token đổi (đăng nhập lại): được thử lại.
    login(fakeJwt('good'));
    service.start();
    expect(sockets.length).toBe(3);
    end();
  }));

  it('stop() (đăng xuất) đóng socket, không nối lại, xoá dữ liệu', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot([conv(7, {unreadCount: 2})], 2);
    expect(service.unreadMessages()).toBe(2);
    service.stop();
    expect(ws.closedWith?.code).toBe(1000);
    tick(60000);
    expect(sockets.length).toBe(1);
    expect(service.conversations().length).toBe(0);
    expect(service.unreadMessages()).toBe(0);
    end();
  }));

  it('đổi tài khoản: dọn bản cũ và mở socket mới', fakeAsync(() => {
    login(fakeJwt('a'), undefined, 42);
    const ws = boot();
    login(fakeJwt('b'), undefined, 77);
    service.start();
    expect(ws.closedWith).not.toBeNull();
    expect(sockets.length).toBe(2);
    end();
  }));

  // ---------------------------------------------------------------- hộp thư

  it('lỗi 5xx khi tải lại hộp thư KHÔNG xoá danh sách đang có', fakeAsync(() => {
    login(fakeJwt('a'));
    boot([conv(7), conv(8)]);
    expect(service.conversations().length).toBe(2);
    service.reloadInbox();
    http.expectOne(isInbox).flush({}, {status: 503, statusText: 'Unavailable'});
    expect(service.conversations().length).toBe(2);
    expect(service.inboxError()).toBeTrue();
    end();
  }));

  it('nhiều sự kiện sát nhau chỉ gây MỘT lần tải lại hộp thư', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot();
    ws.frame('conversation.updated', {conversationId: 7});
    ws.frame('conversation.updated', {conversationId: 7});
    ws.frame('message.created', message(1, 1));
    tick(1000);
    expect(http.match(isInbox).length).toBe(1);
    end();
  }));

  it('presence.changed cập nhật chấm xanh của đúng đối tác', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot([conv(7, {peerId: 9}), conv(8, {peerId: 10})]);
    ws.frame('presence.changed', {userId: 9, online: true});
    expect(service.conversation(7)!.peerOnline).toBeTrue();
    expect(service.conversation(8)!.peerOnline).toBeFalse();
    end();
  }));

  it('tin của đối tác tăng chưa đọc; tin của mình (cả tab khác) thì không', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot();
    ws.frame('message.created', message(1, 1, {senderId: 9}));
    expect(service.conversation(7)!.unreadCount).toBe(1);
    expect(service.unreadMessages()).toBe(1);
    expect(service.unreadConversations()).toBe(1);
    ws.frame('message.created', message(1, 1, {senderId: 9}));
    expect(service.unreadMessages()).withContext('cùng tin tới lại').toBe(1);
    ws.frame('message.created', message(2, 2, {senderId: 42}));
    expect(service.unreadMessages()).toBe(1);
    expect(service.conversation(7)!.lastSequence).toBe(2);
    end();
  }));

  // ---------------------------------------------------------------- gửi tin

  it('POST và WS cùng mang một tin: chỉ hiện MỘT lần (WS tới trước)', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot();
    openThread([]);
    service.send(7, '  Chào bạn  ');
    const post = http.expectOne(r => r.method === 'POST' && /conversations\/7\/messages$/.test(r.url));
    const uuid = post.request.body.clientMessageId;
    expect(post.request.body.content).toBe('Chào bạn');

    const saved = message(25, 1, {senderId: 42, clientMessageId: uuid, content: 'Chào bạn'});
    ws.frame('message.created', saved);
    post.flush(ok(saved));

    const items = service.threads()[7].items;
    expect(items.length).toBe(1);
    expect(items[0].status).toBe('sent');
    expect(items[0].id).toBe(25);
    end();
  }));

  it('POST về trước WS: vẫn một dòng', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot();
    openThread([]);
    service.send(7, 'xin chào');
    const post = http.expectOne(r => r.method === 'POST' && /messages$/.test(r.url));
    const saved = message(25, 1, {senderId: 42, clientMessageId: post.request.body.clientMessageId, content: 'xin chào'});
    post.flush(ok(saved));
    ws.frame('message.created', saved);
    expect(service.threads()[7].items.length).toBe(1);
    end();
  }));

  it('nội dung trống sau trim thì không gửi', fakeAsync(() => {
    login(fakeJwt('a'));
    boot();
    openThread([]);
    expect(service.send(7, '   \n ')).toBeFalse();
    expect(service.send(7, 'x'.repeat(4001))).toBeFalse();
    http.expectNone(r => r.method === 'POST');
    end();
  }));

  it('mất mạng: bong bóng "failed"; thử lại dùng CÙNG uuid và CÙNG nội dung', fakeAsync(() => {
    login(fakeJwt('a'));
    boot();
    openThread([]);
    service.send(7, 'phỏng vấn lúc 9h nhé');
    const first = http.expectOne(r => r.method === 'POST' && /messages$/.test(r.url));
    const body = {...first.request.body};
    first.error(new ProgressEvent('error'), {status: 0, statusText: 'Unknown Error'});

    const item = service.threads()[7].items[0];
    expect(item.status).toBe('failed');

    service.retry(7, item.key);
    expect(service.threads()[7].items[0].status).toBe('pending');
    const second = http.expectOne(r => r.method === 'POST' && /messages$/.test(r.url));
    expect(second.request.body).toEqual(body);
    second.flush(ok(message(30, 1, {senderId: 42, clientMessageId: body.clientMessageId, content: body.content})));
    expect(service.threads()[7].items.length).toBe(1);
    expect(service.threads()[7].items[0].status).toBe('sent');
    end();
  }));

  it('timeout cũng thành "failed" để thử lại', fakeAsync(() => {
    login(fakeJwt('a'));
    boot();
    openThread([]);
    service.send(7, 'a');
    const req = http.expectOne(r => r.method === 'POST' && /messages$/.test(r.url));
    tick(15000);
    expect(req.cancelled).toBeTrue();
    expect(service.threads()[7].items[0].status).toBe('failed');
    end();
  }));

  it('409 không tự gửi lại và retry() không làm gì', fakeAsync(() => {
    login(fakeJwt('a'));
    boot();
    openThread([]);
    service.send(7, 'a');
    http.expectOne(r => r.method === 'POST').flush({}, {status: 409, statusText: 'Conflict'});
    const item = service.threads()[7].items[0];
    expect(item.status).toBe('rejected');
    service.retry(7, item.key);
    tick(30000);
    http.expectNone(r => r.method === 'POST');
    end();
  }));

  // ---------------------------------------------------------------- đã đọc

  it('con trỏ đã đọc chỉ tiến: không gửi lùi, biên nhận cũ về trễ không làm lùi', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot([conv(7, {lastSequence: 5, unreadCount: 5})], 5);

    service.markRead(7, 5);
    service.markRead(7, 3);
    service.markRead(7, 5);
    const reqs: TestRequest[] = http.match(r => r.method === 'PATCH');
    expect(reqs.length).toBe(1);
    expect(reqs[0].request.body).toEqual({throughSequence: 5});
    reqs[0].flush(ok({conversationId: 7, readerId: 42, throughSequence: 5, unreadCount: 0}));
    expect(service.conversation(7)!.myReadSequence).toBe(5);
    expect(service.unreadMessages()).toBe(0);
    expect(service.unreadConversations()).toBe(0);

    // Biên nhận cũ (của một lệnh trước) tới trễ qua WS.
    ws.frame('conversation.read', {conversationId: 7, readerId: 42, throughSequence: 3, unreadCount: 2});
    expect(service.conversation(7)!.myReadSequence).toBe(5);
    expect(service.unreadMessages()).toBe(0);
    end();
  }));

  it('không bao giờ đánh dấu đọc khi chỉ tải hộp thư', fakeAsync(() => {
    login(fakeJwt('a'));
    boot([conv(7, {lastSequence: 5, unreadCount: 5})], 5);
    tick(5000);
    http.expectNone(r => r.method === 'PATCH');
    end();
  }));

  it('conversation.read của đối tác cập nhật peerReadSequence (chỉ tiến)', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot([conv(7, {peerId: 9, lastSequence: 4})]);
    ws.frame('conversation.read', {conversationId: 7, readerId: 9, throughSequence: 4, unreadCount: 0});
    expect(service.conversation(7)!.peerReadSequence).toBe(4);
    ws.frame('conversation.read', {conversationId: 7, readerId: 9, throughSequence: 2, unreadCount: 0});
    expect(service.conversation(7)!.peerReadSequence).toBe(4);
    expect(service.conversation(7)!.myReadSequence).toBe(0);
    end();
  }));

  // ---------------------------------------------------------------- tải bù / lịch sử

  it('nối lại: tải bù hội thoại đang mở theo afterSequence, lặp tới hasMore=false', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot();
    openThread([message(1, 1), message(2, 2)]);

    ws.serverClose(1006);
    tick(1000);
    last().ready();
    tick(0);
    flushInbox();

    const page1 = http.expectOne(r => isMessages(r) && r.params.get('afterSequence') === '2');
    page1.flush(ok({items: [message(3, 3), message(4, 4)], hasMore: true, nextBeforeSequence: 3, nextAfterSequence: 4}));
    const page2 = http.expectOne(r => isMessages(r) && r.params.get('afterSequence') === '4');
    page2.flush(ok({items: [message(5, 5)], hasMore: false, nextBeforeSequence: 5, nextAfterSequence: 5}));
    http.expectNone(isMessages);

    const thread = service.threads()[7];
    expect(thread.items.map(i => i.sequence)).toEqual([1, 2, 3, 4, 5]);
    expect(thread.syncedThrough).toBe(5);
    end();
  }));

  it('thấy lỗ hổng sequence qua WS thì tải bù từ con trỏ đã đồng bộ', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot();
    openThread([message(1, 1), message(2, 2), message(3, 3)]);
    ws.frame('message.created', message(6, 6));

    const req = http.expectOne(r => isMessages(r) && r.params.get('afterSequence') === '3');
    req.flush(ok({items: [message(4, 4), message(5, 5), message(6, 6)], hasMore: false, nextBeforeSequence: 4, nextAfterSequence: 6}));
    const thread = service.threads()[7];
    expect(thread.items.map(i => i.sequence)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(thread.syncedThrough).toBe(6);
    end();
  }));

  it('lịch sử: lần đầu 50 tin mới nhất, cuộn lên dùng beforeSequence', fakeAsync(() => {
    login(fakeJwt('a'));
    boot();
    service.setActive(7);
    const first = http.expectOne(isMessages);
    expect(first.request.params.get('size')).toBe('50');
    expect(first.request.params.has('beforeSequence')).toBeFalse();
    expect(first.request.params.has('afterSequence')).toBeFalse();
    first.flush(ok({items: [message(51, 51), message(52, 52)], hasMore: true, nextBeforeSequence: 51, nextAfterSequence: 52}));

    let added: boolean | undefined;
    service.loadOlder(7).then(value => added = value);
    const older = http.expectOne(r => isMessages(r) && r.params.get('beforeSequence') === '51');
    older.flush(ok({items: [message(50, 50)], hasMore: false, nextBeforeSequence: 50, nextAfterSequence: 50}));
    tick(0);
    expect(added).toBeTrue();
    expect(service.threads()[7].items.map(i => i.sequence)).toEqual([50, 51, 52]);
    expect(service.threads()[7].hasMoreBefore).toBeFalse();
    end();
  }));

  it('lỗi tải lịch sử không xoá tin đang hiện', fakeAsync(() => {
    login(fakeJwt('a'));
    const ws = boot();
    openThread([message(1, 1)]);
    ws.frame('message.created', message(5, 5));
    http.expectOne(isMessages).flush({}, {status: 500, statusText: 'Error'});
    const thread = service.threads()[7];
    expect(thread.items.map(i => i.sequence)).toEqual([1, 5]);
    expect(thread.error).toBeTrue();
    end();
  }));
});
