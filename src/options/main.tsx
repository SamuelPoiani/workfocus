import { createRoot } from 'react-dom/client';

import { OptionsApp } from '../components/options/OptionsApp';
import '../styles.css';

const appRoot = document.querySelector<HTMLDivElement>('#app');

if (!appRoot) {
  throw new Error('Options root element was not found.');
}

createRoot(appRoot).render(<OptionsApp />);
