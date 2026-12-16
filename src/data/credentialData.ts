import type { IndividualCredential } from '@/lib/accessControl'

/**
 * Credenciais individuais de demonstração (dados em memória — sem backend).
 * Vínculo: CREDENCIAL → PESSOA (membro da equipe) → UM OU MAIS PERFIS acumulados.
 */
export const DEMO_INDIVIDUAL_CREDENTIALS: IndividualCredential[] = [
  {
    id: 'cred_clinica_recep',
    personId: null,
    personName: 'Célia Ferreira',
    personRoleLabel: 'Recepção',
    username: 'celia.ferreira',
    password: 'demo123',
    profileIds: ['prof_reception'],
    active: true,
    createdAt: '2026-11-02',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
  },
  {
    // Regra do bairro: na empresa pequena, a dona acumula TODOS os perfis num login só
    id: 'cred_bairro_dona',
    personId: null,
    personName: 'Neusa Camargo',
    personRoleLabel: 'Proprietária de bairro',
    username: 'neusa.camargo',
    password: 'bairro123',
    profileIds: ['prof_reception', 'fin_marcos', 'prof_manager'],
    active: true,
    createdAt: '2026-10-14',
    companyId: 'comp_grooming',
    unitId: 'unit_grooming_itaim',
  },
  {
    // Recepcionista que também banha: acumula recepção + banhista
    id: 'cred_recep_banho',
    personId: null,
    personName: 'Rafael Nunes',
    personRoleLabel: 'Recepção e Banho',
    username: 'rafael.nunes',
    password: 'demo123',
    profileIds: ['prof_reception', 'prof_bather'],
    active: true,
    createdAt: '2026-11-20',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
  },
]
