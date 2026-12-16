import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Card, CardContent, Stack, TextField, InputAdornment, Button, Chip, Table, TableHead, TableRow, TableCell, TableBody,
  TableContainer, TablePagination, Switch, IconButton, Tooltip, Dialog, DialogTitle, DialogContent, DialogActions,
  MenuItem, Typography, Box, Tabs, Tab, Alert, Link
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import AddBusinessIcon from '@mui/icons-material/AddBusiness';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import RestoreIcon from '@mui/icons-material/Restore';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import { api } from '../api.js';
import { systemColors } from '../theme.js';

const HELP = {
  auto: 'Leave empty. The bot finds the board itself on the next run.',
  greenhouse: 'Board token, e.g. "figma" from boards.greenhouse.io/figma',
  'greenhouse-eu': 'Board token on job-boards.eu.greenhouse.io',
  lever: 'Company id, e.g. "meesho" from jobs.lever.co/meesho',
  ashby: 'Company id, e.g. "notion" from jobs.ashbyhq.com/notion',
  workable: 'Account id, e.g. "acme" from apply.workable.com/acme',
  smartrecruiters: 'Company id, e.g. "Freshworks" from jobs.smartrecruiters.com/Freshworks',
  workday: 'host|tenant|site, e.g. adobe.wd5.myworkdayjobs.com|adobe|external_experienced',
  rippling: 'Board id, e.g. "thoughtspot" from ats.rippling.com/thoughtspot/jobs',
  keka: 'Sub-domain, e.g. "lambdatest" from lambdatest.keka.com/careers',
  apple: 'Apple careers location code, e.g. "india-INDC" from jobs.apple.com/en-in/search?location=india-INDC',
  trakstar: 'Sub-domain, e.g. "moengage" from moengage.hire.trakstar.com',
  recruitee: 'Sub-domain, e.g. "acme" from acme.recruitee.com',
  gem: 'Board id, e.g. "spotnana" from jobs.gem.com/spotnana',
  freshteam: 'Sub-domain, e.g. "keka" from keka.freshteam.com/jobs',
  kula: 'Account, e.g. "acko" from careers.kula.ai/acko',
  manual: 'Careers page URL. The bot lists it for you to check yourself.'
};

const SystemChip = ({ system }) => (
  <Chip size="small" label={system} sx={{ bgcolor: systemColors[system] || '#64748b', color: '#fff' }} />
);

const EMPTY = { name: '', system: 'auto', id: '', enabled: true };

