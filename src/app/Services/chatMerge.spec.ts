import {ChatItem, ChatMessage} from '../Models/chat';
import {
  chatSocketUrl,
  contiguousThrough,
  itemFromMessage,
  lastSentSequence,
  mergeMessages,
  newClientMessageId
} from './chatMerge';

function msg(id: number, sequence: number, clientMessageId: string | null = null, senderId: number = 9): ChatMessage {
  return {id, conversationId: 7, sequence, senderId, clientMessageId, content: 'm' + sequence, createdAt: '2026-11-10T03:00:00Z'};
}

function pending(uuid: string, content: string = 'hi'): ChatItem {
  return {
    key: 'c' + uuid, id: null, sequence: null, conversationId: 7, senderId: 42, clientMessageId: uuid,
    content, createdAt: '2026-11-10T03:00:00Z', status: 'pending'
  };
}

describe('chatSocketUrl — địa chỉ WS suy ra từ API_URL lúc chạy', () => {
  it('https -> wss, bỏ /api/v1/, thêm /ws/chat', () => {
    expect(chatSocketUrl('https://api.phhjob.click/api/v1/')).toBe('wss://api.phhjob.click/ws/chat');
  });

  it('http -> ws, giữ cổng', () => {
    expect(chatSocketUrl('http://localhost:8080/api/v1/')).toBe('ws://localhost:8080/ws/chat');
  });

  it('không có dấu / cuối và có tiền tố đường dẫn', () => {
    expect(chatSocketUrl('https://host.example/backend/api/v1')).toBe('wss://host.example/backend/ws/chat');
  });

  it('API_URL tương đối thì theo trang đang mở', () => {
    expect(chatSocketUrl('/api/v1/', 'https://employer.example/messages')).toBe('wss://employer.example/ws/chat');
  });

  it('không bao giờ chứa token hay /api/v1', () => {
    const url = chatSocketUrl('https://api.phhjob.click/api/v1/');
    expect(url).not.toContain('api/v1');
    expect(url).not.toContain('token');
  });
});

describe('newClientMessageId', () => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  it('là UUID v4, mỗi lần một khác', () => {
    const a = newClientMessageId();
    const b = newClientMessageId();
    expect(a).toMatch(UUID);
    expect(a).not.toBe(b);
  });

  it('không có randomUUID (HTTP thường) vẫn sinh được UUID v4', () => {
    // randomUUID nằm trên Crypto.prototype: che bằng thuộc tính riêng rồi xoá đi.
    Object.defineProperty(crypto, 'randomUUID', {value: undefined, configurable: true, writable: true});
    try {
      expect(newClientMessageId()).toMatch(UUID);
    } finally {
      delete (crypto as any).randomUUID;
    }
    expect(typeof crypto.randomUUID).toBe('function');
  });
});

describe('mergeMessages — gộp theo id, sắp theo sequence', () => {
  it('cùng một tin tới hai lần (POST + WS) chỉ có MỘT dòng', () => {
    let items = mergeMessages([], [msg(25, 1, 'u-1')]);
    items = mergeMessages(items, [msg(25, 1, 'u-1')]);
    expect(items.length).toBe(1);
  });

  it('bong bóng tạm khớp clientMessageId thì trở thành tin đã lưu, không thêm dòng', () => {
    const items = mergeMessages([pending('4A34A139-90C1-4330-98FA-86F85FF47451')],
      [msg(25, 3, '4a34a139-90c1-4330-98fa-86f85ff47451', 42)]);
    expect(items.length).toBe(1);
    expect(items[0].status).toBe('sent');
    expect(items[0].id).toBe(25);
    expect(items[0].key).toBe('m25');
  });

  it('sắp theo sequence dù tới lộn xộn; tin tạm đứng cuối', () => {
    const items = mergeMessages([pending('x')], [msg(3, 3), msg(1, 1), msg(2, 2)]);
    expect(items.map(i => i.sequence)).toEqual([1, 2, 3, null]);
  });

  it('không xoá tin đang có khi trang mới rỗng', () => {
    const before = [itemFromMessage(msg(1, 1))];
    expect(mergeMessages(before, [])).toBe(before);
  });
});

describe('contiguousThrough — phát hiện lỗ hổng sequence', () => {
  it('dừng ở chỗ thiếu', () => {
    const items = mergeMessages([], [msg(1, 1), msg(2, 2), msg(3, 3), msg(6, 6)]);
    expect(contiguousThrough(items, 0)).toBe(3);
    expect(lastSentSequence(items)).toBe(6);
  });

  it('bỏ qua tin tạm', () => {
    const items = [...mergeMessages([], [msg(1, 1)]), pending('p')];
    expect(contiguousThrough(items, 0)).toBe(1);
  });
});
