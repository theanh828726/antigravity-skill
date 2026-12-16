/** Lỗi nghiệp vụ trả về client dạng { code, message_vi } */
export class HttpError extends Error {
  constructor(public status: number, public code: string, message_vi: string) {
    super(message_vi);
  }
}
export const httpError = (status: number, code: string, message_vi: string) => new HttpError(status, code, message_vi);

export const E = {
  unauthorized: () => httpError(401, 'unauthorized', 'Vui lòng đăng nhập'),
  forbidden: (msg = 'Bạn không có quyền thực hiện thao tác này') => httpError(403, 'forbidden', msg),
  notFound: (msg = 'Không tìm thấy dữ liệu') => httpError(404, 'not_found', msg),
  invalid: (msg = 'Dữ liệu không hợp lệ') => httpError(400, 'invalid', msg),
};

/** Lấy thông báo tiếng Việt đầu tiên từ lỗi zod */
export function zodMessage(err: { issues: { message: string; path: PropertyKey[] }[] }) {
  const i = err.issues[0];
  if (!i) return 'Dữ liệu không hợp lệ';
  return /^[\x00-\x7F]*$/.test(i.message) ? `Trường "${i.path.join('.')}" không hợp lệ` : i.message;
}
