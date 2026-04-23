import { createRoot } from 'react-dom/client';

import { PopupApp } from '../components/popup/PopupApp';
import '../styles.css';

const appRoot = document.querySelector<HTMLDivElement>('#app');

if (!appRoot) {
  throw new Error('Popup root element was not found.');
}

createRoot(appRoot).render(<PopupApp />);
