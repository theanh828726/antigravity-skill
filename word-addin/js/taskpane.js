'use strict';

// ═══════════════════════════════════════════════════════════════
// TEMPLATES DATA — NĐ30 & Đảng HĐ05
// ═══════════════════════════════════════════════════════════════
const TEMPLATES = [
  {
    id: 'cong-van',
    name: 'Công văn',
    category: 'nd30',
    desc: 'Trao đổi, truyền đạt thông tin giữa các cơ quan',
    icon: '📄',
    content: `[TÊN CƠ QUAN CHỦ QUẢN]              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
[TÊN CƠ QUAN BAN HÀNH]                   Độc lập - Tự do - Hạnh phúc
  ─────────────────────────                     ─────────────────────────

Số:      /CV-...                     [Địa danh], ngày     tháng     năm 2026


V/v: [Trích yếu nội dung]


Kính gửi: [Tên cơ quan / đơn vị / cá nhân]

[Phần mở đầu - nêu lý do, căn cứ pháp lý...]

[Nội dung chính của công văn...]

[Phần kết - đề xuất hoặc yêu cầu...]

Trân trọng./.


Nơi nhận:                              [QUYỀN HẠN, CHỨC VỤ NGƯỜI KÝ]
- Như trên;                            (Chữ ký, con dấu)
- Lưu: VT, ...
                                        [Họ và tên]`
  },
  {
    id: 'bien-ban-hop',
    name: 'Biên bản họp',
    category: 'nd30',
    desc: 'Ghi lại diễn biến và kết quả cuộc họp',
    icon: '📝',
    content: `[TÊN CƠ QUAN CHỦ QUẢN]              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
[TÊN CƠ QUAN BAN HÀNH]                   Độc lập - Tự do - Hạnh phúc
  ─────────────────────────                     ─────────────────────────

Số:      /BB-...                     [Địa danh], ngày     tháng     năm 2026


BIÊN BẢN HỌP
[Nội dung cuộc họp]

1. Thời gian: Bắt đầu lúc ... giờ ... phút, ngày     tháng     năm 2026.
2. Địa điểm: [Phòng họp / Hội trường ...]
3. Thành phần tham dự:
   - Chủ trì: Ông/Bà [...], Chức vụ: [...]
   - Thư ký: Ông/Bà [...], Chức vụ: [...]
   - Thành viên tham dự: .../... người (vắng mặt: ... người, lý do: ...).
4. Nội dung cuộc họp:
   a) Quán triệt mục đích, yêu cầu, nội dung của cuộc họp...
   b) Trao đổi, thảo luận...
   c) Kết luận của chủ trì...

5. Kết quả biểu quyết (nếu có): .../... đồng ý; .../... không đồng ý; .../... không có ý kiến.

Cuộc họp kết thúc lúc ... giờ ... phút cùng ngày./.


         THƯ KÝ                                  CHỦ TRÌ CUỘC HỌP
  (Chữ ký, họ tên)                         (Chữ ký, họ tên, đóng dấu)`
  },
  {
    id: 'to-trinh',
    name: 'Tờ trình',
    category: 'nd30',
    desc: 'Đề xuất với cơ quan/người có thẩm quyền xem xét, phê duyệt',
    icon: '📋',
    content: `[TÊN CƠ QUAN CHỦ QUẢN]              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
[TÊN CƠ QUAN BAN HÀNH]                   Độc lập - Tự do - Hạnh phúc
  ─────────────────────────                     ─────────────────────────

Số:      /TTr-...                    [Địa danh], ngày     tháng     năm 2026


TỜ TRÌNH
Về việc [...]


Kính gửi: [Tên cơ quan / người có thẩm quyền]

I. SỰ CẦN THIẾT
[Nêu lý do, bối cảnh, căn cứ pháp lý dẫn đến việc cần trình...]

II. NỘI DUNG
[Nêu rõ nội dung đề xuất, phương án thực hiện...]

III. DỰ KIẾN KHÓ KHĂN VÀ GIẢI PHÁP (nếu có)
[...]

IV. KIẾN NGHỊ
Căn cứ [văn bản pháp lý...], [Tên cơ quan] kính trình [Tên cơ quan/người có thẩm quyền] xem xét, [phê duyệt/chấp thuận/quyết định] về:
1. [Nội dung kiến nghị 1]
2. [Nội dung kiến nghị 2]

[Tên cơ quan] trân trọng kính trình./.


Nơi nhận:                              [QUYỀN HẠN, CHỨC VỤ NGƯỜI KÝ]
- Như trên;                            (Chữ ký, con dấu)
- Lưu: VT, ...
                                        [Họ và tên]`
  },
  {
    id: 'quyet-dinh',
    name: 'Quyết định',
    category: 'nd30',
    desc: 'Ban hành quyết định về một vấn đề thuộc thẩm quyền',
    icon: '📜',
    content: `[TÊN CƠ QUAN CHỦ QUẢN]              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
[TÊN CƠ QUAN BAN HÀNH]                   Độc lập - Tự do - Hạnh phúc
  ─────────────────────────                     ─────────────────────────

Số:      /QĐ-...                     [Địa danh], ngày     tháng     năm 2026


QUYẾT ĐỊNH
Về việc [...]


[CHỨC VỤ NGƯỜI CÓ THẨM QUYỀN KÝ QUYẾT ĐỊNH]

Căn cứ [tên văn bản pháp lý 1] ngày ... tháng ... năm ... của [cơ quan ban hành] về [nội dung];
Căn cứ [tên văn bản pháp lý 2]...;
Căn cứ Tờ trình số .../TTr-... ngày ... của [đơn vị đề xuất];
Xét đề nghị của [đơn vị/người đề xuất],

QUYẾT ĐỊNH:

Điều 1. [Nội dung quyết định - điều khoản chủ yếu]
...

Điều 2. [Hiệu lực thi hành]
Quyết định này có hiệu lực kể từ ngày ký.

Điều 3. [Trách nhiệm thi hành]
[Tên các đơn vị/cá nhân] và các đơn vị/cá nhân liên quan chịu trách nhiệm thi hành Quyết định này./.


Nơi nhận:                              [QUYỀN HẠN, CHỨC VỤ NGƯỜI KÝ]
- Như điều 3;                          (Chữ ký, con dấu)
- Lưu: VT, ...
                                        [Họ và tên]`
  },
  {
    id: 'thong-bao',
    name: 'Thông báo',
    category: 'nd30',
    desc: 'Thông báo thông tin, kết luận, chỉ đạo',
    icon: '📢',
    content: `[TÊN CƠ QUAN CHỦ QUẢN]              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
[TÊN CƠ QUAN BAN HÀNH]                   Độc lập - Tự do - Hạnh phúc
  ─────────────────────────                     ─────────────────────────

Số:      /TB-...                     [Địa danh], ngày     tháng     năm 2026


THÔNG BÁO
[Trích yếu nội dung thông báo]


[Nội dung thông báo:
- Trình bày rõ ràng, súc tích thông tin cần thông báo
- Nêu các yêu cầu, nhiệm vụ cụ thể (nếu có)
- Thời hạn thực hiện (nếu có)]

[Tên cơ quan] thông báo để [các đơn vị/cá nhân liên quan] biết và thực hiện./.


Nơi nhận:                              TL. [CHỨC VỤ NGƯỜI CÓ THẨM QUYỀN]
- [Các đơn vị liên quan];             [QUYỀN HẠN, CHỨC VỤ NGƯỜI KÝ]
- Lưu: VT, ...                         (Chữ ký)

                                        [Họ và tên]`
  },
  {
    id: 'bao-cao',
    name: 'Báo cáo',
    category: 'nd30',
    desc: 'Báo cáo tổng kết, định kỳ, chuyên đề',
    icon: '📊',
    content: `[TÊN CƠ QUAN CHỦ QUẢN]              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
[TÊN CƠ QUAN BAN HÀNH]                   Độc lập - Tự do - Hạnh phúc
  ─────────────────────────                     ─────────────────────────

Số:      /BC-...                     [Địa danh], ngày     tháng     năm 2026


BÁO CÁO
[Về / Tổng kết / Đánh giá ...] [Giai đoạn/Lĩnh vực]


Kính gửi: [Tên cơ quan cấp trên]

PHẦN I. TÌNH HÌNH THỰC HIỆN
I.1. [Nội dung 1]
...
I.2. [Nội dung 2]
...

PHẦN II. ĐÁNH GIÁ, NHẬN XÉT
II.1. Kết quả đạt được
- [Điểm mạnh 1]
- [Điểm mạnh 2]

II.2. Tồn tại, hạn chế
- [Hạn chế 1]
- [Hạn chế 2]

II.3. Nguyên nhân
[Khách quan / Chủ quan]

PHẦN III. PHƯƠNG HƯỚNG, NHIỆM VỤ THỜI GIAN TỚI
1. [Nhiệm vụ 1]
2. [Nhiệm vụ 2]

PHẦN IV. KIẾN NGHỊ, ĐỀ XUẤT (nếu có)
[...]

[Tên cơ quan] xin báo cáo [tên cơ quan cấp trên] để xem xét, chỉ đạo./.


Nơi nhận:                              [QUYỀN HẠN, CHỨC VỤ NGƯỜI KÝ]
- Như trên;                            (Chữ ký, con dấu)
- Lưu: VT, ...
                                        [Họ và tên]`
  },
  {
    id: 'giay-moi',
    name: 'Giấy mời',
    category: 'nd30',
    desc: 'Mời tham dự hội nghị, họp, sự kiện',
    icon: '✉️',
    content: `[TÊN CƠ QUAN CHỦ QUẢN]              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
[TÊN CƠ QUAN BAN HÀNH]                   Độc lập - Tự do - Hạnh phúc
  ─────────────────────────                     ─────────────────────────

Số:      /GM-...                     [Địa danh], ngày     tháng     năm 2026


GIẤY MỜI


Kính mời: [Chức danh, họ tên người được mời]
           [Đơn vị công tác]

Tham dự [Hội nghị / Cuộc họp / Buổi làm việc]:
- Nội dung: [Nội dung hội nghị/cuộc họp]
- Thời gian: ... giờ ... phút, ngày ... tháng ... năm 2026
- Địa điểm: [Phòng họp / Địa điểm cụ thể]
- Thành phần: [Thành phần tham dự]

Đề nghị [Ông/Bà] sắp xếp tham dự đúng giờ.

Trân trọng./.


Nơi nhận:                              [QUYỀN HẠN, CHỨC VỤ NGƯỜI KÝ]
- Như trên;                            (Chữ ký)
- Lưu: VT, ...
                                        [Họ và tên]`
  },
  {
    id: 'ke-hoach',
    name: 'Kế hoạch',
    category: 'nd30',
    desc: 'Kế hoạch thực hiện nhiệm vụ, công tác',
    icon: '📅',
    content: `[TÊN CƠ QUAN CHỦ QUẢN]              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
[TÊN CƠ QUAN BAN HÀNH]                   Độc lập - Tự do - Hạnh phúc
  ─────────────────────────                     ─────────────────────────

Số:      /KH-...                     [Địa danh], ngày     tháng     năm 2026


KẾ HOẠCH
[Tiêu đề nội dung kế hoạch] [Năm/Giai đoạn]


I. MỤC ĐÍCH, YÊU CẦU
1. Mục đích: [Nêu rõ mục đích cần đạt được]
2. Yêu cầu: [Nêu các yêu cầu cần đảm bảo]

II. NỘI DUNG VÀ TIẾN ĐỘ THỰC HIỆN

STT | Nội dung công việc | Đơn vị thực hiện | Thời gian hoàn thành | Ghi chú
 1  | [Công việc 1]      | [Đơn vị]         | [Thời gian]          |
 2  | [Công việc 2]      | [Đơn vị]         | [Thời gian]          |
 3  | [Công việc 3]      | [Đơn vị]         | [Thời gian]          |

III. TỔ CHỨC THỰC HIỆN
1. [Đơn vị/cá nhân 1]: Chịu trách nhiệm [nhiệm vụ cụ thể]
2. [Đơn vị/cá nhân 2]: [Nhiệm vụ]

IV. KINH PHÍ THỰC HIỆN (nếu có)
[...]

Yêu cầu các đơn vị liên quan nghiêm túc triển khai thực hiện./.


Nơi nhận:                              [QUYỀN HẠN, CHỨC VỤ NGƯỜI KÝ]
- Các đơn vị liên quan;               (Chữ ký, con dấu)
- Lưu: VT, ...
                                        [Họ và tên]`
  },
  {
    id: 'nghi-quyet-dang',
    name: 'Nghị quyết (Đảng)',
    category: 'dang',
    desc: 'Nghị quyết của tổ chức đảng theo HĐ05',
    icon: '🔴',
    content: `ĐẢNG BỘ [...] [tên địa danh]      ĐẢNG CỘNG SẢN VIỆT NAM
CHI BỘ / ĐẢNG ỦY [...]
  ─────────────────                 [Địa danh], ngày     tháng     năm 2026

Số:      -NQ/...


NGHỊ QUYẾT
Hội nghị [lần thứ ... / Hội nghị Ban Chấp hành Đảng bộ ...] về [...]


HỘI NGHỊ [BAN CHẤP HÀNH ĐẢNG BỘ / CHI BỘ] [...]

Căn cứ Điều lệ Đảng Cộng sản Việt Nam;
Căn cứ [văn bản chỉ đạo của cấp trên];
Hội nghị [lần thứ ...] [tên tổ chức đảng] [ngày ... tháng ... năm 2026]

QUYẾT NGHỊ:

I. ĐÁNH GIÁ [KẾT QUẢ / TÌNH HÌNH]
[Nội dung đánh giá...]

II. PHƯƠNG HƯỚNG, NHIỆM VỤ
[Nội dung phương hướng, nhiệm vụ...]

III. CÁC GIẢI PHÁP CHỦ YẾU
1. [Giải pháp 1]
2. [Giải pháp 2]

IV. TỔ CHỨC THỰC HIỆN
[Nội dung phân công...]

Nghị quyết này được phổ biến đến [đối tượng] và có hiệu lực từ ngày ký./.


Nơi nhận:                              T/M [CẤP ỦY / BAN CHẤP HÀNH]
- [Cấp trên];                              BÍ THƯ
- Lưu: VP.                             (Chữ ký)

                                        [Họ và tên]`
  },
  {
    id: 'chi-thi-dang',
    name: 'Chỉ thị (Đảng)',
    category: 'dang',
    desc: 'Chỉ thị của tổ chức đảng về nhiệm vụ cụ thể',
    icon: '📌',
    content: `ĐẢNG BỘ [...] [tên địa danh]      ĐẢNG CỘNG SẢN VIỆT NAM
CHI BỘ / ĐẢNG ỦY [...]
  ─────────────────                 [Địa danh], ngày     tháng     năm 2026

Số:      -CT/...


CHỈ THỊ
Về việc [...]


[Nêu căn cứ, lý do ban hành chỉ thị...]

Để [mục đích], [tên cấp ủy đảng] chỉ thị:

1. [Nội dung chỉ đạo 1]
   [Chi tiết thực hiện...]

2. [Nội dung chỉ đạo 2]
   [Chi tiết thực hiện...]

3. [Nội dung chỉ đạo 3]
   [Chi tiết thực hiện...]

Chỉ thị này được phổ biến đến [đối tượng], có hiệu lực từ ngày ký./.


Nơi nhận:                              T/M [CẤP ỦY / BAN CHẤP HÀNH]
- [Cấp trên];                              BÍ THƯ
- Lưu: VP.                             (Chữ ký)

                                        [Họ và tên]`
  },
  {
    id: 'thong-bao-dang',
    name: 'Thông báo (Đảng)',
    category: 'dang',
    desc: 'Thông báo kết luận của lãnh đạo đảng',
    icon: '📣',
    content: `ĐẢNG BỘ [...] [tên địa danh]      ĐẢNG CỘNG SẢN VIỆT NAM
CHI BỘ / ĐẢNG ỦY [...]
  ─────────────────                 [Địa danh], ngày     tháng     năm 2026

Số:      -TB/...


THÔNG BÁO
[Trích yếu nội dung thông báo]


[Nội dung thông báo:
Thông báo kết luận của [Lãnh đạo / Hội nghị] về [nội dung]:
1. [Nội dung kết luận 1]
2. [Nội dung kết luận 2]

Yêu cầu [các đơn vị/cá nhân] nghiêm túc triển khai thực hiện.]


Nơi nhận:                              T/M [CẤP ỦY / BAN CHẤP HÀNH]
- [Các đơn vị liên quan];                 [CHỨC VỤ NGƯỜI KÝ]
- Lưu: VP.                             (Chữ ký)

                                        [Họ và tên]`
  },
  {
    id: 'bao-cao-dang',
    name: 'Báo cáo (Đảng)',
    category: 'dang',
    desc: 'Báo cáo công tác đảng định kỳ, sơ kết, tổng kết',
    icon: '📋',
    content: `ĐẢNG BỘ [...] [tên địa danh]      ĐẢNG CỘNG SẢN VIỆT NAM
CHI BỘ / ĐẢNG ỦY [...]
  ─────────────────                 [Địa danh], ngày     tháng     năm 2026

Số:      -BC/...


BÁO CÁO
[Kết quả / Tổng kết] công tác đảng [giai đoạn...]


I. KẾT QUẢ THỰC HIỆN NHIỆM VỤ

1.1. Công tác xây dựng Đảng
[Nội dung...]

1.2. Lãnh đạo thực hiện nhiệm vụ chính trị
[Nội dung...]

1.3. Công tác kiểm tra, giám sát
[Nội dung...]

II. ĐÁNH GIÁ CHUNG
1. Ưu điểm: [...]
2. Hạn chế: [...]
3. Nguyên nhân: [...]

III. PHƯƠNG HƯỚNG NHIỆM VỤ THỜI GIAN TỚI
1. [Nhiệm vụ 1]
2. [Nhiệm vụ 2]

IV. KIẾN NGHỊ, ĐỀ XUẤT
[...]/.


Nơi nhận:                              T/M [CẤP ỦY / BAN CHẤP HÀNH]
- [Cấp trên];                              BÍ THƯ
- Lưu: VP.                             (Chữ ký)

                                        [Họ và tên]`
  }
];

