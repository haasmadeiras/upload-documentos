/**
 * Critérios compartilhados de classificação de documentos para as telas
 * DOCS PENDENTES e DOCS A VENCER (e as contagens do Dashboard).
 *
 * O PocketBase grava datas como "2027-12-31 12:00:00.000Z" (com espaço em vez
 * de "T"), o que já quebrou parsing em outro ponto do sistema — todo acesso a
 * expiration_date passa por parseDocDate.
 */
import { Badge } from '@/components/ui/badge'
import { AlertTriangle, Clock } from 'lucide-react'

const DAY_MS = 24 * 60 * 60 * 1000

export interface DocLike {
  status?: string
  expiration_date?: string | null
  expand?: {
    supplier?: { name?: string; legal_name?: string } | null
    user?: { name?: string; email?: string } | null
    [key: string]: unknown
  }
}

/** Converte a data (com 'T' ou espaço, formato PocketBase) em Date válida ou null. */
export function parseDocDate(value?: string | null): Date | null {
  if (!value) return null
  const d = new Date(String(value).replace(' ', 'T'))
  return isNaN(d.getTime()) ? null : d
}

/** Dia puro do vencimento (data gravada pelo input de data, em UTC), ou null. */
export function expiryDay(value?: string | null): Date | null {
  const d = parseDocDate(value)
  if (!d) return null
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

/** Hoje como data pura (0h), usando a data do navegador. */
export function startOfToday(): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

/** Dia puro do vencimento no fuso local (para exibição/comparação com hoje local). */
export function expiryDayLocal(value?: string | null): Date | null {
  const d = parseDocDate(value)
  if (!d) return null
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Dias entre hoje (data do navegador) e o vencimento; negativo = vencido. */
export function daysUntilExpiry(value?: string | null): number | null {
  const day = expiryDayLocal(value)
  if (!day) return null
  const today = startOfToday()
  return Math.round((day.getTime() - today.getTime()) / DAY_MS)
}

/**
 * DOCS PENDENTES: em análise (Pending) ou aguardando aprovação, OU vencido
 * (vencimento antes de hoje, em qualquer status), OU sem vencimento atribuído.
 * Rejeitados já foram tratados e não entram.
 */
export function isPendingDoc(doc: DocLike): boolean {
  if (doc.status === 'Rejected') return false
  if (doc.status === 'Pending' || doc.status === 'Aguardando Aprovação') return true
  const day = expiryDayLocal(doc.expiration_date)
  if (!day) return true
  return day < startOfToday()
}

/**
 * DOCS A VENCER: vencimento entre hoje e hoje + `days` dias (inclusive),
 * em qualquer status exceto Rejeitado.
 */
export function isExpiringSoon(doc: DocLike, days = 30): boolean {
  if (doc.status === 'Rejected') return false
  const diff = daysUntilExpiry(doc.expiration_date)
  if (diff === null) return false
  return diff >= 0 && diff <= days
}

/**
 * Fornecedor/cadastro vinculado ao documento: prioriza o cadastro (suppliers),
 * depois o usuário do portal (que pode não ter fornecedor, ex. ADONIR).
 */
export function docOwnerName(doc: DocLike): string {
  return (
    doc.expand?.supplier?.name ||
    doc.expand?.supplier?.legal_name ||
    doc.expand?.user?.name ||
    doc.expand?.user?.email ||
    '—'
  )
}

/** Badge de vencimento: data + destaque quando vencido ou vence em ≤30 dias. */
export function ExpiryCell({ date }: { date?: string | null }) {
  const d = expiryDayLocal(date)
  if (!d) return <span className="text-muted-foreground">Sem vencimento</span>

  const label = d.toLocaleDateString('pt-BR')
  const diff = daysUntilExpiry(date)

  if (diff !== null && diff < 0) {
    return (
      <Badge
        variant="outline"
        className="bg-orange-50 text-orange-600 border-orange-200 gap-1.5 font-medium"
      >
        <AlertTriangle className="w-3.5 h-3.5" aria-hidden /> {label} (vencido)
      </Badge>
    )
  }
  if (diff !== null && diff <= 30) {
    return (
      <Badge
        variant="outline"
        className="bg-amber-50 text-amber-600 border-amber-200 gap-1.5 font-medium"
      >
        <Clock className="w-3.5 h-3.5" aria-hidden /> {label}{' '}
        {diff === 0 ? '(vence hoje)' : `(vence em ${diff} dia${diff === 1 ? '' : 's'})`}
      </Badge>
    )
  }
  return <span className="text-sm font-medium">{label}</span>
}
