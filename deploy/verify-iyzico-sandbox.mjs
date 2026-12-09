// Read-only local preflight. No network, console secrets, database or payment writes.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const path = process.argv[2];
if (!path || process.argv.length !== 3) {
  console.error('Kullanım: node deploy/verify-iyzico-sandbox.mjs /gizli/test.env');
  process.exit(2);
}
try {
  const env = parseEnv(readFileSync(path, 'utf8'));
  const { sandboxSettings } = require('../apps/api/dist/payments/iyzico-sandbox.js');
  const urls = ['WEB_URL', 'IYZICO_SANDBOX_CALLBACK_BASE'].map(k => new URL(env[k]));
  const live = new Set(['poyrazai.com', 'www.poyrazai.com', 'admin.poyrazai.com']);
  if (urls.some(u => live.has(u.hostname))) {
    console.error('Canlı PoyrazAI adresi sandbox olarak kullanılamaz.');
    process.exit(1);
  }
  if (!sandboxSettings(env)) {
    console.error('Sandbox ayarları eksik veya geçersiz. Kurulum dokümanındaki alanları kontrol edin.');
    process.exit(1);
  }
  console.log('Sandbox ayar biçimi geçerli. Sağlayıcıya istek yapılmadı; bu çıktı bağlantı onayı değildir.');
} catch {
  console.error('Ayar dosyası okunamadı, geçersiz veya API henüz derlenmedi.');
  process.exit(1);
}