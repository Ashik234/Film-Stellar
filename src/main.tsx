import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/inter-tight/400.css';
import '@fontsource/inter-tight/600.css';
import './styles/tokens.css';
import './styles/global.css';
import { SpeedInsights } from '@vercel/speed-insights/react';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <SpeedInsights />
  </React.StrictMode>,
);
