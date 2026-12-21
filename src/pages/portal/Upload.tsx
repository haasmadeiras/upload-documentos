import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  FileText,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Eye,
  FileCheck2,
  Clock,
  XCircle,
  FileWarning,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Progress } from '@/components/ui/progress'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/hooks/use-auth'
import { FileUploader } from '@/components/FileUploader'
import { createDocument, updateDocument } from '@/services/documents'
import type { ForestArea } from '@/services/forest_areas'
import { extractDocumentText } from '@/lib/extractPdfText'
import { useRealtime } from '@/hooks/use-realtime'
import { extractFieldErrors, getErrorMessage } from '@/lib/pocketbase/errors'
import { cn } from '@/lib/utils'

export default function PortalUpload() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()

  const [definition, setDefinition] = useState<any>(null)
  const [existingDoc, setExistingDoc] = useState<any>(null)
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [validating, setValidating] = useState(false)
  const [progressValue, setProgressValue] = useState(0)
  const [isReuploading, setIsReuploading] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  // Módulo Floresta: seleção da área florestal do próprio fornecedor é
  // OBRIGATÓRIA antes de enviar (a lista mostra só as florestas dele).
  const [forestOptions, setForestOptions] = useState<ForestArea[]>([])
  const [forestLoading, setForestLoading] = useState(false)
  const [selectedForestId, setSelectedForestId] = useState('')
  const [forestTouched, setForestTouched] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const validatingRef = useRef(false)
  const resultShownRef = useRef<string | null>(null)

  // Definição "OUTROS": permite nome personalizado e vencimento livre.
  const isOutros = ((definition?.name as string) || '').trim().toUpperCase() === 'OUTROS'
  const [customName, setCustomName] = useState('')
  const [customExpiration, setCustomExpiration] = useState('')

  // Documento da categoria Floresta (a definição vem com a categoria expandida).
  const definitionCategory = ((definition?.expand?.category?.name as string) || '')
    .trim()
    .toLowerCase()
  const isForestDoc = definitionCategory.startsWith('floresta')

  useEffect(() => {
    validatingRef.current = validating
  }, [validating])

  // Carrega as florestas vinculadas ao fornecedor (vínculo direto no cadastro
  // ou pelo próprio usuário do portal). INATIVAS ficam de fora da lista.
  useEffect(() => {
    if (!user || !isForestDoc) return
    let cancelled = false
    setForestLoading(true)
    ;(async () => {
      try {
        const filter = user.supplier
          ? `(supplier = "${user.supplier}" || user = "${user.id}")`
          : `user = "${user.id}"`
        const list = await pb
          .collection('forest_areas')
          .getFullList({ filter, sort: 'name', requestKey: null })
        if (!cancelled)
          setForestOptions(
            (list as unknown as ForestArea[]).filter(
              (f) => f.status !== 'INATIVA' && f.is_active !== false,
            ),
          )
      } catch (err) {
        console.error('Erro ao carregar áreas florestais do fornecedor:', err)
      } finally {
        if (!cancelled) setForestLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user?.id, user?.supplier, isForestDoc])

  useEffect(() => {
    if (!validating || !existingDoc) return
    const pollInterval = setInterval(async () => {
      try {
        const doc = await pb.collection('documents').getOne(existingDoc.id, { requestKey: null })
        if (doc.status !== 'Pending') {
          loadData()
        }
      } catch {
        /* intentionally ignored */
      }
    }, 5000)
    return () => clearInterval(pollInterval)
  }, [validating, existingDoc])

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>
    if (validating) {
      setProgressValue(0)
      interval = setInterval(() => {
        setProgressValue((prev) => {
          if (prev >= 90) return prev
          return prev + Math.random() * 15
        })
      }, 800)
    } else if (progressValue > 0) {
      setProgressValue(100)
      const timeout = setTimeout(() => setProgressValue(0), 1500)
      return () => clearTimeout(timeout)
    }
    return () => clearInterval(interval)
  }, [validating])

  const loadData = async () => {
    if (!user || !id) return
    try {
      const def = await pb.collection('document_definitions').getOne(id, { requestKey: null })
      setDefinition(def)

      const docs = await pb.collection('documents').getFullList({
        filter: `user = "${user.id}" && definition = "${id}"`,
        sort: '-created',
        limit: 1,
        requestKey: null,
      })

      if (docs.length > 0) {
        setExistingDoc(docs[0])
        // Reenvio: mantém a floresta já vinculada ao documento.
        setSelectedForestId(docs[0].forest_area || '')
        setForestTouched(false)
        // Reenvio de OUTROS: pré-preenche o nome personalizado já salvo.
        // (isOutros do escopo estaria defasado aqui — usa o def recém-carregado.)
        const defIsOutros = ((def.name as string) || '').trim().toUpperCase() === 'OUTROS'
        setCustomName(
          defIsOutros && docs[0].title && docs[0].title !== def.name ? docs[0].title : '',
        )

        if (docs[0].status === 'Pending') {
          if (resultShownRef.current !== docs[0].id) setValidating(true)
        } else if (validatingRef.current && resultShownRef.current !== docs[0].id) {
          resultShownRef.current = docs[0].id
          setValidating(false)

          if (docs[0].status === 'Rejected' || docs[0].status === 'Vencido') {
            toast.error('O documento foi rejeitado pela análise.', {
              description:
                docs[0].rejection_reason ||
                'Documento rejeitado. Por favor, verifique os dados e tente novamente.',
            })
          } else if (docs[0].status === 'Approved') {
            toast.success('Documento analisado e aceito com sucesso!')
            setTimeout(() => navigate('/portal/contratados'), 1500)
          } else {
            toast.info('Documento encaminhado para análise manual.', {
              description: 'Nossa equipe irá revisar o documento em breve.',
            })
          }
        }

        setIsReuploading(false)
        setFile(null)
      }
    } catch (err) {
      console.error(err)
      toast.error('Erro ao carregar os dados.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setCustomName('')
    setCustomExpiration('')
    setSelectedForestId('')
    setForestTouched(false)
    loadData()
  }, [user, id])

  useRealtime('documents', () => {
    loadData()
  })

  const handleSubmit = async () => {
    if (!file || !user || !definition) return
    if (isForestDoc && !selectedForestId) {
      setForestTouched(true)
      toast.error('Selecione a área florestal antes de enviar o documento.')
      return
    }

    setSubmitting(true)
    setValidating(true)
    resultShownRef.current = null
    try {
      const extraction = await extractDocumentText(file)

      const formData = new FormData()
      // OUTROS: usa o nome personalizado quando informado; senão mantém "OUTROS".
      formData.append('title', isOutros && customName.trim() ? customName.trim() : definition.name)
      formData.append('file', file)
      formData.append('user', user.id)
      formData.append('definition', definition.id)
      formData.append('status', 'Pending')
      formData.append('extraction_method', extraction.method)
      formData.append('extracted_text', extraction.text)
      if (user.supplier) {
        formData.append('supplier', user.supplier)
      }
      // Floresta escolhida: obrigatória para documentos do módulo Floresta.
      if (isForestDoc && selectedForestId) {
        formData.append('forest_area', selectedForestId)
      }
      // OUTROS: vencimento definido livremente pelo usuário.
      if (isOutros && customExpiration) {
        formData.append('expiration_date', `${customExpiration} 12:00:00.000Z`)
      }

      let savedId: string
      if (existingDoc) {
        const updated = await updateDocument(existingDoc.id, formData)
        savedId = updated.id
      } else {
        const created = await createDocument(formData)
        savedId = created.id
      }

      setFile(null)

      // O hook de análise roda de forma síncrona no create/update, então ao
      // retornar o registro seu status já é final. Buscamos por id com
      // requestKey: null (desativa o auto-cancelamento do PocketBase, que estava
      // cancelando os reloads concorrentes de realtime/poll e travando o loading)
      // e tratamos o resultado aqui, sem depender de outra chamada concorrente.
      const fresh = await pb.collection('documents').getOne(savedId, { requestKey: null })
      resultShownRef.current = fresh.id
      setExistingDoc(fresh)
      setIsReuploading(false)

      if (fresh.status === 'Pending') {
        // Caso raro: análise ainda em andamento. Mantém o loading; o poll (agora
        // com existingDoc definido) assume a atualização.
        resultShownRef.current = null
        setValidating(true)
      } else {
        setValidating(false)
        if (fresh.status === 'Rejected' || fresh.status === 'Vencido') {
          toast.error('O documento foi rejeitado pela análise.', {
            description:
              fresh.rejection_reason ||
              'Documento rejeitado. Por favor, verifique os dados e tente novamente.',
          })
        } else if (fresh.status === 'Approved') {
          toast.success('Documento analisado e aceito com sucesso!')
          setTimeout(() => navigate('/portal/contratados'), 1500)
        } else {
          toast.info('Documento encaminhado para análise manual.', {
            description: 'Nossa equipe irá revisar o documento em breve.',
          })
        }
      }
    } catch (err: any) {
      console.error(err)
      const fieldErrors = extractFieldErrors(err)
      const errorFields = Object.keys(fieldErrors)
      if (errorFields.length > 0) {
        toast.error('Erro de validação', {
          description: errorFields.map((f) => `${f}: ${fieldErrors[f]}`).join('\n'),
        })
      } else {
        toast.error('Erro ao enviar documento.', {
          description: getErrorMessage(err),
        })
      }
      setValidating(false)
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!definition) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        Definição de documento não encontrada.
      </div>
    )
  }

  const isErrorState = existingDoc?.status === 'Rejected' || existingDoc?.status === 'Vencido'
  const isApproved = existingDoc?.status === 'Approved'
  const isPending =
    existingDoc?.status === 'Pending' || existingDoc?.status === 'Aguardando Aprovação'

  const fileUrl = existingDoc
    ? `${import.meta.env.VITE_POCKETBASE_URL}/api/files/${existingDoc.collectionId}/${existingDoc.id}/${existingDoc.file}?token=${pb.authStore.token}`
    : ''

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Enviar Documento</h1>
          <p className="text-muted-foreground">Anexe o arquivo para o requisito selecionado.</p>
        </div>
      </div>

      {existingDoc && (
        <Card
          className={cn(
            'overflow-hidden transition-colors border-l-4',
            isErrorState
              ? 'border-l-rose-500 bg-rose-50/50'
              : isApproved
                ? 'border-l-emerald-500 bg-emerald-50/50'
                : existingDoc.status === 'Aguardando Aprovação'
                  ? 'border-l-blue-500 bg-blue-50/50'
                  : 'border-l-amber-500 bg-amber-50/50',
          )}
        >
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  {isApproved && <FileCheck2 className="w-5 h-5 text-emerald-600" />}
                  {isErrorState && <XCircle className="w-5 h-5 text-rose-600" />}
                  {existingDoc.status === 'Aguardando Aprovação' && (
                    <Clock className="w-5 h-5 text-blue-600" />
                  )}
                  {existingDoc.status === 'Pending' && <Clock className="w-5 h-5 text-amber-600" />}
                  Status Atual: {existingDoc.status}
                </CardTitle>
                <CardDescription className="mt-1">
                  Enviado em {new Date(existingDoc.created).toLocaleDateString('pt-BR')}
                </CardDescription>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setPreviewOpen(true)
                  }}
                >
                  <Eye className="w-4 h-4" />
                  Visualizar
                </Button>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept={definition.allowed_formats?.replace(/\s/g, '') || '.pdf,.jpg,.jpeg,.png'}
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      setFile(e.target.files[0])
                      setIsReuploading(true)
                    }
                  }}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  className="gap-2 cursor-pointer"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    fileInputRef.current?.click()
                  }}
                >
                  <FileText className="w-4 h-4" />
                  Reenviar Documento
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {existingDoc.status === 'Aguardando Aprovação' && (
              <Alert className="bg-blue-50 border-blue-500 text-blue-900 shadow-sm">
                <AlertCircle className="h-5 w-5 text-blue-600" />
                <AlertTitle className="text-blue-800 font-semibold">
                  Análise Manual Necessária
                </AlertTitle>
                <AlertDescription className="mt-2 text-blue-700 font-medium">
                  Seu documento está em análise manual pela nossa equipe.
                </AlertDescription>
              </Alert>
            )}

            {existingDoc.expiration_date && (
              <div className="flex items-center gap-2 text-sm">
                <span className="font-medium">Data de Validade:</span>
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-md',
                    existingDoc.status === 'Vencido'
                      ? 'bg-rose-100 text-rose-700 font-semibold'
                      : 'bg-muted',
                  )}
                >
                  {new Date(existingDoc.expiration_date).toLocaleDateString('pt-BR', {
                    timeZone: 'UTC',
                  })}
                </span>
              </div>
            )}

            {isErrorState && (
              <Alert
                variant="destructive"
                className="bg-rose-50 border-rose-500 text-rose-900 shadow-sm"
              >
                <AlertCircle className="h-5 w-5 text-rose-600" />
                <AlertTitle className="text-rose-800 font-semibold">
                  {existingDoc.status === 'Vencido' ? 'DOCUMENTO VENCIDO' : 'Motivo da Rejeição'}
                </AlertTitle>
                {existingDoc.status !== 'Vencido' && (
                  <AlertDescription className="mt-2 text-rose-700 font-medium">
                    {existingDoc.rejection_reason ||
                      'Documento rejeitado. Por favor, verifique os dados e tente novamente.'}
                  </AlertDescription>
                )}
              </Alert>
            )}

            {existingDoc.analysis_log?.explanation && existingDoc.status !== 'Vencido' && (
              <div className="rounded-md border bg-card p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <FileWarning className="w-4 h-4" />
                  Justificativa da IA
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {existingDoc.analysis_log.explanation}
                </p>
                <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t text-xs">
                  {existingDoc.analysis_log.extracted_tax_id && (
                    <div>
                      <span className="font-medium block">CNPJ/CPF Extraído:</span>
                      <span className="text-muted-foreground">
                        {existingDoc.analysis_log.extracted_tax_id}
                      </span>
                    </div>
                  )}
                  {existingDoc.analysis_log.extracted_name && (
                    <div>
                      <span className="font-medium block">Nome Extraído:</span>
                      <span className="text-muted-foreground">
                        {existingDoc.analysis_log.extracted_name}
                      </span>
                    </div>
                  )}
                  {existingDoc.analysis_log.extracted_expiration_date &&
                    existingDoc.analysis_log.extracted_expiration_date !== 'null' && (
                      <div className="col-span-2 mt-1">
                        <span className="font-medium block">Data de Validade Extraída:</span>
                        <span className="text-muted-foreground">
                          {(() => {
                            const d = existingDoc.analysis_log.extracted_expiration_date
                            const parts = d.split('-')
                            if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`
                            return d
                          })()}
                        </span>
                      </div>
                    )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {(!existingDoc || isReuploading) && (
        <Card className={cn(isErrorState && 'border-rose-200 shadow-sm shadow-rose-100')}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              {existingDoc ? 'Confirmar Reenvio de Documento' : definition.name}
            </CardTitle>
            <CardDescription>
              {definition.is_mandatory && (
                <span className="font-semibold text-primary mr-1">Obrigatório.</span>
              )}
              Formatos permitidos: {definition.allowed_formats || 'Todos'}.
              {definition.validity_days ? ` Validade: ${definition.validity_days} dias.` : ''}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {definition.ai_validation_instructions && (
              <div className="p-3 bg-muted rounded-md text-sm">
                <span className="font-medium text-foreground">Instruções de validação: </span>
                {definition.ai_validation_instructions}
              </div>
            )}

            {isOutros && (
              <div className="grid gap-4 sm:grid-cols-2 rounded-md border p-4">
                <div className="space-y-2">
                  <Label htmlFor="custom-name">Nome do documento (opcional)</Label>
                  <Input
                    id="custom-name"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Deixe vazio para manter OUTROS"
                    maxLength={120}
                    autoComplete="off"
                  />
                  <p className="text-xs text-muted-foreground">
                    Substitui o nome &quot;OUTROS&quot; nas listagens e no ZIP exportado.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="custom-expiration">Vencimento (opcional)</Label>
                  <Input
                    id="custom-expiration"
                    type="date"
                    value={customExpiration}
                    onChange={(e) => setCustomExpiration(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Você define livremente a data de validade deste documento.
                  </p>
                </div>
              </div>
            )}

            {isForestDoc && (
              <div className="space-y-2 rounded-md border p-4">
                <Label htmlFor="portal-forest-area-select">
                  Área florestal <span className="text-destructive">*</span>
                </Label>
                {forestLoading ? (
                  <p className="text-sm text-muted-foreground">
                    Carregando florestas do fornecedor...
                  </p>
                ) : forestOptions.length === 0 ? (
                  <p className="text-sm text-destructive">
                    Nenhuma área florestal ativa vinculada ao seu cadastro. Solicite ao
                    administrador o cadastro da floresta — florestas INATIVAS não aparecem nesta
                    lista.
                  </p>
                ) : (
                  <>
                    <Select
                      value={selectedForestId}
                      onValueChange={(v) => {
                        setSelectedForestId(v)
                        setForestTouched(true)
                      }}
                    >
                      <SelectTrigger
                        id="portal-forest-area-select"
                        aria-invalid={forestTouched && !selectedForestId}
                      >
                        <SelectValue placeholder="Selecione a floresta do documento" />
                      </SelectTrigger>
                      <SelectContent>
                        {forestOptions.map((f) => (
                          <SelectItem key={f.id} value={f.id}>
                            {f.name}
                            {f.registration_number ? ` (${f.registration_number})` : ''}
                            {f.status && f.status !== 'ATIVA' ? ` — ${f.status}` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Obrigatório: informe a qual floresta do fornecedor este documento se refere.
                    </p>
                  </>
                )}
              </div>
            )}

            <div className="space-y-2">
              <label className="text-sm font-medium">Arquivo do Documento</label>
              <FileUploader
                file={file}
                onFileSelect={setFile}
                accept={definition.allowed_formats?.replace(/\s/g, '') || '.pdf,.jpg,.jpeg,.png'}
                maxSizeMb={definition.max_size_mb || 20}
              />
            </div>

            {validating || progressValue > 0 ? (
              <div className="space-y-3 pt-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-primary animate-pulse">
                    {submitting ? 'Enviando documento...' : 'A IA está analisando seu documento...'}
                  </span>
                  <span className="text-muted-foreground">{Math.round(progressValue)}%</span>
                </div>
                <Progress value={progressValue} className="h-2" />
                <p className="text-xs text-muted-foreground text-center">
                  Isso pode levar alguns segundos. Por favor, não feche esta página.
                </p>
              </div>
            ) : (
              <div className="flex justify-end gap-3 pt-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    if (existingDoc) {
                      setIsReuploading(false)
                      setFile(null)
                    } else {
                      navigate(-1)
                    }
                  }}
                  disabled={submitting || validating || (isPending && !file)}
                >
                  Cancelar
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={
                    !file ||
                    submitting ||
                    validating ||
                    isPending ||
                    (isForestDoc && !selectedForestId)
                  }
                  className="min-w-[140px]"
                >
                  Enviar Documento
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      {existingDoc && (
        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogContent className="max-w-4xl w-[90vw] h-[85vh] flex flex-col p-4 gap-4">
            <DialogHeader className="shrink-0">
              <DialogTitle>Visualização do Documento</DialogTitle>
              <DialogDescription>{definition?.name}</DialogDescription>
            </DialogHeader>
            <div className="flex-1 overflow-hidden rounded-md border min-h-0 bg-muted/10">
              {fileUrl.match(/\.(jpeg|jpg|gif|png)$/i) ? (
                <div className="w-full h-full flex items-center justify-center p-2 overflow-auto">
                  <img src={fileUrl} alt="Preview" className="max-w-full h-auto object-contain" />
                </div>
              ) : (
                <iframe src={fileUrl} className="w-full h-full border-0" title="Document Preview" />
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
