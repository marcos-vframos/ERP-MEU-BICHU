import React, { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { useAppTheme, ThemeMode } from '@/contexts/ThemeContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { SEGMENT_MATRIX } from '@/data/demoData'
import { COMPANY_MODULES } from '@/lib/companyModules'
import {
  Settings,
  Palette,
  Building2,
  Layers,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Download,
  FileText,
  ListChecks,
  Loader2,
} from 'lucide-react'
import {
  buildZip,
  collectSourceFiles,
  downloadBlob,
  downloadText,
  PROMPT_FILENAME,
  README_FILENAME,
  SOURCE_SNAPSHOT_FILENAME,
} from '@/lib/sourceSnapshot'
import DocumentTemplateEditor from '@/components/settings/DocumentTemplateEditor'

export const ConfiguracoesView: React.FC = () => {
  const {
    currentCompany,
    currentUnit,
    currentProfile,
    activeSegments,
    toggleSegment,
    documentTemplate,
    updateDocumentTemplate,
    resetDocumentTemplate,
    companyModuleToggles,
    toggleCompanyModule,
  } = useAppState()
  // Toggles de módulo: proprietário e gerente (perfis demo e credenciais individuais)
  const canManageModules = ['owner', 'manager'].includes(currentProfile.role)
  const { theme, setTheme } = useAppTheme()
  const [downloadState, setDownloadState] = useState<'idle' | 'working' | 'done' | 'error'>('idle')
  const [downloadedName, setDownloadedName] = useState<string | null>(null)

  const sourceFiles = useMemo(() => collectSourceFiles(), [])
  const sourceFileCount = sourceFiles.length

  // Os docs vivem em src/docs/ dentro do snapshot, mas baixam com o nome simples
  const findDoc = (filename: string) =>
    sourceFiles.find((f) => f.path === filename || f.path === `src/docs/${filename}`)

  const handleDownloadSource = () => {
    try {
      setDownloadState('working')
      const files = collectSourceFiles()
      if (files.length === 0) throw new Error('snapshot vazio')
      downloadBlob(buildZip(files), SOURCE_SNAPSHOT_FILENAME)
      setDownloadedName(SOURCE_SNAPSHOT_FILENAME)
      setDownloadState('done')
    } catch {
      setDownloadState('error')
    }
  }

  const handleDownloadReadme = () => {
    try {
      const readme = findDoc(README_FILENAME)
      if (!readme) throw new Error('README não encontrado no snapshot')
      downloadText(readme.content, README_FILENAME)
      setDownloadedName(README_FILENAME)
      setDownloadState('done')
    } catch {
      setDownloadState('error')
    }
  }

  const handleDownloadPrompt = () => {
    try {
      const prompt = findDoc(PROMPT_FILENAME)
      if (!prompt) throw new Error('prompt não encontrado no snapshot')
      downloadText(prompt.content, PROMPT_FILENAME)
      setDownloadedName(PROMPT_FILENAME)
      setDownloadState('done')
    } catch {
      setDownloadState('error')
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
            <Settings className="w-5 h-5 text-muted-foreground" />
            Configurações e Aparência
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Seletor de tema (Carbon Grid e Editorial Ice), dados cadastrais, módulos ativos e
            conexões planejadas.
          </p>
        </div>

        <Badge variant="outline" className="text-xs font-mono">
          Usuário: {currentProfile.username} ({currentProfile.name})
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Seletor de Aparência (Critério de Aceite 5: Carbon Grid vs Editorial Ice com persistência) */}
        <Card className="border shadow-sm">
          <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Palette className="w-4 h-4 text-muted-foreground" />
              Seletor de Aparência e Temas
            </CardTitle>
            <CardDescription className="text-xs">
              Escolha entre os modelos oficiais aprovados. A preferência é salva e persistida para
              este usuário.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-4 space-y-4">
            <RadioGroup
              value={theme}
              onValueChange={(val) => setTheme(val as ThemeMode)}
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              {/* Opção 1: Carbon Grid (Padrão) */}
              <div
                className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                  theme === 'carbon-grid'
                    ? 'border-primary bg-primary/10 shadow-sm'
                    : 'border-border/60 hover:border-border'
                }`}
                onClick={() => setTheme('carbon-grid')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setTheme('carbon-grid')
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="carbon-grid" id="theme-carbon" />
                    <Label htmlFor="theme-carbon" className="font-bold text-xs cursor-pointer">
                      Carbon Grid (Padrão)
                    </Label>
                  </div>
                  {theme === 'carbon-grid' && (
                    <Badge className="bg-primary text-primary-foreground text-[10px]">Ativo</Badge>
                  )}
                </div>

                <p className="text-[11px] text-muted-foreground mb-3">
                  Modelo 07: Fundo escuro grafite (#15191d), painéis (#222b32), contraste alto
                  (#edf2f5) e destaque vinho (#783c50).
                </p>

                {/* Mini Preview de Cores Carbon Grid */}
                <div className="flex items-center gap-1.5 p-2 rounded bg-[#15191d] border border-border">
                  <div
                    className="w-4 h-4 rounded bg-[#222b32] border border-white/10"
                    title="Card"
                  />
                  <div className="w-4 h-4 rounded bg-[#783c50]" title="Vinho / Primary" />
                  <div className="w-4 h-4 rounded bg-[#edf2f5]" title="Texto claro" />
                  <span className="text-[10px] text-white/70 ml-auto font-mono">Modo Dark</span>
                </div>
              </div>

              {/* Opção 2: Editorial Ice */}
              <div
                className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                  theme === 'editorial-ice'
                    ? 'border-primary bg-primary/10 shadow-sm'
                    : 'border-border/60 hover:border-border'
                }`}
                onClick={() => setTheme('editorial-ice')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setTheme('editorial-ice')
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="editorial-ice" id="theme-editorial" />
                    <Label htmlFor="theme-editorial" className="font-bold text-xs cursor-pointer">
                      Editorial Ice
                    </Label>
                  </div>
                  {theme === 'editorial-ice' && (
                    <Badge className="bg-primary text-primary-foreground text-[10px]">Ativo</Badge>
                  )}
                </div>

                <p className="text-[11px] text-muted-foreground mb-3">
                  Modelo 06: Fundo gelo suave (#f3f5f2), cartões brancos (#ffffff), verde editorial
                  (#273a31) e ação em vinho (#783c50).
                </p>

                {/* Mini Preview de Cores Editorial Ice */}
                <div className="flex items-center gap-1.5 p-2 rounded bg-[#f3f5f2] border border-[#273a31]/20">
                  <div
                    className="w-4 h-4 rounded bg-[#ffffff] border border-black/10"
                    title="Card"
                  />
                  <div className="w-4 h-4 rounded bg-[#783c50]" title="Vinho / Primary" />
                  <div className="w-4 h-4 rounded bg-[#273a31]" title="Texto verde bosque" />
                  <span className="text-[10px] text-[#273a31] ml-auto font-mono">Modo Light</span>
                </div>
              </div>
            </RadioGroup>

            <div className="p-3 rounded-md bg-muted/40 border border-border/60 text-xs text-muted-foreground flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
              <span>
                A preferência de tema é gravada em{' '}
                <code className="font-mono text-foreground">localStorage</code> e permanece ativa
                mesmo ao fechar e recarregar a página.
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Dados Cadastrais da Empresa Ativa */}
        <Card className="border shadow-sm">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-muted-foreground" />
              Dados Cadastrais da Empresa
            </CardTitle>
            <CardDescription className="text-xs">
              Informações do tenant selecionado na governança multiempresa
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-4 space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b border-border/50">
              <span className="text-muted-foreground">Razão Social / Nome:</span>
              <span className="font-bold text-foreground">{currentCompany.name}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border/50">
              <span className="text-muted-foreground">Segmento Primário:</span>
              <span className="font-medium text-foreground">{currentCompany.segmentLabel}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border/50">
              <span className="text-muted-foreground">Unidade Operacional Ativa:</span>
              <span className="font-medium text-foreground">{currentUnit.name}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border/50">
              <span className="text-muted-foreground">Endereço da Unidade:</span>
              <span className="font-medium text-foreground text-right">{currentUnit.address}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-muted-foreground">Serviços Habilitados:</span>
              <span className="font-medium text-foreground">
                {currentCompany.services.join(', ')}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Módulos do Sistema e Governança */}
        <Card className="border shadow-sm lg:col-span-2">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Layers className="w-4 h-4 text-muted-foreground" />
              Módulos do Sistema e Situação de Integrações
            </CardTitle>
            <CardDescription className="text-xs">
              Módulos funcionais v1 ativos e serviços externos previstos para v2
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <h3 className="font-bold text-foreground flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Módulos Funcionais v1 Ativos
              </h3>
              <ul className="space-y-1.5 text-muted-foreground pl-6 list-disc">
                <li>Área de Trabalho com Indicadores e Fila de Atendimento</li>
                <li>Agenda com grade semanal (domingo a sábado) e cores por serviço</li>
                <li>Módulo de varejo pet (PDV, catálogo, estoque, encomendas e promoções)</li>
                <li>Cadastro de pet/tutor reativo ao segmento ativo (matriz de segmentos)</li>
                <li>
                  Painel Contextual de Atendimento com ciclo de vida (iniciar, concluir, etc.)
                </li>
                <li>Visão 360° de Tutores e Pets com cadastro rápido local</li>
                <li>Prontuário Pet com controle estrito de credencial médica (CRMV)</li>
                <li>Comercial / PDV demonstrativo com controle de catálogo</li>
                <li>Governança Multiempresa com troca dinâmica de 6 segmentos</li>
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-foreground flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-400" /> Integrações Planejadas (Sem
                Disparo Real)
              </h3>
              <div className="space-y-2">
                <div className="p-2.5 rounded bg-muted/40 border border-border/60">
                  <div className="flex justify-between items-center mb-1">
                    <strong className="text-foreground">WhatsApp Omnichannel:</strong>
                    <Badge
                      variant="outline"
                      className="text-[10px] text-amber-400 border-amber-500/40"
                    >
                      Planejada v2
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Envio de boletins e confirmações de horário diretamente pelo WhatsApp do tutor
                    via API federada.
                  </p>
                </div>

                <div className="p-2.5 rounded bg-muted/40 border border-border/60">
                  <div className="flex justify-between items-center mb-1">
                    <strong className="text-foreground">Gateway de Pagamentos & Pix:</strong>
                    <Badge
                      variant="outline"
                      className="text-[10px] text-amber-400 border-amber-500/40"
                    >
                      Planejada v2
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Cobrança online com conciliação automática em contas a receber.
                  </p>
                </div>

                <div className="p-2.5 rounded bg-muted/40 border border-border/60">
                  <div className="flex justify-between items-center mb-1">
                    <strong className="text-foreground">Emissão de NFS-e Municipal:</strong>
                    <Badge
                      variant="outline"
                      className="text-[10px] text-amber-400 border-amber-500/40"
                    >
                      Planejada v2
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Transmissão automática de notas fiscais de serviço veterinário e estético.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Matriz de Módulos por Segmento */}
        <Card className="border shadow-sm lg:col-span-2">
          <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Layers className="w-4 h-4 text-muted-foreground" />
              Matriz de Módulos por Segmento
            </CardTitle>
            <CardDescription className="text-xs">
              Declare quais segmentos a empresa opera. A navegação e os indicadores da Área de
              Trabalho reagem imediatamente — telas de um segmento só aparecem com ele ativo. Uma
              empresa pode manter todos os segmentos ativos ao mesmo tempo.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {SEGMENT_MATRIX.map((seg) => {
                const isActive = activeSegments.includes(seg.id)
                return (
                  <div
                    key={seg.id}
                    className={`p-3 rounded-lg border text-xs transition-colors ${
                      isActive ? 'border-primary/60 bg-primary/10' : 'border-border/60 bg-card'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-bold text-foreground">{seg.label}</span>
                      <Button
                        size="sm"
                        variant={isActive ? 'default' : 'outline'}
                        className="h-7 text-[11px]"
                        aria-label={`${isActive ? 'Desativar' : 'Ativar'} segmento ${seg.label}`}
                        onClick={() => toggleSegment(seg.id)}
                      >
                        {isActive ? 'Ativo' : 'Ativar'}
                      </Button>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{seg.description}</p>
                  </div>
                )
              })}
            </div>
            {activeSegments.length === 0 && (
              <p className="text-xs text-amber-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" />
                Nenhum segmento ativo: apenas o núcleo comum (agenda, atendimento, tutores e pets)
                permanece disponível.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Módulos liga/desliga da empresa ativa (peça 2 da segmentação) */}
        <Card className="border shadow-sm lg:col-span-2">
          <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Layers className="w-4 h-4 text-muted-foreground" />
              Módulos da Empresa (Ligar/Desligar)
            </CardTitle>
            <CardDescription className="text-xs">
              Áreas do sistema que ficam disponíveis no menu de todos nesta empresa. Desligar remove
              o módulo da navegação imediatamente — acessar uma rota direta dele cai na Área de
              Trabalho.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {canManageModules ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {COMPANY_MODULES.map((mod) => {
                  const isOn = companyModuleToggles[mod.id] !== false
                  return (
                    <div
                      key={mod.id}
                      className={`p-3 rounded-lg border text-xs transition-colors ${
                        isOn ? 'border-primary/60 bg-primary/10' : 'border-border/60 bg-card'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-bold text-foreground">{mod.label}</span>
                        <Button
                          size="sm"
                          variant={isOn ? 'default' : 'outline'}
                          className="h-7 text-[11px]"
                          aria-label={`${isOn ? 'Desligar' : 'Ligar'} módulo ${mod.label}`}
                          onClick={() => toggleCompanyModule(mod.id)}
                        >
                          {isOn ? 'Ligado' : 'Desligado'}
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground">{mod.description}</p>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Apenas proprietário e gerente podem ligar/desligar módulos da empresa.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Editor do modelo de documento da empresa (logo, cabeçalho, rodapé, margens) */}
        <DocumentTemplateEditor
          template={documentTemplate}
          companyName={currentCompany.name}
          onUpdate={updateDocumentTemplate}
          onReset={resetDocumentTemplate}
        />

        {/* Download do código-fonte e documentação */}
        <Card className="border shadow-sm lg:col-span-2">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Download className="w-4 h-4 text-muted-foreground" />
              Exportação do Projeto
            </CardTitle>
            <CardDescription className="text-xs">
              Baixe o código-fonte gerado até agora com a árvore de arquivos preservada (sem
              node_modules), junto com o README do sistema e o prompt-modelo para modificações.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={handleDownloadSource}
                disabled={downloadState === 'working'}
                aria-label="Baixar código-fonte do projeto em arquivo zip"
                className="gap-2"
              >
                {downloadState === 'working' ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4" aria-hidden="true" />
                )}
                Baixar código-fonte (.zip)
              </Button>
              <Button
                variant="outline"
                onClick={handleDownloadReadme}
                aria-label="Baixar README do sistema"
                className="gap-2"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                Baixar README.md
              </Button>
              <Button
                variant="outline"
                onClick={handleDownloadPrompt}
                aria-label="Baixar prompt-modelo para modificações"
                className="gap-2"
              >
                <ListChecks className="w-4 h-4" aria-hidden="true" />
                Baixar prompt de modificações
              </Button>
              <span className="text-[11px] text-muted-foreground">
                {sourceFileCount} arquivos incluídos no .zip (código, configs, README e prompt).
              </span>
            </div>

            <div aria-live="polite" className="min-h-[1.25rem]">
              {downloadState === 'done' && downloadedName && (
                <p className="text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Download concluído: {downloadedName}
                </p>
              )}
              {downloadState === 'error' && (
                <p className="text-red-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  Não foi possível gerar o download nesta sessão. Tente novamente.
                </p>
              )}
            </div>

            <p className="text-[11px] text-muted-foreground">
              O .zip contém: <code className="font-mono text-foreground">src/</code> completo
              (ts/tsx/css), <code className="font-mono text-foreground">README.md</code>,{' '}
              <code className="font-mono text-foreground">PROMPT_MODIFICACOES.md</code>,
              package.json, tsconfig, vite.config.ts, tailwind.config.ts, postcss.config.js,
              components.json e index.html. Documentação também disponível individualmente nos
              botões ao lado.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
