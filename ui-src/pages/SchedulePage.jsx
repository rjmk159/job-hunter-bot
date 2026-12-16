import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardContent, Stack, Chip, TextField, Button, Switch, FormControlLabel, Typography, Avatar, Box, Accordion, AccordionSummary, AccordionDetails } from '@mui/material';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SpeedIcon from '@mui/icons-material/Speed';
import AddIcon from '@mui/icons-material/Add';
import SaveIcon from '@mui/icons-material/Save';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import RadarIcon from '@mui/icons-material/Radar';
import MenuItem from '@mui/material/MenuItem';
import { useSettings } from '../hooks.js';
import { api } from '../api.js';
import { gradients } from '../theme.js';

const COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#3b82f6', '#8b5cf6', '#ef4444', '#14b8a6', '#f97316', '#d946ef'];

function parse(cron = '') {
  const times = [];
  let weekdays = true, simple = true;
  for (const p of cron.split(';').map((s) => s.trim()).filter(Boolean)) {
    const m = p.match(/^(\d+) (\d+) \* \* (\*|1-5)$/);
    if (!m) { simple = false; continue; }
    times.push(`${m[2].padStart(2, '0')}:${m[1].padStart(2, '0')}`);
    if (m[3] !== '1-5') weekdays = false;
  }
  return { times: times.sort(), weekdays: weekdays && times.length > 0, simple };
}

const RADAR_CRONS = [['*/15 * * * *', 'Every 15 min'], ['*/30 * * * *', 'Every 30 min'], ['0 * * * *', 'Every hour'], ['0 */2 * * *', 'Every 2 hours'],
  ['0 */3 * * *', 'Every 3 hours'], ['0 9-21 * * *', 'Hourly 9 am–9 pm'], ['0 9-19 * * 1-5', 'Hourly 9 am–7 pm, weekdays'], ['0 9,13,18 * * *', '9 am, 1 pm, 6 pm']];

// Radar's own schedule: separate from the company-board runs above, with its own on/off switch.
function RadarSchedule({ notify }) {
  const [s, setS] = useState(null);
  const [cronText, setCronText] = useState('');
  useEffect(() => { api('/api/radar/settings').then((d) => { setS(d.settings); setCronText(d.settings.cron); }).catch((e) => notify(e.message, 'error')); }, []);
  if (!s) return null;
  const save = async (patch, msg) => {
    try { const v = await api('/api/radar/settings', { ...s, ...patch }); setS(v); setCronText(v.cron); notify(msg); }
    catch (e) { notify(e.message, 'error'); }
  };
  const preset = RADAR_CRONS.some(([c]) => c === cronText);
  return (
    <Card>
      <CardHeader avatar={<Avatar sx={{ background: gradients.purple }}><RadarIcon /></Avatar>}
        title={<Typography variant="h6">Radar checks</Typography>}
        subheader="Job feeds, Radar company boards and alert emails. Runs on its own timer, separate from the company-board runs."
        action={<FormControlLabel sx={{ mr: 1 }} label={s.enabled ? 'On' : 'Off'}
          control={<Switch color="success" checked={s.enabled} onChange={(e) => save({ enabled: e.target.checked }, e.target.checked ? 'Radar checks switched on' : 'Radar checks switched off')} />} />} />
      <CardContent>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr auto' }, alignItems: 'start' }}>
          <TextField select label="How often" value={preset ? cronText : 'custom'} disabled={!s.enabled}
            onChange={(e) => e.target.value === 'custom' ? setCronText(cronText + ' ') : setCronText(e.target.value)}>
            {RADAR_CRONS.map(([c, n]) => <MenuItem key={c} value={c}>{n}</MenuItem>)}<MenuItem value="custom">Custom cron…</MenuItem>
          </TextField>
          <TextField label="Cron expression" value={cronText} disabled={!s.enabled} onChange={(e) => setCronText(e.target.value)}
            helperText={`minute hour day month weekday · ${s.cron === cronText.trim() ? 'saved' : 'not saved yet'}`} />
          <Button variant="contained" startIcon={<SaveIcon />} disabled={!s.enabled || s.cron === cronText.trim()} sx={{ mt: 1, background: gradients.purple }}
            onClick={() => save({ cron: cronText.trim() }, 'Radar schedule saved')}>Save Radar schedule</Button>
        </Box>
      </CardContent>
    </Card>
  );
}

