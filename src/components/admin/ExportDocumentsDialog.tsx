import { useRef, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Loader2, FileArchive } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  exportDocumentsZip,
  getSupplierName,
  ExportCancelledError,
  type ExportProgress,
} from '@/lib/exportDocuments'

interface ExportDocumentsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  documents: any[]
}

interface SupplierGroup {
  id: string
  name: string
  docs: any[]
}

function groupBySupplier(documents: any[]): SupplierGroup[] {
  const groups = new Map<string, SupplierGroup>()
  for (const doc of documents) {
    const name = getSupplierName(doc)
    // O "fornecedor" do documento é o usuário dono do upload (mesmo critério
    // do filtro "Filtrar por Fornecedor" da página, que compara com doc.user).
    const key = doc.user || doc.supplier || name
    const group = groups.get(key)
    if (group) {
      group.docs.push(doc)
    } else {
      groups.set(key, { id: key, name, docs: [doc] })
    }
  }
  return Array.from(groups.values())
}

function sanitizeZipName(name: string): string {
  return name.replace(/[/\\:*?"<>|]/g, '').trim() || 'fornecedores'
}

export function ExportDocumentsDialog({
  open,
  onOpenChange,
  documents,
}: ExportDocumentsDialogProps) {
  const [selectedSupplier, setSelectedSupplier] = useState<string>('all')
  const [isExporting, setIsExporting] = useState(false)
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [cancelled, setCancelled] = useState(false)
  const [cancelRequested, setCancelRequested] = useState(false)
  const cancelRequestedRef = useRef(false)

  const groups = groupBySupplier(documents)
  const selectedGroup =
    selectedSupplier === 'all' ? null : groups.find((g) => g.id === selectedSupplier)
  const docsToExport = selectedGroup ? selectedGroup.docs : groups.flatMap((g) => g.docs)

  const reset = () => {
    setProgress(null)
    setCancelled(false)
    setCancelRequested(false)
    cancelRequestedRef.current = false
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (isExporting) return
    if (!nextOpen) reset()
    setSelectedSupplier('all')
    onOpenChange(nextOpen)
  }

  const handleExport = async () => {
    if (isExporting || docsToExport.length === 0) return
    setIsExporting(true)
    setCancelled(false)
    setCancelRequested(false)
    cancelRequestedRef.current = false
    setProgress({ percent: 0, message: 'Preparando exportação...' })
    try {
      const fileToken = await pb.files.getToken()
      await exportDocumentsZip(docsToExport, {
        fileToken,
        singleSupplier: !!selectedGroup,
        onProgress: setProgress,
        shouldCancel: () => cancelRequestedRef.current,
      })
      toast.success(
        selectedGroup
          ? `ZIP dos documentos de ${selectedGroup.name} baixado com sucesso.`
          : 'ZIP com a pasta de cada fornecedor baixado com sucesso.',
      )
      reset()
      setSelectedSupplier('all')
      onOpenChange(false)
    } catch (err) {
      if (err instanceof ExportCancelledError) {
        setCancelled(true)
      } else {
        console.error('Erro ao exportar documentos', err)
        toast.error(
          err instanceof Error ? err.message : 'Erro ao exportar documentos. Tente novamente.',
        )
      }
    } finally {
      setIsExporting(false)
      setCancelRequested(false)
      cancelRequestedRef.current = false
    }
  }

  const handleCancel = () => {
    if (isExporting) {
      setCancelRequested(true)
      cancelRequestedRef.current = true
    } else {
      handleOpenChange(false)
    }
  }

  const canConfirm = !isExporting && docsToExport.length > 0
  const percent = progress?.percent ?? 0

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Exportar Documentos</DialogTitle>
          <DialogDescription>
            Gera um arquivo ZIP com os documentos nomeados no formato
            FORNECEDOR_ARQUIVO_VCTO_STATUS.
            {!selectedGroup && selectedSupplier === 'all'
              ? ' Ao exportar todos, cada fornecedor terá sua própria pasta dentro do ZIP.'
              : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="export-supplier">Fornecedor</Label>
            <Select
              value={selectedSupplier}
              onValueChange={setSelectedSupplier}
              disabled={isExporting}
            >
              <SelectTrigger id="export-supplier" className="bg-background">
                <SelectValue placeholder="Selecione o fornecedor" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os fornecedores ({groups.length})</SelectItem>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name} ({g.docs.length})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <p className="text-sm text-muted-foreground">
            {docsToExport.length} documento(s) com arquivo anexado serão incluídos no ZIP.
            {!selectedGroup && selectedSupplier === 'all' && (
              <> Será criada uma pasta por fornecedor.</>
            )}
          </p>

          {cancelled && <p className="text-sm text-muted-foreground">Exportação cancelada.</p>}

          {isExporting && (
            <div className="space-y-2" role="status" aria-live="polite" aria-atomic="true">
              <div className="flex items-center gap-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{progress?.message || 'Preparando...'}</span>
                <span className="ml-auto font-medium tabular-nums">{percent}%</span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progresso da exportação"
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={handleCancel} disabled={cancelRequested}>
            {isExporting ? 'Cancelar' : 'Fechar'}
          </Button>
          <Button type="button" onClick={handleExport} disabled={!canConfirm}>
            {isExporting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                Exportando...
              </>
            ) : (
              <>
                <FileArchive className="mr-2 h-4 w-4" aria-hidden="true" />
                Exportar
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
