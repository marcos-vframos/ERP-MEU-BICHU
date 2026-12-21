import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { AppStateProvider } from '@/contexts/AppStateContext'
import { LoyaltyStateProvider } from '@/contexts/LoyaltyStateContext'
import { RetailStateProvider } from '@/contexts/RetailStateContext'
import { PurchaseStateProvider } from '@/contexts/PurchaseStateContext'
import { ContractStateProvider } from '@/contexts/ContractStateContext'
import { CrmStateProvider } from '@/contexts/CrmStateContext'
import { RhStateProvider } from '@/contexts/RhStateContext'
import { OnlineBookingStateProvider } from '@/contexts/OnlineBookingStateContext'
import { AgendaModeProvider } from '@/services/agenda/agendaMode'
import Index from './pages/Index'
import NotFound from './pages/NotFound'

const App = () => (
  <ThemeProvider>
    <AppStateProvider>
      <LoyaltyStateProvider>
        <RetailStateProvider>
          <PurchaseStateProvider>
            <ContractStateProvider>
              <CrmStateProvider>
                <RhStateProvider>
                  <OnlineBookingStateProvider>
                    <AgendaModeProvider>
                      <TooltipProvider>
                        <Toaster />
                        <Sonner richColors position="top-right" />
                        <BrowserRouter>
                          <Routes>
                            <Route path="/" element={<Index />} />
                            <Route path="*" element={<NotFound />} />
                          </Routes>
                        </BrowserRouter>
                      </TooltipProvider>
                    </AgendaModeProvider>
                  </OnlineBookingStateProvider>
                </RhStateProvider>
              </CrmStateProvider>
            </ContractStateProvider>
          </PurchaseStateProvider>
        </RetailStateProvider>
      </LoyaltyStateProvider>
    </AppStateProvider>
  </ThemeProvider>
)

export default App
