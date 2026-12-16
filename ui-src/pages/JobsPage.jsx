import React, { useEffect, useMemo, useState } from 'react';
import {
  Box, Card, CardContent, TextField, InputAdornment, ToggleButtonGroup, ToggleButton, FormControlLabel, Switch,
  Checkbox, Table, TableHead, TableRow, TableCell, TableBody, TableContainer, TablePagination, Chip, Link, IconButton, Tooltip,
  Button, Typography, Stack, MenuItem
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import DownloadIcon from '@mui/icons-material/Download';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import VisibilityIcon from '@mui/icons-material/Visibility';
import WorkIcon from '@mui/icons-material/Work';
import FiberNewIcon from '@mui/icons-material/FiberNew';
import StarIcon from '@mui/icons-material/Star';
import BusinessIcon from '@mui/icons-material/Business';
import HomeWorkIcon from '@mui/icons-material/HomeWork';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { api, stars, fmtDate, POSTED_WITHIN, postedWithin, timeAgo, SORTS, sortJobs } from '../api.js';
import { gradients } from '../theme.js';
import StatCard from './StatCard.jsx';

export default function JobsPage({ notify, version }) {
  const [jobs, setJobs] = useState([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('open');
  const [mode, setMode] = useState('all');
  const [minFit, setMinFit] = useState(0);
  const [showHidden, setShowHidden] = useState(false);
  // default: newest postings first, last month only (remembered in this browser)
  const [within, setWithinRaw] = useState(() => Number(localStorage.getItem('jobs:within') ?? 720));
  const [sortBy, setSortByRaw] = useState(() => localStorage.getItem('jobs:sort') || 'posted');
  const setWithin = (v) => { localStorage.setItem('jobs:within', v); setWithinRaw(v); };
  const setSortBy = (v) => { localStorage.setItem('jobs:sort', v); setSortByRaw(v); };
  const [page, setPage] = useState(0);
  const [rpp, setRpp] = useState(25);

  useEffect(() => {
    api('/api/jobs').then((d) => setJobs(d.jobs)).catch((e) => notify(e.message, 'error'));
  }, [version, notify]);

  const open = jobs.filter((j) => j.status === 'open' && !j.hidden);
  const today = new Date().toDateString();

  const list = useMemo(() => {
    const s = q.toLowerCase();
    return sortJobs(jobs.filter(
      (j) =>
        (status === 'all' || j.status === status) &&
        (showHidden || !j.hidden) &&
        j.fit >= minFit &&
        postedWithin(j, within) &&
        (mode === 'all' || (mode === 'remote' ? j.remote : !j.remote)) &&
        (!s || `${j.company} ${j.title} ${j.location}`.toLowerCase().includes(s))
    ), sortBy);
  }, [jobs, q, status, mode, minFit, showHidden, within, sortBy]);

  useEffect(() => setPage(0), [q, status, mode, minFit, showHidden, within, sortBy]);

  const toggleApplied = async (j) => {
    try {
      const r = await api('/api/jobs/applied', { id: j.id, applied: !j.applied });
      setJobs((all) => all.map((x) => (x.id === j.id ? { ...x, applied: !j.applied, appliedAt: r.appliedAt } : x)));
    } catch (e) { notify?.(e.message, 'error'); }
  };
  const toggleHide = async (j) => {
    await api('/api/jobs/hide', { id: j.id, hidden: !j.hidden });
    setJobs((all) => all.map((x) => (x.id === j.id ? { ...x, hidden: !x.hidden } : x)));
  };

  const downloadCsv = () => {
    const rows = list.map((j) => [j.fit, j.company, j.title, j.location, j.remote ? 'remote' : 'office/hybrid', j.status, j.postedTime, j.firstSeen, j.url]);
    const csv = [['fit', 'company', 'title', 'location', 'work mode', 'status', 'posted', 'first_seen', 'url'], ...rows]
      .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'frontend-roles.csv';
    a.click();
  };

  return (
    <Stack spacing={3}>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, 1fr)' } }}>
        <StatCard value={open.length} label="Open roles" gradient={gradients.blue} icon={<WorkIcon />} />
        <StatCard value={open.filter((j) => new Date(j.firstSeen).toDateString() === today).length} label="New today" gradient={gradients.pink} icon={<FiberNewIcon />} />
        <StatCard value={open.filter((j) => j.fit === 3).length} label="Best fit ★★★" gradient={gradients.orange} icon={<StarIcon />} />
        <StatCard value={open.filter((j) => j.remote).length} label="Remote" gradient={gradients.green} icon={<HomeWorkIcon />} />
        <StatCard value={new Set(open.map((j) => j.company)).size} label="Companies hiring" gradient={gradients.purple} icon={<BusinessIcon />} />
      </Box>

      <Card>
        <CardContent>
          <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap" alignItems="center">
            <TextField
              size="small"
              placeholder="Search company, title, location"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              sx={{ minWidth: 280 }}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }}
            />
            <ToggleButtonGroup size="small" exclusive value={status} onChange={(e, v) => v && setStatus(v)} color="primary">
              <ToggleButton value="open">Open</ToggleButton>
              <ToggleButton value="closed">Closed</ToggleButton>
              <ToggleButton value="all">All</ToggleButton>
            </ToggleButtonGroup>
            <ToggleButtonGroup size="small" exclusive value={mode} onChange={(e, v) => v && setMode(v)} color="secondary">
              <ToggleButton value="all">Remote + office</ToggleButton>
              <ToggleButton value="remote">Remote</ToggleButton>
              <ToggleButton value="office">Office / hybrid</ToggleButton>
            </ToggleButtonGroup>
            <TextField select size="small" label="Fit" value={minFit} onChange={(e) => setMinFit(Number(e.target.value))} sx={{ width: 140 }}>
              <MenuItem value={0}>Any</MenuItem>
              <MenuItem value={2}>★★ and up</MenuItem>
              <MenuItem value={3}>★★★ only</MenuItem>
            </TextField>
            <TextField select size="small" label="Posted" value={within} onChange={(e) => setWithin(Number(e.target.value))} sx={{ width: 160 }}>
              {POSTED_WITHIN.map(([h, l]) => <MenuItem key={h} value={h}>{l}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Sort by" value={sortBy} onChange={(e) => setSortBy(e.target.value)} sx={{ width: 210 }}>
              {SORTS.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
            </TextField>
            <FormControlLabel control={<Switch checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />} label="Show hidden" />
            <Box sx={{ flexGrow: 1 }} />
            <Button variant="outlined" startIcon={<DownloadIcon />} onClick={downloadCsv}>CSV</Button>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <TableContainer sx={{ maxHeight: '62vh' }}>
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">Applied</TableCell>
                <TableCell>Fit</TableCell>
                <TableCell>Company</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Location</TableCell>
                <TableCell>Mode</TableCell>
                <TableCell>Posted</TableCell>
                <TableCell>First seen</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody>
              {list.slice(page * rpp, page * rpp + rpp).map((j) => (
                <TableRow key={j.id} hover sx={{ opacity: j.applied ? 0.5 : j.hidden ? 0.45 : 1, bgcolor: j.applied ? 'action.hover' : undefined }}>
                  <TableCell padding="checkbox">
                    <Tooltip title={j.applied ? `Applied ${fmtDate(j.appliedAt)}. Click to undo` : 'Mark as applied'}>
                      <Checkbox color="success" checked={!!j.applied} onChange={() => toggleApplied(j)} />
                    </Tooltip>
                  </TableCell>
                  <TableCell sx={{ color: '#f59e0b', fontSize: 16, whiteSpace: 'nowrap' }}>{stars(j.fit)}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{j.company}</TableCell>
                  <TableCell>
                    <Link href={j.url} target="_blank" rel="noopener" underline="hover" sx={{ fontWeight: 500, textDecoration: j.applied ? 'line-through' : undefined }}>
                      {j.title} <OpenInNewIcon sx={{ fontSize: 13, verticalAlign: 'middle' }} />
                    </Link>
                    {j.applied && <Chip size="small" label="Applied" color="success" sx={{ ml: 1, height: 20 }} />}
                  </TableCell>
                  <TableCell>{j.location}</TableCell>
                  <TableCell>
                    {j.remote ? <Chip size="small" label="Remote" color="success" /> : <Chip size="small" label="Office / hybrid" variant="outlined" />}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title={j.postedApprox ? `Approximate${j.postedAt ? ` (board says "${j.postedAt}")` : ' (board gives no date; using first seen)'}` : fmtDate(j.postedTime)}>
                      <span>{j.postedApprox && j.postedTime ? '~' : ''}{timeAgo(j.postedTime)}</span>
                    </Tooltip>
                  </TableCell>
                  <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{fmtDate(j.firstSeen)}</TableCell>
                  <TableCell>
                    <Chip size="small" label={j.status} color={j.status === 'open' ? 'primary' : 'error'} variant={j.status === 'open' ? 'filled' : 'outlined'} />
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title={j.hidden ? 'Unhide' : 'Hide'}>
                      <IconButton size="small" onClick={() => toggleHide(j)}>
                        {j.hidden ? <VisibilityIcon fontSize="small" /> : <VisibilityOffIcon fontSize="small" />}
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
              {!list.length && (
                <TableRow>
                  <TableCell colSpan={10}>
                    <Typography sx={{ py: 4, textAlign: 'center' }} color="text.secondary">
                      No roles here yet. Press <b>Run now</b> at the top.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={list.length}
          page={page}
          onPageChange={(e, p) => setPage(p)}
          rowsPerPage={rpp}
          onRowsPerPageChange={(e) => { setRpp(Number(e.target.value)); setPage(0); }}
          rowsPerPageOptions={[25, 50, 100]}
        />
      </Card>
    </Stack>
  );
}
