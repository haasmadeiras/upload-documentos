import { useState, useEffect, useCallback, useRef } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import { FileArchive } from 'lucide-react'
import { ExportDocumentsDialog } from '@/components/admin/ExportDocumentsDialog'
import {
  getDocuments,
  deleteDocument,
  updateDocument,
  downloadDocument,
} from '@/services/documents'
import {
  Trash2,
  FileText,
  Loader2,
  AlertTriangle,
  ExternalLink,
  Download,
  ZoomIn,
  ZoomOut,
  Maximize,
  CheckCircle2,
  X,
  Clock,
} from 'lucide-react'
import * as pdfjsLib from 'pdfjs-dist'

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.mjs',
  import.meta.url,
).toString()
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import {
  getForestAreas,
  statusVariantFor,
  ForestArea,
  FOREST_STATUS_OPTIONS,
  forestStatusLabel,
} from '@/services/forest_areas'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import pb from '@/lib/pocketbase/client'
import { useRealtime } from '@/hooks/use-realtime'
import { createSupplierOwnerCtx, supplierOwnerCell, useSupplierOwnerCtx } from '@/lib/supplierOwner'
import { useAuth } from '@/hooks/use-auth'
import { StatusBadge } from '@/components/StatusBadge'
import { Checkbox } from '@/components/ui/checkbox'
import { getDocumentCategories, DocumentCategory } from '@/services/document_categories'
import {
  FOREST_UNIFIED_PATH,
  FOREST_UNIFIED_TITLE,
  isForestCategoryName,
} from '@/lib/forestCategories'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

function PdfViewer({ url, scale }: { url: string; scale: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState(false)
  const [pdfPage, setPdfPage] = useState<any>(null)

  useEffect(() => {
    let active = true
    async function loadPdf() {
      try {
        setError(false)
        const loadingTask = pdfjsLib.getDocument(url)
        const pdf = await loadingTask.promise
        const page = await pdf.getPage(1)
        if (active) setPdfPage(page)
      } catch (err) {
        console.error('Error rendering PDF:', err)
        if (active) setError(true)
      }
    }
    loadPdf()
    return () => {
      active = false
    }
  }, [url])

  useEffect(() => {
    if (!pdfPage || !canvasRef.current) return
    let renderTask: any = null
    const render = async () => {
      try {
        const viewport = pdfPage.getViewport({ scale: 1.5 })
        const canvas = canvasRef.current
        const context = canvas?.getContext('2d')
        if (!canvas || !context) return

        canvas.height = viewport.height
        canvas.width = viewport.width

        const renderContext = {
          canvasContext: context,
          viewport: viewport,
        }

        renderTask = pdfPage.render(renderContext)
        await renderTask.promise
      } catch (err: any) {
        if (err.name !== 'RenderingCancelledException') {
          console.error(err)
        }
      }
    }
    render()
    return () => {
      if (renderTask) renderTask.cancel()
    }
  }, [pdfPage])
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-4 text-center">
        <p className="text-sm text-destructive mb-2 font-medium">Erro ao renderizar prévia.</p>
        <p className="text-xs text-muted-foreground">
          Por favor, utilize o botão de Download abaixo.
        </p>
      </div>
    )
  }

  return (
    <canvas
      ref={canvasRef}
      className="shadow-md bg-white transition-transform duration-200 ease-in-out"
      style={{
        transform: `scale(${scale})`,
        transformOrigin: 'center',
      }}
    />
  )
}

