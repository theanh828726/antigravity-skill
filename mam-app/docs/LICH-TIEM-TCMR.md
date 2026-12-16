# Lịch tiêm chủng TCMR trong Mầm — BẢN NHÁP CHỜ DUYỆT

- Phiên bản dữ liệu: `nhap-2026-12-16` (`packages/shared/src/vaccineSchedule.ts`)
- Trạng thái: **chưa xác nhận**. Ứng dụng hiển thị nhãn "Bản nháp — chờ xác nhận" cho tới khi `TCMR_VERIFIED = true`.
- Lý do: khi tra cứu ngày 2026-12-16, em **không đọc được toàn văn phụ lục Thông tư 52/2025/TT-BYT**, vì môi trường phát triển không truy cập được các trang văn bản pháp luật. Bảng dưới đây tổng hợp từ kết quả tìm kiếm và các trang của trạm y tế, cơ sở tiêm chủng.

## Bảng lịch

| Mốc | Mã | Mũi | Tuổi khuyến nghị (ngày) | Khoảng cách tối thiểu | Nguồn chính | Mức chắc chắn |
|---|---|---|---|---|---|---|
| Sơ sinh | hepb0 | Viêm gan B sơ sinh | 0 (trong 24 giờ) | — | Trạm Y tế xã Cần Thạnh | Nhiều nguồn khớp nhau |
| Sơ sinh | bcg | Lao (BCG) | 0 (trong tháng đầu) | — | Trạm Y tế xã Cần Thạnh | Nhiều nguồn khớp nhau |
| 2 tháng | dtp_hepb_hib_1 | 5 trong 1 (DPT-VGB-Hib) mũi 1 | 60 | — | TT 52/2025 (bản tóm tắt) | Nhiều nguồn khớp nhau |
| 2 tháng | opv1 | Bại liệt uống lần 1 | 60 | — | Trạm Y tế xã Cần Thạnh | Nhiều nguồn khớp nhau |
| 2 tháng | rota1 | Rota lần 1 | 60 | — | TT 52/2025 (bản tóm tắt) | **Cần xác minh phạm vi áp dụng tại địa phương** |
| 3 tháng | dtp_hepb_hib_2 | 5 trong 1 mũi 2 | 90 | 28 ngày sau mũi 1 | TT 52/2025 | Nhiều nguồn khớp nhau |
| 3 tháng | opv2 | Bại liệt uống lần 2 | 90 | 28 ngày | Trạm Y tế xã Cần Thạnh | Một nguồn ghi khoảng cách khác, **cần xác minh** |
| 3 tháng | rota2 | Rota lần 2 | 90 | ≥ 1 tháng sau lần 1 | TT 52/2025 | **Cần xác minh** |
| 4 tháng | dtp_hepb_hib_3 | 5 trong 1 mũi 3 | 120 | 28 ngày | TT 52/2025 | Nhiều nguồn khớp nhau |
| 4 tháng | opv3 | Bại liệt uống lần 3 | 120 | 28 ngày | Trạm Y tế xã Cần Thạnh | Nhiều nguồn khớp nhau |
| 5 tháng | ipv1 | Bại liệt tiêm (IPV) mũi 1 | 150 | — | Trạm Y tế xã Cần Thạnh | Nhiều nguồn khớp nhau |
| 9 tháng | ipv2 | Bại liệt tiêm (IPV) mũi 2 | 270 | — | TT 52/2025 (bản tóm tắt) | **Cần xác minh** |
| 9 tháng | measles1 | Sởi mũi 1 | 270 | — | Trạm Y tế xã Cần Thạnh | Nhiều nguồn khớp nhau |
| 12 tháng | je1 | Viêm não Nhật Bản mũi 1 | 365 | — | Trạm Y tế xã Cần Thạnh | Chỉ một nguồn, **cần xác minh** |
| 12 tháng | je2 | Viêm não Nhật Bản mũi 2 | 372 | 1–2 tuần sau mũi 1 | Trạm Y tế xã Cần Thạnh | Chỉ một nguồn |
| 18 tháng | dtp4 | DPT nhắc lại | 540 | — | Trạm Y tế xã Cần Thạnh | Nhiều nguồn khớp nhau |
| 18 tháng | mr | Sởi – Rubella | 540 | Tiêm bù trước khi đủ 5 tuổi | TT 52/2025 (bản tóm tắt) | Nhiều nguồn khớp nhau |
| 2 tuổi | je3 | Viêm não Nhật Bản mũi 3 | 737 | ~1 năm sau mũi 2 | Trạm Y tế xã Cần Thạnh | Chỉ một nguồn |

**Ghi chú về cách tính:**
- "1 tháng" được tính là 30 ngày cho tuổi khuyến nghị, và 28 ngày cho khoảng cách tối thiểu giữa hai mũi.
- Mũi phụ thuộc (ví dụ mũi 2 cần cách mũi 1 một khoảng tối thiểu) được tính lại theo ngày tiêm thực tế của mũi trước.
- Bố mẹ luôn có thể sửa ngày hẹn hoặc đánh dấu "Bỏ qua" cho từng mũi.

**Điểm em không đưa vào lịch:** DPT nhắc lúc 7 tuổi và các mũi cho trẻ lớn. Một nguồn có nhắc tới nhưng có vẻ dựa trên lịch cũ, nên em để ngoài giai đoạn 1.

## Dấu hiệu cần đưa bé đi khám ngay sau tiêm (`redFlags.ts`)
Tổng hợp từ Quyết định 2535/QĐ-BYT (2014) và bài hướng dẫn của Vinmec. Nội dung **chờ duyệt**, giống bảng lịch ở trên.

## Nguồn đã tra cứu
- [Thông tư 52/2025/TT-BYT — thuvienphapluat.vn](https://thuvienphapluat.vn/van-ban/The-thao-Y-te/Thong-tu-52-2025-TT-BYT-pham-vi-phai-su-dung-vac-xin-sinh-pham-y-te-bat-buoc-687438.aspx)
- [Danh mục bệnh truyền nhiễm phải sử dụng vắc xin bắt buộc từ 15/02/2026](https://thuvienphapluat.vn/chinh-sach-phap-luat-moi/vn/ho-tro-phap-luat/chinh-sach-moi/102240/danh-muc-benh-truyen-nhiem-phai-su-dung-vac-xin-bat-buoc-tu-ngay-15-02-2026)
- [Lịch TCMR 2025 — Trạm Y tế xã Cần Thạnh](https://tytxacanthanh.medinet.gov.vn/chuyen-muc/lich-tiem-chung-mo-rong-nam-2025-c15345-207668.aspx)
- [Lịch tiêm chủng mở rộng — VNVC](https://vnvc.vn/lich-tiem-chung-mo-rong-quoc-gia-cho-tre-em/)
- [Hướng dẫn theo dõi phản ứng sau tiêm — Vinmec](https://www.vinmec.com/vi/vac-xin/kien-thuc-tiem-chung/huong-dan-theo-doi-phan-ung-sau-tiem-chung-o-tre-em)

## Cách duyệt
1. Anh đối chiếu bảng với sổ tiêm chủng của bé, hoặc hỏi trạm y tế phường/xã nơi tiêm.
2. Báo em các dòng cần sửa.
3. Em cập nhật dữ liệu, đặt `TCMR_VERIFIED = true` và đổi `TCMR_VERSION`.
