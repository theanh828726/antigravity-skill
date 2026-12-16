import type { VaccineDose } from './vaccines';

/**
 * Lịch tiêm chủng thường xuyên cho trẻ em — Chương trình Tiêm chủng mở rộng (TCMR).
 * BẢN NHÁP tổng hợp ngày 2026-12-16 từ các nguồn dưới đây; chưa đối chiếu được toàn văn phụ lục
 * Thông tư 52/2025/TT-BYT. Chi tiết và các điểm cần duyệt: mam-app/docs/LICH-TIEM-TCMR.md.
 * Khi đã được duyệt: đổi TCMR_VERIFIED = true và cập nhật TCMR_VERSION.
 */
export const TCMR_VERSION = 'nhap-2026-12-16';
export const TCMR_VERIFIED = false;

const SRC_TT52 = 'Thông tư 52/2025/TT-BYT (Bộ Y tế) — https://thuvienphapluat.vn/van-ban/The-thao-Y-te/Thong-tu-52-2025-TT-BYT-pham-vi-phai-su-dung-vac-xin-sinh-pham-y-te-bat-buoc-687438.aspx';
const SRC_TYT = 'Lịch TCMR 2025 — Trạm Y tế xã Cần Thạnh (medinet.gov.vn) — https://tytxacanthanh.medinet.gov.vn/chuyen-muc/lich-tiem-chung-mo-rong-nam-2025-c15345-207668.aspx';
const SRC_VNVC = 'Lịch tiêm chủng mở rộng — VNVC — https://vnvc.vn/lich-tiem-chung-mo-rong-quoc-gia-cho-tre-em/';
const MONTH = 30;

export const TCMR_SCHEDULE: VaccineDose[] = [
  { code: 'hepb0', group: 'Sơ sinh', disease: 'Viêm gan B', vaccine: 'Viêm gan B sơ sinh', doseNo: 0, recommendedAgeDays: 0, graceDays: 1,
    note: 'Tiêm trong vòng 24 giờ đầu sau sinh.', source: SRC_TYT },
  { code: 'bcg', group: 'Sơ sinh', disease: 'Lao', vaccine: 'BCG', doseNo: 0, recommendedAgeDays: 0, graceDays: 30,
    note: 'Tiêm càng sớm càng tốt, trong tháng đầu sau sinh.', source: SRC_TYT },

  { code: 'dtp_hepb_hib_1', group: '2 tháng', disease: 'Bạch hầu, ho gà, uốn ván, viêm gan B, Hib', vaccine: '5 trong 1 (DPT-VGB-Hib)', doseNo: 1, recommendedAgeDays: 2 * MONTH, source: SRC_TT52 },
  { code: 'opv1', group: '2 tháng', disease: 'Bại liệt', vaccine: 'Bại liệt uống (OPV)', doseNo: 1, recommendedAgeDays: 2 * MONTH, source: SRC_TYT },
  { code: 'rota1', group: '2 tháng', disease: 'Tiêu chảy do Rota virus', vaccine: 'Rota (uống)', doseNo: 1, recommendedAgeDays: 2 * MONTH,
    note: 'Triển khai theo kế hoạch của địa phương — hỏi trạm y tế nơi tiêm.', source: SRC_TT52 },

  { code: 'dtp_hepb_hib_2', group: '3 tháng', disease: 'Bạch hầu, ho gà, uốn ván, viêm gan B, Hib', vaccine: '5 trong 1 (DPT-VGB-Hib)', doseNo: 2, recommendedAgeDays: 3 * MONTH,
    after: { code: 'dtp_hepb_hib_1', minDays: 28 }, note: 'Cách mũi trước ít nhất 1 tháng (28 ngày).', source: SRC_TT52 },
  { code: 'opv2', group: '3 tháng', disease: 'Bại liệt', vaccine: 'Bại liệt uống (OPV)', doseNo: 2, recommendedAgeDays: 3 * MONTH,
    after: { code: 'opv1', minDays: 28 }, source: SRC_TYT },
  { code: 'rota2', group: '3 tháng', disease: 'Tiêu chảy do Rota virus', vaccine: 'Rota (uống)', doseNo: 2, recommendedAgeDays: 3 * MONTH,
    after: { code: 'rota1', minDays: 28 }, note: 'Ít nhất 1 tháng sau lần 1. Triển khai theo kế hoạch của địa phương.', source: SRC_TT52 },

  { code: 'dtp_hepb_hib_3', group: '4 tháng', disease: 'Bạch hầu, ho gà, uốn ván, viêm gan B, Hib', vaccine: '5 trong 1 (DPT-VGB-Hib)', doseNo: 3, recommendedAgeDays: 4 * MONTH,
    after: { code: 'dtp_hepb_hib_2', minDays: 28 }, note: 'Cách mũi trước ít nhất 1 tháng (28 ngày).', source: SRC_TT52 },
  { code: 'opv3', group: '4 tháng', disease: 'Bại liệt', vaccine: 'Bại liệt uống (OPV)', doseNo: 3, recommendedAgeDays: 4 * MONTH,
    after: { code: 'opv2', minDays: 28 }, source: SRC_TYT },

  { code: 'ipv1', group: '5 tháng', disease: 'Bại liệt', vaccine: 'Bại liệt tiêm (IPV)', doseNo: 1, recommendedAgeDays: 5 * MONTH, source: SRC_TYT },
  { code: 'ipv2', group: '9 tháng', disease: 'Bại liệt', vaccine: 'Bại liệt tiêm (IPV)', doseNo: 2, recommendedAgeDays: 9 * MONTH,
    after: { code: 'ipv1', minDays: 28 }, source: SRC_TT52 },
  { code: 'measles1', group: '9 tháng', disease: 'Sởi', vaccine: 'Sởi', doseNo: 1, recommendedAgeDays: 9 * MONTH, source: SRC_TYT },

  { code: 'je1', group: '12 tháng', disease: 'Viêm não Nhật Bản', vaccine: 'Viêm não Nhật Bản', doseNo: 1, recommendedAgeDays: 365, source: SRC_TYT },
  { code: 'je2', group: '12 tháng', disease: 'Viêm não Nhật Bản', vaccine: 'Viêm não Nhật Bản', doseNo: 2, recommendedAgeDays: 365 + 7,
    after: { code: 'je1', minDays: 7 }, note: 'Sau mũi 1 từ 1–2 tuần.', source: SRC_TYT },

  { code: 'dtp4', group: '18 tháng', disease: 'Bạch hầu, ho gà, uốn ván', vaccine: 'DPT (nhắc lại)', doseNo: 4, recommendedAgeDays: 18 * MONTH, source: SRC_TYT },
  { code: 'mr', group: '18 tháng', disease: 'Sởi, Rubella', vaccine: 'Sởi – Rubella (MR)', doseNo: 1, recommendedAgeDays: 18 * MONTH,
    note: 'Nếu chậm lịch: tiêm ngay khi có thể, trước khi trẻ đủ 5 tuổi.', source: SRC_TT52 },

  { code: 'je3', group: '2 tuổi', disease: 'Viêm não Nhật Bản', vaccine: 'Viêm não Nhật Bản', doseNo: 3, recommendedAgeDays: 365 + 7 + 365,
    after: { code: 'je2', minDays: 365 }, note: 'Khoảng 1 năm sau mũi 2.', source: SRC_TYT },
];

export const TCMR_SOURCES = [SRC_TT52, SRC_TYT, SRC_VNVC];