function FileViewer({ doc }: { doc: any }) {
  const [url, setUrl] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [scale, setScale] = useState(1)

  useEffect(() => {
    async function loadUrl() {
      if (!doc) return
      setLoading(true)
      setScale(1)
      try {
        const token = await pb.files.getToken()
        setUrl(pb.files.getUrl(doc, doc.file, { token }))
      } catch (err) {
        console.error('Error getting file token', err)
        setUrl(pb.files.getUrl(doc, doc.file))
      } finally {
        setLoading(false)
      }
    }
    loadUrl()
  }, [doc])

  if (loading || !url) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-2 text-muted-foreground">
        <Loader2 className="w-8 h-8 animate-spin" />
        <span className="text-sm">Carregando arquivo...</span>
      </div>
    )
  }

  const isImage = !!doc?.file?.match(/\.(jpg|jpeg|png|gif|webp)$/i)
  const isPdf = !!doc?.file?.match(/\.(pdf)$/i)
  const canZoom = isImage || isPdf

  return (
    <div className="relative w-full h-full flex flex-col bg-slate-100 overflow-hidden">
      {canZoom && (
        <div className="absolute top-2 right-2 z-10 flex gap-1 bg-background/90 p-1 rounded-md shadow-sm border backdrop-blur-sm">
          <Button
            variant="ghost"
            size="icon"
            className="w-8 h-8"
            onClick={() => setScale((s) => Math.max(s - 0.1, 0.1))}
          >
            <ZoomOut className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="icon" className="w-8 h-8" onClick={() => setScale(1)}>
            <Maximize className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="w-8 h-8"
            onClick={() => setScale((s) => Math.min(s + 0.1, 3))}
          >
            <ZoomIn className="w-4 h-4" />
          </Button>
        </div>
      )}

      <div className="flex-1 overflow-auto p-4 flex items-center justify-center relative bg-slate-100">
        <div className="min-h-full min-w-full flex items-center justify-center">
          {isImage ? (
            <img
              src={url}
              alt="Documento"
              className="shadow-md bg-white transition-transform duration-200 ease-in-out max-w-full max-h-full object-contain"
              style={{
                transform: `scale(${scale})`,
                transformOrigin: 'center',
              }}
            />
          ) : isPdf ? (
            <PdfViewer url={url} scale={scale} />
          ) : (
            <div className="flex flex-col items-center justify-center h-full p-4 text-center m-auto">
              <p className="text-sm text-destructive mb-2 font-medium">
                Erro ao renderizar prévia.
              </p>
              <p className="text-xs text-muted-foreground">
                Por favor, utilize o botão de Download abaixo.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Converte a data (com 'T' ou espaço, formato PocketBase) em Date válida ou null. */
function parseExpiry(value?: string | null): Date | null {
  if (!value) return null
  const d = new Date(String(value).replace(' ', 'T'))
  return isNaN(d.getTime()) ? null : d
}

/** Célula de vencimento: data formatada + destaque quando vencido/próximo. */
function ExpiryCell({ date }: { date?: string | null }) {
  const d = parseExpiry(date)
  if (!d) return <span className="text-muted-foreground">Sem vencimento</span>

  const label = d.toLocaleDateString('pt-BR')
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const diffDays = Math.round((day.getTime() - today.getTime()) / DAY_MS)

  if (diffDays < 0) {
    return (
      <Badge
        variant="outline"
        className="bg-orange-50 text-orange-600 border-orange-200 gap-1.5 font-medium"
      >
        <AlertTriangle className="w-3.5 h-3.5" aria-hidden /> {label} (vencido)
      </Badge>
    )
  }
  if (diffDays <= 30) {
    return (
      <Badge
        variant="outline"
        className="bg-amber-50 text-amber-600 border-amber-200 gap-1.5 font-medium"
      >
        <Clock className="w-3.5 h-3.5" aria-hidden /> {label}{' '}
        {diffDays === 0 ? '(vence hoje)' : `(vence em ${diffDays} dia${diffDays === 1 ? '' : 's'})`}
      </Badge>
    )
  }
  return <span className="text-sm font-medium">{label}</span>
}

export default function AdminCategoryDocuments({ unified = false }: { unified?: boolean }) {
  const { categoryId } = useParams()
  const location = useLocation()
  const { user } = useAuth()
  const [documents, setDocuments] = useState<any[]>([])
  const [categories, setCategories] = useState<DocumentCategory[] | null>(null)
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [forestAreas, setForestAreas] = useState<ForestArea[]>([])

  const [selectedSupplier, setSelectedSupplier] = useState<string>('all')
  const [selectedForest, setSelectedForest] = useState<string>('all')
  const [selectedForestStatus, setSelectedForestStatus] = useState<string>('all')
  const [loading, setLoading] = useState(true)

  // Batch actions state
  const [selectedDocs, setSelectedDocs] = useState<string[]>([])
  const [bulkLoading, setBulkLoading] = useState(false)
  const [bulkRejectOpen, setBulkRejectOpen] = useState(false)
  const [bulkRejectReason, setBulkRejectReason] = useState('')

  // Review Modal State
  const [selectedDoc, setSelectedDoc] = useState<any>(null)
  const [selectedStatus, setSelectedStatus] = useState<string>('')
  /** Resolvedor do FORNECEDOR (cadastro > grupo corporativo/raiz do CNPJ > usuário). */
  const owner = useSupplierOwnerCtx()
  const [rejectionReason, setRejectionReason] = useState('')
  const [expirationDate, setExpirationDate] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [manualData, setManualData] = useState({
    cnpj: '',
    razao_social: '',
    issuance_date: '',
  })

  const canReview = user?.role === 'Admin' || user?.role === 'Colaborador'

  const loadData = useCallback(async () => {
    try {
      const [docs, sup, forest, cats] = await Promise.all([
        getDocuments('', 'user,forest_area,definition,supplier'),
        pb.collection('users').getFullList({ filter: 'role="Fornecedor"' }),
        getForestAreas(),
        getDocumentCategories(),
      ])
      // Modo unificado: Floresta + Matrícula. Senão, apenas a categoria da rota.
      const allowedCategoryIds = unified
        ? cats.filter((c) => isForestCategoryName(c.name)).map((c) => c.id)
        : categoryId
          ? [categoryId]
          : null
      const categoryDocs = allowedCategoryIds
        ? docs.filter((d) => allowedCategoryIds.includes(d.expand?.definition?.category as string))
        : docs
      setCategories(cats)
      setDocuments(categoryDocs)
      setSuppliers(sup)
      setForestAreas(forest)
    } finally {
      setLoading(false)
    }
  }, [categoryId, unified])

  useEffect(() => {
    loadData()
  }, [loadData])

  useRealtime('documents', loadData)

  // Reset modal state on select
  useEffect(() => {
    if (selectedDoc) {
      setRejectionReason(selectedDoc.rejection_reason || '')
      setSelectedStatus(selectedDoc.status || 'Pending')
      // A data do PocketBase pode vir com espaço ("2027-12-31 12:00:00.000Z"):
      // normaliza para 'T' antes de extrair o AAAA-MM-DD do input de data.
      const rawExp = selectedDoc.expiration_date || ''
      setExpirationDate(rawExp ? String(rawExp).replace(' ', 'T').split('T')[0] : '')
      const ex = selectedDoc.analysis_log?.extracted || {}
      setManualData({
        cnpj: ex.cnpj || '',
        razao_social: ex.razao_social || ex.razaoSocial || '',
        issuance_date: ex.issuance_date || ex.data_emissao || ex.dataEmissao || '',
      })
    }
  }, [selectedDoc])

  const handleDelete = async (id: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este documento?')) return
    try {
      await deleteDocument(id)
      toast.success('Documento excluído com sucesso')
    } catch (error) {
      console.error(error)
      toast.error('Erro ao excluir documento')
    }
  }

  const handleUpdateStatus = async () => {
    if (!selectedDoc) return
    const requiresReason =
      selectedStatus === 'Rejected' || selectedStatus === 'Aguardando Aprovação'
    if (requiresReason && !rejectionReason.trim()) {
      toast.error('Por favor, informe o motivo.')
      return
    }

    try {
      setActionLoading(true)

      const currentLog = selectedDoc.analysis_log || {}
      const updatedLog = {
        ...currentLog,
        extracted: {
          ...currentLog.extracted,
          ...manualData,
        },
      }

      await updateDocument(selectedDoc.id, {
        status: selectedStatus,
        rejection_reason: requiresReason ? rejectionReason : '',
        expiration_date: expirationDate ? new Date(expirationDate).toISOString() : null,
        analysis_log: updatedLog,
      })
      toast.success('Status do documento atualizado com sucesso!')
      setSelectedDoc(null)
    } catch (err) {
      console.error(err)
      toast.error('Erro ao atualizar status do documento')
    } finally {
      setActionLoading(false)
    }
  }

  const filteredDocs = documents.filter((d) => {
    // Mesmo critério da coluna Fornecedor: o filtro casa pelo dono comercial
    // resolvido (cadastro direto ou pela raiz de CNPJ do usuário do upload),
    // não por quem anexou o arquivo.
    const docSupplier = d.supplier || ''
    let matchSupplier = selectedSupplier === 'all' || docSupplier === selectedSupplier
    if (!matchSupplier && docSupplier === '' && selectedSupplier !== 'all') {
      const label = supplierOwnerCell(d, owner)
      const supplierName = owner.byId.get(selectedSupplier)
      const name = supplierName ? supplierName.legal_name || supplierName.name : ''
      matchSupplier = !!name && label === name
    }
    const matchForest = selectedForest === 'all' || d.forest_area === selectedForest
    // Status da fazenda: mesmo mecanismo da coluna "Status da Floresta" —
    // o status da forest_area vinculada ao documento.
    let matchForestStatus = selectedForestStatus === 'all'
    if (!matchForestStatus) {
      const faId = d.forest_area || ''
      const fa = faId ? forestAreas.find((f) => f.id === faId) : undefined
      matchForestStatus = !!fa && (fa.status || '') === selectedForestStatus
    }
    return matchSupplier && matchForest && matchForestStatus
  })

  const allSelected = filteredDocs.length > 0 && selectedDocs.length === filteredDocs.length
  const someSelected = selectedDocs.length > 0 && selectedDocs.length < filteredDocs.length

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedDocs(filteredDocs.map((d) => d.id))
    } else {
      setSelectedDocs([])
    }
  }

  const handleSelectOne = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedDocs((prev) => [...prev, id])
    } else {
      setSelectedDocs((prev) => prev.filter((docId) => docId !== id))
    }
  }

  const handleBulkApprove = async () => {
    try {
      setBulkLoading(true)
      await Promise.all(
        selectedDocs.map((id) =>
          updateDocument(id, {
            status: 'Approved',
          }),
        ),
      )
      toast.success(`${selectedDocs.length} documentos aprovados com sucesso!`)
      setSelectedDocs([])
    } catch (err) {
      console.error(err)
      toast.error('Erro ao aprovar documentos selecionados')
    } finally {
      setBulkLoading(false)
    }
  }

  const handleBulkReject = async () => {
    if (!bulkRejectReason.trim()) {
      toast.error('Por favor, informe o motivo para rejeição.')
      return
    }
    try {
      setBulkLoading(true)
      await Promise.all(
        selectedDocs.map((id) =>
          updateDocument(id, {
            status: 'Rejected',
            rejection_reason: bulkRejectReason,
          }),
        ),
      )
      toast.success(`${selectedDocs.length} documentos rejeitados com sucesso!`)
      setSelectedDocs([])
      setBulkRejectOpen(false)
      setBulkRejectReason('')
    } catch (err) {
      console.error(err)
      toast.error('Erro ao rejeitar documentos selecionados')
    } finally {
      setBulkLoading(false)
    }
  }

  // Rotas antigas de uma categoria de floresta (Floresta ou Matrícula) vão para a página unificada.
  const routedCategory = categories?.find((c) => c.id === categoryId)
  if (!unified && routedCategory && isForestCategoryName(routedCategory.name)) {
    return <Navigate to={`${FOREST_UNIFIED_PATH}${location.search}`} replace />
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            {unified ? FOREST_UNIFIED_TITLE : 'Gestão de Documentos'}
          </h1>
          <p className="text-muted-foreground">Análise, aprovação e controle de requisitos</p>
        </div>

        <div className="flex gap-2">
          <Button onClick={() => setExportOpen(true)}>
            <FileArchive className="w-4 h-4 mr-2" aria-hidden="true" />
            Exportar Documentos
          </Button>
        </div>

        <div className="flex gap-4 items-center bg-muted/50 p-3 rounded-lg border">
          <div className="space-y-1">
            <Label className="text-xs">Filtrar por Fornecedor</Label>
            <Select value={selectedSupplier} onValueChange={setSelectedSupplier}>
              <SelectTrigger className="w-[200px] bg-background">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {suppliers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name || s.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Status da Fazenda</Label>
            <Select value={selectedForestStatus} onValueChange={setSelectedForestStatus}>
              <SelectTrigger className="w-[200px] bg-background">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {FOREST_STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {forestStatusLabel(s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Filtrar por Área Florestal</Label>
            <Select value={selectedForest} onValueChange={setSelectedForest}>
              <SelectTrigger className="w-[200px] bg-background">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {forestAreas.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[40px] text-center">
                <Checkbox
                  checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={handleSelectAll}
                  aria-label="Selecionar todos"
                />
              </TableHead>
              <TableHead>Documento</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Fornecedor</TableHead>
              <TableHead>Área Florestal</TableHead>
              <TableHead>Status da Floresta</TableHead>
              <TableHead>Data de Envio</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead className="w-[180px] text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8">
                  Carregando...
                </TableCell>
              </TableRow>
            )}
            {!loading && filteredDocs.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8">
                  Nenhum registro encontrado
                </TableCell>
              </TableRow>
            )}
            {filteredDocs.map((doc) => (
              <TableRow key={doc.id} className={selectedDocs.includes(doc.id) ? 'bg-muted/50' : ''}>
                <TableCell className="text-center">
                  <Checkbox
                    checked={selectedDocs.includes(doc.id)}
                    onCheckedChange={(checked) => handleSelectOne(doc.id, !!checked)}
                    aria-label={`Selecionar ${doc.title}`}
                  />
                </TableCell>
                <TableCell className="font-medium">
                  {doc.title || doc.expand?.definition?.name}
                </TableCell>
                <TableCell>
                  <StatusBadge status={doc.status} />
                </TableCell>
                <TableCell>{supplierOwnerCell(doc, owner)}</TableCell>
                <TableCell>
                  {(() => {
                    const faId = doc.forest_area
                    if (!faId) return <span className="text-muted-foreground">-</span>
                    const fa = forestAreas.find((f) => f.id === faId)
                    return fa?.name || doc.expand?.forest_area?.name || '-'
                  })()}
                </TableCell>
                <TableCell>
                  {(() => {
                    const faId = doc.forest_area
                    if (!faId) return <span className="text-muted-foreground">-</span>
                    const fa = forestAreas.find((f) => f.id === faId)
                    return fa ? (
                      <Badge variant={statusVariantFor(fa.status)}>{fa.status || '—'}</Badge>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )
                  })()}
                </TableCell>
                <TableCell>{new Date(doc.created).toLocaleDateString()}</TableCell>
                <TableCell>
                  <ExpiryCell date={doc.expiration_date} />
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-2">
                    {canReview && (
                      <Button variant="outline" size="sm" onClick={() => setSelectedDoc(doc)}>
                        <FileText className="w-4 h-4 mr-2" />
                        Revisar
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => handleDelete(doc.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Floating Batch Actions Toolbar */}
      {selectedDocs.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-popover border shadow-lg rounded-full px-4 py-3 flex items-center gap-4 z-50 animate-in slide-in-from-bottom-5">
          <span className="text-sm font-medium bg-muted px-2 py-1 rounded-full">
            {selectedDocs.length} selecionado(s)
          </span>
          <div className="w-px h-6 bg-border" />
          <Button
            variant="outline"
            size="sm"
            className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 border-emerald-200"
            onClick={handleBulkApprove}
            disabled={bulkLoading}
          >
            <CheckCircle2 className="w-4 h-4 mr-2" />
            Aprovar Selecionados
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/20"
            onClick={() => setBulkRejectOpen(true)}
            disabled={bulkLoading}
          >
            <X className="w-4 h-4 mr-2" />
            Rejeitar Selecionados
          </Button>
        </div>
      )}

      {/* Bulk Reject Dialog */}
      <Dialog open={bulkRejectOpen} onOpenChange={setBulkRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rejeitar {selectedDocs.length} Documentos</DialogTitle>
            <DialogDescription>
              Informe o motivo para a rejeição destes documentos. O motivo será o mesmo para todos.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>Motivo da Rejeição</Label>
              <textarea
                placeholder="Ex: Documentos ilegíveis ou vencidos..."
                value={bulkRejectReason}
                onChange={(e) => setBulkRejectReason(e.target.value)}
                className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <Button
              variant="outline"
              onClick={() => setBulkRejectOpen(false)}
              disabled={bulkLoading}
            >
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleBulkReject} disabled={bulkLoading}>
              Confirmar Rejeição
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Export Documents Dialog */}
      <ExportDocumentsDialog open={exportOpen} onOpenChange={setExportOpen} documents={documents} />

      {/* Review Dialog */}
      <Dialog open={!!selectedDoc} onOpenChange={(open) => !open && setSelectedDoc(null)}>
        <DialogContent className="max-w-7xl w-[95vw] h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
          <DialogHeader className="p-6 pb-4 border-b shrink-0 bg-background z-10">
            <DialogTitle className="text-xl font-bold">Revisão de Documento</DialogTitle>
            <DialogDescription className="text-base text-foreground mt-1">
              Upload: {selectedDoc?.title || selectedDoc?.expand?.definition?.name}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_550px]">
            {/* Preview Panel */}
            <div className="bg-muted/30 border-b lg:border-b-0 lg:border-r relative p-4 flex flex-col h-full min-h-0 overflow-hidden">
              <div className="flex justify-between items-center mb-2 shrink-0">
                <h3 className="text-sm font-medium">Visualização do Arquivo</h3>
                <div className="flex gap-2">
                  {selectedDoc && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={async () => {
                          try {
                            const token = await pb.files.getToken()
                            const url = pb.files.getUrl(selectedDoc, selectedDoc.file, { token })
                            window.open(url, '_blank')
                          } catch (e) {
                            window.open(pb.files.getUrl(selectedDoc, selectedDoc.file), '_blank')
                          }
                        }}
                      >
                        <ExternalLink className="w-4 h-4 mr-2" />
                        Abrir em Nova Aba
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={async () => {
                          try {
                            const token = await pb.files.getToken()
                            const url = pb.files.getUrl(selectedDoc, selectedDoc.file, { token })

                            const response = await fetch(url)
                            const blob = await response.blob()
                            const downloadUrl = window.URL.createObjectURL(blob)
                            const a = document.createElement('a')
                            a.href = downloadUrl
                            a.download = selectedDoc.file
                            document.body.appendChild(a)
                            a.click()
                            window.URL.revokeObjectURL(downloadUrl)
                            document.body.removeChild(a)
                          } catch (e) {
                            downloadDocument(selectedDoc)
                          }
                        }}
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Download
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {selectedDoc && (
                <div className="flex-1 border rounded-md overflow-hidden bg-white relative min-h-0">
                  <FileViewer doc={selectedDoc} />
                </div>
              )}
            </div>

            {/* Actions & AI Analysis Panel */}
            <div className="flex flex-col h-full bg-background overflow-hidden">
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h4 className="text-sm text-muted-foreground mb-1">Status Atual</h4>
                      <StatusBadge status={selectedDoc?.status || ''} />
                    </div>
                    <div>
                      <h4 className="text-sm text-muted-foreground mb-1">Data de Envio</h4>
                      <p className="text-sm font-medium">
                        {selectedDoc ? new Date(selectedDoc.created).toLocaleDateString() : '-'}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm text-muted-foreground mb-1">Vencimento Registrado</h4>
                    {selectedDoc?.expiration_date ? (
                      <p className="text-sm font-medium">
                        {parseExpiry(selectedDoc.expiration_date)?.toLocaleDateString('pt-BR') ||
                          '-'}
                      </p>
                    ) : (
                      <p className="text-sm text-muted-foreground italic">
                        Nenhum vencimento vinculado no envio
                      </p>
                    )}
                  </div>

                  <div>
                    <h4 className="text-sm text-muted-foreground mb-1">Fornecedor Responsável</h4>
                    <p className="text-sm font-bold uppercase">
                      {selectedDoc ? supplierOwnerCell(selectedDoc, owner) : '-'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-6 pt-4 border-t bg-muted/10 shrink-0 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Atualizar Status</Label>
                    <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Pending">Pendente</SelectItem>
                        <SelectItem value="Approved">Aprovado</SelectItem>
                        <SelectItem value="Rejected">Rejeitado</SelectItem>
                        <SelectItem value="Aguardando Aprovação">Aguardando Aprovação</SelectItem>
                        <SelectItem value="Vencido">Vencido</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="review-expiration">Data de Validade (Opcional)</Label>
                    <Input
                      id="review-expiration"
                      type="date"
                      value={expirationDate}
                      onChange={(e) => setExpirationDate(e.target.value)}
                      className="h-10"
                    />
                    <p className="text-xs text-muted-foreground">
                      Preenchido com o vencimento registrado no envio. Deixe vazio se o documento
                      não tem validade.
                    </p>
                  </div>
                </div>

                {(selectedStatus === 'Rejected' || selectedStatus === 'Aguardando Aprovação') && (
                  <div className="space-y-2 animate-fade-in-up">
                    <Label className="text-destructive font-medium">Motivo</Label>
                    <textarea
                      placeholder="Descreva claramente o motivo para orientar o fornecedor..."
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    />
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => setSelectedDoc(null)}
                    disabled={actionLoading}
                  >
                    Cancelar
                  </Button>
                  <Button className="w-full" onClick={handleUpdateStatus} disabled={actionLoading}>
                    Salvar Alterações
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
