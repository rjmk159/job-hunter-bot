import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box, Card, CardContent, CardHeader, Avatar, Stack, Typography, Button, TextField, MenuItem, InputAdornment, Chip,
  ToggleButtonGroup, ToggleButton, Switch, FormControlLabel, Checkbox, Table, TableHead, TableRow, TableCell, TableBody,
  TableContainer, TablePagination, Link, IconButton, Tooltip, Alert, Autocomplete, LinearProgress,
  Dialog, DialogTitle, DialogContent, DialogActions
} from '@mui/material';
import UploadIcon from '@mui/icons-material/Upload';
import RadarIcon from '@mui/icons-material/Radar';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import ReplayIcon from '@mui/icons-material/Replay';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import VisibilityIcon from '@mui/icons-material/Visibility';
import FiberNewIcon from '@mui/icons-material/FiberNew';
import PublicIcon from '@mui/icons-material/Public';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import SourceIcon from '@mui/icons-material/Source';
import TuneIcon from '@mui/icons-material/Tune';
import SaveIcon from '@mui/icons-material/Save';
import RestoreIcon from '@mui/icons-material/Restore';
import ScienceIcon from '@mui/icons-material/Science';
import HistoryIcon from '@mui/icons-material/History';
import { api, POSTED_WITHIN, timeAgo, fmtDate } from '../api.js';
import { gradients } from '../theme.js';
import StatCard from './StatCard.jsx';

// ---------- helpers (same rules as job-radar's page) ----------
const level = (t = '') => (/staff|principal|lead|architect|head of/i.test(t) ? 'lead' : /senior|\bsr\b\.?|sde[- ]?(2|3)|\bii\b|iii/i.test(t) ? 'senior' : 'other');
const REGION = {
  india: /india|mumbai|pune|bangalore|bengaluru|hyderabad|delhi|noida|gurg|chennai/i,
  worldwide: /worldwide|anywhere|global/i,
  apac: /apac|asia/i
};
const CRONS = [['*/15 * * * *', 'Every 15 min'], ['*/30 * * * *', 'Every 30 min'], ['0 * * * *', 'Hourly'], ['*/30 * * * 1-5', 'Every 30 min, weekdays'], ['0 9-19 * * 1-5', 'Hourly 9–19, weekdays']];
const DEFAULT_F = { q: '', source: 'all', region: 'all', mode: 'all', level: 'all', within: 0, onlyNew: false, showHidden: false, outside: false, sort: 'posted' };
const LS_VISIT = 'radar:lastVisit';
const LS_F = 'radar:filters:v2'; // v2: default sort changed to most recently posted
const loadF = () => { try { return { ...DEFAULT_F, ...JSON.parse(localStorage.getItem(LS_F)) }; } catch { return DEFAULT_F; } };
const postedOrFound = (j) => (j.postedAt ? new Date(j.postedAt).getTime() : j.firstSeen);

function Words({ label, value, onChange, color, helperText }) {
  return (
    <Autocomplete
      multiple freeSolo options={[]} value={value}
      onChange={(e, next) => onChange([...new Set(next.map((x) => String(x).trim().toLowerCase()).filter(Boolean))])}
      renderTags={(tags, getTagProps) => tags.map((t, i) => {
        const { key, ...rest } = getTagProps({ index: i });
        return <Chip key={key} {...rest} label={t} sx={{ bgcolor: color, color: '#fff', '& .MuiChip-deleteIcon': { color: 'rgba(255,255,255,.75)' } }} />;
      })}
      renderInput={(params) => <TextField {...params} label={label} placeholder="Type and press Enter" helperText={helperText} />}
    />
  );
}

