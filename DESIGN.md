---
name: SmartJob — Cổng doanh nghiệp
description: Cổng để nhà tuyển dụng đăng tin và xử lý hồ sơ — cùng ngữ pháp thiết kế với hai cổng kia, đi màu xanh dương.
colors:
  brand: "#2563EB"
  brand-light: "#60A5FA"
  brand-mid: "#1D4ED8"
  brand-dark: "#1E40AF"
  brand-deep: "#1E3A8A"
  ink: "#0B1220"
  label: "#64748B"
  faint: "#94A3B8"
  paper: "#FCFDFE"
  ground: "#F5F8FC"
  tint: "#EFF6FF"
  tint-strong: "#DBEAFE"
  field: "#F8FAFC"
  rule: "#D3DCE8"
  line: "#E2E8F0"
  line-hover: "#CBD5E1"
  mark: "#DBEAFE"
  danger: "#C0392B"
  danger-bg: "#FDF2F0"
typography:
  display:
    fontFamily: "Be Vietnam Pro, Segoe UI, Inter, system-ui, sans-serif"
    fontSize: "38px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.045em"
  headline:
    fontFamily: "Be Vietnam Pro, Segoe UI, Inter, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Be Vietnam Pro, Segoe UI, Inter, system-ui, sans-serif"
    fontSize: "25px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.03em"
  subtitle:
    fontFamily: "Be Vietnam Pro, Segoe UI, Inter, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Be Vietnam Pro, Segoe UI, Inter, system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "normal"
  label:
    fontFamily: "Be Vietnam Pro, Segoe UI, Inter, system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 600
    lineHeight: 1.45
    letterSpacing: "normal"
rounded:
  none: "0"
  sheet: "4px"
  sm: "7px"
  md: "8px"
  lg: "10px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "22px"
  edge: "28px"
  section: "56px"
components:
  button-primary:
    backgroundColor: "{colors.brand-dark}"
    textColor: "#FFFFFF"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  button-primary-hover:
    backgroundColor: "{colors.brand-deep}"
    textColor: "#FFFFFF"
  link:
    backgroundColor: "transparent"
    textColor: "{colors.brand-deep}"
    rounded: "{rounded.none}"
    padding: "2px 0"
  link-hover:
    textColor: "{colors.ink}"
  input:
    backgroundColor: "#FFFFFF"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
  filter-chip:
    backgroundColor: "transparent"
    textColor: "{colors.label}"
    rounded: "{rounded.pill}"
    padding: "6px 13px"
  filter-chip-on:
    backgroundColor: "{colors.brand-dark}"
    textColor: "#FFFFFF"
    rounded: "{rounded.pill}"
    padding: "6px 13px"
  status-dot:
    rounded: "{rounded.pill}"
    width: "7px"
    height: "7px"
  list-row:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    borderColor: "{colors.rule}"
    rounded: "{rounded.lg}"
    padding: "15px 12px"
    gap: "{spacing.sm}"
  list-row-hover:
    backgroundColor: "{colors.tint}"
    borderColor: "{colors.line-hover}"
  cv-sheet:
    backgroundColor: "#FFFFFF"
    rounded: "{rounded.sheet}"
    width: "794px"
    height: "1123px"
---
# Design System: SmartJob — Cổng doanh nghiệp

## Overview

**Creative North Star: "Tờ hồ sơ"**

SmartJob có ba cổng — ứng viên, doanh nghiệp, quản trị — và cả ba là **một tập
hồ sơ đặt trên mặt bàn**. Thứ chạy qua cả hệ thống là một tờ giấy A4 thật: ứng
viên soạn nó, nhà tuyển dụng đọc nó, quản trị viên soạn ra khuôn của nó. Nên cả ba ứng dụng cư xử như giấy
chứ không như bảng điều khiển. Nền là giấy ngà. Nội dung đặt thẳng lên nền đó
và ngăn nhau bằng đường kẻ, không bỏ vào thẻ trắng bo góc viền xám. Chỗ duy
nhất còn đổ bóng là tờ CV thật.

Sức nặng đến từ chữ, không từ khung. Chữ là Be Vietnam Pro — font do người Việt
vẽ cho tiếng Việt, dấu thanh thiết kế riêng cho từng nguyên âm chứ không mượn
dấu bảng Latin rồi chèn lên. Ba cổng dùng chung đúng font này.