export default function CompaniesPage({ notify }) {
  const [companies, setCompanies] = useState([]);
  const [systems, setSystems] = useState([]);
  const [q, setQ] = useState('');
  const [sys, setSys] = useState('');
  const [page, setPage] = useState(0);
  const [rpp, setRpp] = useState(25);
  const [dialog, setDialog] = useState(null); // { mode: 'add' | 'edit', index, form, tab }
  const [bulk, setBulk] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await api('/api/companies');
      setCompanies(d.companies);
      setSystems(d.systems);
    } catch (e) {
      notify(e.message, 'error');
    }
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  // Every change is saved straight away.
  const persist = async (next, msg) => {
    try {
      await api('/api/companies', { companies: next.map(({ discovered, ...c }) => c) });
      setCompanies(next);
      notify(msg);
      return true;
    } catch (e) {
      notify(e.message, 'error');
      return false;
    }
  };

  const counts = useMemo(() => {
    const c = {};
    for (const x of companies) c[x.system] = (c[x.system] || 0) + 1;
    return c;
  }, [companies]);

  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    return companies
      .map((c, index) => ({ ...c, index }))
      .filter((c) => (!sys || c.system === sys) && (!s || `${c.name} ${c.id}`.toLowerCase().includes(s)));
  }, [companies, q, sys]);
  useEffect(() => setPage(0), [q, sys]);

  const toggle = (c) => {
    const next = companies.map((x, i) => (i === c.index ? { ...x, enabled: !(x.enabled !== false) } : x));
    persist(next, `${c.name} ${c.enabled !== false ? 'paused' : 'enabled'}`);
  };
  const remove = (c) => {
    if (!window.confirm(`Remove ${c.name}?`)) return;
    persist(companies.filter((_, i) => i !== c.index), `${c.name} removed`);
  };

  const submitDialog = async () => {
    if (dialog.tab === 'bulk') {
      const added = [];
      for (const line of bulk.split('\n').map((l) => l.trim()).filter(Boolean)) {
        const [name, system = 'auto', ...rest] = line.split(/\s*\|\s*/);
        const id = system === 'workday' ? rest.join('|') : rest.join(' | ');
        if (companies.some((c) => c.name.toLowerCase() === name.toLowerCase())) continue;
        added.push({ name, system, id, enabled: true });
      }
      if (!added.length) return notify('Nothing new to add', 'warning');
      if (await persist([...added, ...companies], `Added ${added.length} companies`)) { setDialog(null); setBulk(''); }
      return;
    }
    const form = { ...dialog.form, name: dialog.form.name.trim(), id: dialog.form.id.trim() };
    if (!form.name) return notify('Company name is required', 'warning');
    const next = dialog.mode === 'add' ? [form, ...companies] : companies.map((c, i) => (i === dialog.index ? form : c));
    if (await persist(next, dialog.mode === 'add' ? `${form.name} added` : `${form.name} updated`)) setDialog(null);
  };

  const resetAll = async () => {
    if (!window.confirm('Replace your list with the default 310 companies?')) return;
    await api('/api/companies/reset', {});
    await load();
    notify('Default list restored');
  };

  const enabledCount = companies.filter((c) => c.enabled !== false).length;

  return (
    <Stack spacing={3}>
      <Card>
        <CardContent>
          <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap" alignItems="center">
            <Box>
              <Typography variant="h5">Companies</Typography>
              <Typography color="text.secondary">{enabledCount} of {companies.length} being checked</Typography>
            </Box>
            <Box sx={{ flexGrow: 1 }} />
            <Button variant="outlined" startIcon={<RestoreIcon />} onClick={resetAll}>Restore defaults</Button>
            <Button
              variant="contained"
              color="secondary"
              startIcon={<AddBusinessIcon />}
              onClick={() => setDialog({ mode: 'add', tab: 'one', form: { ...EMPTY } })}
            >
              Add company
            </Button>
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 2 }}>
            <Chip label={`All · ${companies.length}`} onClick={() => setSys('')} color={sys ? 'default' : 'primary'} />
            {systems.filter((s) => counts[s]).map((s) => (
              <Chip
                key={s}
                label={`${s} · ${counts[s]}`}
                onClick={() => setSys(sys === s ? '' : s)}
                sx={{
                  bgcolor: sys === s ? systemColors[s] : 'transparent',
                  color: sys === s ? '#fff' : systemColors[s],
                  border: `1.5px solid ${systemColors[s]}`
                }}
              />
            ))}
          </Stack>
          <TextField
            size="small"
            placeholder="Search companies"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            sx={{ mt: 2, minWidth: 300 }}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }}
          />
        </CardContent>
      </Card>

      <Card>
        <TableContainer sx={{ maxHeight: '60vh' }}>
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow>
                <TableCell>Check</TableCell>
                <TableCell>Company</TableCell>
                <TableCell>Job board</TableCell>
                <TableCell>Board id / URL</TableCell>
                <TableCell>Board found</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.slice(page * rpp, page * rpp + rpp).map((c) => {
                const d = c.discovered;
                return (
                  <TableRow key={c.name} hover sx={{ opacity: c.enabled !== false ? 1 : 0.5 }}>
                    <TableCell><Switch size="small" checked={c.enabled !== false} onChange={() => toggle(c)} /></TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{c.name}</TableCell>
                    <TableCell><SystemChip system={c.system} /></TableCell>
                    <TableCell sx={{ maxWidth: 340, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: 12 }}>
                      {c.system === 'manual' ? <Link href={c.id} target="_blank" rel="noopener">{c.id}</Link> : c.id || <span style={{ color: '#94a3b8' }}>—</span>}
                    </TableCell>
                    <TableCell>
                      {c.system !== 'auto' ? null : d?.system ? (
                        <Chip size="small" icon={<CheckCircleIcon />} color="success" variant="outlined" label={`${d.system}: ${d.id}`} />
                      ) : d ? (
                        <Chip size="small" color="error" variant="outlined" label="none found · search" component="a" clickable
                          href={`https://www.google.com/search?q=${encodeURIComponent(c.name + ' careers jobs')}`} target="_blank" rel="noopener" />
                      ) : (
                        <Chip size="small" icon={<HelpOutlineIcon />} variant="outlined" label="next run" />
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Edit">
                        <IconButton size="small" color="primary"
                          onClick={() => setDialog({ mode: 'edit', tab: 'one', index: c.index, form: { name: c.name, system: c.system, id: c.id, enabled: c.enabled !== false } })}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Remove">
                        <IconButton size="small" color="error" onClick={() => remove(c)}><DeleteIcon fontSize="small" /></IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={filtered.length}
          page={Math.min(page, Math.max(0, Math.ceil(filtered.length / rpp) - 1))}
          onPageChange={(e, p) => setPage(p)}
          rowsPerPage={rpp}
          onRowsPerPageChange={(e) => { setRpp(Number(e.target.value)); setPage(0); }}
          rowsPerPageOptions={[25, 50, 100, 400]}
        />
      </Card>

      <Dialog open={!!dialog} onClose={() => setDialog(null)} fullWidth maxWidth="sm">
        {dialog && (
          <>
            <DialogTitle>{dialog.mode === 'add' ? 'Add companies' : `Edit ${dialog.form.name}`}</DialogTitle>
            {dialog.mode === 'add' && (
              <Tabs value={dialog.tab} onChange={(e, v) => setDialog({ ...dialog, tab: v })} sx={{ px: 3 }}>
                <Tab value="one" label="One company" />
                <Tab value="bulk" label="Many at once" />
              </Tabs>
            )}
            <DialogContent>
              {dialog.tab === 'one' ? (
                <Stack spacing={2.5} sx={{ mt: 1 }}>
                  <TextField autoFocus label="Company name" value={dialog.form.name}
                    onChange={(e) => setDialog({ ...dialog, form: { ...dialog.form, name: e.target.value } })} />
                  <TextField select label="Job board" value={dialog.form.system}
                    onChange={(e) => setDialog({ ...dialog, form: { ...dialog.form, system: e.target.value } })}>
                    {systems.map((s) => (
                      <MenuItem key={s} value={s}>
                        <Box component="span" sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: systemColors[s], display: 'inline-block', mr: 1.5 }} />
                        {s === 'auto' ? 'auto (let the bot find it)' : s}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    label={dialog.form.system === 'manual' ? 'Careers page URL' : 'Board id'}
                    value={dialog.form.id}
                    disabled={dialog.form.system === 'auto'}
                    helperText={HELP[dialog.form.system]}
                    onChange={(e) => setDialog({ ...dialog, form: { ...dialog.form, id: e.target.value } })}
                  />
                </Stack>
              ) : (
                <Stack spacing={2} sx={{ mt: 1 }}>
                  <Alert severity="info">
                    One company per line. Just a name lets the bot find the board. Or use <b>Name | system | id</b>, e.g.<br />
                    <code>Vercel</code><br /><code>Notion | ashby | notion</code><br /><code>Swiggy | manual | https://careers.swiggy.com/</code>
                  </Alert>
                  <TextField multiline minRows={8} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'Vercel\nSupabase\nLinear | ashby | linear'} />
                </Stack>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setDialog(null)}>Cancel</Button>
              <Button variant="contained" onClick={submitDialog}>{dialog.mode === 'add' ? 'Add' : 'Save'}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Stack>
  );
}
