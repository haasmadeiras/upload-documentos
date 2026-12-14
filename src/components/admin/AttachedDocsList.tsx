import { useEffect, useMemo, useState } from 'react'
import { Eye, Download, Trash2, Loader2, FileText } from 'lucide-react'
import { toast } from 'sonner'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/StatusBadge'
import { deleteDocument } from '@/services/documents'
import { formatVcto } from '@/lib/exportDocuments'

/**
 * Lista de documentos JÁ ANEXADOS, com validade e opções de visualizar,
 * baixar e remover — usada em /admin/upload-documentos (Admin/Colaborador).
 *
 * - Nome exibido: doc.title (nome personalizado de OUTROS) com fallback
 *   para o nome da definição (doc.expand?.definition?.name).
 * - Visualizar/baixar: URL assinada com pb.files.getToken(), igual às
 *   demais telas de documentos da plataforma.
 * - Remover: deleteDocument (regra de delete liberada para a equipe
 *   interna pela migration 0081).
 */
export function AttachedDocsList({
  docs,
  onDeleted,
}: {
  /** Documentos do requisito/alvo, ordenados do mais recente. */
  docs: any[]
  /** Chamado após a remoção de um documento (para recarregar a lista). */
  onDeleted?: () => void
}) {
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  if (docs.length === 0) {
    return <p className="text-xs text-muted-foreground italic">Nenhum documento anexado ainda.</p>
  }

  const handleDownload = async (doc: any) => {
    setDownloadingId(doc.id)
    try {
      const token = await pb.files.getToken()
      const url = pb.files.getUrl(doc, doc.file, { token })
      const response = await fetch(url)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const blob = await response.blob()
      const downloadUrl = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = downloadUrl
      a.download = doc.file || 'documento'
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(downloadUrl)
      document.body.removeChild(a)
    } catch (err) {
      console.error('Erro ao baixar documento:', err)
      // Fallback: abre a URL em nova aba (mesmo mecanismo das demais telas).
      try {
        const token = await pb.files.getToken()
        window.open(pb.files.getUrl(doc, doc.file, { token }), '_blank')
      } catch {
        toast.error('Erro ao baixar documento.')
      }
    } finally {
      setDownloadingId(null)
    }
  }

  const handleDelete = async (doc: any) => {
    if (!window.confirm('Remover este documento? Esta ação não pode ser desfeita.')) return
    setDeletingId(doc.id)
    try {
      await deleteDocument(doc.id)
      toast.success('Documento removido com sucesso.')
      onDeleted?.()
    } catch (err: any) {
      console.error('Erro ao remover documento:', err)
      toast.error('Erro ao remover documento.', {
        description: err?.response?.message || 'Verifique suas permissões e tente novamente.',
      })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <ul className="divide-y rounded-md border" role="list">
      {docs.map((doc) => {
        const displayName = doc.title || doc.expand?.definition?.name || 'Documento'
        return (
          <li
            key={doc.id}
            className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden />
                <span className="truncate">{displayName}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Validade: {formatVcto(doc.expiration_date).replace(/-/g, '/')}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <StatusBadge status={doc.status || ''} />
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Visualizar documento ${displayName}`}
                onClick={async () => {
                  try {
                    const token = await pb.files.getToken()
                    window.open(pb.files.getUrl(doc, doc.file, { token }), '_blank')
                  } catch (e) {
                    window.open(pb.files.getUrl(doc, doc.file), '_blank')
                  }
                }}
              >
                <Eye className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Baixar documento ${displayName}`}
                disabled={downloadingId === doc.id}
                onClick={() => void handleDownload(doc)}
              >
                {downloadingId === doc.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive"
                aria-label={`Remover documento ${displayName}`}
                disabled={deletingId === doc.id}
                onClick={() => void handleDelete(doc)}
              >
                {deletingId === doc.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
              </Button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Carrega TODOS os documentos anexados de um alvo (fornecedor/colaborador/
 * veículo/contrato/área), sem filtrar por definição — incluindo os anexados
 * fora dos requisitos (ex.: OUTROS com nome personalizado).
 */
export function useAttachedDocs(
  targetField: string,
  targetId: string,
  refreshKey: number,
): { docs: any[]; loading: boolean; reload: () => void } {
  const [docs, setDocs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)

  const reload = () => setTick((t) => t + 1)
  const key = `${targetField}:${targetId}:${refreshKey}:${tick}`

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      if (!targetId) {
        setDocs([])
        setLoading(false)
        return
      }
      try {
        const list = await pb.collection('documents').getFullList({
          filter: `${targetField} = "${targetId}"`,
          sort: '-created',
          requestKey: null,
        })
        if (!cancelled) setDocs(list as any[])
      } catch (err) {
        console.error('Erro ao carregar documentos anexados:', err)
        if (!cancelled) setDocs([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    setLoading(true)
    load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return useMemo(() => ({ docs, loading, reload }), [docs, loading, reload])
}
