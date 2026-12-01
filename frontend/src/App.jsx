import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { queryClient } from './lib/api/queryClient.js';
import { AuthProvider } from './app/providers/AuthProvider.jsx';
import { LocaleProvider } from './app/providers/LocaleProvider.jsx';
import { ThemeProvider } from './app/providers/ThemeProvider.jsx';
import { router } from './app/router.jsx';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LocaleProvider>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </LocaleProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
