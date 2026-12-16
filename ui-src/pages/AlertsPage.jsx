import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardContent, Stack, TextField, Button, Switch, FormControlLabel, Typography, Avatar, Box } from '@mui/material';
import TelegramIcon from '@mui/icons-material/Telegram';
import TagIcon from '@mui/icons-material/Tag';
import EmailIcon from '@mui/icons-material/Email';
import SendIcon from '@mui/icons-material/Send';
import SaveIcon from '@mui/icons-material/Save';
import { api } from '../api.js';
import { useSettings } from '../hooks.js';
import { gradients } from '../theme.js';

const KEYS = ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'NOTIFY_EVERY_RUN', 'SLACK_WEBHOOK_URL', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_TO'];

export default function AlertsPage({ notify }) {
  const { settings, save } = useSettings(notify);
  const [f, setF] = useState(null);
  useEffect(() => { if (settings) setF(Object.fromEntries(KEYS.map((k) => [k, settings[k] ?? '']))); }, [settings]);
  if (!f) return null;

  const field = (k, label, props = {}) => (
    <TextField fullWidth label={label} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} />
  );
  const onSave = () => save(f, 'Alert settings saved');
  const onTest = async () => {
    if (!(await save(f, 'Saved'))) return;
    try { await api('/api/test-telegram', {}); notify('Test sent. Check Telegram.'); }
    catch (e) { notify(e.message, 'error'); }
  };

  return (
    <Stack spacing={3}>
      <Card>
        <CardHeader avatar={<Avatar sx={{ background: 'linear-gradient(135deg,#38bdf8,#0284c7)' }}><TelegramIcon /></Avatar>}
          title={<Typography variant="h6">Telegram</Typography>} subheader="Bot token from @BotFather and your chat id. Stored only in your local .env file." />
        <CardContent>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
            {field('TELEGRAM_BOT_TOKEN', 'Bot token', { type: 'password', autoComplete: 'off' })}
            {field('TELEGRAM_CHAT_ID', 'Chat id')}
          </Box>
          <FormControlLabel sx={{ mt: 2 }} label="Send a summary after every run, even when nothing is new"
            control={<Switch checked={f.NOTIFY_EVERY_RUN === 'true'} onChange={(e) => setF({ ...f, NOTIFY_EVERY_RUN: String(e.target.checked) })} />} />
          <Stack direction="row" spacing={2} sx={{ mt: 2 }}>
            <Button variant="contained" startIcon={<SendIcon />} onClick={onTest} sx={{ background: 'linear-gradient(135deg,#38bdf8,#0284c7)' }}>Send test message</Button>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardHeader avatar={<Avatar sx={{ background: gradients.purple }}><TagIcon /></Avatar>} title={<Typography variant="h6">Slack</Typography>} />
        <CardContent>{field('SLACK_WEBHOOK_URL', 'Incoming webhook URL', { type: 'password', autoComplete: 'off' })}</CardContent>
      </Card>

      <Card>
        <CardHeader avatar={<Avatar sx={{ background: gradients.orange }}><EmailIcon /></Avatar>}
          title={<Typography variant="h6">Email</Typography>} subheader="Needs `npm install nodemailer`. For Gmail use smtp.gmail.com, port 587 and an app password." />
        <CardContent>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
            {field('SMTP_HOST', 'SMTP host')}
            {field('SMTP_PORT', 'Port', { type: 'number' })}
            {field('SMTP_USER', 'Username')}
            {field('SMTP_PASS', 'Password', { type: 'password', autoComplete: 'off' })}
            {field('EMAIL_TO', 'Send alerts to')}
          </Box>
        </CardContent>
      </Card>

      <Box><Button variant="contained" size="large" startIcon={<SaveIcon />} onClick={onSave} sx={{ background: gradients.header }}>Save alert settings</Button></Box>
    </Stack>
  );
}
