import { useEffect, useRef, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
  getCnpjRoot,
  ExportCancelledError,
  type ExportProgress,
} from '@/lib/exportDocuments'
import { getDocumentCategories, type DocumentCategory } from '@/services/document_categories'
import { getDocuments } from '@/services/documents'

interface ExportDocumentsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  documents: any[]
}

interface SupplierGroup {
  id: string
  name: string
  docs: any[]
  /** Nome de pasta comum a todas as identidades mescladas do grupo (opcional). */
  folderName?: string
}

/**
 * Agrupa os documentos por fornecedor DEDUPLICANDO pela RAIZ do CNPJ
 * (8 primeiros dígitos, sem máscara): cadastro (supplier) e usuário do portal
 * da mesma empresa podem ter CNPJs com sufixos diferentes (matriz/filial) e
 * antes entravam duas vezes na lista. Identidades sem CNPJ útil (CPF, vazio,
 * tax_id incompleto) seguem como entradas próprias, como hoje.
 */
function groupBySupplier(documents: any[]): SupplierGroup[] {
  interface Identity {
    id: string
    docs: any[]
    root: string
    hasRegistration: boolean
    registrationName: string
    fallbackName: string
  }
  const identities = new Map<string, Identity>()
  const byRoot = new Map<string, string[]>()

  const identityKey = (kind: 'supplier' | 'user', id: string) => `${kind}:${id}`

  for (const doc of documents) {
    const supplierId: string = doc.supplier || ''
    const userId: string = doc.user || ''
    const name = getSupplierName(doc)
    // Mesmo critério de antes para quem não tem identidade por id.
    const fallbackId = supplierId || userId || name
    const kind: 'supplier' | 'user' | null = supplierId ? 'supplier' : userId ? 'user' : null
    const key = kind ? identityKey(kind, kind === 'supplier' ? supplierId : userId) : fallbackId
    const root = getCnpjRoot(
      kind === 'supplier' ? doc.expand?.supplier?.tax_id : doc.expand?.user?.tax_id,
    )

    let identity = identities.get(key)
    if (!identity) {
      identity = {
        id: key,
        docs: [],
        root,
        hasRegistration: false,
        registrationName: '',
        fallbackName: name,
      }
      identities.set(key, identity)
      if (root) {
        const roots = byRoot.get(root) || []
        roots.push(key)
        byRoot.set(root, roots)
      }
    }
    if (kind === 'supplier') {
      identity.hasRegistration = true
      identity.registrationName =
        doc.expand?.supplier?.legal_name || doc.expand?.supplier?.name || name
    }
    identity.docs.push(doc)
  }

  // Mescla identidades da MESMA raiz de CNPJ numa única entrada.
  const groups: SupplierGroup[] = []
  const merged = new Set<string>()
  for (const identity of identities.values()) {
    if (merged.has(identity.id)) continue
    const rootKeys = identity.root ? byRoot.get(identity.root) || [] : []
    const members = [
      identity,
      ...rootKeys.filter((k) => k !== identity.id).map((k) => identities.get(k)!),
    ]
    for (const m of members) merged.add(m.id)

    const registration = members.find((m) => m.hasRegistration)
    // Nome da pasta/entrada: cadastro do fornecedor quando existir; senão o
    // nome do usuário (primeira identidade sem cadastro no grupo).
    const name = registration?.registrationName || members[0].fallbackName
    groups.push({
      id: identity.id,
      name,
      docs: members.flatMap((m) => m.docs),
      folderName: members.length > 1 ? name : undefined,
    })
  }
  return groups
}

