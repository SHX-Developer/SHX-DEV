import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
// Self-hosted fonts: no third-party round trip before first text, no visitor IPs sent to Google.
import './styles/fonts.css';
import './styles/global.css';
import './styles/cosmos.css';
import './styles/glass.css';
import { initializePerformanceMode } from './utils/performance';

initializePerformanceMode();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
