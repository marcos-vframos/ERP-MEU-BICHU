import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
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
import { HomologAgendaView } from '@/pages/HomologAgendaView'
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
                    <TooltipProvider>
                      <Toaster />
                      <Sonner richColors position="top-right" />
                      <BrowserRouter>
                        <Routes>
                          <Route path="/" element={<HomologAgendaView />} />
                          <Route
                            path="/demo"
                            element={
                              <>
                                <div className="bg-amber-100 text-amber-950 px-4 py-2 text-sm font-medium">
                                  DEMONSTRAÇÃO — dados em memória, sem conexão operacional.{' '}
                                  <Link className="underline" to="/">
                                    Voltar ao acesso real
                                  </Link>
                                </div>
                                <Index />
                              </>
                            }
                          />
                          <Route path="/homologacao/agenda" element={<HomologAgendaView />} />
                          <Route path="*" element={<NotFound />} />
                        </Routes>
                      </BrowserRouter>
                    </TooltipProvider>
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
