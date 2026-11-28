/** Shared defaults used by `bootstrap` (real installs) and `seed` (demo data). */

export const COMPANIES = [
  { code: 'MEGA', short: 'Mega', name: 'Mega Company', vi: 'Công ty Mega', address: 'TP.HCM' },
  { code: 'DONGA', short: 'Dong A', name: 'Dong A Company', vi: 'Công ty Đông Á', address: 'TP.HCM' },
  { code: 'MAXX', short: 'Maxxcare', name: 'Maxxcare Company', vi: 'Công ty Maxxcare', address: 'TP.HCM' },
];

export const POSITIONS: [string, string, string, number][] = [
  ['NV', 'Staff', 'Nhân viên', 1], ['CV', 'Specialist', 'Chuyên viên', 2], ['TP', 'Department head', 'Trưởng phòng', 3],
  ['GD', 'Branch director', 'Giám đốc chi nhánh', 4], ['FD', 'Finance director', 'Giám đốc Tài chính', 5], ['CEO', 'Chief executive officer', 'Tổng Giám đốc', 6],
];

// Approval chain by the requester's job title (agreed with the business; editable in Settings)
export const CHAINS: Record<string, string[]> = {
  NV: ['dept_head', 'branch_director', 'chief_accountant'],
  CV: ['dept_head', 'branch_director', 'chief_accountant'],
  TP: ['branch_director', 'chief_accountant'],
  GD: ['finance_director', 'ceo'],
  FD: ['ceo'],
};

export const CATEGORIES: [string, string, string][] = [
  ['MH', 'Purchasing / Raw materials', 'Mua hàng / Nguyên vật liệu'], ['DV', 'Outsourced services', 'Dịch vụ thuê ngoài'],
  ['MKT', 'Marketing & Advertising', 'Marketing & Quảng cáo'], ['CTP', 'Travel expenses', 'Công tác phí'],
  ['VPP', 'Office supplies', 'Văn phòng phẩm'], ['LPL', 'Payroll & Benefits', 'Lương & Phúc lợi'],
  ['BT', 'Repairs & Maintenance', 'Sửa chữa & Bảo trì'], ['MB', 'Premises rent', 'Thuê mặt bằng'],
  ['DN', 'Utilities', 'Điện nước & Tiện ích'], ['TP', 'Taxes & Fees', 'Thuế & Phí'],
];

/**
 * Payment request slip ("Giấy đề nghị thanh toán") from the Dong A form.
 * Requester name, department, total, amount in words, expense table and signature blocks are produced by the system;
 * the fields below are the extra inputs of the form. More forms can be added in Settings → Forms.
 */
export const TEMPLATES = [
  {
    code: 'GDNTT', name: 'Payment request slip', vi: 'Giấy đề nghị thanh toán', require_attachment: false,
    description: 'Payment request addressed to the branch management (Dong A form).',
    description_vi: 'Giấy đề nghị thanh toán gửi Ban Giám đốc chi nhánh (mẫu Đông Á).',
    fields: [
      { key: 'reason', label: 'Reason for payment', label_vi: 'Lý do thanh toán', type: 'text', required: true },
      { key: 'cost_code', label: 'Cost code', label_vi: 'Mã chi phí', type: 'text', required: false },
      {
        key: 'commitment', type: 'checkbox', required: true,
        label: 'I certify that the expenses claimed are true, complete and incurred only for lawful business purposes.',
        label_vi: 'Tôi xin cam kết các khoản chi phí đề nghị hoàn trả là đúng sự thật, đầy đủ và chỉ phát sinh cho các mục đích kinh doanh hợp pháp.',
      },
    ],
  },
];