**Ba cổng khác nhau đúng ở sắc màu, và đó là chủ ý.** Ứng viên xanh chuối,
doanh nghiệp xanh dương, quản trị đỏ — nhìn vào là biết đang đứng ở đâu, không
nhầm cổng. Mọi thứ khác — thang chữ, đường kẻ, chấm trạng thái, luật đổ bóng,
khoảnh khắc chuyển trang — giống hệt nhau. Cổng này đi màu xanh dương
(`#2563EB`).

Hệ thống này **từ chối** cái vẻ mặc định mà nó thay thế: thẻ trắng bo 14px viền
nhạt làm khung cho mọi danh sách, viên trạng thái nhuộm nền xếp cạnh nhau, font
hệ điều hành, và màu thương hiệu dùng cho mọi điểm nhấn đến mức không điểm nào
còn là điểm nhấn.

**Key Characteristics:**

- Nền giấy `#FCFDFE`, không thẻ, không viền bao quanh nội dung.
- Đường kẻ `#D3DCE8` gánh toàn bộ việc chia tách.
- Thang chữ chênh mạnh: 38 / 26 / 25 / 15 / 13.5 / 12.5.
- Màu nền chỉ dành cho việc cần làm; trạng thái là chấm màu cộng chữ mực.
- Bóng đổ chỉ dành cho tờ CV khổ A4.
- Một khoảnh khắc chuyển động có chủ ý, đặt đúng vào cử động chính của ứng dụng.

> **Mức độ đã áp dụng.** Nền móng đã nằm trong mã: font, token `$paper` /
> `$rule` / `$mark`, lớp `.work` trong `styles.scss`, và khoảnh khắc chuyển
> trang. Các màn hiện có **chưa** được dựng lại — chúng vẫn mang thẻ và viên
> trạng thái của bản cũ, và sẽ chuyển sang hệ này từng màn một. Màn nào dựng
> mới thì thêm class `work` vào thẻ gốc và theo tài liệu này ngay từ đầu.

## Colors

Bảng màu là một dải xanh dương trên nền giấy ngà, cộng các màu tín hiệu mượn
từ ngoài dải đó.

### Primary

- **Xanh dương doanh nghiệp** (`#2563EB`): viền ô nhập đang gõ, vòng focus. Đạt
  5.17:1 với chữ trắng nên dùng làm nền cũng được — khác cổng ứng viên, nơi sắc
  cơ bản quá sáng để chứa chữ.
- **Xanh dương đậm** (`#1E40AF`): nền nút chính, nền bộ lọc đang bật (8.72:1).
- **Xanh navy** (`#1E3A8A`): chữ của liên kết, màu nhấn khi rê chuột (10.17:1).

### Neutral

- **Mực** (`#0B1220`): mọi chữ chính.
- **Mực nhạt** (`#64748B`): chữ phụ, nhãn, dự kiện. Đạt 4.67:1 trên nền giấy.
- **Giấy** (`#FCFDFE`): nền của mọi mặt làm việc.
- **Nền phủ** (`#EFF6FF`): hàng đang rê chuột, khung hỏi lại, viên nhãn.
- **Đường kẻ** (`#D3DCE8`): chia hàng, chia mục, chia khối. Đậm hơn
  `#E2E8F0` một nhịp vì nó gánh việc chia tách một mình, không còn một cái
  hộp đỡ lưng.
- **Viền** (`#E2E8F0`): chỉ còn dùng cho ô nhập và mép tờ CV.

### Named Rules

**Luật Nhuộm Nền.** Nền màu là đặc quyền của việc đang chờ người dùng làm. Trên
một màn bất kỳ, tối đa hai thứ được nhuộm: nút hành động chính và dấu báo việc
chưa xử lý. Mọi thứ khác là chữ mực trên giấy.

**Luật Chấm Thay Viên.** Trạng thái hiện bằng một chấm tròn 7px cộng một chữ
màu mực, không bằng một viên bo tròn nhuộm nền. Bảy viên màu xếp cạnh nhau thì
không viên nào còn nổi; chấm nhỏ trả lại sức nặng cho chữ. Màu chấm sống trong
`--fg` đặt bởi `[data-s='<MÃ>']`, nên một bảng màu phục vụ cả viên trạng thái
lẫn chấm trong bộ lọc.

**Luật Một Sắc Một Cổng.** Không mượn màu của cổng khác. Xanh chuối là ứng
viên, xanh dương là doanh nghiệp, đỏ là quản trị. Một màn mang nhầm sắc là một
màn nói dối người dùng về chỗ họ đang đứng.

**Luật Nền Chứa Chữ.** Bề mặt có chữ trắng dùng `#1E40AF` hoặc đậm hơn. `#2563EB`
vẫn đạt 5.17:1 nên dùng được, nhưng để dành nó cho viền và vòng focus thì nút
chính mới giữ được sức nặng riêng.