export default function SchedulePage({ notify, onSaved }) {
  const { settings, save } = useSettings(notify);
  const [times, setTimes] = useState([]);
  const [weekdays, setWeekdays] = useState(false);
  const [newTime, setNewTime] = useState('09:00');
  const [raw, setRaw] = useState('');
  const [rawDirty, setRawDirty] = useState(false);
  const [tz, setTz] = useState('');
  const [conc, setConc] = useState('6');
  const [timeout, setTimeoutMs] = useState('20000');

  useEffect(() => {
    if (!settings) return;
    const p = parse(settings.CRON_SCHEDULES);
    setTimes(p.times); setWeekdays(p.weekdays); setRaw(settings.CRON_SCHEDULES); setRawDirty(false);
    setTz(settings.TZ); setConc(settings.CONCURRENCY); setTimeoutMs(settings.REQUEST_TIMEOUT_MS);
  }, [settings]);

  if (!settings) return null;

  const toCron = () => times.map((t) => { const [h, m] = t.split(':').map(Number); return `${m} ${h} * * ${weekdays ? '1-5' : '*'}`; }).join(';');
  const add = () => { if (newTime && !times.includes(newTime)) setTimes([...times, newTime].sort()); };

  const onSave = async () => {
    const ok = await save({ CRON_SCHEDULES: rawDirty ? raw : toCron(), TZ: tz, CONCURRENCY: conc, REQUEST_TIMEOUT_MS: timeout }, 'Schedule saved and applied');
    if (ok) onSaved?.();
  };

  return (
    <Stack spacing={3}>
      <Card>
        <CardHeader avatar={<Avatar sx={{ background: gradients.pink }}><ScheduleIcon /></Avatar>}
          title={<Typography variant="h6">Run times</Typography>}
          subheader={settings.SCHEDULE_ENABLED === 'false'
            ? 'Scheduled company-board runs are off. The bot only runs when you press Run now. Radar has its own schedule below.'
            : `${times.length} runs a day. Changes apply straight away, no restart needed.`}
          action={
            <FormControlLabel sx={{ mr: 1, mt: 1 }} label={settings.SCHEDULE_ENABLED === 'false' ? 'Off' : 'On'}
              control={<Switch color="success" checked={settings.SCHEDULE_ENABLED !== 'false'}
                onChange={async (e) => {
                  const on = e.target.checked;
                  if (await save({ SCHEDULE_ENABLED: String(on) }, on ? 'Scheduled runs turned on' : 'Scheduled runs turned off')) onSaved?.();
                }} />} />
          } />
        <CardContent>
          <Stack direction="row" spacing={1.2} useFlexGap flexWrap="wrap">
            {times.map((t, i) => (
              <Chip key={t} icon={<AccessTimeIcon style={{ color: '#fff' }} />} label={t}
                onDelete={() => setTimes(times.filter((x) => x !== t))}
                sx={{ bgcolor: COLORS[i % COLORS.length], color: '#fff', fontSize: 15, height: 36, px: 0.5, '& .MuiChip-deleteIcon': { color: 'rgba(255,255,255,.8)' } }} />
            ))}
            {!times.length && <Typography color="text.secondary">No run times. The bot only runs when you press Run now.</Typography>}
          </Stack>
          <Stack direction="row" spacing={2} alignItems="center" useFlexGap flexWrap="wrap" sx={{ mt: 3 }}>
            <TextField type="time" size="small" label="New time" value={newTime} onChange={(e) => setNewTime(e.target.value)} InputLabelProps={{ shrink: true }} />
            <Button variant="outlined" startIcon={<AddIcon />} onClick={add}>Add time</Button>
            <FormControlLabel control={<Switch checked={weekdays} onChange={(e) => setWeekdays(e.target.checked)} color="secondary" />} label="Weekdays only" />
            <TextField size="small" label="Timezone" value={tz} onChange={(e) => setTz(e.target.value)} sx={{ width: 200 }} />
          </Stack>
          <Accordion sx={{ mt: 3, boxShadow: 'none', border: '1px solid #ede9fe', '&:before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography color="text.secondary">Advanced: raw cron expressions</Typography></AccordionSummary>
            <AccordionDetails>
              <TextField fullWidth multiline value={raw} onChange={(e) => { setRaw(e.target.value); setRawDirty(true); }}
                helperText="Separate entries with ;. If you edit this box, it is used instead of the times above." sx={{ fontFamily: 'monospace' }} />
            </AccordionDetails>
          </Accordion>
        </CardContent>
      </Card>

      <RadarSchedule notify={notify} />

      <Card>
        <CardHeader avatar={<Avatar sx={{ background: gradients.green }}><SpeedIcon /></Avatar>} title={<Typography variant="h6">Speed</Typography>} />
        <CardContent>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
            <TextField type="number" label="Companies checked at the same time" value={conc} onChange={(e) => setConc(e.target.value)} inputProps={{ min: 1, max: 20 }} helperText="Higher is faster but more likely to be rate-limited. 6 is a good default." />
            <TextField type="number" label="Request timeout (ms)" value={timeout} onChange={(e) => setTimeoutMs(e.target.value)} inputProps={{ min: 2000, step: 1000 }} />
          </Box>
        </CardContent>
      </Card>

      <Box><Button variant="contained" size="large" startIcon={<SaveIcon />} onClick={onSave} sx={{ background: gradients.header }}>Save schedule</Button></Box>
    </Stack>
  );
}
