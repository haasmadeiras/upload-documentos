/**
 * Exportação de documentos por fornecedor em arquivo ZIP (gerado no navegador).
 *
 * Regra de nomenclatura de cada arquivo dentro do ZIP:
 *   NOME DO FORNECEDOR_NOME DO ARQUIVO_VCTO_STATUS.ext
 * - VCTO = data de validade do documento (dd-MM-aaaa) ou "S-VCTO" quando não houver.
 * - STATUS = status atual traduzido (Aprovado, Vencido, Aguardando Aprovação, ...) ou "S-STATUS".
 * - Caracteres inválidos em nomes de arquivo (/ \ : * ? " < > |) são removidos.
 * - Exportar TODOS os fornecedores cria uma pasta por fornecedor (nome = nome do fornecedor).
 *
 * Os arquivos são baixados em pequenos lotes concorrentes com feedback de progresso,
 * para não travar a página em exportações grandes.
 */
import JSZip from 'jszip'
import pb from '@/lib/pocketbase/client'

export interface ExportProgress {
  /** 0-100 */
  percent: number
  /** etapa legível, ex: "Baixando 12 de 84 documentos..." */
  message: string
}

export interface ExportOptions {
  /** Token de arquivo do PocketBase (pb.files.getToken()) para downloads autenticados. */
  fileToken: string
  onProgress?: (p: ExportProgress) => void
  /** Retorne true para cancelar a exportação entre um arquivo e outro. */
  shouldCancel?: () => boolean
  /** Baixar o ZIP automaticamente ao final (padrão: true). */
  autoDownload?: boolean
  /** Quantidade de downloads simultâneos (padrão: 4). */
  concurrency?: number
  /**
   * Nome de pasta/fornecedor por doc.id — usado quando o chamador agrupa
   * identidades do mesmo fornecedor (cadastro + usuários de portal da mesma
   * raiz de CNPJ) e quer que TODOS os documentos caiam na mesma pasta, com o
   * mesmo prefixo de nome. Sobrepõe getSupplierName(doc).
   */
  docFolderNames?: Map<string, string>
}

/**
 * Raiz de CNPJ (8 primeiros dígitos, sem máscara) — identifica a EMPRESA.
 * Cadastro (suppliers) e usuário do portal da mesma empresa podem ter CNPJs
 * com sufixos diferentes (matriz 0001-70 x filial 0006-84); mesmo CPF
 * (11 dígitos) ou tax_id incompleto não têm raiz útil e devolvem ''.
 */
export function getCnpjRoot(taxId?: string | null): string {
  const digits = (taxId || '').replace(/\D/g, '')
  return digits.length === 14 ? digits.slice(0, 8) : ''
}

export class ExportCancelledError extends Error {
  constructor() {
    super('Exportação cancelada')
    this.name = 'ExportCancelledError'
  }
}

const STATUS_LABELS: Record<string, string> = {
  Approved: 'Aprovado',
  Pending: 'Pendente',
  Rejected: 'Rejeitado',
  'Aguardando Aprovação': 'Aguardando Aprovação',
  Vencido: 'Vencido',
}

export function translateStatus(status?: string | null): string {
  if (!status) return 'S-STATUS'
  const trimmed = status.trim()
  if (!trimmed) return 'S-STATUS'
  return STATUS_LABELS[trimmed] || trimmed
}

/** Formata a validade como dd-MM-aaaa (":" é inválido em nome de arquivo). */
export function formatVcto(expirationDate?: string | null): string {
  if (!expirationDate) return 'S-VCTO'
  const d = new Date(expirationDate)
  if (isNaN(d.getTime())) return 'S-VCTO'
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  return `${day}-${month}-${year}`
}

/** Remove caracteres inválidos em nome de arquivo/pasta e espaços excessivos. */
export function sanitizeName(name: string): string {
  if (!name) return ''
  return name
    .replace(/[/\\:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.\s]+$/g, '')
}

export function buildExportFileName(item: {
  supplierName: string
  fileName: string
  expirationDate?: string | null
  status?: string | null
}): string {
  const parts = [
    sanitizeName(item.supplierName) || 'FORNECEDOR',
    sanitizeName(item.fileName) || 'DOCUMENTO',
    formatVcto(item.expirationDate),
    translateStatus(item.status),
  ]
  return parts.join('_')
}

export function getSupplierName(doc: any): string {
  return (
    doc.expand?.supplier?.legal_name ||
    doc.expand?.supplier?.name ||
    doc.expand?.user?.name ||
    doc.expand?.user?.email ||
    'Fornecedor'
  )
}

