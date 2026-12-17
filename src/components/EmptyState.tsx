import * as React from 'react'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon?: React.ElementType
  title: string
  description: string
  className?: string
}

/**
 * Estado vazio padronizado para listagens: ícone discreto, título curto e
 * frase informativa com o próximo passo (ex.: "Nenhum agendamento para hoje — próximo às 14:35").
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  className,
}) => (
  <div
    className={cn(
      'flex flex-col items-center justify-center gap-1.5 px-6 py-8 text-center',
      className,
    )}
  >
    {Icon && <Icon aria-hidden="true" className="mb-1 h-5 w-5 text-muted-foreground/70" />}
    <p className="text-sm font-medium text-foreground">{title}</p>
    <p className="max-w-sm text-xs text-muted-foreground">{description}</p>
  </div>
)

export default EmptyState
