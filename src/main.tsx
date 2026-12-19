import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { DataProvider } from './app/DataProvider.tsx';
import './styles/index.css';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('Brak elementu #root');
}
createRoot(root).render(
  <StrictMode>
    <DataProvider>
      <App />
    </DataProvider>
  </StrictMode>,
);
