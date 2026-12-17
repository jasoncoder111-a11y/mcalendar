// 비밀번호 해시: 느린 단방향 해시 bcrypt (PR-30, NFR-04)
import bcrypt from 'bcryptjs';

const COST = 10;
let dummyHash;

export const hashPassword = (plain) => bcrypt.hash(plain, COST);

export const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

// 없는 이메일도 같은 시간이 걸리도록 더미 해시와 비교한다 (PR-30)
export async function verifyAgainstDummy(plain) {
  dummyHash ??= await bcrypt.hash('dummy-password-for-timing', COST);
  await bcrypt.compare(plain, dummyHash);
}
