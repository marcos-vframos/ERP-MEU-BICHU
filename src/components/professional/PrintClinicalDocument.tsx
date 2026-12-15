import React from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Printer, X, ShieldCheck } from 'lucide-react'
import type {
  ClinicalDocument,
  CompanyDocumentTemplate,
  PetRecord,
  TutorContact,
} from '@/types/petErp'

const KIND_LABELS: Record<ClinicalDocument['kind'], string> = {
  'raio-x': 'Laudo de Raio-X',
  laudo: 'Laudo Laboratorial',
  encaminhamento: 'Encaminhamento',
  receita: 'Receita',
  exame: 'Documento de Exame',
  outro: 'Documento Clínico',
}

const URGENCY_LABELS: Record<string, string> = {
  eletiva: 'Eletiva',
  urgente: 'Urgente',
  emergencia: 'Emergência',
}

interface DocumentLine {
  label: string
  value: string
}

/** Monta as linhas de conteúdo conforme os campos específicos do tipo */
export function buildDocumentLines(doc: ClinicalDocument): DocumentLine[] {
  const f = doc.fields ?? {}
  const lines: DocumentLine[] = []
  switch (doc.kind) {
    case 'raio-x':
      if (f.bodyRegion) lines.push({ label: 'Região corporal', value: f.bodyRegion })
      if (f.projection) lines.push({ label: 'Incidência/projeção', value: f.projection })
      if (f.findings) lines.push({ label: 'Achados radiográficos', value: f.findings })
      if (f.conclusion) lines.push({ label: 'Conclusão', value: f.conclusion })
      break
    case 'laudo':
      if (f.labExamRef)
        lines.push({ label: 'Exame laboratorial referenciado', value: f.labExamRef })
      if (f.methodology) lines.push({ label: 'Metodologia', value: f.methodology })
      if (f.results) lines.push({ label: 'Valores/resultados', value: f.results })
      if (f.interpretation)
        lines.push({ label: 'Interpretação e conclusão', value: f.interpretation })
      break
    case 'encaminhamento':
      if (f.targetProfessional)
        lines.push({ label: 'Destino (profissional/especialidade)', value: f.targetProfessional })
      if (f.reason) lines.push({ label: 'Motivo do encaminhamento', value: f.reason })
      if (f.caseSummary) lines.push({ label: 'Resumo do caso', value: f.caseSummary })
      if (f.urgency)
        lines.push({ label: 'Urgência', value: URGENCY_LABELS[f.urgency] ?? f.urgency })
      break
    case 'receita':
      ;(f.medicationItems ?? []).forEach((item, i) => {
        lines.push({
          label: `${i + 1}. ${item.medication || 'Medicação'}`,
          value: [
            item.dosage ? `Dosagem: ${item.dosage}` : '',
            item.frequency ? `Frequência: ${item.frequency}` : '',
            item.duration ? `Duração: ${item.duration}` : '',
            item.instructions ? `Modo de uso: ${item.instructions}` : '',
          ]
            .filter(Boolean)
            .join(' • '),
        })
      })
      break
    case 'exame':
      if (f.examParameters) lines.push({ label: 'Parâmetros/resultados', value: f.examParameters })
      break
    default:
      break
  }
  if (doc.content) lines.push({ label: 'Observações', value: doc.content })
  return lines
}

interface PrintClinicalDocumentProps {
  doc: ClinicalDocument | null
  template: CompanyDocumentTemplate
  pet: PetRecord | undefined
  tutor: TutorContact | undefined
  onClose: () => void
}

/**
 * Vista de impressão de um documento clínico do painel do profissional.
 * Mesmo mecanismo do PrintDocument do prontuário: portal fora da árvore do
 * app + classe .print-mode no <body> (src/print.css imprime só o documento).
 * O modelo da empresa (logo, cabeçalho, rodapé, margens) é aplicado aqui.
 */
