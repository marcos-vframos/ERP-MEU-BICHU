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
 * Converte um nome de pessoa em nome de usuário (slug): "Célia Ferreira" → "celia.ferreira"
 */
export const slugifyUsername = (name: string): string =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '')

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
  const slug = slugifyUsername(name)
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

// ---------------------------------------------------------------------------
// Logins individuais com PERFIS ACUMULÁVEIS (peça 1 da segmentação de acessos)
// Vínculo: CREDENCIAL → PESSOA (membro da equipe) → UM OU MAIS PERFIS.
// ---------------------------------------------------------------------------

/** Perfis que o gerente pode acumular numa credencial individual (checkbox múltiplo) */
export const ACCUMULABLE_PROFILES: { id: string; label: string; hint: string }[] = [
  {
    id: 'prof_reception',
    label: 'Recepção / Balcão',
    hint: 'Marcação, retornos, histórico, agenda, estoque e comercial',
  },
  {
    id: 'prof_vet',
    label: 'Profissional de Saúde',
    hint: 'Painel clínico, atendimento, prontuário e internação',
  },
  { id: 'prof_bather', label: 'Banho & Higiene', hint: 'Agenda e atendimento do banho' },
  { id: 'prof_groomer', label: 'Tosa', hint: 'Agenda e atendimento da tosa' },
  { id: 'fin_marcos', label: 'Financeiro', hint: 'Área exclusiva de valores da empresa' },
  { id: 'prof_manager', label: 'Gerente', hint: 'Gestão de acessos e operação' },
]

/**
 * Áreas de menu que cada perfil acumulável contribui.
 * O menu do login individual é a SOMA (união) das áreas de todos os perfis.
 */
export const PROFILE_MENU_VIEWS: Record<string, string[]> = {
  prof_reception: [
    'atendimento',
    'balcao-retornos',
    'balcao-historico',
    'agenda',
    'tutores-pets',
    'estoque',
    'comercial',
  ],
  prof_vet: [
    'painel-profissional',
    'atendimento-clinico',
    'prontuario-clinico',
    'internacao',
    'meu-bichu',
    'agenda',
  ],
  prof_bather: ['agenda', 'atendimento', 'tutores-pets'],
  prof_groomer: ['agenda', 'atendimento', 'tutores-pets'],
  fin_marcos: ['financeiro'],
  prof_manager: ['gestao-acessos', 'dashboard'],
}

/** Ordem canônica do menu acumulado */
export const CREDENTIAL_VIEW_ORDER = [
  'dashboard',
  'gestao-acessos',
  'financeiro',
  'atendimento',
  'balcao-retornos',
  'balcao-historico',
  'agenda',
  'painel-profissional',
  'atendimento-clinico',
  'prontuario-clinico',
  'internacao',
  'meu-bichu',
  'estoque',
  'tutores-pets',
  'comercial',
]

/** Menu resultante = união das áreas de todos os perfis da credencial, na ordem canônica */
export const credentialMenuViews = (profileIds: string[]): string[] => {
  const set = new Set(profileIds.flatMap((p) => PROFILE_MENU_VIEWS[p] ?? []))
  return CREDENTIAL_VIEW_ORDER.filter((v) => set.has(v))
}

/** Rótulo legível dos perfis acumulados: "Recepção / Balcão + Financeiro + Gerente" */
export const credentialProfilesLabel = (profileIds: string[]): string =>
  profileIds.map((id) => ACCUMULABLE_PROFILES.find((p) => p.id === id)?.label ?? id).join(' + ')

/** Credencial individual: pertence a UMA pessoa e acumula UM ou MAIS perfis */
export interface IndividualCredential {
  id: string
  /** Membro da equipe (DemoProfile.id) ou null quando a pessoa ainda não está na equipe */
  personId: string | null
  personName: string
  personRoleLabel: string
  username: string
  password: string
  /** Perfis acumulados (ids de ACCUMULABLE_PROFILES) */
  profileIds: string[]
  /** Revogada = bloqueia o login no próximo acesso */
  active: boolean
  createdAt: string
  companyId: string
  unitId: string
}

/** Resultado do login: perfil de demonstração ou credencial individual */
export type CredentialLoginResult =
  | { type: 'demo'; account: AccessAccount }
  | { type: 'individual'; credential: IndividualCredential }

/** Cargo principal da sessão a partir dos perfis acumulados (o mais amplo vence) */
export const sessionRoleForProfiles = (profileIds: string[]): DemoProfile['role'] => {
  if (profileIds.includes('prof_manager')) return 'manager'
  if (profileIds.includes('prof_reception')) return 'reception'
  if (profileIds.includes('prof_vet')) return 'vet'
  if (profileIds.includes('prof_bather')) return 'bather'
  if (profileIds.includes('prof_groomer')) return 'groomer'
  return 'reception'
}

const hashSeed = (value: string): number => {
  let h = 0
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) % 997
  return h
}

/**
 * Unidades que a SESSÃO atual pode ver, derivadas dos perfis/credencial.
 *
 * Regra segura pedida pela segmentação de acessos:
 *  - Credencial INDIVIDUAL: restringe à unidade da credencial (a pessoa trabalha ali).
 *    (perfis acumulados de uma mesma pessoa operam na unidade dela)
 *  - Perfis demo/gerados: sem restrição explícita → null (troca livre, como hoje).
 *  - Financeiro (login dedicado) e Proprietário: sempre null (acesso total).
 *
 * Retornar null = sem restrição; lista vazia NÃO é esperada aqui (o chamador
 * trata "sem unidade definida" como sem restrição, comportamento seguro).
 */
export const sessionAllowedUnitIds = (
  session:
    | { type: 'individual'; credential: IndividualCredential }
    | { type: 'demo'; profileId: string; role: DemoProfile['role'] }
    | null,
): string[] | null => {
  if (!session) return null
  if (session.type === 'individual') {
    const unitId = session.credential.unitId
    return unitId ? [unitId] : null
  }
  // Perfis demo: só o proprietário/admin troca livre; demais cargos também não
  // têm restrição de unidade hoje — restrição futura pode nascer aqui.
  return null
}

/** DemoProfile da sessão individual: a pessoa, com os perfis acumulados no rótulo */
export const buildIndividualSessionProfile = (cred: IndividualCredential): DemoProfile => ({
  id: `sessao_${cred.id}`,
  username: cred.username,
  name: cred.personName,
  role: sessionRoleForProfiles(cred.profileIds),
  roleLabel: credentialProfilesLabel(cred.profileIds),
  profession: cred.personRoleLabel,
  avatar: `https://img.usecurling.com/ppl/thumbnail?seed=${hashSeed(cred.id)}`,
  companyId: cred.companyId,
  unitId: cred.unitId,
})