## Typography

**Chữ duy nhất:** Be Vietnam Pro (lui về Segoe UI, Inter, system-ui)

**Character:** Một sans hình học ấm, do người Việt vẽ cho tiếng Việt. Dấu thanh
được thiết kế riêng cho từng nguyên âm thay vì mượn dấu bảng Latin rồi chèn
lên, nên chữ có dấu không bị chen và dòng không nhảy. Bốn độ đậm 400/500/600/700,
nạp qua Google Fonts với `display: swap`.

### Hierarchy

- **Display** (700, 38px, 1.05, −0.045em): dành cho đúng một con số quan trọng
  nhất của màn, nếu màn đó có. Không dùng làm tiêu đề.
- **Headline** (700, 26px, −0.03em): tiêu đề trang.
- **Title** (700, 25px, 1.25, −0.03em): tên của thứ đang mở trên màn chi tiết.
- **Subtitle** (700, 15px, −0.01em): tiêu đề mục. Khoảng trống phía trên luôn
  lớn hơn phía dưới (22px trên, 6px dưới).
- **Body** (400, 13.5px, 1.65): mọi chữ đọc. Khổ dừng ở 68ch.
- **Label** (600, 12.5px): chữ phụ, dự kiện, nhãn trạng thái, bộ lọc.

### Named Rules

**Luật 68 Ký Tự.** Khối chữ dài giới hạn `max-width: 68ch`. Một cột rộng 880px
mà thả chữ 13.5px chạy hết bề ngang thì mỗi dòng gần 100 ký tự — mắt đi hết
dòng rồi lạc khi quay về đầu.

**Luật Số Thẳng Cột.** Mọi con số đọc theo cột — ngày, giờ, số lượng, số trang —
mang `font-variant-numeric: tabular-nums`.

**Luật Gạch Chân Hạ Thấp.** Liên kết dùng `text-underline-offset: 3px`. Gạch
chân mặc định đi ngang qua dấu nặng và dấu móc của tiếng Việt.

**Luật Thông Báo Giữ Font Hệ Thống.** Thông báo nổi (toast) cố ý **không** dùng
Be Vietnam Pro. Nó là chữ nhỏ hiện chớp nhoáng rồi biến mất; font hệ thống đọc
gọn hơn ở cỡ đó và không phải chờ tải. Cả ba cổng theo cùng ngoại lệ này.

## Layout

Thanh menu là **một cột dọc ghim bên trái** (`position: fixed`, 320px, thu còn
76px). Trang nội dung tự chừa lề bằng `var(--sidebar-w)`; dưới 1080px thanh menu
quay về dạng ngang trên đầu trang. Mặt làm việc bên trong là một cột hẹp căn
giữa, lề ngoài 28px.

Danh sách và chi tiết là **hai màn riêng**, không chia đôi một màn. Mỗi danh
sách có đường dẫn mang theo bộ lọc; mỗi đối tượng có đường dẫn riêng.

Trong danh sách, đường kẻ và vệt rê chuột **tràn rộng hơn chữ 12px** mỗi bên,
còn chữ thì lùi vào đúng mép trái của màn chi tiết. Qua lại giữa hai màn, dòng
chữ không nhảy ngang.

Nhịp dọc: 6px trong một nhóm, 14px giữa hai dòng liên quan, 22px trước một tiêu
đề mục, 56px chừa dưới đáy trang.

### Named Rules

**Luật Một Nhịp Cuộn.** Không có khung cuộn lồng trong khung cuộn. Danh sách
không dính trần và không có `max-height` riêng; cả trang cuộn một nhịp.

## Elevation & Depth

Hệ thống **phẳng**. Chiều sâu đến từ sắc độ nền (giấy `#FCFDFE` → nền phủ
`#EFF6FF`) và từ đường kẻ, không từ bóng đổ.

Ngoại lệ là tờ CV khổ A4. Nó là vật thể thật trong hệ thống — thứ được in ra và
nộp đi — nên nó được đổ bóng để nổi lên khỏi mặt giấy.

### Shadow Vocabulary

- **Giấy nằm yên** (`box-shadow: 0 2px 8px rgba(18, 25, 11, .06)`): ảnh xem
  trước một tờ CV trong danh sách.
- **Giấy nhấc lên** (`box-shadow: 0 12px 28px rgba(18, 25, 11, .13)`): tờ CV khi
  rê chuột, kèm `translateY(-3px)`.
- **Giấy trên bàn** (`box-shadow: 0 12px 34px rgba(18, 25, 11, .11)`): tờ CV đầy
  đủ trên màn chi tiết.

