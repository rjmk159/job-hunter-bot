import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardContent, Table, TableHead, TableRow, TableCell, TableBody, Chip, Tooltip, Typography, Avatar, Button, Stack } from '@mui/material';
import HistoryIcon from '@mui/icons-material/History';
import DeleteSweepIcon from '@mui/icons-material/DeleteSweep';
import { api, fmtDate } from '../api.js';
import { gradients } from '../theme.js';

export default function HistoryPage({ notify, version }) {
  const [runs, setRuns] = useState([]);
  const load = () => api('/api/jobs').then((d) => setRuns(d.runs)).catch((e) => notify(e.message, 'error'));
  useEffect(() => { load(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = async () => {
    if (!window.confirm('Forget every role seen so far? The next run will report everything as new.')) return;
    await api('/api/jobs/reset', {});
    notify('Seen roles cleared');
  };

  return (
    <Stack spacing={3}>
      <Card>
        <CardHeader avatar={<Avatar sx={{ background: gradients.purple }}><HistoryIcon /></Avatar>}
          title={<Typography variant="h6">Last 30 runs</Typography>}
          subheader="'Board not found' usually means a company moved job boards. Fix it on the Companies tab." />
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>When</TableCell><TableCell>Boards read</TableCell><TableCell>New</TableCell>
              <TableCell>Closed</TableCell><TableCell>Errors</TableCell><TableCell>Board not found</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {runs.map((r) => (
              <TableRow key={r.at} hover>
                <TableCell>{fmtDate(r.at)}</TableCell>
                <TableCell>{r.ok}</TableCell>
                <TableCell>{r.newJobs ? <Chip size="small" color="success" label={`+${r.newJobs}`} /> : 0}</TableCell>
                <TableCell>{r.closed ? <Chip size="small" color="warning" label={r.closed} /> : 0}</TableCell>
                <TableCell>
                  {r.failed ? (
                    <Tooltip title={<pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{r.errors.join('\n')}</pre>}>
                      <Chip size="small" color="error" label={r.failed} />
                    </Tooltip>
                  ) : 0}
                </TableCell>
                <TableCell>{r.notFound}</TableCell>
              </TableRow>
            ))}
            {!runs.length && (
              <TableRow><TableCell colSpan={6}><Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>No runs yet.</Typography></TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
      <Card>
        <CardContent>
          <Stack direction="row" alignItems="center" spacing={2}>
            <Typography sx={{ flexGrow: 1 }}>Start fresh: forget every role seen so far.</Typography>
            <Button color="error" variant="outlined" startIcon={<DeleteSweepIcon />} onClick={reset}>Forget seen roles</Button>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
