import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { DialogProvider } from './components/ConfirmDialog';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <DialogProvider>
      <App />
    </DialogProvider>
  </ErrorBoundary>,
);