function sanitizeZipName(name: string): string {
  return name.replace(/[/\\:*?"<>|]/g, '').trim() || 'fornecedores'
}

/** Categoria (módulo) de origem do documento — mesmo critério da página, via definition.category. */
function getDocCategoryId(doc: any): string {
  return doc.expand?.definition?.category || ''
}

export function ExportDocumentsDialog({
  open,
  onOpenChange,
  documents,
}: ExportDocumentsDialogProps) {
  const [selectedSupplier, setSelectedSupplier] = useState<string>('all')
  const [isExporting, setIsExporting] = useState(false)
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [categories, setCategories] = useState<DocumentCategory[]>([])
  const [selectedModules, setSelectedModules] = useState<string[]>([])
  const [allDocuments, setAllDocuments] = useState<any[]>([])
  const [loadingDocs, setLoadingDocs] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  const [cancelRequested, setCancelRequested] = useState(false)
  const cancelRequestedRef = useRef(false)

  // Carrega categorias (módulos) e TODOS os documentos quando o dialog abre,
  // para permitir exportar de vários módulos sem sair da aba atual.
  // Todos os módulos marcados por padrão (= comportamento de hoje).
  useEffect(() => {
    if (!open) return
    let active = true
    setLoadingDocs(true)
    ;(async () => {
      try {
        const [cats, allDocs] = await Promise.all([
          getDocumentCategories(),
          getDocuments('', 'user,forest_area,definition,supplier'),
        ])
        if (!active) return
        setCategories(cats)
        setSelectedModules(cats.map((c) => c.id))
        setAllDocuments(allDocs)
      } catch (err) {
        console.error('Erro ao carregar módulos/documentos para exportação:', err)
        toast.error('Erro ao carregar módulos de documentos. Usando os da aba atual.')
        if (active) {
          // Sem a lista completa, cai para os documentos da aba atual.
          setCategories([])
          setSelectedModules([])
          setAllDocuments(documents)
        }
      } finally {
        if (active) setLoadingDocs(false)
      }
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const groups = groupBySupplier(allDocuments)
  const selectedGroup =
    selectedSupplier === 'all' ? null : groups.find((g) => g.id === selectedSupplier)

  const knownCategoryIds = new Set(categories.map((c) => c.id))
  const filterByModule = (docs: any[]) => {
    if (categories.length === 0) return docs
    return docs.filter((d) => {
      const cat = getDocCategoryId(d)
      // Documento sem categoria (ou de categoria desconhecida) não é filtrável: entra sempre.
      return !cat || !knownCategoryIds.has(cat) || selectedModules.includes(cat)
    })
  }

  const baseDocs = selectedGroup ? selectedGroup.docs : groups.flatMap((g) => g.docs)
  const docsToExport = filterByModule(baseDocs)
  const modulesActive = categories.length > 0 && selectedModules.length > 0

  /** Qtde de documentos disponíveis por módulo (ajuda o usuário a decidir o que exportar). */
  const moduleCounts = new Map<string, number>()
  for (const doc of baseDocs) {
    const cat = getDocCategoryId(doc)
    if (cat && knownCategoryIds.has(cat)) {
      moduleCounts.set(cat, (moduleCounts.get(cat) || 0) + 1)
    }
  }

  const toggleModule = (id: string, checked: boolean) => {
    setSelectedModules((prev) => (checked ? [...prev, id] : prev.filter((m) => m !== id)))
  }

  const reset = () => {
    setProgress(null)
    setCancelled(false)
    setCancelRequested(false)
    cancelRequestedRef.current = false
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (isExporting) return
    if (!nextOpen) {
      setProgress(null)
      setCancelled(false)
      setCancelRequested(false)
      cancelRequestedRef.current = false
      setSelectedSupplier('all')
    }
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
      // Documentos de identidades mescladas (mesma raiz de CNPJ) caem todos na
      // mesma pasta/prefixo, com o nome do cadastro do fornecedor (ou do
      // usuário, quando não há cadastro).
      const docFolderNames = new Map<string, string>()
      for (const g of groups) {
        if (g.folderName) for (const d of g.docs) docFolderNames.set(d.id, g.folderName)
      }
      await exportDocumentsZip(docsToExport, {
        fileToken,
        singleSupplier: !!selectedGroup,
        docFolderNames,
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

  // Sem categorias carregadas (fallback), o filtro de módulos não se aplica e a
  // exportação permanece habilitada; com categorias, exige ao menos um módulo.
  const canConfirm =
    !isExporting &&
    !loadingDocs &&
    docsToExport.length > 0 &&
    (categories.length === 0 || selectedModules.length > 0)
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
                    {g.name} ({filterByModule(g.docs).length})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Módulos de documentos</Label>
            {categories.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum módulo disponível — todos os documentos serão incluídos.
              </p>
            ) : (
              <fieldset className="grid grid-cols-2 gap-2 rounded-md border p-3">
                <legend className="px-1 text-xs text-muted-foreground">
                  {selectedModules.length} de {categories.length} selecionado(s)
                </legend>
                {categories.map((c) => {
                  const checked = selectedModules.includes(c.id)
                  const count = moduleCounts.get(c.id) || 0
                  return (
                    <div key={c.id} className="flex items-center gap-2">
                      <Checkbox
                        id={`export-module-${c.id}`}
                        checked={checked}
                        onCheckedChange={(v) => toggleModule(c.id, !!v)}
                        disabled={isExporting}
                      />
                      <Label
                        htmlFor={`export-module-${c.id}`}
                        className="text-sm font-normal cursor-pointer"
                      >
                        {c.name} ({count})
                      </Label>
                    </div>
                  )
                })}
              </fieldset>
            )}
          </div>

          {loadingDocs && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Carregando documentos de todos os módulos...
            </p>
          )}

          <p className="text-sm text-muted-foreground">
            {modulesActive
              ? `${docsToExport.length} documento(s) dos módulos selecionados serão incluídos no ZIP.`
              : `${docsToExport.length} documento(s) com arquivo anexado serão incluídos no ZIP.`}
            {!selectedGroup && selectedSupplier === 'all' && (
              <> Será criada uma pasta por fornecedor.</>
            )}
          </p>
          <p className="sr-only" aria-live="polite">
            {`${docsToExport.length} documentos selecionados para exportação`}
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