export const PrintClinicalDocument: React.FC<PrintClinicalDocumentProps> = ({
  doc,
  template,
  pet,
  tutor,
  onClose,
}) => {
  React.useEffect(() => {
    if (!doc) return
    // A margem da folha (@page) vem do modelo da empresa via variável CSS
    document.body.classList.add('print-mode')
    document.body.style.setProperty('--doc-page-margin', `${template.marginMm}mm`)
    return () => {
      document.body.classList.remove('print-mode')
      document.body.style.removeProperty('--doc-page-margin')
    }
  }, [doc, template.marginMm])

  if (!doc) return null

  const lines = buildDocumentLines(doc)

  return createPortal(
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-background/95 print:bg-white print:text-black">
      {/* Barra de ações — não sai na impressão */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-background px-4 py-2 print:hidden">
        <span className="text-xs text-muted-foreground">
          Vista de impressão — o documento sai com o modelo da empresa.
        </span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onClose}>
            <X className="mr-1.5 h-3.5 w-3.5" /> Fechar
          </Button>
          <Button size="sm" onClick={() => window.print()} aria-label="Imprimir documento clínico">
            <Printer className="mr-1.5 h-3.5 w-3.5" /> Imprimir
          </Button>
        </div>
      </div>

      <div
        className="print-document mx-auto my-6 w-full max-w-3xl bg-white text-black shadow-lg print:my-0 print:max-w-none print:shadow-none"
        role="article"
        aria-label={`Documento: ${doc.title}`}
        style={{
          // Margens editadas pela empresa no modelo (mm), aplicadas em tela e na folha
          padding: `${template.marginMm * 2}px`,
          margin: '1.5rem auto',
        }}
      >
        {/* Cabeçalho da empresa (modelo editável) */}
        <header
          className="flex items-center gap-3 border-b-2 border-black pb-3"
          style={{ borderColor: '#000' }}
        >
          {template.logoUrl && (
            <img
              src={template.logoUrl}
              alt={`Logo de ${template.headerText || 'empresa'}`}
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 object-contain"
            />
          )}
          <div className="min-w-0">
            {template.headerText && (
              <h1 className="text-lg font-bold uppercase tracking-wide">{template.headerText}</h1>
            )}
            <p className="text-xs">{doc.authorRole}</p>
          </div>
        </header>

        <h2 className="mt-4 text-center text-base font-bold uppercase">
          {KIND_LABELS[doc.kind]} — {doc.title}
        </h2>

        <section className="mt-4 text-sm">
          <p>
            <strong>Paciente:</strong> {pet?.name ?? '—'} — {pet?.species ?? ''} ({pet?.breed ?? ''}
            )
          </p>
          <p>
            <strong>Tutor(a):</strong> {tutor?.name ?? '—'}
          </p>
          <p>
            <strong>Data do documento:</strong> {doc.date}
          </p>
          <p>
            <strong>Emitido por:</strong> {doc.authorName}
          </p>
        </section>

        {lines.length > 0 && (
          <section className="mt-5 text-sm">
            {lines.map((line, i) => (
              <div key={i} className="mt-2">
                <p className="font-bold uppercase text-xs">{line.label}</p>
                <p className="whitespace-pre-line">{line.value}</p>
              </div>
            ))}
          </section>
        )}

        {doc.signature && (
          <section className="mt-6 border border-black p-3 text-xs">
            <p className="flex items-center gap-1.5 font-bold uppercase">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Documento assinado digitalmente
            </p>
            <p className="mt-1">
              {doc.signature.professionalName} — {doc.signature.credential}
            </p>
            <p>Carimbo de data/hora: {new Date(doc.signature.signedAt).toLocaleString('pt-BR')}</p>
          </section>
        )}

        <footer className="mt-10 border-t border-black pt-2 text-center text-xs">
          {template.footerText}
        </footer>
      </div>
    </div>,
    document.body,
  )
}
