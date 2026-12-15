import type { DemoProfile } from '@/types/petErp'

/**
 * Acessos da Fase 1 (dados em memória — sem backend).
 *
 * Cada perfil tem um login/senha dedicado e uma lista de views permitidas.
 * O menu lateral, os atalhos e o guarda de rota derivam desta lista — nada
 * é escondido "na mão" nas telas.
 */
export interface AccessAccount {
  profileId: string
  username: string
  password: string
  /** Views do ERP abertas por este acesso (vazio = todas as do segmento) */
  allowedViews?: string[]
  /** Rótulo do menu lateral quando o acesso é limitado (opcional) */
  label?: string
}

/** View inicial ao logar com um acesso limitado */
export const ACCESS_HOME_VIEW: Partial<Record<string, string>> = {
  acc_financeiro: 'financeiro',
  acc_profissional: 'painel-profissional',
  acc_gerente: 'gestao-acessos',
  acc_balcao: 'agenda',
}

/**
 * Perfis existentes (v0.0.15) com credencial de demonstração.
 * Senhas fictícias — o projeto não tem backend.
 */
export const ACCESS_ACCOUNTS: AccessAccount[] = [
  { profileId: 'prof_owner', username: 'proprietario', password: 'demo123' },
  { profileId: 'prof_manager', username: 'gerente', password: 'demo123' },
  { profileId: 'prof_reception', username: 'recepcao', password: 'demo123', label: 'Balcão' },
  { profileId: 'prof_vet', username: 'veterinario', password: 'demo123' },
  { profileId: 'prof_bather', username: 'banhista', password: 'demo123' },
  { profileId: 'prof_groomer', username: 'tosador', password: 'demo123' },
]

/** Acesso Financeiro: credencial EXATA pedida pelo usuário (Fase 1) */
export const FINANCE_ACCOUNT: AccessAccount & { profileId: string } = {
  profileId: 'fin_marcos',
  username: 'marcos.testando26@gmail.com',
  password: '230111983',
  allowedViews: ['financeiro'],
  label: 'Financeiro',
}

/**
 * Acesso Profissional de saúde (enxuto, dedicado ao Dr. Lucas):
 * prontuário, internação, retorno, receitas, conexão entre profissionais
 * e Meu Bichu. Nada mais aparece no menu deste perfil.
 */
export const PROFESSIONAL_ACCOUNT: AccessAccount = {
  profileId: 'acc_profissional',
  username: 'profissional',
  password: 'clinic123',
  allowedViews: [
    'prontuario-clinico',
    'internacao',
    'agendar-retorno',
    'receitas',
    'conexoes-profissionais',
    'meu-bichu',
  ],
  label: 'Profissional de Saúde',
}

/**
 * Área do Gerente: liberar/revogar acessos e gerar novos.
 * Na filial, quem libera o acesso do gerente é o administrador (owner).
 */
export const MANAGER_ACCESS_VIEW = 'gestao-acessos'

/** Perfis gerenciáveis pelo Gerente (e pelo owner, nas filiais) */
export const MANAGEABLE_PROFILE_IDS = [
  'prof_reception',
  'prof_vet',
  'acc_profissional',
  'fin_marcos',
]

/** Credencial resolve a partir de usuário+senha (case-insensitive no usuário) */
export const findAccessAccount = (username: string, password: string): AccessAccount | null => {
  const u = username.trim().toLowerCase()
  const all = [...ACCESS_ACCOUNTS, PROFESSIONAL_ACCOUNT, FINANCE_ACCOUNT]
  return (
    all.find((a) => a.username.toLowerCase() === u && a.password === password) ?? null
  )
}
