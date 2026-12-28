import '@fontsource-variable/inter';
import '@fontsource-variable/source-serif-4';
import '@fontsource-variable/source-serif-4/wght-italic.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { init } from './lib/store';
import { startUsage } from './lib/usage';
import './styles.css';
import './app.css';

void startUsage().then(init);
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
