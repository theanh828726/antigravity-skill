# Trợ lý AI Soạn Thảo — Word Add-in

Add-in hỗ trợ soạn thảo văn bản hành chính với AI Gemini (miễn phí).
Tích hợp chuẩn **NĐ30/2020/NĐ-CP** và **Đảng HĐ05**.

## Tính năng

| Tab | Chức năng |
|-----|-----------|
| 🔍 Soát lỗi | Phát hiện lỗi chính tả, ngữ pháp, thể thức NĐ30 |
| ✏️ Viết lại | Viết lại theo 4 phong cách: Trang trọng / Súc tích / Học thuật / Cải thiện |
| 🛠️ Tiện ích | Tóm tắt, Giải thích, Dịch Anh-Việt, Căn cứ pháp lý, Góp ý, Đếm từ |
| 📋 Kho mẫu | 12 mẫu văn bản chuẩn (NĐ30 & Đảng HĐ05), chèn thẳng vào Word |

## Cài đặt

### Bước 1: Lấy Gemini API Key (miễn phí)
1. Truy cập https://aistudio.google.com
2. Đăng nhập Google → **Get API key** → **Create API key**
3. Copy key (bắt đầu bằng `AIza...`)

### Bước 2: Deploy file lên hosting miễn phí

**Option A — GitHub Pages** (đơn giản nhất):
```bash
# Push thư mục word-addin lên repo GitHub
# Bật GitHub Pages: Settings → Pages → Branch: main → Folder: /word-addin
# URL sẽ là: https://[username].github.io/[repo]/taskpane.html
```

**Option B — Vercel**:
```bash
npm i -g vercel
cd word-addin
vercel --prod
```

### Bước 3: Cập nhật manifest.xml
Mở `manifest.xml`, thay `https://localhost:3000` bằng URL thật của anh:
```xml
<SourceLocation DefaultValue="https://[username].github.io/[repo]/taskpane.html"/>
```

### Bước 4: Cài Add-in vào Word

**Word Desktop (Windows)**:
1. Mở Word → **Insert** → **Add-ins** → **My Add-ins**
2. Chọn **Upload My Add-in** → chọn file `manifest.xml`
3. Add-in xuất hiện trong tab **Home** hoặc **Insert**

**Word Desktop (Mac)**:
1. Mở Word → **Insert** → **Add-ins**
2. Chọn **Upload My Add-in**

### Bước 5: Nhập API Key
Trong sidebar add-in → nhấn ⚙️ → nhập Gemini API key → **Lưu**

## Mẫu văn bản có sẵn

### NĐ30 (8 mẫu)
- Công văn
- Biên bản họp
- Tờ trình
- Quyết định
- Thông báo
- Báo cáo
- Giấy mời
- Kế hoạch

### Đảng HĐ05 (4 mẫu)
- Nghị quyết
- Chỉ thị
- Thông báo kết luận
- Báo cáo công tác đảng

## Cấu trúc file

```
word-addin/
├── manifest.xml      ← Đăng ký add-in với Word
├── taskpane.html     ← Giao diện sidebar
├── js/
│   └── taskpane.js   ← Logic, Gemini API, templates
└── README.md
```

## Lưu ý

- Gemini Free Tier: **1.500 request/ngày**, đủ dùng thông thường
- API key lưu trong `localStorage` trên máy người dùng, không gửi lên server
- Add-in hoạt động tốt nhất trên Word 2016+ hoặc Microsoft 365