// ═══════════════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════════════
let currentTab = 'soatLoi';
let currentFilter = 'all';
let currentPreviewId = null;
let isOfficeReady = false;

// ═══════════════════════════════════════════════════════════════
// INITIALIZATION
// ═══════════════════════════════════════════════════════════════
Office.onReady((info) => {
  if (info.host === Office.HostType.Word) {
    isOfficeReady = true;
  }
  renderTemplates();
  loadApiKeyStatus();
});

// ═══════════════════════════════════════════════════════════════
// SETTINGS — API KEY
// ═══════════════════════════════════════════════════════════════
function toggleSettings() {
  const panel = document.getElementById('settingsPanel');
  panel.classList.toggle('hidden');
  if (!panel.classList.contains('hidden')) {
    const stored = localStorage.getItem('gemini_api_key') || '';
    document.getElementById('apiKeyInput').value = stored ? '●'.repeat(20) : '';
  }
}

function saveApiKey() {
  const val = document.getElementById('apiKeyInput').value.trim();
  if (!val || val.includes('●')) {
    showToast('Vui lòng nhập API key mới', 'error');
    return;
  }
  if (!val.startsWith('AIza')) {
    showToast('API key không hợp lệ (phải bắt đầu bằng AIza)', 'error');
    return;
  }
  localStorage.setItem('gemini_api_key', val);
  document.getElementById('apiKeyInput').value = '●'.repeat(20);
  loadApiKeyStatus();
  showToast('Đã lưu API key thành công', 'success');
  setTimeout(() => document.getElementById('settingsPanel').classList.add('hidden'), 800);
}

