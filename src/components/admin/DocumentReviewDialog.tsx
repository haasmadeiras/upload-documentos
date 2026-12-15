import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/** Status que o usuário pode atribuir (valores gravados em `documents.status`). */
export const REVIEW_STATUS_OPTIONS = [
  { value: 'Approved', label: 'Aprovado' },
  { value: 'Aguardando Aprovação', label: 'Aguardando Aprovação' },
  { value: 'Rejected', label: 'Rejeitado' },
  { value: 'Vencido', label: 'Vencido' },
] as const

export type ReviewStatus = (typeof REVIEW_STATUS_OPTIONS)[number]['value']

export interface DocumentReviewValues {
  status: ReviewStatus
  /** Vencimento no formato AAAA-MM-DD; vazio quando não há validade. */
  expiration: string
}

/** Converte um valor (ex.: data extraída pela IA) em AAAA-MM-DD, ou vazio. */
export function toIsoDate(value: unknown): string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : ''
}

function toReviewStatus(value: string): ReviewStatus {
  const found = REVIEW_STATUS_OPTIONS.find((o) => o.value === value)
  return found ? found.value : 'Aguardando Aprovação'
}

function statusLabel(value: string): string {
  return REVIEW_STATUS_OPTIONS.find((o) => o.value === value)?.label ?? value
}

function formatIsoBr(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

interface DocumentReviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Nome do documento anexado (título salvo ou nome da definição). */
  documentName: string
  /** Status atribuído pela análise da IA (apenas referência). */
  aiStatus: string
  /** Vencimento detectado pela IA em AAAA-MM-DD, ou vazio. */
  aiExpiration: string
  /** Vencimento pré-preenchido (AAAA-MM-DD ou vazio). */
  initialExpiration: string
  saving: boolean
  onConfirm: (values: DocumentReviewValues) => void
}

/**
 * Pop-up de confirmação após a análise da IA: o usuário define o status e o
 * vencimento finais. A decisão dele prevalece sobre a sugestão da IA.
 * Use com `key` diferente a cada análise para reiniciar os campos.
 */
export function DocumentReviewDialog({
  open,
  onOpenChange,
  documentName,
  aiStatus,
  aiExpiration,
  initialExpiration,
  saving,
  onConfirm,
}: DocumentReviewDialogProps) {
  const [status, setStatus] = useState<ReviewStatus>(() => toReviewStatus(aiStatus))
  const [expiration, setExpiration] = useState(initialExpiration)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Confirmar envio do documento</DialogTitle>
          <DialogDescription>
            O documento <span className="font-medium text-foreground">{documentName}</span> foi
            anexado e analisado. Defina o status e o vencimento que devem valer; a sugestão da IA é
            apenas referência.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border bg-muted/40 p-3 text-sm space-y-1">
          <p>
            <span className="font-medium">Sugestão da IA (status):</span> {statusLabel(aiStatus)}
          </p>
          <p>
            <span className="font-medium">Vencimento detectado:</span>{' '}
            {aiExpiration ? formatIsoBr(aiExpiration) : 'Não identificado'}
          </p>
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            onConfirm({ status, expiration })
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="review-status">Status do documento</Label>
            <Select value={status} onValueChange={(v) => setStatus(toReviewStatus(v))}>
              <SelectTrigger id="review-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REVIEW_STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="review-expiration">Vencimento</Label>
            <Input
              id="review-expiration"
              type="date"
              value={expiration}
              onChange={(e) => setExpiration(e.target.value)}
              autoComplete="off"
            />
            <p className="text-xs text-muted-foreground">
              Deixe vazio se o documento não tiver validade.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Manter sugestão da IA
            </Button>
            <Button type="submit" disabled={saving} className="gap-2">
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
              Confirmar e gravar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
