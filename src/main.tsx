import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { DataProvider } from './app/DataProvider.tsx';
import { router } from './app/router.tsx';
import './styles/index.css';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('Brak elementu #root');
}
createRoot(root).render(
  <StrictMode>
    <DataProvider>
      <RouterProvider router={router} />
    </DataProvider>
  </StrictMode>,
);
