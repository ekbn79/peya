import { useEffect, useState } from 'react';
import { Mobile } from './Mobile';
import { Dashboard } from './Dashboard';
import { Verify } from './Verify';

/** Hash routing so the app works on static hosting such as GitHub Pages. */
export function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  if (hash.startsWith('#/verify')) return <Verify code={decodeURIComponent(hash.slice('#/verify/'.length))} />;
  return hash.startsWith('#/dashboard') ? <Dashboard /> : <Mobile />;
}