Vòng sáng focus là **vòng trạng thái, không phải bóng** — nó không có độ lệch vì
nó không giả vờ là chiều sâu.

### Named Rules

**Luật Chỉ Giấy Mới Có Bóng.** Nếu thứ đang dựng không phải một tờ CV khổ A4 thì
nó không được đổ bóng. Phân tách dùng đường kẻ hoặc sắc độ nền.

## Shapes

Hình khối **ít bo tròn và hiếm khi đóng khung**. Thứ gì không cần ranh giới thì
không có ranh giới.

- **0px** — khung danh sách, khung chi tiết, mục trong trang.
- **4px** — tờ CV. Đúng độ bo của một tờ giấy chụp lại, không hơn.
- **7px** — nút lùi/tới của dải số trang.
- **8px** — nút và ô nhập. Độ bo chuẩn của mọi thứ bấm và gõ được.
- **10px** — hàng danh sách, và khung hỏi lại chen vào giữa dòng đọc.
- **999px** — chấm trạng thái, viên nhãn, bộ lọc.

Viền 1px còn ở ba chỗ: ô nhập, mép tờ CV, và hàng danh sách — hàng dùng cùng
màu với đường kẻ, vì nó chính là đường kẻ đã khép lại.

### Named Rules

**Luật Không Hộp.** Khung danh sách, khung chi tiết và mục trong trang không có
nền trắng, không viền, không bo góc. Thêm một cái hộp là phải trả lời được nó
ngăn cái gì khỏi cái gì.

**Hàng danh sách là ngoại lệ đã trả lời được câu đó** (chốt 01/11/2026, do người
dùng yêu cầu: hàng cũ dính sát nhau, đọc không ra ranh giới). Nó ngăn *một tin
tuyển dụng này* khỏi *tin kế tiếp* — ranh giới có thật, và nó là đích bấm, nên
nó cần hình dáng. Nhưng ngoại lệ dừng lại ở đúng mức đó: **viền 1px cùng màu
đường kẻ, bo 10px, không nền, không bóng.** Hàng vẫn là một DẢI tràn hết bề
ngang cột, không phải một THẺ trong lưới. Nền trắng, viền `#E2E8DA` và bóng đổ
vẫn bị cấm — đó mới là diện mạo mà hệ thống này thay thế.

## Components

### Buttons

- **Shape:** bo 8px, chuyển màu nền trong 0.16s.
- **Primary:** nền `#1E40AF`, chữ trắng, đệm `10px 18px`, 13.5px/600.
  Rê chuột chuyển `#1E3A8A`. Một màn có tối đa một nút này.
- **Hành động phụ là liên kết, không phải nút.** Chữ `#1E3A8A`, 13px/600,
  gạch chân 1px hạ xuống 3px; rê chuột đổi sang màu mực.
- **Disabled:** `opacity: .5`, con trỏ `not-allowed`.

### Chips

- **Bộ lọc:** nền trong suốt, viền `#D3DCE8`, bo 999px, `6px 13px`, chữ
  `#64748B`. Bật lên thì **đảo hẳn**: nền `#1E40AF`, chữ trắng —
  không phải nhuộm nhạt rồi đổi viền.
- **Nhãn dữ liệu:** nền `#EFF6FF`, chữ `#1E3A8A`, `5px 11px`.

### Status

Một chấm 7px bo tròn mang màu trạng thái, cộng một chữ 12.5px/600 màu mực.

Bảng màu trạng thái của cổng này **chưa được chốt** — nó phụ thuộc vào tập
trạng thái của tin tuyển dụng và hồ sơ ứng tuyển, và sẽ được định nghĩa khi màn tương ứng được
dựng lại. Nguyên tắc khi chốt: màu kể một hành trình chứ không chỉ đánh dấu
khác biệt, và mỗi màu phải đạt 3:1 so với cả nền giấy lẫn nền phủ.

### List rows

- Mỗi hàng là một **dải bo góc rời**: viền `1px solid #D3DCE8`, bo 10px, không nền,
  không bóng. Các dải cách nhau 6–10px; không có vạch kẻ nào giữa chúng, vì mỗi
  dải đã tự khép kín đường kẻ của mình.
- Đệm `15px 12px`, lề âm `-12px` để dải tràn rộng hơn chữ một nhịp, còn chữ
  vẫn thẳng mép với màn chi tiết.
- Rê chuột: nền `#EFF6FF`, viền đậm lên `#CBD5E1`, tên đổi sang `#1E3A8A`, mũi nhọn cuối
  hàng đổi màu và nhích sang phải 2px.