export function getDocFileName(doc: any): string {
  // title tem precedência: é onde persiste o nome personalizado do documento
  // "OUTROS" definido pelo usuário (mesma precedência das listagens).
  return doc.title || doc.expand?.definition?.name || 'Documento'
}

function getDocExt(doc: any): string {
  const stored: string = doc.file || ''
  const lastDot = stored.lastIndexOf('.')
  return lastDot >= 0 ? stored.slice(lastDot) : ''
}

function triggerDownload(blob: Blob, zipName: string) {
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = zipName
  document.body.appendChild(a)
  a.click()
  window.URL.revokeObjectURL(url)
  document.body.removeChild(a)
}

async function fetchFileBlob(url: string, fileName: string): Promise<Blob> {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Falha ao baixar "${fileName}" (HTTP ${res.status})`)
  }
  return res.blob()
}

/**
 * Gera o ZIP com os documentos informados e (por padrão) dispara o download.
 * `singleSupplier`: um fornecedor só — arquivos na raiz do ZIP.
 * Caso contrário, uma pasta por fornecedor.
 */
export async function exportDocumentsZip(
  docs: any[],
  { singleSupplier = false, ...options }: ExportOptions & { singleSupplier?: boolean },
): Promise<void> {
  const {
    fileToken,
    onProgress,
    shouldCancel,
    autoDownload = true,
    concurrency = 4,
    docFolderNames,
  } = options

  const list = docs.filter((d) => d && d.file)
  if (list.length === 0) {
    throw new Error('Nenhum documento com arquivo anexado para exportar.')
  }

  // Nomeia cada arquivo e agrupa por fornecedor (para pastas).
  interface Entry {
    doc: any
    path: string
    label: string
  }
  const entries: Entry[] = []
  const usedPaths = new Map<string, number>()

  for (const doc of list) {
    if (shouldCancel?.()) throw new ExportCancelledError()
    // docFolderNames: quando o chamador agrupa identidades do mesmo fornecedor
    // (raiz de CNPJ), garante prefixo/pasta iguais para todas as identidades.
    const supplierName =
      sanitizeName(docFolderNames?.get(doc.id) || getSupplierName(doc)) || 'Fornecedor'
    const base = buildExportFileName({
      supplierName,
      fileName: getDocFileName(doc),
      expirationDate: doc.expiration_date,
      status: doc.status,
    })
    const ext = getDocExt(doc)
    const path = singleSupplier ? `${base}${ext}` : `${supplierName}/${base}${ext}`
    // Evita sobrescrever arquivos com o mesmo nome dentro da mesma pasta.
    const count = usedPaths.get(path) || 0
    usedPaths.set(path, count + 1)
    entries.push({
      doc,
      label: base,
      path: count === 0 ? path : path.replace(/(\.[^./\\]*)$/, ` (${count + 1})$1`),
    })
  }

  const zip = new JSZip()
  let completed = 0
  let failed = 0

  onProgress?.({ percent: 0, message: `Preparando ${entries.length} documento(s)...` })

  // Baixa em pequenos lotes concorrentes, atualizando o progresso.
  const queue = [...entries]
  const worker = async () => {
    while (queue.length > 0) {
      if (shouldCancel?.()) throw new ExportCancelledError()
      const entry = queue.shift()!
      const url = pb.files.getUrl(entry.doc, entry.doc.file, { token: fileToken })
      try {
        const blob = await fetchFileBlob(url, entry.label)
        zip.file(entry.path, blob)
      } catch (err) {
        console.error('Erro ao baixar documento para exportação', err)
        failed++
      }
      completed++
      onProgress?.({
        percent: Math.round((completed / entries.length) * 90),
        message: `Baixando ${completed} de ${entries.length} documento(s)...`,
      })
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, () => worker()))

  if (shouldCancel?.()) throw new ExportCancelledError()

  onProgress?.({ percent: 95, message: 'Compactando arquivos...' })
  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
    (meta) => {
      onProgress?.({
        percent: 95 + Math.round(meta.percent * 0.05),
        message: 'Compactando arquivos...',
      })
    },
  )

  onProgress?.({ percent: 100, message: 'Exportação concluída!' })

  if (autoDownload) {
    const dateTag = new Date().toISOString().slice(0, 10)
    triggerDownload(blob, `documentos-${dateTag}.zip`)
  }

  if (failed > 0) {
    throw new Error(
      `Exportação concluída com ${failed} arquivo(s) que não puderam ser baixados. O ZIP gerado contém os demais.`,
    )
  }
}
