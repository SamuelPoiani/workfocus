import { createRoot } from 'react-dom/client';

import { BlockedApp } from '../components/blocked/BlockedApp';
import '../styles.css';

const appRoot = document.querySelector<HTMLDivElement>('#app');

if (!appRoot) {
  throw new Error('Blocked page root element was not found.');
}

createRoot(appRoot).render(<BlockedApp />);