- Cả hàng là **một thẻ liên kết phủ kín** (`position: absolute; inset: 0`), vì
  hàng dẫn sang một trang khác — mở tab mới và sao chép địa chỉ phải dùng được.
  Thẻ đó mang `border-radius: inherit`, không phải một con số riêng: thiếu nó
  thì vòng focus vẽ ra một góc vuông chạy ra ngoài góc đã bo của hàng.

- Danh sách của app này là `<table>` thật, vì cột thẳng hàng mới so sánh được
  nhiều dòng số. Ở đó dải dựng bằng `border-collapse: separate` và
  `border-spacing: 0 6px` — tách theo chiều dọc, không tách cột; viền đặt trên
  từng `<td>` vì `<tr>` không có hộp riêng ở chế độ này, và chỉ ô đầu và ô cuối
  bo góc. Thẻ bọc chừa 10px mỗi bên, không thì viền dải và viền thẻ nằm cạnh
  nhau thành một vạch đôi chạy dọc cả danh sách. Dải đầu bảng bo góc theo.

### Inputs

- Nền trắng, viền 1px `#E2E8F0`, bo 8px, đệm `10px 14px`, 13.5px.
- Focus: viền `#2563EB` cộng một vòng cùng sắc ở alpha thấp.
- Ô có biểu tượng: biểu tượng 18px đặt tuyệt đối ở `left: 13px`, ô nhập chừa
  `padding-left: 39px`. **Khai báo chừa lề phải đứng sau khối dùng chung** — khối
  đó đặt `padding` bằng lối viết gộp và sẽ ghi đè lề trái nếu đứng trước.

### Browser surfaces

Mặt làm việc mang class `.work`, và lớp đó đặt lại những thứ trình duyệt vẽ hộ:
vệt bôi đen (`#DBEAFE`, chữ `#1E3A8A`), con trỏ nháy
(`#1E40AF`), thanh cuộn mảnh 11px, vòng focus 2px lệch 2px, và độ hạ
gạch chân.

### Motion

Đúng **một khoảnh khắc có chủ ý**: bước từ một danh sách vào một thứ trong đó.
Trang cũ lùi lên 6px và tan trong 0.2s (`cubic-bezier(.4, 0, 1, 1)`); trang mới
dâng lên 10px từ dưới trong 0.42s (`cubic-bezier(.16, 1, .3, 1)`). Trang mới đi
chậm hơn trang cũ: thứ đang tới đáng được nhìn lâu hơn thứ vừa rời đi. Toàn bộ
tắt khi người dùng xin giảm chuyển động.

Ngoài khoảnh khắc đó, chuyển động chỉ là phản hồi trạng thái: 0.14–0.16s cho
màu nền, màu viền và cú nhích 2px của mũi nhọn.

## Do's and Don'ts

### Do:

- **Do** thêm class `work` vào thẻ gốc của mọi màn thao tác mới.
- **Do** đặt nội dung thẳng lên nền giấy `#FCFDFE` và chia bằng đường kẻ
  `#D3DCE8`.
- **Do** để chênh lệch cỡ chữ gánh việc phân cấp, đừng cho một con số quan trọng
  một cái hộp tô nền.
- **Do** hiện trạng thái bằng chấm 7px cộng chữ màu mực.
- **Do** dừng khối chữ dài ở `68ch` và gắn `tabular-nums` cho số đọc theo cột.
- **Do** dùng thẻ liên kết cho hàng danh sách dẫn sang trang khác, không dùng nút.
- **Do** giữ nguyên sắc xanh dương của cổng này.

### Don't:

- **Don't** bọc danh sách hay khung chi tiết trong thẻ trắng bo 14px viền nhạt.
  Đó chính là diện mạo mà hệ thống này thay thế.
- **Don't** nhuộm nền cho thứ gì không phải việc đang chờ người dùng làm.
- **Don't** đổ bóng cho thứ không phải tờ CV khổ A4.
- **Don't** lồng khung cuộn trong khung cuộn, hay cho danh sách dính trần.
- **Don't** mượn sắc màu của cổng khác.
- **Don't** thêm hiệu ứng xuất hiện cho từng khối. Ứng dụng có đúng một khoảnh
  khắc chuyển động, và nó nằm ở bước chuyển trang.
- **Don't** dùng VIẾT HOA giãn chữ làm nhãn mục — hệ thống này đi theo chữ in và
  đường kẻ, không theo ngôn ngữ bảng điều khiển.
- **Don't** đổi font của thông báo nổi (toast). Nó cố ý giữ font hệ thống.