function loadApiKeyStatus() {
  const key = localStorage.getItem('gemini_api_key');
  const statusEl = document.getElementById('apiStatus');
  if (key && key.startsWith('AIza')) {
    statusEl.textContent = '✅ API key đã được cài đặt';
    statusEl.className = 'settings-status ok';
  } else {
    statusEl.textContent = '⚠️ Chưa có API key — một số tính năng AI sẽ không hoạt động';
    statusEl.className = 'settings-status err';
  }
}

function getApiKey() {
  return localStorage.getItem('gemini_api_key');
}

// ═══════════════════════════════════════════════════════════════
// TAB MANAGEMENT
// ═══════════════════════════════════════════════════════════════
function switchTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach((btn, i) => {
    const tabs = ['soatLoi', 'vietLai', 'tienIch', 'khoMau'];
    btn.classList.toggle('active', tabs[i] === tabId);
  });
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  document.getElementById(`tab-${tabId}`).classList.add('active');
  currentTab = tabId;
}

// ═══════════════════════════════════════════════════════════════
// WORD API HELPERS
// ═══════════════════════════════════════════════════════════════
async function getSelectedText(inputId, countId) {
  if (!isOfficeReady) {
    showToast('Không kết nối được với Word', 'error');
    return;
  }
  try {
    await Word.run(async (ctx) => {
      const sel = ctx.document.getSelection();
      sel.load('text');
      await ctx.sync();
      const text = sel.text.trim();
      if (!text) {
        showToast('Vui lòng chọn văn bản trong Word trước', 'error');
        return;
      }
      document.getElementById(inputId).value = text;
      if (countId) updateCharCount(inputId, countId);
      showToast(`Đã lấy ${text.length} ký tự từ Word`, 'success');
    });
  } catch (e) {
    showToast('Lỗi khi lấy văn bản từ Word: ' + e.message, 'error');
  }
}

