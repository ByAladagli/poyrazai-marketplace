import 'dotenv/config';
import { DatabaseService } from './database.service';

async function run() {
  const dbService = new DatabaseService();
  await dbService.connect();
  const ok = await dbService.ping();
  console.log(`[migrate] Veritabani (${dbService.engine}) hazir: ${ok}`);
  await dbService.onModuleDestroy();
}

run().catch((err) => {
  console.error('[migrate] Hata:', err);
  process.exit(1);
});
