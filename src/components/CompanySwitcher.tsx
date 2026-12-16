import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { Check, ChevronsUpDown, MapPin, Building2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface CompanySwitcherProps {
  /** 'sidebar' mostra nome + segmento; 'mobile' é compacto para a topbar */
  variant?: 'sidebar' | 'mobile'
}

/**
 * Seletor de empresa ativa (e unidade/loja dentro dela).
 * Única fonte de troca de contexto operacional do app: chama setCompany/setUnit
 * do AppStateContext, que reativa a matriz de segmentos e a navegação.
 */
export const CompanySwitcher: React.FC<CompanySwitcherProps> = ({ variant = 'sidebar' }) => {
  const {
    companies,
    currentCompany,
    currentUnit,
    setCompany,
    setUnit,
    allowedCompanyIds,
    visibleUnitsForCompany,
    hasUnitRestriction,
  } = useAppState()
  const [open, setOpen] = useState(false)

  // Restrição de unidades da sessão (Tarefa 4): só empresas com unidade permitida
  const visibleCompanies = allowedCompanyIds
    ? companies.filter((c) => allowedCompanyIds.includes(c.id))
    : companies

  const handleSelectCompany = (companyId: string) => {
    if (companyId === currentCompany.id) return
    setCompany(companyId)
    setOpen(false)
  }

  const handleSelectUnit = (unitId: string) => {
    if (unitId === currentUnit.id) return
    setUnit(unitId)
  }

  const trigger =
    variant === 'sidebar' ? (
      <Button
        variant="outline"
        className="w-full justify-between gap-2 h-auto py-2 px-3 border-border"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 min-w-0 text-left">
          <Building2 className="w-4 h-4 shrink-0 text-primary" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-foreground truncate">
              {currentCompany.name}
            </span>
            <span className="block text-[10px] text-muted-foreground truncate">
              {currentCompany.segmentLabel}
            </span>
          </span>
        </span>
        <ChevronsUpDown className="w-4 h-4 shrink-0 text-muted-foreground" />
      </Button>
    ) : (
      <Button
        variant="outline"
        size="sm"
        className="gap-1.5 max-w-[13rem] border-border"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Empresa ativa: ${currentCompany.name}. Trocar empresa`}
      >
        <Building2 className="w-4 h-4 shrink-0 text-primary" />
        <span className="truncate text-xs font-medium">{currentCompany.name}</span>
        <ChevronsUpDown className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
      </Button>
    )

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72 max-h-96 overflow-y-auto">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {hasUnitRestriction ? 'Empresas do seu escopo de acesso' : 'Trocar empresa ativa'}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {visibleCompanies.map((company) => {
          const isCurrent = company.id === currentCompany.id
          return (
            <DropdownMenuSub key={company.id}>
              <DropdownMenuSubTrigger
                className={cn(isCurrent && 'bg-accent')}
                onSelect={(event) => event.preventDefault()}
              >
                <span className="flex flex-col items-start min-w-0">
                  <span className="text-sm font-medium truncate">
                    {company.name}
                    {isCurrent && <Check className="inline w-3.5 h-3.5 ml-1.5 text-primary" />}
                  </span>
                  <span className="text-[10px] text-muted-foreground truncate">
                    {company.segmentLabel}
                  </span>
                </span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-64 max-h-72 overflow-y-auto">
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                  Unidade / loja ativa
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {visibleUnitsForCompany(company.id).map((unit) => (
                  <DropdownMenuItem
                    key={unit.id}
                    onSelect={() => {
                      if (!isCurrent) setCompany(company.id)
                      setUnit(unit.id)
                      setOpen(false)
                    }}
                  >
                    <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="flex-1 truncate">{unit.name}</span>
                    {isCurrent && unit.id === currentUnit.id && (
                      <Check className="w-3.5 h-3.5 text-primary" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
