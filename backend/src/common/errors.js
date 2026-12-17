// 오류 클래스와 코드 (PR-21, PR-32). 코드는 <영역>_<사유> 형식
export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (code, message) => new AppError(400, code, message); // 형식·규칙 위반
export const unauthorized = (code, message) => new AppError(401, code, message);
export const forbidden = (code, message) => new AppError(403, code, message); // PR-37 출처 거부 포함
export const notFound = (code = 'COMMON_NOT_FOUND', message = '찾을 수 없습니다') => new AppError(404, code, message);
export const conflict = (code, message) => new AppError(409, code, message);
