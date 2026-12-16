import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppBar, Toolbar, Typography, Box, Tabs, Tab, Button, LinearProgress, Snackbar, Alert, Container, Chip, Stack
} from '@mui/material';
import WorkIcon from '@mui/icons-material/Work';
import TuneIcon from '@mui/icons-material/Tune';
import BusinessIcon from '@mui/icons-material/Business';
import ScheduleIcon from '@mui/icons-material/Schedule';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import HistoryIcon from '@mui/icons-material/History';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';
import RadarIcon from '@mui/icons-material/Radar';
import { api } from './api.js';
import { gradients } from './theme.js';
import JobsPage from './pages/JobsPage.jsx';
import FiltersPage from './pages/FiltersPage.jsx';
import CompaniesPage from './pages/CompaniesPage.jsx';
import SchedulePage from './pages/SchedulePage.jsx';
import AlertsPage from './pages/AlertsPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import RadarPage from './pages/RadarPage.jsx';

const TABS = [
  { key: 'jobs', label: 'Jobs', icon: <WorkIcon /> },
  { key: 'filters', label: 'Job titles & filters', icon: <TuneIcon /> },
  { key: 'companies', label: 'Companies', icon: <BusinessIcon /> },
  { key: 'schedule', label: 'Schedule', icon: <ScheduleIcon /> },
  { key: 'alerts', label: 'Alerts', icon: <NotificationsActiveIcon /> },
  { key: 'history', label: 'Run history', icon: <HistoryIcon /> },
  { key: 'radar', label: 'Radar', icon: <RadarIcon /> }
];

export default function App() {
  const [tab, setTab] = useState('jobs');
  const [status, setStatus] = useState(null);
  const [toast, setToast] = useState(null);
  const [jobsVersion, setJobsVersion] = useState(0);
  const wasRunning = useRef(false);

  const notify = useCallback((message, severity = 'success') => setToast({ message, severity, key: Date.now() }), []);

  const refresh = useCallback(async () => {
    try {
      const s = await api('/api/status');
      setStatus(s);
      if (wasRunning.current && !s.running) {
        setJobsVersion((v) => v + 1);
        notify('Run finished');
      }
      wasRunning.current = s.running;
    } catch {
      setStatus({ offline: true });
    }
  }, [notify]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, [refresh]);

  const runNow = async () => {
    try {
      await api('/api/run', {});
      notify('Run started');
      refresh();
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const pct = status?.total ? Math.round((100 * status.done) / status.total) : 0;

  return (
    <Box sx={{ minHeight: '100vh', pb: 6 }}>
      <AppBar position="sticky" elevation={0} sx={{ background: gradients.header }}>
        <Toolbar sx={{ gap: 2, flexWrap: 'wrap', py: 1 }}>
          <RocketLaunchIcon />
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h6" sx={{ lineHeight: 1.2 }}>Job Hunter Bot</Typography>
            <Typography variant="caption" sx={{ opacity: 0.85 }}>
              Senior / Staff / Lead frontend roles · India & remote
            </Typography>
          </Box>
          <Stack direction="row" spacing={1.5} alignItems="center">
            {status?.offline ? (
              <Chip label="Bot not reachable" color="error" />
            ) : status?.running ? (
              <Chip
                label={`Checking ${status.done}/${status.total}${status.current ? ' · ' + status.current : ''}`}
                sx={{ bgcolor: 'rgba(255,255,255,.2)', color: '#fff', maxWidth: 360 }}
              />
            ) : status ? (
              <Chip label={status.scheduleEnabled === false ? 'Idle · schedule off' : `Idle · ${status.schedules.length} runs/day`} sx={{ bgcolor: 'rgba(255,255,255,.2)', color: '#fff' }} />
            ) : null}
            <Button
              variant="contained"
              startIcon={<PlayArrowIcon />}
              onClick={runNow}
              disabled={!!status?.running || !!status?.offline}
              sx={{ bgcolor: '#fff', color: '#6d28d9', '&:hover': { bgcolor: '#f5f3ff' } }}
            >
              Run now
            </Button>
          </Stack>
        </Toolbar>
        {status?.running && (
          <LinearProgress variant="determinate" value={pct} color="secondary" sx={{ height: 4, bgcolor: 'rgba(255,255,255,.25)' }} />
        )}
        <Tabs
          value={tab}
          onChange={(e, v) => setTab(v)}
          variant="scrollable"
          scrollButtons="auto"
          textColor="inherit"
          TabIndicatorProps={{ style: { background: '#fff', height: 3, borderRadius: 3 } }}
          sx={{ px: 1, '& .MuiTab-root': { minHeight: 52, opacity: 0.8 }, '& .Mui-selected': { opacity: 1 } }}
        >
          {TABS.map((t) => (
            <Tab key={t.key} value={t.key} label={t.label} icon={t.icon} iconPosition="start" />
          ))}
        </Tabs>
      </AppBar>

      <Container maxWidth="xl" sx={{ mt: 3 }}>
        {tab === 'jobs' && <JobsPage notify={notify} version={jobsVersion} />}
        {tab === 'filters' && <FiltersPage notify={notify} />}
        {tab === 'companies' && <CompaniesPage notify={notify} />}
        {tab === 'schedule' && <SchedulePage notify={notify} onSaved={refresh} />}
        {tab === 'alerts' && <AlertsPage notify={notify} />}
        {tab === 'history' && <HistoryPage notify={notify} version={jobsVersion} />}
        {tab === 'radar' && <RadarPage notify={notify} />}
      </Container>

      <Snackbar
        key={toast?.key}
        open={!!toast}
        autoHideDuration={3000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={toast?.severity || 'success'} variant="filled" onClose={() => setToast(null)}>
          {toast?.message || ''}
        </Alert>
      </Snackbar>
    </Box>
  );
}
