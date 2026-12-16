import { createTheme } from '@mui/material/styles';

export const gradients = {
  header: 'linear-gradient(120deg, #4f46e5 0%, #7c3aed 45%, #db2777 100%)',
  blue: 'linear-gradient(135deg, #3b82f6, #6366f1)',
  green: 'linear-gradient(135deg, #10b981, #14b8a6)',
  orange: 'linear-gradient(135deg, #f59e0b, #f97316)',
  pink: 'linear-gradient(135deg, #ec4899, #d946ef)',
  purple: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
  red: 'linear-gradient(135deg, #ef4444, #f43f5e)'
};

// One colour per job-board system, used for chips across the app.
export const systemColors = {
  greenhouse: '#16a34a',
  'greenhouse-eu': '#0d9488',
  lever: '#2563eb',
  ashby: '#7c3aed',
  workable: '#0891b2',
  smartrecruiters: '#ea580c',
  workday: '#db2777',
  rippling: '#9333ea',
  keka: '#0284c7',
  apple: '#111827',
  trakstar: '#65a30d',
  recruitee: '#e11d48',
  gem: '#0f766e',
  freshteam: '#16a34a',
  kula: '#c026d3',
  auto: '#ca8a04',
  manual: '#64748b'
};

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#6366f1' },
    secondary: { main: '#ec4899' },
    success: { main: '#10b981' },
    warning: { main: '#f59e0b' },
    error: { main: '#ef4444' },
    background: { default: '#f5f3ff', paper: '#ffffff' }
  },
  shape: { borderRadius: 14 },
  typography: {
    fontFamily: 'Inter, system-ui, -apple-system, Segoe UI, sans-serif',
    h5: { fontWeight: 800 },
    h6: { fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 600 }
  },
  components: {
    MuiCard: { styleOverrides: { root: { boxShadow: '0 4px 24px rgba(99,102,241,.08)', border: '1px solid #ede9fe' } } },
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiTableCell: { styleOverrides: { head: { fontWeight: 700, color: '#4c1d95', background: '#faf5ff' } } }
  }
});