async function insertToWord(resultId) {
  const text = document.getElementById(resultId).textContent.trim();
  if (!text || text === 'Kết quả sẽ hiển thị ở đây' || text === 'Văn bản viết lại sẽ hiển thị ở đây') {
    showToast('Không có nội dung để chèn', 'error');
    return;
  }
  if (!isOfficeReady) { showToast('Không kết nối được với Word', 'error'); return; }
  try {
    await Word.run(async (ctx) => {
      const sel = ctx.document.getSelection();
      sel.insertText('\n' + text, 'End');
      await ctx.sync();
      showToast('Đã chèn vào Word thành công', 'success');
    });
  } catch (e) {
    showToast('Lỗi chèn vào Word: ' + e.message, 'error');
  }
}

async function replaceInWord(resultId) {
  const text = document.getElementById(resultId).textContent.trim();
  if (!text) { showToast('Không có nội dung', 'error'); return; }
  if (!isOfficeReady) { showToast('Không kết nối được với Word', 'error'); return; }
  try {
    await Word.run(async (ctx) => {
      const sel = ctx.document.getSelection();
      sel.insertText(text, 'Replace');
      await ctx.sync();
      showToast('Đã thay thế văn bản trong Word', 'success');
    });
  } catch (e) {
    showToast('Lỗi: ' + e.message, 'error');
  }
}

