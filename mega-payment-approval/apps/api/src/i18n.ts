/** Từ điển dịch thông báo API. Nguồn gốc luôn là tiếng Anh; client gửi header X-Lang để chọn ngôn ngữ. */
export type Lang = 'en' | 'vi';

const VI: Record<string, string> = {
  "Invalid session": "Phiên đăng nhập không hợp lệ",
  "Not signed in": "Chưa đăng nhập",
  "Admin access required": "Chỉ Admin được thực hiện",
  "Invalid email or password format": "Email hoặc mật khẩu không hợp lệ",
  "Too many failed sign-in attempts. Please try again in 15 minutes.": "Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.",
  "Incorrect email or password": "Email hoặc mật khẩu không đúng",
  "Current password is incorrect": "Mật khẩu hiện tại không đúng",
  "Incorrect password": "Mật khẩu không đúng",
  "Password must be at least 8 characters": "Mật khẩu tối thiểu 8 ký tự",
  "PIN must be exactly 6 digits": "PIN gồm đúng 6 chữ số",
  "You have not set up a PIN yet": "Bạn chưa thiết lập mã PIN",
  "PIN is temporarily locked after too many wrong attempts": "PIN bị khoá tạm thời do nhập sai nhiều lần",
  "This code/value already exists, please choose another": "Mã/giá trị đã tồn tại, vui lòng chọn mã khác",
  "This record is in use and cannot be changed this way": "Dữ liệu đang được sử dụng, không thể thực hiện",
  "Missing companyId": "Thiếu companyId",
  "You do not have access to this company": "Không có quyền với công ty này",
  "No data provided": "Dữ liệu trống",
  "Not found": "Không tìm thấy",
  "Enter an initial password": "Nhập mật khẩu ban đầu",
  "Invalid email address": "Email không hợp lệ",
  "Enter the full name": "Nhập họ tên",
  "Invalid parameters": "Tham số không hợp lệ",
  "You cannot view all requests of this company": "Không có quyền xem toàn bộ phiếu",
  "Permission denied": "Không có quyền",
  "Request not found": "Không tìm thấy phiếu",
  "You do not have permission to view this request": "Bạn không có quyền xem phiếu này",
  "This accountant does not belong to the company": "Kế toán viên không thuộc công ty này",
  "Only the requester can edit this request": "Chỉ người đề nghị được sửa phiếu",
  "The request is in the approval process and cannot be edited": "Phiếu đang trong quy trình duyệt, không thể sửa",
  "Only the requester can submit this request": "Chỉ người đề nghị được gửi phiếu",
  "The request has already been submitted": "Phiếu đã được gửi",
  "The request needs at least one line item": "Phiếu cần ít nhất một dòng chi tiết",
  "The total amount must be greater than 0": "Tổng số tiền phải lớn hơn 0",
  "Enter the payee": "Nhập đơn vị/người thụ hưởng",
  "This form requires an attached document": "Biểu mẫu này yêu cầu đính kèm chứng từ",
  "Only the requester can cancel this request": "Chỉ người đề nghị được huỷ phiếu",
  "The request cannot be cancelled in its current status": "Không thể huỷ phiếu ở trạng thái này",
  "Only drafts that were never submitted can be deleted": "Chỉ xoá được phiếu nháp chưa từng gửi",
  "The request is in the approval process; attachments cannot be changed": "Phiếu đang trong quy trình duyệt, không thể đổi chứng từ",
  "No file selected": "Chưa chọn file",
  "File exceeds 15MB": "File vượt quá 15MB",
  "File not found": "Không tìm thấy file",
  "Attachments cannot be removed while the request is being approved": "Không thể xoá chứng từ khi phiếu đang duyệt",
  "System error, please try again": "Lỗi hệ thống, vui lòng thử lại",
  "Enter a description for every line": "Nhập diễn giải cho từng dòng",
  "Enter a request title": "Nhập tiêu đề đề nghị",
  "Please enter: ": "Vui lòng nhập: ",
  "This link is invalid or has expired": "Liên kết không hợp lệ hoặc đã hết hạn",
  "Budget exceeded and blocked: ": "Vượt ngân sách và bị chặn: ",
  "Not authorised to view this report": "Bạn không có quyền xem báo cáo này",
  "This request is not awaiting your approval": "Phiếu này không chờ bạn duyệt",
  "Enter your PIN to confirm": "Nhập mã PIN để xác nhận",
  "A note is required when returning or rejecting": "Cần nhập ghi chú khi trả lại hoặc từ chối",
  "Select at least one request": "Chọn ít nhất một phiếu",
  "You cannot approve your own request": "Bạn không thể duyệt phiếu của chính mình",
  "Your account has no job title. Please contact an administrator.": "Tài khoản của bạn chưa có chức danh. Vui lòng liên hệ Admin.",
  "No approval chain is configured for your job title. Please contact an administrator.": "Chưa cấu hình luồng duyệt cho chức danh của bạn. Vui lòng liên hệ Admin.",
  "No approver found for step: ": "Không tìm thấy người duyệt cho bước: ",
  "The request is not awaiting accounting": "Phiếu chưa ở bước kế toán",
  "Only chief accountants can assign requests": "Chỉ Kế toán trưởng được phân công phiếu",
  "Only accountants can do this": "Chỉ kế toán được thực hiện thao tác này",
  "This request is already assigned": "Phiếu đã được phân công",
  "You are not the accountant assigned to this request": "Bạn không phải kế toán được phân công cho phiếu này",
  "Enter the payment voucher number": "Nhập số chứng từ chi",
  "Delegate must be a different active user": "Người được ủy quyền phải là người dùng khác đang hoạt động",
  "End date must be on or after the start date": "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu",
  "Unknown email template": "Không tìm thấy mẫu email",
  "Invalid language": "Ngôn ngữ không hợp lệ",
  "Position not found": "Không tìm thấy chức danh",
  "A chain can have at most 3 steps": "Mỗi luồng duyệt tối đa 3 cấp"
};

export function langOf(header: unknown): Lang {
  return String(header ?? '').toLowerCase().startsWith('vi') ? 'vi' : 'en';
}

/** Dịch một câu lỗi: khớp nguyên văn, hoặc khớp theo tiền tố (cho câu có tham số). */
export function translate(msg: string, lang: Lang): string {
  if (lang === 'en') return msg;
  if (VI[msg]) return VI[msg];
  for (const [en, vi] of Object.entries(VI)) {
    if (en.endsWith(' ') || en.endsWith('(') || en.endsWith(': ')) {
      if (msg.startsWith(en)) return vi + msg.slice(en.length);
    }
  }
  const m = msg.match(/^File type (.*) is not supported$/);
  if (m) return `Định dạng ${m[1] || 'này'} không được hỗ trợ`;
  const p = msg.match(/^Incorrect PIN \((\d+) attempts left\)$/);
  if (p) return `PIN không đúng (còn ${p[1]} lần thử)`;
  return msg;
}
