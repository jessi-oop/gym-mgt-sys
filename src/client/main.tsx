import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { PinDialog } from './components/PinDialog'
import { Shell } from './components/Shell'
import './index.css'
import { queryClient } from './lib/api'
import { ActivityPage } from './pages/Activity'
import { DevicesPage } from './pages/Devices'
import { Placeholder } from './pages/Placeholder'
import { StaffPage } from './pages/Staff'
import { StationPage } from './pages/Station'

const router = createBrowserRouter([
  // Outside the shell: the tablet has no Access login, so it never calls /api/me.
  { path: '/station', element: <StationPage /> },
  {
    element: <Shell />,
    children: [
      { index: true, element: <Placeholder title="Dashboard" /> },
      { path: 'staff', element: <StaffPage /> },
      { path: 'devices', element: <DevicesPage /> },
      { path: 'activity', element: <ActivityPage /> },
      { path: '*', element: <Placeholder title="Page not found" /> },
    ],
  },
])

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <PinDialog />
    </QueryClientProvider>
  </StrictMode>,
)