async function insertTemplateToWord(templateId) {
  const tpl = TEMPLATES.find(t => t.id === templateId);
  if (!tpl) return;
  if (!isOfficeReady) { showToast('Không kết nối được với Word', 'error'); return; }
  try {
    await Word.run(async (ctx) => {
      const body = ctx.document.body;
      body.insertText(tpl.content, 'Start');
      await ctx.sync();
      showToast(`Đã chèn mẫu "${tpl.name}" vào Word`, 'success');
    });
  } catch (e) {
    showToast('Lỗi chèn mẫu: ' + e.message, 'error');
  }
}

// ═══════════════════════════════════════════════════════════════
// GEMINI API
// ═══════════════════════════════════════════════════════════════
async function callGemini(prompt) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('Chưa có API key. Vui lòng nhấn ⚙️ để cài đặt Gemini API key.');
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 2048 }
    })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = err.error?.message || `HTTP ${res.status}`;
    if (res.status === 400) throw new Error('API key không hợp lệ hoặc hết quota');
    if (res.status === 429) throw new Error('Vượt giới hạn request. Thử lại sau 1 phút');
    throw new Error(msg);
  }
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

// ═══════════════════════════════════════════════════════════════
// SOÁT LỖI
// ═══════════════════════════════════════════════════════════════
async function doSoatLoi() {
  const text = document.getElementById('soatLoiInput').value.trim();
  if (!text) {
    showToast('Vui lòng nhập hoặc lấy văn bản cần kiểm tra', 'error');
    return;
  }
  const resultEl = document.getElementById('soatLoiResult');
  const loadingEl = document.getElementById('soatLoiLoading');
  const actionsEl = document.getElementById('soatLoiActions');

  setLoading('soatLoi', true);
  resultEl.className = 'result-box';
  resultEl.textContent = '';
  actionsEl.classList.add('hidden');

  const prompt = `Bạn là chuyên gia soát lỗi văn bản hành chính Việt Nam theo Nghị định 30/2020/NĐ-CP về công tác văn thư.

Hãy kiểm tra kỹ văn bản sau và chỉ ra:
1. Lỗi chính tả, lỗi đánh máy
2. Lỗi ngữ pháp, dùng từ sai
3. Lỗi về thể thức, thủ tục theo NĐ30 (nếu có)
4. Câu văn chưa rõ nghĩa hoặc không phù hợp phong cách hành chính

Văn bản cần kiểm tra:
"""
${text}
"""

Trả lời theo định dạng:
✅ ĐIỂM ĐẠT: (tóm tắt điểm đúng, nếu không có lỗi nào)

❌ LỖI PHÁT HIỆN:
1. [Lỗi] → [Giải thích]
2. ...

✏️ ĐỀ XUẤT SỬA:
1. Thay "[câu/từ gốc]" bằng "[câu/từ đề xuất]"
2. ...

(Nếu không có lỗi, chỉ cần viết ✅ Văn bản đạt chuẩn, không có lỗi phát hiện.)`;

  try {
    const result = await callGemini(prompt);
    resultEl.className = 'result-box';
    resultEl.textContent = result;
    actionsEl.classList.remove('hidden');
  } catch (e) {
    resultEl.className = 'result-box error';
    resultEl.textContent = '❌ Lỗi: ' + e.message;
  } finally {
    setLoading('soatLoi', false);
  }
}

