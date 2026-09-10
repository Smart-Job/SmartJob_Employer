# src_base — khung nguồn sạch để clone sang dự án mới

Bộ khung giữ nguyên lối code của dự án cũ (standalone component, `HttpClientModule`
trong `imports`, service là class thường dùng qua `new XService(this.http)`,
`ResponseBackend` với `code === 1`), đã bỏ hết nghiệp vụ riêng của QLBS và
bổ sung sẵn đa ngữ **tiếng Việt / English**.

## Có sẵn những gì

```
src_base/
├── index.html, main.ts, styles.scss
├── assets/i18n/
│   ├── vi.json                  # file dịch tiếng Việt
│   └── en.json                  # file dịch tiếng Anh
└── app/
    ├── app.config.ts            # API_URL, danh sách ngôn ngữ, cấu hình ngx-translate
    ├── app.routes.ts            # login / register / home
    ├── app.component.*          # router-outlet + nạp ngôn ngữ lúc khởi động
    ├── Models/
    │   ├── response.ts          # ResponseBackend
    │   ├── user.ts
    │   └── menu.ts
    ├── Services/
    │   ├── apiHeader.ts         # buildHeaders() - Accept-Language + Bearer token
    │   ├── tokenService.ts      # đọc/ghi idToken trong localStorage
    │   ├── languageService.ts   # đổi & ghi nhớ ngôn ngữ
    │   ├── userService.ts       # login/register/thông tin/đổi mật khẩu (mẫu)
    │   └── menuService.ts       # menu động (xóa nếu dùng menu tĩnh)
    └── Components/
        ├── Auth/login, Auth/register
        ├── Home/home            # trang mẫu, copy để tạo màn hình mới
        └── Share/menu, Share/end-page, Share/language-switcher
```

## Cách dùng cho dự án mới

1. Copy thư mục `src_base` sang dự án mới, đổi tên thành `src`.
2. Chép thêm `favicon.ico` và ảnh vào `src/assets/`.
3. Cài 2 package đa ngữ:

   ```bash
   npm install @ngx-translate/core@^15.0.0 @ngx-translate/http-loader@^8.0.0
   ```

4. Sửa `app/app.config.ts`: đổi `API_URL` sang địa chỉ backend của dự án mới.
5. Chạy `ng serve`.

`angular.json` không cần sửa gì thêm: mục `assets` đã trỏ tới `src/assets`,
nên `assets/i18n/*.json` được phục vụ sẵn.

## Thêm màn hình mới

Copy `Components/Home/home` sang thư mục nhóm tương ứng, rồi:

- khai báo route trong `app.routes.ts`;
- thêm service vào `Services/` theo mẫu `userService.ts`;
- thêm chuỗi hiển thị vào **cả** `vi.json` và `en.json`.

## Đa ngữ hoạt động thế nào

**Trong template** — dùng pipe `translate`:

```html
<h1>{{ 'login.title' | translate }}</h1>
<input placeholder="{{ 'common.searchPlaceholder' | translate }}"/>
```

Component phải có `TranslateModule` trong `imports`.

**Trong code TypeScript** — dùng `TranslateService`:

```ts
constructor(private translate: TranslateService) {}

alert(this.translate.instant('login.failed'));
```

**Đổi ngôn ngữ** — đặt `<app-language-switcher></app-language-switcher>` vào bất
kỳ đâu (đã có sẵn trong `menu`, `login`, `register`). Đổi có hiệu lực ngay,
không tải lại trang, và lựa chọn được lưu trong `localStorage['language']`.

**Thông báo lỗi từ backend** — `buildHeaders()` trong `Services/apiHeader.ts` gắn
`Accept-Language` theo đúng ngôn ngữ đang chọn, nên `response.message` server trả
về đã đúng ngôn ngữ, cứ `alert(response.message)` như cũ.

**Thêm ngôn ngữ thứ ba** (ví dụ tiếng Nhật):

1. thêm `'ja'` vào `SUPPORTED_LANGUAGES` trong `app.config.ts`;
2. tạo `assets/i18n/ja.json`;
3. thêm `"ja": "日本語"` vào mục `language` của tất cả file dịch.

## Quy ước đặt key dịch

`<màn hình>.<thành phần>` — ví dụ `login.title`, `register.submit`.
Chuỗi dùng chung nhiều nơi đặt trong `common.*`.

Kiểm tra hai file dịch không bị thiếu key:

```bash
node -e "const f=r=>{const o=JSON.parse(require('fs').readFileSync(r,'utf8'));const g=(x,p='')=>Object.entries(x).flatMap(([k,v])=>typeof v==='object'?g(v,p+k+'.'):[p+k]);return g(o)};const vi=f('src/assets/i18n/vi.json'),en=f('src/assets/i18n/en.json');console.log('thiếu ở en:',vi.filter(k=>!en.includes(k)));console.log('thiếu ở vi:',en.filter(k=>!vi.includes(k)))"
```

## Lưu ý

- `alert()` và `console.log` giữ nguyên như dự án cũ để bạn quen tay; đổi sang
  toast/snackbar lúc nào cũng được.
- `MenuComponent` đang gọi API `menu/homepage`. Nếu dự án mới dùng menu tĩnh thì
  xóa `ngOnInit`, `menuService.ts`, `Models/menu.ts` và khai báo thẳng mảng `menu`.
- `buildHeaders()` có gắn `ngrok-skip-browser-warning`; bỏ dòng đó nếu backend
  không chạy qua ngrok.