export default function RadarPage({ notify }) {
  const [view, setView] = useState('jobs');
  const [jobs, setJobs] = useState([]);
  const [lastRun, setLastRun] = useState(null);
  const [runs, setRuns] = useState([]);
  const [status, setStatus] = useState(null);
  const [f, setF] = useState(loadF);
  const [page, setPage] = useState(0);
  const [rpp, setRpp] = useState(25);
  const [lastVisit, setLastVisit] = useState(() => +localStorage.getItem(LS_VISIT) || 0);
  const [importOpen, setImportOpen] = useState(false);
  const [perm, setPerm] = useState(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  const wasRunning = useRef(false);
  const known = useRef(null);

  const load = useCallback(async () => {
    try {
      const d = await api('/api/radar/jobs');
      // desktop notification for jobs that appeared since the last load (page open, may be minimised)
      if (known.current && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const fresh = d.jobs.filter((j) => !known.current.has(j.id));
        if (fresh.length) {
          const n = new Notification(`${fresh.length} new radar job${fresh.length > 1 ? 's' : ''}`, { body: fresh.slice(0, 3).map((j) => `${j.title} — ${j.company || j.source}`).join('\n'), tag: 'job-radar' });
          n.onclick = () => { window.focus(); if (fresh.length === 1) window.open(fresh[0].url, '_blank'); };
        }
      }
      known.current = new Set(d.jobs.map((j) => j.id));
      setJobs(d.jobs); setLastRun(d.lastRun); setRuns(d.runs || []);
    } catch (e) { notify(e.message, 'error'); }
  }, [notify]);

  const poll = useCallback(async () => {
    try {
      const s = await api('/api/radar/status');
      setStatus(s);
      if (wasRunning.current && !s.running) { load(); notify('Radar check finished'); }
      wasRunning.current = s.running;
    } catch { setStatus(null); }
  }, [load, notify]);

  useEffect(() => {
    load(); poll();
    const t = setInterval(poll, 3000);
    const t2 = setInterval(load, 120000); // pick up scheduled checks
    return () => { clearInterval(t); clearInterval(t2); };
  }, [load, poll]);

  useEffect(() => { try { localStorage.setItem(LS_F, JSON.stringify(f)); } catch {} setPage(0); }, [f]);

  const start = async (mode) => {
    try { await api('/api/radar/run', { mode }); notify(mode === 'rescan' ? 'Re-scanning all radar sources…' : 'Checking radar sources…'); poll(); }
    catch (e) { notify(e.message, 'error'); }
  };
  const toggleApplied = async (j) => {
    try {
      const r = await api('/api/radar/applied', { id: j.id, applied: !j.applied });
      setJobs((all) => all.map((x) => (x.id === j.id ? { ...x, applied: !j.applied, appliedAt: r.appliedAt } : x)));
    } catch (e) { notify(e.message, 'error'); }
  };
  const toggleHide = async (j) => {
    await api('/api/radar/hide', { id: j.id, hidden: !j.hidden });
    setJobs((all) => all.map((x) => (x.id === j.id ? { ...x, hidden: !x.hidden } : x)));
  };
  const markSeen = () => { const t = Date.now(); localStorage.setItem(LS_VISIT, t); setLastVisit(t); };
  const enableAlerts = async () => { try { setPerm(await Notification.requestPermission()); } catch { notify('Notifications are not supported in this browser', 'error'); } };

  const visible = jobs.filter((j) => !j.hidden && j.radarMatch !== false);
  const outsideCount = jobs.filter((j) => !j.hidden && j.radarMatch === false).length;
  const newCount = visible.filter((j) => j.firstSeen > lastVisit).length;
  const sources = useMemo(() => [...new Set(jobs.map((j) => j.source))].sort(), [jobs]);
  const upd = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  const list = useMemo(() => {
    const s = f.q.trim().toLowerCase();
    const cut = f.within ? Date.now() - f.within * 3600000 : 0;
    const r = jobs.filter((j) =>
      (f.showHidden || !j.hidden) &&
      (f.outside || j.radarMatch !== false) &&
      (f.mode === 'all' || (f.mode === 'remote' ? j.remote : !j.remote)) &&
      (f.source === 'all' || j.source === f.source) &&
      (f.region === 'all' || REGION[f.region].test(j.location || '')) &&
      (f.level === 'all' || level(j.title) === f.level) &&
      (!cut || postedOrFound(j) >= cut) &&
      (!f.onlyNew || j.firstSeen > lastVisit) &&
      (!s || `${j.title} ${j.company} ${j.location} ${j.source}`.toLowerCase().includes(s)));
    const by = {
      recent: (a, b) => b.firstSeen - a.firstSeen,
      posted: (a, b) => postedOrFound(b) - postedOrFound(a),
      score: (a, b) => (b.score || 0) - (a.score || 0) || b.firstSeen - a.firstSeen
    }[f.sort] || (() => 0);
    return [...r].sort(by);
  }, [jobs, f, lastVisit]);

  const pct = status?.total ? Math.round((100 * status.done) / status.total) : 0;

  return (
    <Stack spacing={3}>
      <Card>
        <CardContent>
          <Stack direction="row" spacing={2} alignItems="center" useFlexGap flexWrap="wrap">
            <Avatar sx={{ background: gradients.header, width: 48, height: 48 }}><RadarIcon /></Avatar>
            <Box sx={{ flexGrow: 1, minWidth: 220 }}>
              <Typography variant="h6">Job Radar</Typography>
              <Typography variant="body2" color="text.secondary">
                Remote job boards, feeds, company boards and your alert emails, with their own filters.
                {' '}{status?.running ? `Checking ${status.done}/${status.total}${status.current ? ' · ' + status.current : ''}` : `Last check ${lastRun ? timeAgo(new Date(lastRun.at).toISOString()) : 'never'}`}
                {status && !status.running && (status.enabled ? ` · schedule ${status.cron}` : ' · schedule off')}
              </Typography>
            </Box>
            <ToggleButtonGroup size="small" exclusive value={view} onChange={(e, v) => v && setView(v)} color="primary">
              <ToggleButton value="jobs"><RadarIcon fontSize="small" sx={{ mr: 0.5 }} />Jobs</ToggleButton>
              <ToggleButton value="settings"><TuneIcon fontSize="small" sx={{ mr: 0.5 }} />Radar settings</ToggleButton>
              <ToggleButton value="history"><HistoryIcon fontSize="small" sx={{ mr: 0.5 }} />Sources</ToggleButton>
            </ToggleButtonGroup>
            {perm === 'default' && <Button variant="outlined" startIcon={<NotificationsActiveIcon />} onClick={enableAlerts}>Desktop alerts</Button>}
            {perm === 'granted' && <Chip color="success" variant="outlined" icon={<NotificationsActiveIcon />} label="Desktop alerts on" />}
            <Button variant="outlined" startIcon={<UploadIcon />} onClick={() => setImportOpen(true)}>Import</Button>
            <Button variant="contained" startIcon={<RefreshIcon />} disabled={!!status?.running} onClick={() => start('check')} sx={{ background: gradients.header }}>Check now</Button>
          </Stack>
        </CardContent>
        {status?.running && <LinearProgress variant="determinate" value={pct} color="secondary" />}
      </Card>

      {view === 'jobs' && (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
            <StatCard value={visible.length} label="Radar jobs" gradient={gradients.blue} icon={<RadarIcon />} />
            <StatCard value={newCount} label="New since last visit" gradient={gradients.pink} icon={<FiberNewIcon />} />
            <StatCard value={visible.filter((j) => level(j.title) !== 'other').length} label="Senior / Lead" gradient={gradients.orange} icon={<WorkspacePremiumIcon />} />
            <StatCard value={visible.filter((j) => REGION.india.test(j.location || '') || REGION.worldwide.test(j.location || '')).length} label="India / worldwide" gradient={gradients.green} icon={<PublicIcon />} />
          </Box>

          <Card>
            <CardContent>
              <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap" alignItems="center">
                <TextField size="small" placeholder="Search title, company, location" value={f.q} onChange={(e) => upd('q')(e.target.value)} sx={{ minWidth: 260 }}
                  InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }} />
                <TextField select size="small" label="Source" value={f.source} onChange={(e) => upd('source')(e.target.value)} sx={{ width: 170 }}>
                  <MenuItem value="all">All sources</MenuItem>
                  {sources.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                </TextField>
                <TextField select size="small" label="Region" value={f.region} onChange={(e) => upd('region')(e.target.value)} sx={{ width: 150 }}>
                  <MenuItem value="all">Any region</MenuItem><MenuItem value="india">India</MenuItem><MenuItem value="worldwide">Worldwide</MenuItem><MenuItem value="apac">APAC / Asia</MenuItem>
                </TextField>
                <TextField select size="small" label="Work mode" value={f.mode} onChange={(e) => upd('mode')(e.target.value)} sx={{ width: 150 }}>
                  <MenuItem value="all">Remote + office</MenuItem><MenuItem value="remote">Remote only</MenuItem><MenuItem value="office">Office / hybrid</MenuItem>
                </TextField>
                <TextField select size="small" label="Posted" value={f.within} onChange={(e) => upd('within')(Number(e.target.value))} sx={{ width: 160 }}>
                  {POSTED_WITHIN.map(([h, l]) => <MenuItem key={h} value={h}>{l}</MenuItem>)}
                </TextField>
                <TextField select size="small" label="Sort by" value={f.sort} onChange={(e) => upd('sort')(e.target.value)} sx={{ width: 190 }}>
                  <MenuItem value="recent">Most recently found</MenuItem><MenuItem value="posted">Most recently posted</MenuItem><MenuItem value="score">Most relevant</MenuItem>
                </TextField>
              </Stack>
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 2 }}>
                {[['all', 'All levels'], ['lead', 'Lead / Staff'], ['senior', 'Senior'], ['other', 'Other']].map(([k, n]) => (
                  <Chip key={k} label={n} clickable color={f.level === k ? 'primary' : 'default'} variant={f.level === k ? 'filled' : 'outlined'} onClick={() => upd('level')(k)} />
                ))}
                <Chip label="Remote only" clickable color={f.mode === 'remote' ? 'success' : 'default'} variant={f.mode === 'remote' ? 'filled' : 'outlined'} onClick={() => upd('mode')(f.mode === 'remote' ? 'all' : 'remote')} />
                <Chip label="New only" clickable color={f.onlyNew ? 'secondary' : 'default'} variant={f.onlyNew ? 'filled' : 'outlined'} onClick={() => upd('onlyNew')(!f.onlyNew)} />
                <Tooltip title="Saved jobs that do not pass your current Radar settings (e.g. not remote while Remote only is on)">
                  <FormControlLabel sx={{ ml: 1 }} control={<Switch size="small" checked={f.outside} onChange={(e) => upd('outside')(e.target.checked)} />} label={`Show outside my filters (${outsideCount})`} />
                </Tooltip>
                <FormControlLabel sx={{ ml: 1 }} control={<Switch size="small" checked={f.showHidden} onChange={(e) => upd('showHidden')(e.target.checked)} />} label="Show hidden" />
                {JSON.stringify(f) !== JSON.stringify(DEFAULT_F) && <Button size="small" onClick={() => setF(DEFAULT_F)}>Clear filters</Button>}
                <Box sx={{ flexGrow: 1 }} />
                <Typography variant="body2" color="text.secondary">{list.length} of {jobs.length}</Typography>
                {newCount > 0 && <Button size="small" onClick={markSeen}>Mark all seen</Button>}
              </Stack>
            </CardContent>
          </Card>

          <Card>
            <TableContainer sx={{ maxHeight: '62vh' }}>
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">Applied</TableCell><TableCell>Role</TableCell><TableCell>Company</TableCell><TableCell>Location</TableCell><TableCell>Level</TableCell>
                    <TableCell>Source</TableCell><TableCell>Posted</TableCell><TableCell>Found</TableCell><TableCell align="right" />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {list.slice(page * rpp, page * rpp + rpp).map((j) => {
                    const lv = level(j.title);
                    const isNew = j.firstSeen > lastVisit;
                    return (
                      <TableRow key={j.id} hover sx={{ opacity: j.applied ? 0.5 : j.hidden ? 0.45 : 1, bgcolor: j.applied ? 'action.hover' : isNew ? 'rgba(236,72,153,.06)' : undefined }}>
                        <TableCell padding="checkbox">
                          <Tooltip title={j.applied ? `Applied ${fmtDate(j.appliedAt)}. Click to undo` : 'Mark as applied'}>
                            <Checkbox color="success" checked={!!j.applied} onChange={() => toggleApplied(j)} />
                          </Tooltip>
                        </TableCell>
                        <TableCell sx={{ maxWidth: 380 }}>
                          {isNew && <Chip size="small" label="new" color="secondary" sx={{ mr: 1, height: 20 }} />}
                          <Link href={j.url} target="_blank" rel="noopener" underline="hover" sx={{ fontWeight: 500, textDecoration: j.applied ? 'line-through' : undefined }}>
                            {j.title} <OpenInNewIcon sx={{ fontSize: 13, verticalAlign: 'middle' }} />
                          </Link>
                          {j.applied && <Chip size="small" label="Applied" color="success" sx={{ ml: 1, height: 20 }} />}
                          {j.radarMatch === false && <Tooltip title={`Does not pass your current Radar settings: ${j.radarReason}`}><Chip size="small" label="outside filters" variant="outlined" color="warning" sx={{ ml: 1, height: 20 }} /></Tooltip>}
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{j.company || '—'}</TableCell>
                        <TableCell>{j.location}{j.remote && <Chip size="small" label="Remote" color="success" sx={{ ml: 1, height: 20 }} />}</TableCell>
                        <TableCell>{lv === 'other' ? '' : <Chip size="small" label={lv === 'lead' ? 'Lead/Staff' : 'Senior'} color={lv === 'lead' ? 'warning' : 'info'} />}</TableCell>
                        <TableCell><Chip size="small" variant="outlined" label={j.source} /></TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{j.postedAt ? <Tooltip title={fmtDate(j.postedAt)}><span>{timeAgo(j.postedAt)}</span></Tooltip> : ''}</TableCell>
                        <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{timeAgo(new Date(j.firstSeen).toISOString())}</TableCell>
                        <TableCell align="right">
                          <Tooltip title={j.hidden ? 'Unhide' : 'Hide'}>
                            <IconButton size="small" onClick={() => toggleHide(j)}>{j.hidden ? <VisibilityIcon fontSize="small" /> : <VisibilityOffIcon fontSize="small" />}</IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!list.length && (
                    <TableRow><TableCell colSpan={9}>
                      <Typography sx={{ py: 4, textAlign: 'center' }} color="text.secondary">
                        {jobs.length ? 'No radar jobs match these filters.' : <>No radar jobs yet. Press <b>Check now</b>.</>}
                      </Typography>
                    </TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination component="div" count={list.length} page={page} onPageChange={(e, p) => setPage(p)} rowsPerPage={rpp}
              onRowsPerPageChange={(e) => { setRpp(Number(e.target.value)); setPage(0); }} rowsPerPageOptions={[25, 50, 100]} />
          </Card>
        </>
      )}

      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} notify={notify} onDone={load} />
      {view === 'settings' && <RadarSettings notify={notify} onSaved={() => { poll(); }} onRescan={() => start('rescan')} />}
      {view === 'history' && <RadarSources runs={runs} />}
    </Stack>
  );
}

function RadarSettings({ notify, onSaved, onRescan }) {
  const [data, setData] = useState(null);
  const [f, setF] = useState(null);
  const [test, setTest] = useState({ title: 'Senior Frontend Engineer (React)', location: 'Remote - India', result: null });

  const load = useCallback(async () => {
    try { const d = await api('/api/radar/settings'); setData(d); setF(d.settings); } catch (e) { notify(e.message, 'error'); }
  }, [notify]);
  useEffect(() => { load(); }, [load]);
  if (!f) return null;

  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const check = (k) => (e) => set(k)(e.target.checked);
  const customCron = !CRONS.some(([c]) => c === f.cron);
  const save = async (rescan) => {
    try {
      const v = await api('/api/radar/settings', f);
      setF(v); notify(rescan ? 'Saved. Re-scanning…' : 'Radar settings saved'); onSaved?.();
      if (rescan) onRescan?.();
    } catch (e) { notify('Not saved: ' + e.message, 'error'); }
  };
  const runTest = async () => {
    try { setTest({ ...test, result: await api('/api/radar/test', { title: test.title, location: test.location }) }); } catch (e) { notify(e.message, 'error'); }
  };
  const head = (icon, bg, title, sub) => <CardHeader avatar={<Avatar sx={{ background: bg }}>{icon}</Avatar>} title={<Typography variant="h6">{title}</Typography>} subheader={sub} />;

  return (
    <Stack spacing={3}>
      <Alert severity="info">These settings only affect the Radar page. The main Jobs page keeps its own filters and schedule. Save first, then try the tester.</Alert>
      <Card>
        {head(<TuneIcon />, gradients.purple, 'Job titles', 'Words are matched as whole words, case does not matter.')}
        <CardContent>
          <Stack spacing={2.5}>
            <Words label="Title must contain one of" value={f.include} onChange={set('include')} color="#6366f1" />
            <Words label="Exclude titles containing" value={f.exclude} onChange={set('exclude')} color="#ef4444" />
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr 1fr' } }}>
              <TextField select label="Minimum level" value={f.seniority} onChange={(e) => set('seniority')(e.target.value)}>
                <MenuItem value="any">Any level</MenuItem><MenuItem value="senior">Senior and above</MenuItem><MenuItem value="lead">Lead / Staff / Principal only</MenuItem>
              </TextField>
              <TextField type="number" label="Ignore jobs older than (days)" helperText="0 = no limit" value={f.maxAgeDays} onChange={(e) => set('maxAgeDays')(e.target.value)} inputProps={{ min: 0, max: 3650 }} />
              <TextField select label="Check frequency" value={customCron ? 'custom' : f.cron} onChange={(e) => e.target.value !== 'custom' ? set('cron')(e.target.value) : set('cron')(f.cron + ' ')}>
                {CRONS.map(([c, n]) => <MenuItem key={c} value={c}>{n}</MenuItem>)}<MenuItem value="custom">Custom cron…</MenuItem>
              </TextField>
            </Box>
            {customCron && <TextField label="Cron expression" value={f.cron} onChange={(e) => set('cron')(e.target.value)} placeholder="*/30 * * * *" />}
            <Stack direction="row" useFlexGap flexWrap="wrap" columnGap={3}>
              <FormControlLabel control={<Switch checked={f.enabled} onChange={check('enabled')} color="success" />} label="Scheduled checks on (also on the Schedule tab)" />
              <FormControlLabel control={<Switch checked={f.remoteOnly} onChange={check('remoteOnly')} />} label="Remote only (office / hybrid jobs are left out of the list and alerts)" />
              <FormControlLabel control={<Switch checked={f.fullstack} onChange={check('fullstack')} />} label="Allow full-stack titles" />
              <FormControlLabel control={<Switch checked={f.descMatch} onChange={check('descMatch')} />} label="Match generic “Software Engineer” titles by description" />
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {f.remoteOnly && (
        <Card>
          {head(<PublicIcon />, gradients.green, 'Remote regions', 'Remote jobs limited to a blocked region are dropped, unless they also name an allowed one.')}
          <CardContent>
            <Stack spacing={2.5}>
              <Words label="Reject remote jobs restricted to" value={f.blockRegions} onChange={set('blockRegions')} color="#f97316" />
              <Words label="…unless they also mention" value={f.allowRegions} onChange={set('allowRegions')} color="#10b981" />
              <FormControlLabel control={<Switch checked={f.strictRegion} onChange={check('strictRegion')} />} label="Strict: reject remote jobs that name any place not in the allow list" />
            </Stack>
          </CardContent>
        </Card>
      )}

      <Card>
        {head(<SourceIcon />, gradients.blue, 'Sources', 'Untick a source to stop checking it.')}
        <CardContent>
          <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' } }}>
            {data.sources.map((s) => (
              <FormControlLabel key={s.name}
                control={<Checkbox checked={!f.disabledSources.includes(s.name)} disabled={!!s.needs}
                  onChange={() => set('disabledSources')(f.disabledSources.includes(s.name) ? f.disabledSources.filter((x) => x !== s.name) : [...f.disabledSources, s.name])} />}
                label={<span>{s.name}{s.needs && <Typography component="span" variant="caption" color="text.secondary"> · {s.needs}</Typography>}</span>} />
            ))}
          </Box>
          <Alert severity="warning" sx={{ mt: 2 }}>
            LinkedIn, Naukri, Foundit, Indeed, Wellfound, Instahyre, Cutshort and Weekday are not read directly: their terms forbid scraping.
            Create job alerts on those sites and set IMAP_USER / IMAP_PASS in <code>.env</code>; the <b>Email alerts</b> source turns the alert emails into radar jobs.
          </Alert>
        </CardContent>
      </Card>

      <Card>
        {head(<ScienceIcon />, gradients.orange, 'Try a job title', 'Checks a title against the saved radar rules.')}
        <CardContent>
          <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap" alignItems="center">
            <TextField size="small" label="Title" value={test.title} onChange={(e) => setTest({ ...test, title: e.target.value, result: null })} sx={{ minWidth: 320 }} />
            <TextField size="small" label="Location" value={test.location} onChange={(e) => setTest({ ...test, location: e.target.value, result: null })} sx={{ minWidth: 220 }} />
            <Button variant="outlined" onClick={runTest}>Test</Button>
            {test.result && <Chip color={test.result.ok ? 'success' : 'error'} label={`${test.result.ok ? 'Match' : 'No match'} · ${test.result.reason}`} />}
          </Stack>
        </CardContent>
      </Card>

      <Stack direction="row" spacing={2}>
        <Button variant="contained" size="large" startIcon={<SaveIcon />} onClick={() => save(false)} sx={{ background: gradients.header }}>Save</Button>
        <Button variant="outlined" size="large" startIcon={<ReplayIcon />} onClick={() => save(true)}>Save &amp; re-scan</Button>
        <Button size="large" startIcon={<RestoreIcon />} onClick={() => { setF({ ...data.defaults }); notify('Defaults loaded. Press Save to apply.', 'info'); }}>Defaults</Button>
      </Stack>
    </Stack>
  );
}

function RadarSources({ runs }) {
  const last = runs[0];
  return (
    <Card>
      <CardHeader avatar={<Avatar sx={{ background: gradients.purple }}><HistoryIcon /></Avatar>} title={<Typography variant="h6">Sources in the last check</Typography>}
        subheader={last ? `${fmtDate(new Date(last.at).toISOString())} · ${last.mode} · ${last.newCount} new · ${last.errors} errors` : 'No radar checks yet'} />
      {last && (
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><TableCell>Source</TableCell><TableCell align="right">Fetched</TableCell><TableCell align="right">New matches</TableCell><TableCell>Problem</TableCell></TableRow></TableHead>
            <TableBody>
              {[...last.perSource].sort((a, b) => b.fetched - a.fetched).map((s) => (
                <TableRow key={s.name}>
                  <TableCell>{s.name}</TableCell><TableCell align="right">{s.fetched}</TableCell><TableCell align="right">{s.added}</TableCell>
                  <TableCell sx={{ color: 'error.main' }}>{s.error || ''}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Card>
  );
}

function ImportDialog({ open, onClose, notify, onDone }) {
  const [text, setText] = useState('');
  const [applyFilters, setApplyFilters] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await api('/api/radar/import', { kind: 'instahyre', data: text, applyFilters });
      notify(`Imported ${r.added} new, ${r.updated} updated${r.filtered ? `, ${r.filtered} left out by filters` : ''}`);
      setText(''); onDone?.(); onClose();
    } catch (e) { notify(e.message, 'error'); }
    setBusy(false);
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Import jobs from Instahyre</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          While logged in to Instahyre, open your opportunities, copy the JSON response of
          <code> /api/v1/candidate_opportunities/…</code> (browser DevTools → Network → Copy response) and paste it here.
          The bot never logs in to Instahyre itself. Newly imported jobs are sent to your alert channels; jobs you import again are updated, not duplicated.
        </Typography>
        <TextField multiline minRows={8} maxRows={16} fullWidth placeholder='{"objects": [ ... ]}' value={text} onChange={(e) => setText(e.target.value)} sx={{ fontFamily: 'monospace' }} />
        <FormControlLabel sx={{ mt: 1 }} control={<Checkbox checked={applyFilters} onChange={(e) => setApplyFilters(e.target.checked)} />}
          label="Only keep jobs that pass my radar title rules" />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" startIcon={<UploadIcon />} disabled={!text.trim() || busy} onClick={go}>Import</Button>
      </DialogActions>
    </Dialog>
  );
}