// ═══════════════════════════════════════════════════════════════
// VIẾT LẠI
// ═══════════════════════════════════════════════════════════════
async function doVietLai() {
  const text = document.getElementById('vietLaiInput').value.trim();
  if (!text) {
    showToast('Vui lòng nhập hoặc lấy văn bản cần viết lại', 'error');
    return;
  }
  const style = document.getElementById('vietLaiStyle').value;
  const resultEl = document.getElementById('vietLaiResult');
  const actionsEl = document.getElementById('vietLaiActions');

  setLoading('vietLai', true);
  resultEl.className = 'result-box';
  resultEl.textContent = '';
  actionsEl.classList.add('hidden');

  const styleMap = {
    'trang-trong': 'Trang trọng, chính xác, đúng thuật ngữ hành chính nhà nước Việt Nam theo NĐ30/2020/NĐ-CP',
    'suc-tich': 'Súc tích, ngắn gọn, giữ đủ ý chính, bỏ phần thừa',
    'hoc-thuat': 'Học thuật, chuyên nghiệp, phù hợp báo cáo nghiên cứu hoặc luận văn',
    'cai-thien': 'Cải thiện câu từ, sửa lỗi diễn đạt, giữ nguyên ý nghĩa gốc'
  };

  const prompt = `Bạn là chuyên gia soạn thảo văn bản hành chính Việt Nam.
Hãy viết lại đoạn văn bản sau theo phong cách: ${styleMap[style]}.

Yêu cầu:
- Giữ nguyên nội dung ý nghĩa cốt lõi
- Dùng từ ngữ chuẩn tiếng Việt
- Không thêm thông tin không có trong bản gốc
- Chỉ trả về văn bản đã viết lại, không giải thích

Văn bản gốc:
"""
${text}
"""`;

  try {
    const result = await callGemini(prompt);
    resultEl.className = 'result-box';
    resultEl.textContent = result;
    actionsEl.classList.remove('hidden');
  } catch (e) {
    resultEl.className = 'result-box error';
    resultEl.textContent = '❌ Lỗi: ' + e.message;
  } finally {
    setLoading('vietLai', false);
  }
}

