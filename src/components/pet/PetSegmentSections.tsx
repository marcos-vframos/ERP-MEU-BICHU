import React from 'react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Stethoscope, ShoppingCart, Scissors, Footprints } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PetSectionKind } from '@/lib/segmentServices'

export interface PetSegmentSectionsState {
  // Clínica
  isSterilized: boolean
  microchip: string
  // Recompra
  foodBrand: string
  foodWeightKg: string
  feedingNotes: string
  lastPurchase: string
  // Estética
  groomingNotes: string
  // Comportamento
  behaviorNotes: string
}

export const DEFAULT_PET_SEGMENT_STATE: PetSegmentSectionsState = {
  isSterilized: false,
  microchip: '',
  foodBrand: '',
  foodWeightKg: '15',
  feedingNotes: '',
  lastPurchase: '',
  groomingNotes: '',
  behaviorNotes: '',
}

interface PetSegmentSectionsProps {
  kinds: PetSectionKind[]
  state: PetSegmentSectionsState
  onChange: (patch: Partial<PetSegmentSectionsState>) => void
  canEditClinical: boolean
}

/** Metadados das seções condicionais de cadastro por segmento */
export const SECTION_META: Record<
  PetSectionKind,
  { title: string; description: string; icon: React.ElementType }
> = {
  clinico: {
    title: '3. Dados de Saúde (Clínica Veterinária)',
    description:
      'Campos clínicos do cadastro. Vacinas e registros de saúde só podem ser editados por profissionais com CRMV ativo.',
    icon: Stethoscope,
  },
  recompra: {
    title: '3. Recompra (Varejo Pet)',
    description: 'Ração habitual e preferências para alertas de recompra na loja.',
    icon: ShoppingCart,
  },
  estetica: {
    title: '3. Estética & Banho (Banho & Tosa)',
    description: 'Preferências de tosa, pelagem e manejo na mesa de estética.',
    icon: Scissors,
  },
  comportamento: {
    title: '3. Rotina & Comportamento',
    description: 'Rotina e comportamento para creche, hotel e passeios.',
    icon: Footprints,
  },
}

export const PetSegmentSections: React.FC<PetSegmentSectionsProps> = ({
  kinds,
  state,
  onChange,
  canEditClinical,
}) => {
  if (kinds.length === 0) return null

  return (
    <>
      {kinds.map((kind) => {
        const meta = SECTION_META[kind]
        const Icon = meta.icon
        return (
          <div key={kind} className="p-3 rounded-lg border border-border/70 bg-muted/10 space-y-3">
            <span className="font-bold text-foreground text-xs flex items-center gap-1.5 text-primary">
              <Icon className="w-4 h-4" /> {meta.title}
            </span>
            <p className="text-[11px] text-muted-foreground -mt-1">{meta.description}</p>

            {kind === 'clinico' && (
              <>
                <div className="flex items-center justify-between rounded border border-border/50 p-2.5">
                  <Label htmlFor="form-pet-sterilized" className="font-normal">
                    Pet castrado/esterilizado?
                  </Label>
                  <Switch
                    id="form-pet-sterilized"
                    checked={state.isSterilized}
                    onCheckedChange={(v) => onChange({ isSterilized: v })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="form-pet-microchip">Microchip (opcional)</Label>
                  <Input
                    id="form-pet-microchip"
                    inputMode="numeric"
                    value={state.microchip}
                    onChange={(e) => onChange({ microchip: e.target.value })}
                    placeholder="Ex.: 985113001234567"
                    autoComplete="off"
                  />
                </div>
                <div
                  className={cn(
                    'p-2.5 rounded border text-[11px] flex items-start gap-2',
                    canEditClinical
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-500',
                  )}
                >
                  <Stethoscope className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Vacinas, exames e prescrições deste pet exigem CRMV ativo para edição
                    {canEditClinical
                      ? ' — seu perfil pode registrar.'
                      : ' — seu perfil é somente leitura.'}
                  </span>
                </div>
              </>
            )}

            {kind === 'recompra' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="form-pet-food-brand">Ração Habitual</Label>
                    <Input
                      id="form-pet-food-brand"
                      value={state.foodBrand}
                      onChange={(e) => onChange({ foodBrand: e.target.value })}
                      placeholder="Ex.: Golden Special"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="form-pet-food-weight">Saco habitual (kg)</Label>
                    <Input
                      id="form-pet-food-weight"
                      inputMode="decimal"
                      value={state.foodWeightKg}
                      onChange={(e) => onChange({ foodWeightKg: e.target.value })}
                      placeholder="Ex.: 15"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="form-pet-last-purchase">Última compra</Label>
                    <Input
                      id="form-pet-last-purchase"
                      type="date"
                      value={state.lastPurchase}
                      onChange={(e) => onChange({ lastPurchase: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="form-pet-feeding-notes">Preferências de Recompra</Label>
                  <Textarea
                    id="form-pet-feeding-notes"
                    value={state.feedingNotes}
                    onChange={(e) => onChange({ feedingNotes: e.target.value })}
                    placeholder="Ex.: Prefere ração para castrados, compra no início do mês, gosta da embalagem de 15kg..."
                    className="text-xs min-h-[60px]"
                  />
                </div>
              </>
            )}

            {kind === 'estetica' && (
              <div className="space-y-1">
                <Label htmlFor="form-pet-grooming">Preferências de Tosa & Estética</Label>
                <Textarea
                  id="form-pet-grooming"
                  value={state.groomingNotes}
                  onChange={(e) => onChange({ groomingNotes: e.target.value })}
                  placeholder="Ex.: Tosa higiênica a cada 15 dias, sem tesoura nas patas, secador brando..."
                  className="text-xs min-h-[60px]"
                />
              </div>
            )}

            {kind === 'comportamento' && (
              <div className="space-y-1">
                <Label htmlFor="form-pet-behavior">Rotina & Comportamento</Label>
                <Textarea
                  id="form-pet-behavior"
                  value={state.behaviorNotes}
                  onChange={(e) => onChange({ behaviorNotes: e.target.value })}
                  placeholder="Ex.: Sociável com outros cães, ansioso com fogos, usa coleira peitoral..."
                  className="text-xs min-h-[60px]"
                />
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}
