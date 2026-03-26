import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import './index.css';

window.addEventListener('error', (event) => {
  if (event.message?.includes('Cannot set property fetch')) {
    event.preventDefault();
    console.warn('Caught and suppressed fetch polyfill error:', event.message);
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
