import React from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { PrescriptionRecord } from '@/types/petErp'
import { Printer, X } from 'lucide-react'

interface PrintDocumentProps {
  prescription: PrescriptionRecord | null
  clinicName: string
  clinicAddress: string
  tutorName: string
  petName: string
  petSpecies: string
  petBreed: string
  onClose: () => void
}

/**
 * Vista de impressão da receita: montada em portal fora da árvore do app.
 * Enquanto aberta, o <body> recebe a classe .print-mode e o CSS de impressão
 * (src/print.css) esconde todo o app e imprime apenas este documento.
 */
export const PrintDocument: React.FC<PrintDocumentProps> = ({
  prescription,
  clinicName,
  clinicAddress,
  tutorName,
  petName,
  petSpecies,
  petBreed,
  onClose,
}) => {
  React.useEffect(() => {
    if (!prescription) return
    document.body.classList.add('print-mode')
    return () => document.body.classList.remove('print-mode')
  }, [prescription])

  if (!prescription) return null

  const isTreatment = prescription.kind === 'tratamento'

  return createPortal(
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-background/95 print:bg-white print:text-black">
      {/* Barra de ações — não sai na impressão */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-background px-4 py-2 print:hidden">
        <span className="text-xs text-muted-foreground">
          Vista de impressão — confira o documento antes de imprimir.
        </span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onClose}>
            <X className="mr-1.5 h-3.5 w-3.5" /> Fechar
          </Button>
          <Button size="sm" onClick={() => window.print()} aria-label="Imprimir receita">
            <Printer className="mr-1.5 h-3.5 w-3.5" /> Imprimir
          </Button>
        </div>
      </div>

      <div
        className="print-document mx-auto my-6 w-full max-w-3xl bg-white p-8 text-black shadow-lg print:my-0 print:max-w-none print:shadow-none"
        role="article"
        aria-label="Documento de receita"
      >
        <header className="border-b-2 border-black pb-3 text-center">
          <h1 className="text-lg font-bold uppercase tracking-wide">{clinicName}</h1>
          <p className="text-xs">{clinicAddress}</p>
        </header>

        <h2 className="mt-4 text-center text-base font-bold uppercase">
          {isTreatment ? 'Receituário de Tratamento' : 'Receituário de Medicamentos'}
        </h2>

        <section className="mt-4 text-sm">
          <p>
            <strong>Paciente:</strong> {petName} — {petSpecies} ({petBreed})
          </p>
          <p>
            <strong>Tutor(a):</strong> {tutorName}
          </p>
          <p>
            <strong>Data:</strong> {prescription.date}
          </p>
        </section>

        <section className="mt-5 text-sm">
          <h3 className="text-sm font-bold uppercase">Prescrição</h3>
          <table className="mt-2">
            <thead>
              <tr>
                <th>{isTreatment ? 'Tratamento' : 'Medicamento'}</th>
                <th>{isTreatment ? 'Sessões' : 'Dose'}</th>
                <th>{isTreatment ? 'Periodicidade' : 'Frequência'}</th>
                <th>Duração</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{prescription.medication}</td>
                <td>
                  {isTreatment
                    ? `${prescription.treatmentSessions ?? 1} sessão(ões)`
                    : prescription.dose}
                </td>
                <td>
                  {isTreatment
                    ? (prescription.treatmentPeriodicity ?? 'A definir')
                    : prescription.frequency}
                </td>
                <td>{prescription.durationDays} dia(s)</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-3 whitespace-pre-line">{prescription.instructions}</p>
        </section>

        <footer className="mt-10 text-sm">
          <p className="w-64 border-t border-black pt-1 text-center">
            {prescription.authorName}
            <br />
            <span className="text-xs">{prescription.authorLicense}</span>
          </p>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
