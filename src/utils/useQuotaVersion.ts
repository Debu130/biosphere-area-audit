import { useEffect, useState } from 'react';
import { QUOTA_UPDATED_EVENT } from './quotaTracker';

/** Re-renders subscribing components whenever any step API key quota updates. */
export function useQuotaVersion(): number {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(QUOTA_UPDATED_EVENT, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(QUOTA_UPDATED_EVENT, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  return version;
}
