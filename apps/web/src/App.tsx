import { useEffect, useState } from 'react';
import { Mobile } from './Mobile';
import { Dashboard } from './Dashboard';
import { Fleet } from './Fleet';
import { TrackPage } from './Mobility';

/** Hash routing so the app works on static hosting such as GitHub Pages. */
export function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  if (hash.startsWith('#/dashboard')) return <Dashboard />;
  if (hash.startsWith('#/fleet')) return <Fleet />;
  if (hash.startsWith('#/track/')) return <TrackPage trackingId={decodeURIComponent(hash.slice('#/track/'.length))} />;
  return <Mobile />;
}