// ═══════════════════════════════════════════════════════════════
// TIỆN ÍCH
// ═══════════════════════════════════════════════════════════════
async function doUtility(type) {
  const resultEl = document.getElementById('tienIchResult');
  const actionsEl = document.getElementById('tienIchActions');

  if (type === 'wordCount') { doWordCount(); return; }

  let text = '';
  if (isOfficeReady) {
    try {
      await Word.run(async (ctx) => {
        const sel = ctx.document.getSelection();
        sel.load('text');
        await ctx.sync();
        text = sel.text.trim();
      });
    } catch (e) { /* ignore */ }
  }

  if (!text) {
    showToast('Vui lòng chọn văn bản trong Word trước', 'error');
    return;
  }

  const prompts = {
    tomTat: `Tóm tắt đoạn văn bản hành chính sau trong 3-5 câu ngắn gọn, giữ đủ ý chính:\n"""${text}"""`,
    giaThich: `Giải thích các thuật ngữ hành chính, pháp lý trong đoạn văn bản sau bằng tiếng Việt dễ hiểu:\n"""${text}"""`,
    dichAV: `Dịch văn bản sau sang tiếng Anh theo phong cách văn bản hành chính chính thức:\n"""${text}"""`,
    canCu: `Với nội dung văn bản hành chính sau, hãy gợi ý các căn cứ pháp lý, nghị định, thông tư có liên quan theo hệ thống pháp luật Việt Nam hiện hành:\n"""${text}"""`,
    gopY: `Với tư cách chuyên gia văn bản hành chính, hãy góp ý cụ thể để cải thiện nội dung, lập luận, và cách diễn đạt của văn bản sau:\n"""${text}"""`
  };

  setLoading('tienIch', true);
  resultEl.className = 'result-box';
  resultEl.textContent = '';
  actionsEl.classList.add('hidden');

  try {
    const result = await callGemini(prompts[type]);
    resultEl.className = 'result-box';
    resultEl.textContent = result;
    actionsEl.classList.remove('hidden');
  } catch (e) {
    resultEl.className = 'result-box error';
    resultEl.textContent = '❌ Lỗi: ' + e.message;
  } finally {
    setLoading('tienIch', false);
  }
}

async function doWordCount() {
  const resultEl = document.getElementById('tienIchResult');
  if (!isOfficeReady) {
    showToast('Không kết nối được với Word', 'error');
    return;
  }
  try {
    await Word.run(async (ctx) => {
      const sel = ctx.document.getSelection();
      sel.load('text');
      await ctx.sync();
      const text = sel.text.trim();
      if (!text) { showToast('Vui lòng chọn văn bản trong Word', 'error'); return; }
      const words = text.split(/\s+/).filter(w => w.length > 0).length;
      const chars = text.length;
      const charsNoSpace = text.replace(/\s/g, '').length;
      const sentences = text.split(/[.!?…]+/).filter(s => s.trim().length > 0).length;
      const paras = text.split(/\n+/).filter(p => p.trim().length > 0).length;
      resultEl.className = 'result-box';
      resultEl.textContent = `📊 THỐNG KÊ VĂN BẢN ĐÃ CHỌN\n\n• Từ: ${words.toLocaleString('vi-VN')}\n• Ký tự (kể dấu cách): ${chars.toLocaleString('vi-VN')}\n• Ký tự (không dấu cách): ${charsNoSpace.toLocaleString('vi-VN')}\n• Câu: ~${sentences}\n• Đoạn: ${paras}`;
    });
  } catch (e) {
    resultEl.className = 'result-box error';
    resultEl.textContent = '❌ Lỗi: ' + e.message;
  }
}

