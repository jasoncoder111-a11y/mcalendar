// E2E 결과 수집기: Playwright 스크립트가 보낸 결과 JSON을 test/<vp>/results/<part>.json 으로 저장한다
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const vp = u.searchParams.get('vp'), part = u.searchParams.get('part');
    if (!/^(desktop|mobile)$/.test(vp) || !/^[\w-]+$/.test(part)) { res.writeHead(400); return res.end(); }
    fs.mkdirSync(path.join(root, vp, 'results'), { recursive: true });
    fs.writeFileSync(path.join(root, vp, 'results', `${part}.json`), body); res.writeHead(200); res.end('ok');
  });
}).listen(3999, '127.0.0.1');
