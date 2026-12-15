import type { DemoProfile, ProfessionalRole } from '@/types/petErp'

/**
 * Acessos da Fase 1 (dados em memória — sem backend).
 *
 * Modelagem da hierarquia pedida: admin (owner) → gerente → demais acessos.
 * - Balcão (reception): menu enxuto definido em BALCAO_VIEW_LABELS.
 * - Financeiro: login e senha EXCLUSIVOS (FINANCE_ACCOUNT).
 * - Gerente: área própria (gestao-acessos) onde libera/revoga/gera acessos.
 * - Filiais: o administrador (owner) é quem libera o acesso do gerente.
 */

/** Views permitidas ao Balcão, na ordem do menu lateral (menu ENXUTO) */
export const BALCAO_VIEWS: { id: string; label: string }[] = [
  { id: 'atendimento', label: 'Marcação de Consulta' },
  { id: 'balcao-retornos', label: 'Confirmação de Retorno' },
  { id: 'balcao-historico', label: 'Histórico de Visitas' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'estoque', label: 'Controle de Estoque' },
  { id: 'comercial', label: 'Comercial' },
]

/** View inicial ao logar com um acesso limitado, por profileId */
export const ACCESS_HOME_VIEW: Partial<Record<string, string>> = {
  fin_marcos: 'financeiro',
  prof_reception: 'atendimento',
  prof_manager: 'gestao-acessos',
}

export interface AccessAccount {
  profileId: string
  username: string
  password: string
  label?: string
}

/**
 * Credenciais de demonstração dos perfis existentes.
 * Senhas fictícias — o projeto não tem backend.
 */
export const ACCESS_ACCOUNTS: AccessAccount[] = [
  {
    profileId: 'prof_owner',
    username: 'proprietario',
    password: 'demo123',
    label: 'Administrador',
  },
  { profileId: 'prof_manager', username: 'gerente', password: 'demo123', label: 'Gerente' },
  { profileId: 'prof_reception', username: 'recepcao', password: 'demo123', label: 'Balcão' },
  { profileId: 'prof_vet', username: 'veterinario', password: 'demo123', label: 'Profissional' },
  { profileId: 'prof_bather', username: 'banhista', password: 'demo123', label: 'Banho' },
  { profileId: 'prof_groomer', username: 'tosador', password: 'demo123', label: 'Tosa' },
]

/**
 * Acesso FINANCEIRO: credencial EXATA definida pelo usuário para esta fase.
 * Somente este login abre a área que trata de valores da empresa.
 */
export const FINANCE_ACCOUNT: AccessAccount & { label: string } = {
  profileId: 'fin_marcos',
  username: 'marcos.testando26@gmail.com',
  password: '230111983',
  label: 'Financeiro',
}

/** View exclusiva da área do Gerente */
export const MANAGER_ACCESS_VIEW = 'gestao-acessos'

/**
 * Perfis que o Gerente pode liberar/revogar.
 * O gerente de filial é liberado pelo admin (owner) — não está nesta lista.
 */
export const MANAGEABLE_PROFILE_IDS = [
  'prof_reception',
  'prof_vet',
  'prof_bather',
  'prof_groomer',
  'fin_marcos',
]

/** Todos os acessos conhecidos (perfis fixos + financeiro) */
export const ALL_ACCESS_ACCOUNTS: AccessAccount[] = [...ACCESS_ACCOUNTS, FINANCE_ACCOUNT]

/** Credencial resolve a partir de usuário+senha (case-insensitive no usuário) */
export const findAccessAccount = (username: string, password: string): AccessAccount | null => {
  const u = username.trim().toLowerCase()
  return (
    ALL_ACCESS_ACCOUNTS.find((a) => a.username.toLowerCase() === u && a.password === password) ??
    null
  )
}

/** Rótulo legível de um profileId de acesso gerado/dedicado */
export const accessAccountLabel = (profileId: string): string =>
  ALL_ACCESS_ACCOUNTS.find((a) => a.profileId === profileId)?.label ?? profileId

/**
 * Cria um DemoProfile provisório para um novo acesso gerado pelo Gerente.
 * (memória/demonstração — não persiste em backend)
 */
export const buildGeneratedProfile = (
  role: string,
  name: string,
  companyId = '',
  unitId = '',
): DemoProfile => {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '')
  const roleLabels: Record<string, string> = {
    reception: 'Balcão / Recepção',
    vet: 'Profissional de Saúde',
    financeiro: 'Financeiro',
  }
  const roleMap: Record<string, ProfessionalRole> = {
    reception: 'reception',
    vet: 'vet',
    financeiro: 'manager',
  }
  return {
    id: `gen_${role}_${Date.now()}`,
    username: slug || `colaborador.${Date.now()}`,
    name,
    role: roleMap[role] ?? 'reception',
    roleLabel: roleLabels[role] ?? 'Colaborador',
    profession: role,
    avatar: `https://img.usecurling.com/ppl/thumbnail?seed=${Math.floor(Math.random() * 999)}`,
    companyId,
    unitId,
  }
}

/** Conta de acesso gerada (credencial + perfil provisório) — memória/demo */
export interface GeneratedAccess {
  profile: DemoProfile
  account: AccessAccount
  manageable: boolean
}

/** Cria a conta completa de um acesso gerado (gerente usa em "Gerar novo acesso") */
export const buildGeneratedAccess = (
  role: string,
  name: string,
  companyId = '',
  unitId = '',
): GeneratedAccess => {
  const password = generateTemporaryPassword()
  const profile = buildGeneratedProfile(role, name, companyId, unitId)
  const account: AccessAccount = {
    profileId: profile.id,
    username: profile.username,
    password,
    label: profile.roleLabel,
  }
  return {
    profile,
    account,
    manageable: role === 'reception' || role === 'vet' || role === 'financeiro',
  }
}

/** Senha provisória gerada (demonstração) */
export const generateTemporaryPassword = (): string => Math.random().toString(36).slice(2, 8)
