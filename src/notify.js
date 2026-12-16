import { config } from './config.js';

const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

function lines(jobs) {
  return jobs.map(
    (j) => `${stars(j.fit)} ${j.company} — ${j.title}\n   ${j.location}${j.remote ? ' (remote)' : ''}\n   ${j.url}`
  );
}

export async function telegram(text) {
  const { token, chatId } = config.telegram;
  if (!token || !chatId) {
    console.warn('[notify] Telegram skipped: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is empty in .env');
    return;
  }
  // Telegram caps messages at 4096 characters, so send in chunks.
  for (let i = 0; i < text.length; i += 3800) {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(i, i + 3800), disable_web_page_preview: true })
    });
    const body = await res.json().catch(() => ({}));
    if (!body.ok) throw new Error(`Telegram said: ${body.description || res.status}`);
  }
}

async function slack(text) {
  if (!config.slackWebhook) return;
  await fetch(config.slackWebhook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text })
  });
}

async function email(subject, text) {
  const s = config.smtp;
  if (!s.host || !s.to) return;
  let nodemailer;
  try {
    nodemailer = (await import('nodemailer')).default;
  } catch {
    console.warn('[notify] SMTP is set but nodemailer is not installed. Run: npm install nodemailer');
    return;
  }
  const t = nodemailer.createTransport({ host: s.host, port: s.port, auth: { user: s.user, pass: s.pass } });
  await t.sendMail({ from: s.user, to: s.to, subject, text });
}

// Send one message on every configured channel (Telegram, Slack, email). Used by the Radar page.
export async function sendAll(subject, text) {
  const results = await Promise.allSettled([telegram(text), slack(text), email(subject, text)]);
  for (const r of results) if (r.status === 'rejected') console.warn('[notify] failed:', r.reason?.message);
}

export async function notify(newJobs, closedJobs, summary, { always = false } = {}) {
  if (!always && !newJobs.length && !closedJobs.length) {
    console.log('[notify] no new or closed roles this run, so no alert sent');
    return;
  }
  const parts = [];
  if (newJobs.length) parts.push(`🆕 ${newJobs.length} new frontend role(s) in India\n\n${lines(newJobs).join('\n\n')}`);
  if (closedJobs.length)
    parts.push(`❌ ${closedJobs.length} role(s) closed:\n${closedJobs.map((j) => `- ${j.company} — ${j.title}`).join('\n')}`);
  parts.push(summary);
  const text = parts.join('\n\n');
  const subject = `Job bot: ${newJobs.length} new, ${closedJobs.length} closed`;
  const results = await Promise.allSettled([telegram(text), slack(text), email(subject, text)]);
  for (const r of results) if (r.status === 'rejected') console.warn('[notify] failed:', r.reason?.message);
}