// ═══════════════════════════════════════════════════════════════
// TEMPLATE LIBRARY
// ═══════════════════════════════════════════════════════════════
function renderTemplates() {
  const query = (document.getElementById('templateSearch')?.value || '').toLowerCase();
  const list = TEMPLATES.filter(t => {
    const matchCat = currentFilter === 'all' || t.category === currentFilter;
    const matchQ = !query || t.name.toLowerCase().includes(query) || t.desc.toLowerCase().includes(query);
    return matchCat && matchQ;
  });

  const container = document.getElementById('templateList');
  if (!container) return;

  if (list.length === 0) {
    container.innerHTML = '<div style="text-align:center;color:var(--text-light);padding:20px;font-size:12px;">Không tìm thấy mẫu phù hợp</div>';
    return;
  }

  container.innerHTML = list.map(t => `
    <div class="template-card">
      <div class="template-card-header">
        <span class="template-icon">${t.icon}</span>
        <div class="template-info">
          <div class="template-name">${t.name}</div>
          <div class="template-desc">${t.desc}</div>
        </div>
        <span class="template-badge ${t.category === 'nd30' ? 'badge-nd30' : 'badge-dang'}">
          ${t.category === 'nd30' ? 'NĐ30' : 'Đảng'}
        </span>
      </div>
      <div class="template-actions">
        <button class="btn btn-secondary btn-sm" onclick="previewTemplate('${t.id}')">👁 Xem</button>
        <button class="btn btn-primary btn-sm" onclick="insertTemplateToWord('${t.id}')">➕ Chèn vào Word</button>
      </div>
    </div>
  `).join('');
}

function filterTemplates(cat) {
  currentFilter = cat;
  document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
  event.target.classList.add('active');
  renderTemplates();
}

function searchTemplates() {
  renderTemplates();
}

function previewTemplate(id) {
  const tpl = TEMPLATES.find(t => t.id === id);
  if (!tpl) return;
  currentPreviewId = id;
  document.getElementById('previewTitle').textContent = `${tpl.icon} ${tpl.name}`;
  document.getElementById('previewContent').textContent = tpl.content;
  document.getElementById('previewModal').classList.add('visible');
}

function closePreview() {
  document.getElementById('previewModal').classList.remove('visible');
  currentPreviewId = null;
}

function insertPreviewTemplate() {
  if (currentPreviewId) {
    insertTemplateToWord(currentPreviewId);
    closePreview();
  }
}

// ═══════════════════════════════════════════════════════════════
// UTILITIES
// ═══════════════════════════════════════════════════════════════
function setLoading(section, isLoading) {
  const loadingEl = document.getElementById(`${section}Loading`);
  if (loadingEl) loadingEl.classList.toggle('visible', isLoading);
}

function copyResult(resultId) {
  const text = document.getElementById(resultId).textContent;
  if (!text || text.includes('sẽ hiển thị')) { showToast('Không có nội dung để sao chép', 'error'); return; }
  navigator.clipboard.writeText(text)
    .then(() => showToast('Đã sao chép vào clipboard', 'success'))
    .catch(() => showToast('Trình duyệt không hỗ trợ sao chép', 'error'));
}

function updateCharCount(inputId, countId) {
  const len = (document.getElementById(inputId)?.value || '').length;
  const el = document.getElementById(countId);
  if (el) el.textContent = len.toLocaleString('vi-VN');
}

let toastTimer = null;
function showToast(msg, type = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast visible ${type}`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), 2800);
}

// Listen for textarea input to update char counts
document.addEventListener('DOMContentLoaded', () => {
  const soatIn = document.getElementById('soatLoiInput');
  if (soatIn) soatIn.addEventListener('input', () => updateCharCount('soatLoiInput', 'soatLoiCount'));
  const vietIn = document.getElementById('vietLaiInput');
  if (vietIn) vietIn.addEventListener('input', () => updateCharCount('vietLaiInput', 'vietLaiCount'));

  // Close modal on overlay click
  document.getElementById('previewModal').addEventListener('click', (e) => {
    if (e.target === document.getElementById('previewModal')) closePreview();
  });
});
