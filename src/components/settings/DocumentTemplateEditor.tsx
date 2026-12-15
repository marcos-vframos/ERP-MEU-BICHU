import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import type { CompanyDocumentTemplate } from '@/types/petErp'
import { Stamp } from 'lucide-react'

interface DocumentTemplateEditorProps {
  template: CompanyDocumentTemplate
  companyName: string
  onUpdate: (patch: Partial<CompanyDocumentTemplate>) => void
  onReset: () => void
}

const MARGIN_PRESETS = [10, 14, 20, 25]

/**
 * Editor do MODELO de documento por empresa: logo, cabeçalho, rodapé e margens.
 * O modelo é aplicado na impressão e na visualização de todos os documentos
 * da empresa (Painel do Profissional e Prontuário Clínico).
 */
const DocumentTemplateEditor: React.FC<DocumentTemplateEditorProps> = ({
  template,
  companyName,
  onUpdate,
  onReset,
}) => {
  return (
    <Card className="border shadow-sm lg:col-span-2">
      <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
        <CardTitle className="text-base font-bold flex items-center gap-2">
          <Stamp className="w-4 h-4 text-primary" />
          Modelo de Documentos da Empresa
        </CardTitle>
        <CardDescription className="text-xs">
          Personalize como os documentos clínicos (raio-x, laudo, receita, exame, encaminhamento)
          saem na impressão e na visualização — para <strong>{companyName}</strong>. As alterações
          valem para os próximos documentos impressos desta sessão.
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-4 grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-6">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="tpl-logo" className="text-xs font-semibold">
              Logo da empresa
            </Label>
            <Input
              id="tpl-logo"
              type="url"
              value={template.logoUrl ?? ''}
              onChange={(e) => onUpdate({ logoUrl: e.target.value })}
              placeholder="https://... (deixe vazio para não imprimir logo)"
              className="text-xs"
              autoComplete="off"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tpl-header" className="text-xs font-semibold">
              Texto do cabeçalho
            </Label>
            <Textarea
              id="tpl-header"
              value={template.headerText}
              onChange={(e) => onUpdate({ headerText: e.target.value })}
              placeholder={
                'Ex.:\nClínica Veterinária Meu Bichu\nCNPJ 00.000.000/0001-00 • (11) 90000-0000'
              }
              className="text-xs min-h-[70px]"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tpl-footer" className="text-xs font-semibold">
              Texto do rodapé
            </Label>
            <Textarea
              id="tpl-footer"
              value={template.footerText}
              onChange={(e) => onUpdate({ footerText: e.target.value })}
              placeholder="Ex.: Documento gerado eletronicamente — assinatura digital sem valor de assinatura ICP."
              className="text-xs min-h-[56px]"
            />
          </div>

          <fieldset className="space-y-2 rounded-md border p-3">
            <legend className="px-1 text-xs font-bold">Margem da folha impressa</legend>
            <div className="flex flex-wrap items-center gap-2">
              {MARGIN_PRESETS.map((mm) => (
                <Button
                  key={mm}
                  type="button"
                  size="sm"
                  variant={template.marginMm === mm ? 'default' : 'outline'}
                  className="h-7 text-[11px]"
                  aria-label={`Definir margem de ${mm} milímetros`}
                  aria-pressed={template.marginMm === mm}
                  onClick={() => onUpdate({ marginMm: mm })}
                >
                  {mm} mm
                </Button>
              ))}
            </div>
          </fieldset>
        </div>

        {/* Pré-visualização do modelo (aplicado aos documentos impressos) */}
        <div className="space-y-2 w-full lg:w-72">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            Pré-visualização
          </p>
          <div
            className="rounded-md border bg-white text-black p-3 space-y-2 overflow-hidden"
            style={{ padding: `${Math.max(8, template.marginMm / 2)}px` }}
          >
            {(template.logoUrl ?? '').trim() !== '' ? (
              <img
                src={template.logoUrl}
                alt={`Logo da empresa ${companyName}`}
                width={64}
                height={64}
                className="max-h-16 w-auto object-contain"
              />
            ) : (
              <div
                aria-hidden="true"
                className="h-8 w-24 rounded bg-gray-200 flex items-center justify-center text-[9px] text-gray-500"
              >
                SEM LOGO
              </div>
            )}
            {template.headerText.trim() !== '' && (
              <p className="text-[10px] whitespace-pre-wrap text-gray-700 border-b border-gray-200 pb-1.5">
                {template.headerText}
              </p>
            )}
            <p className="text-[10px] text-gray-500 italic">
              Conteúdo do documento aparece aqui (título, campos específicos, assinatura).
            </p>
            {template.footerText.trim() !== '' && (
              <p className="text-[9px] text-gray-500 border-t border-gray-200 pt-1.5 whitespace-pre-wrap">
                {template.footerText}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[10px]">
              margem {template.marginMm} mm
            </Badge>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 text-[11px]"
              onClick={onReset}
              aria-label="Restaurar modelo padrão de documentos"
            >
              Restaurar padrão
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export default DocumentTemplateEditor
