import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { WorkView } from '@/pages/HomologAgendaView'
import NotFound from './pages/NotFound'

function LegacyAgenda() {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  if (!params.has('area')) params.set('area', 'agenda')
  return <Navigate replace to={'/?' + params.toString()} />
}

const App = () => (
  <ThemeProvider>
    <TooltipProvider>
      <Toaster />
      <Sonner richColors position="top-right" />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<WorkView />} />
          <Route path="/demo/*" element={<Navigate to="/" replace />} />
          <Route path="/homologacao/agenda" element={<LegacyAgenda />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </ThemeProvider>
)
export default App
