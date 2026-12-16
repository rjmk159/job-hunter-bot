// npm run test-telegram : sends one test message and prints Telegram's exact error if it fails.
import { telegram } from './notify.js';
try {
  await telegram('✅ Job Hunter Bot is connected. Alerts will arrive here.');
  console.log('Sent. Check Telegram.');
} catch (e) {
  console.error('FAILED:', e.message);
  if (/chat not found/i.test(e.message)) console.error('-> Open your bot in Telegram and tap Start, then retry. Also check TELEGRAM_CHAT_ID.');
  if (/unauthorized|^.*: 404$/i.test(e.message)) console.error('-> If it says Unauthorized/Not Found, the TELEGRAM_BOT_TOKEN is wrong.');
  process.exit(1);
}
