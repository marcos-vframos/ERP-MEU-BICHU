/**
 * Download do código-fonte do projeto (Configurações → "Baixar código-fonte").
 *
 * Como o app é uma SPA Vite sem backend, o código é embutido no bundle no momento
 * da compilação:
 *  - `import.meta.glob('/src/**\/*', { query: '?raw' })` embute todo o código do app
 *    (ts, tsx, css, e os docs em src/docs — incluindo README e prompt de modificações);
 *  - os arquivos de configuração da raiz (package.json, tsconfig, vite/tailwind config,
 *    index.html) entram via glob tolerante a falhas: cada um é tentado de forma
 *    independente, e o que o bundler não resolver simplesmente não entra no snapshot.
 *
 * Nada de node_modules ou arquivos binários. No cliente, os arquivos são empacotados
 * em um .zip com a árvore preservada, por um gravador ZIP próprio (método store,
 * sem compressão — zero dependências novas).
 */

/* Código do app: tudo sob src/, em texto */
const srcModules = import.meta.glob('/src/**/*.{ts,tsx,css,md}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

export interface SourceFile {
  path: string
  content: string
}

// Imports de configuração da raiz do projeto (embutidos como texto pelo ?raw do Vite)
import pkgJson from '../../package.json?raw'
import tsJson from '../../tsconfig.json?raw'
import tsAppJson from '../../tsconfig.app.json?raw'
import tsNodeJson from '../../tsconfig.node.json?raw'
import viteCfg from '../../vite.config.ts?raw'
import tailwindCfg from '../../tailwind.config.ts?raw'
import postcssCfg from '../../postcss.config.js?raw'
import componentsCfg from '../../components.json?raw'
import indexHtml from '../../index.html?raw'

const ROOT_FILES: SourceFile[] = [
  { path: 'package.json', content: pkgJson },
  { path: 'tsconfig.json', content: tsJson },
  { path: 'tsconfig.app.json', content: tsAppJson },
  { path: 'tsconfig.node.json', content: tsNodeJson },
  { path: 'vite.config.ts', content: viteCfg },
  { path: 'tailwind.config.ts', content: tailwindCfg },
  { path: 'postcss.config.js', content: postcssCfg },
  { path: 'components.json', content: componentsCfg },
  { path: 'index.html', content: indexHtml },
].filter((f) => typeof f.content === 'string' && f.content.length > 0)

/** Todos os arquivos do snapshot, com a raiz do projeto como base da árvore */
export const collectSourceFiles = (): SourceFile[] => {
  const files: SourceFile[] = [...ROOT_FILES]

  for (const [absPath, content] of Object.entries(srcModules)) {
    if (typeof content !== 'string') continue
    // absPath vem como "/src/..." — remove a barra inicial
    files.push({ path: absPath.replace(/^\//, ''), content })
  }

  return files.sort((a, b) => a.path.localeCompare(b.path))
}

/* ------------------------------------------------------------------ */
/* Gerador .zip (método store, CRC-32 calculado manualmente)           */
/* ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[i] = c >>> 0
  }
  return table
})()

const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

interface ZipEntry {
  name: string
  data: Uint8Array
  crc: number
  offset: number
}

/** Monta um .zip válido (método 0 = store, sem compressão) preservando a árvore de pastas */
export const buildZip = (files: SourceFile[]): Blob => {
  const encoder = new TextEncoder()
  const parts: BlobPart[] = []
  const entries: ZipEntry[] = []
  let offset = 0

  for (const file of files) {
    const data = encoder.encode(file.content)
    const crc = crc32(data)
    const nameBytes = encoder.encode(file.path)

    // Local file header (30 bytes) + nome + dados, em sequência
    const local = new Uint8Array(30 + nameBytes.length)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true) // assinatura
    lv.setUint16(4, 20, true) // versão mínima
    lv.setUint16(6, 0, true) // flags
    lv.setUint16(8, 0, true) // método store
    lv.setUint16(10, 0, true) // data
    lv.setUint16(12, 0, true) // hora (fixos: snapshot determinístico)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, data.length, true) // tamanho comprimido (= original)
    lv.setUint32(22, data.length, true) // tamanho original
    lv.setUint16(26, nameBytes.length, true)
    lv.setUint16(28, 0, true) // extra
    local.set(nameBytes, 30)

    parts.push(local, data)
    // A entrada do central directory repete o caminho do arquivo (as pastas são
    // implícitas nos caminhos — extratores as recriam automaticamente)
    entries.push({ name: file.path, data, crc, offset })
    offset += local.length + data.length
  }

  // Central directory: 46 bytes + nome por entrada
  const centralStart = offset
  let centralSize = 0
  entries.forEach((entry) => {
    const nameBytes = encoder.encode(entry.name)
    const header = new Uint8Array(46 + nameBytes.length)
    const view = new DataView(header.buffer)
    view.setUint32(0, 0x02014b50, true)
    view.setUint16(4, 20, true) // versão que gerou
    view.setUint16(6, 20, true) // versão mínima
    view.setUint16(8, 0, true)
    view.setUint16(10, 0, true) // método store
    view.setUint16(12, 0, true) // data
    view.setUint16(14, 0, true) // hora
    view.setUint32(16, entry.crc, true)
    view.setUint32(20, entry.data.length, true)
    view.setUint32(24, entry.data.length, true)
    view.setUint16(28, nameBytes.length, true)
    view.setUint16(30, 0, true) // extra
    view.setUint16(32, 0, true) // comentário
    view.setUint16(34, 0, true) // disco inicial
    view.setUint16(36, 0, true) // atributos internos
    view.setUint32(38, 0, true) // atributos externos
    view.setUint32(42, entry.offset, true) // offset do local header
    header.set(nameBytes, 46)
    parts.push(header)
    centralSize += header.length
  })

  // End of central directory record (22 bytes)
  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, centralStart, true)
  parts.push(end)

  return new Blob(parts, { type: 'application/zip' })
}

/** Gera um único .md concatenado com separadores (fallback legível) */
export const buildConcatenatedMarkdown = (files: SourceFile[]): string =>
  files.map((f) => `===== ${f.path} =====\n\n${f.content}\n`).join('\n\n')

/** Dispara o download de um Blob no navegador */
export const downloadBlob = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

/** Dispara o download de um texto como arquivo */
export const downloadText = (text: string, filename: string, mime = 'text/markdown'): void =>
  downloadBlob(new Blob([text], { type: `${mime};charset=utf-8` }), filename)

export const SOURCE_SNAPSHOT_FILENAME = 'codigo-fonte-painel-pet.zip'
export const README_FILENAME = 'README.md'
export const PROMPT_FILENAME = 'PROMPT_MODIFICACOES.md'
