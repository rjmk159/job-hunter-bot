import MenuItem from '@mui/material/MenuItem';
import React, { useEffect, useState } from 'react';
import {
  Card, CardContent, CardHeader, Stack, Button, Switch, Typography, Box, ToggleButtonGroup, ToggleButton,
  TextField, Alert, Avatar, Divider
} from '@mui/material';
import BadgeIcon from '@mui/icons-material/Badge';
import LayersIcon from '@mui/icons-material/Layers';
import PlaceIcon from '@mui/icons-material/Place';
import HomeWorkIcon from '@mui/icons-material/HomeWork';
import ScienceIcon from '@mui/icons-material/Science';
import SaveIcon from '@mui/icons-material/Save';
import RestoreIcon from '@mui/icons-material/Restore';
import { api, splitRegex, stars } from '../api.js';
import { useSettings } from '../hooks.js';
import { gradients } from '../theme.js';
import KeywordInput from './KeywordInput.jsx';

const headerIcon = (icon, bg) => <Avatar sx={{ background: bg }}>{icon}</Avatar>;

export default function FiltersPage({ notify }) {
  const { settings, save } = useSettings(notify);
  const [f, setF] = useState(null);
  const [test, setTest] = useState({ title: 'Staff Software Engineer - Frontend', location: 'Bengaluru, India', result: null });

  useEffect(() => {
    if (!settings) return;
    setF({
      role: splitRegex(settings.ROLE_REGEX),
      seniority: splitRegex(settings.SENIORITY_REGEX),
      exclude: splitRegex(settings.EXCLUDE_REGEX).filter((t) => t !== '$^'),
      location: splitRegex(settings.LOCATION_REGEX),
      fullstack: settings.INCLUDE_FULLSTACK === 'true',
      mode: settings.WORK_MODE || (settings.REMOTE_ONLY === 'true' ? 'remote' : 'any'),
      maxAge: settings.MAX_AGE_DAYS ?? '30'
    });
  }, [settings]);

  if (!f) return null;
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  const onSave = () => {
    if (!f.role.length || !f.seniority.length || !f.location.length) {
      notify('Role, seniority and location each need at least one word', 'warning');
      return;
    }
    save({
      ROLE_REGEX: f.role.join('|'),
      SENIORITY_REGEX: f.seniority.join('|'),
      EXCLUDE_REGEX: f.exclude.join('|') || '$^',
      LOCATION_REGEX: f.location.join('|'),
      INCLUDE_FULLSTACK: String(f.fullstack),
      WORK_MODE: f.mode,
      MAX_AGE_DAYS: String(Math.max(0, Number(f.maxAge) || 0)),
      REMOTE_ONLY: String(f.mode === 'remote')
    }, 'Filters saved. They apply from the next run.');
  };

  const onReset = () => {
    if (!window.confirm('Restore the default job-title filters?')) return;
    save({ ROLE_REGEX: '', SENIORITY_REGEX: '', EXCLUDE_REGEX: '', LOCATION_REGEX: '', INCLUDE_FULLSTACK: 'true', WORK_MODE: 'any', MAX_AGE_DAYS: '30', REMOTE_ONLY: 'false' }, 'Defaults restored');
  };

  const runTest = async () => {
    const r = await api('/api/test-filter', { title: test.title, location: test.location });
    setTest((t) => ({ ...t, result: r }));
  };

  return (
    <Stack spacing={3}>
      <Card>
        <CardHeader
          avatar={headerIcon(<BadgeIcon />, gradients.blue)}
          title={<Typography variant="h6">Job titles</Typography>}
          subheader="A role matches when its title has one role word AND one seniority word, and no exclude word. Type a word and press Enter to add it."
        />
        <CardContent>
          <Stack spacing={3}>
            <KeywordInput label="Role words" placeholder="e.g. frontend, react, ui" value={f.role} onChange={set('role')} color="#3b82f6" />
            <KeywordInput label="Seniority words" placeholder="e.g. senior, staff, lead" value={f.seniority} onChange={set('seniority')} color="#8b5cf6" />
            <KeywordInput label="Exclude words" placeholder="e.g. principal, manager, intern" value={f.exclude} onChange={set('exclude')} color="#ef4444"
              helperText="Any of these in the title drops the role." />
          </Stack>
        </CardContent>
      </Card>

      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Card>
          <CardHeader avatar={headerIcon(<LayersIcon />, gradients.orange)} title={<Typography variant="h6">Full-stack roles</Typography>} />
          <CardContent>
            <Stack direction="row" alignItems="center" spacing={2}>
              <Switch checked={f.fullstack} onChange={(e) => set('fullstack')(e.target.checked)} color="warning" />
              <Box>
                <Typography fontWeight={600}>{f.fullstack ? 'Including full-stack roles' : 'Frontend roles only'}</Typography>
                <Typography variant="body2" color="text.secondary">
                  When on, titles like "Senior Full Stack Engineer" match even without a frontend word.
                </Typography>
              </Box>
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader avatar={headerIcon(<HomeWorkIcon />, gradients.green)} title={<Typography variant="h6">Remote or office</Typography>} />
          <CardContent>
            <ToggleButtonGroup exclusive fullWidth color="success" value={f.mode} onChange={(e, v) => v && set('mode')(v)}>
              <ToggleButton value="any">Both</ToggleButton>
              <ToggleButton value="remote">Remote only</ToggleButton>
              <ToggleButton value="onsite">Office / hybrid only</ToggleButton>
            </ToggleButtonGroup>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
              A role counts as remote when its location or title says remote or work from home.
            </Typography>
            <TextField select fullWidth sx={{ mt: 2.5 }} label="Ignore postings older than" value={String(f.maxAge)} onChange={(e) => set('maxAge')(e.target.value)}
              helperText="Older roles are left out of the list and alerts. Roles whose board gives no date are kept.">
              {[['7', '1 week'], ['14', '2 weeks'], ['30', '1 month'], ['45', '45 days'], ['60', '2 months'], ['90', '3 months'], ['0', 'No limit']].map(([v, n]) => <MenuItem key={v} value={v}>{n}</MenuItem>)}
            </TextField>
          </CardContent>
        </Card>
      </Box>

      <Card>
        <CardHeader avatar={headerIcon(<PlaceIcon />, gradients.pink)} title={<Typography variant="h6">Locations</Typography>}
          subheader="The job location must contain one of these." />
        <CardContent>
          <KeywordInput label="Locations" placeholder="e.g. mumbai, remote india" value={f.location} onChange={set('location')} color="#ec4899" />
        </CardContent>
      </Card>

      <Stack direction="row" spacing={2}>
        <Button variant="contained" size="large" startIcon={<SaveIcon />} onClick={onSave} sx={{ background: gradients.header }}>Save filters</Button>
        <Button variant="outlined" size="large" startIcon={<RestoreIcon />} onClick={onReset}>Restore defaults</Button>
      </Stack>

      <Divider />

      <Card>
        <CardHeader avatar={headerIcon(<ScienceIcon />, gradients.purple)} title={<Typography variant="h6">Try a job title</Typography>}
          subheader="Checks against the saved filters. Save first if you changed something." />
        <CardContent>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <TextField fullWidth label="Job title" value={test.title} onChange={(e) => setTest({ ...test, title: e.target.value, result: null })} />
            <TextField fullWidth label="Location" value={test.location} onChange={(e) => setTest({ ...test, location: e.target.value, result: null })} />
            <Button variant="contained" color="secondary" onClick={runTest} sx={{ minWidth: 120 }}>Test</Button>
          </Stack>
          {test.result && (
            <Alert sx={{ mt: 2 }} severity={test.result.match ? 'success' : 'error'}>
              {test.result.match ? `Match · fit ${stars(test.result.fit)}` : `No match: ${test.result.why.join(', ')}`}
            </Alert>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
