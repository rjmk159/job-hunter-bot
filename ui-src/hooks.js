import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

// Loads the bot settings and saves changes back. Secrets come back masked (••••1234);
// sending a masked value back leaves the stored secret unchanged.
export function useSettings(notify) {
  const [settings, setSettings] = useState(null);
  const load = useCallback(() => api('/api/settings').then(setSettings).catch((e) => notify(e.message, 'error')), [notify]);
  useEffect(() => { load(); }, [load]);
  const save = useCallback(async (changes, msg = 'Saved') => {
    try {
      await api('/api/settings', changes);
      notify(msg);
      await load();
      return true;
    } catch (e) {
      notify('Not saved: ' + e.message, 'error');
      return false;
    }
  }, [load, notify]);
  return { settings, setSettings, save, reload: load };
}
