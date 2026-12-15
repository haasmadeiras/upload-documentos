import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, FileText, Loader2, Paperclip } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import type { DocumentDefinition } from '@/services/document_definitions'
import { useRealtime } from '@/hooks/use-realtime'
import { AttachedDocsList } from '@/components/admin/AttachedDocsList'

/** Campos de vínculo no `documents` por tipo de módulo. */
const TARGET_FIELD: Record<string, string> = {
  supplier: 'supplier',
  employee: 'employee',
  vehicle: 'vehicle',
  contract: 'contract',
  forest: 'forest_area',
}

interface ExistingDoc {
  id: string
  status: string
  expiration_date?: string
}

export interface ModuleRequirementsProps {
  /** Módulo selecionado (a chave casa com TARGET_FIELD). */
  moduleKey: string
  /** Id do cadastro alvo (fornecedor/colaborador/veículo/contrato/área). */
  targetId: string
  label: string
  /** Definições de documentos já filtradas por módulo (com a Matrícula inclusa quando aplicável). */
  definitions: DocumentDefinition[]
  /**
   * Ids de usuário do grupo corporativo do fornecedor (matriz + filiais).
   * Usado no módulo Empresa (Fornecedor), onde o portal grava o documento
   * apenas com `user` (sem preencher `supplier`).
   */
  supplierUserIds?: string[]
  /** Muda para recarregar os documentos ao voltar do formulário de upload. */
  refreshKey?: number
  onBack: () => void
  /** Abre o formulário de upload do requisito (AdminDocumentUploadForm). */
  onAnexar: (def: DocumentDefinition) => void
}

/** Status do documento existente → variante do badge. */
function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'Approved') return 'default'
  if (status === 'Rejected' || status === 'Vencido') return 'destructive'
  if (status === 'Pending' || status === 'Aguardando Aprovação') return 'secondary'
  return 'outline'
}

/**
 * Passo 3: painel único do módulo/cadastro, com TUDO em um só lugar:
 * 1. Documentos exigidos (definições da categoria), com obrigatoriedade e status.
 * 2. Documentos já anexados (nome, validade, status, Visualizar/Baixar/Remover).
 */
export function ModuleRequirements({
  moduleKey,
  targetId,
  label,
  definitions,
  supplierUserIds,
  refreshKey = 0,
  onBack,
  onAnexar,
}: ModuleRequirementsProps) {
  const [statuses, setStatuses] = useState<Record<string, ExistingDoc>>({})
  const [allDocs, setAllDocs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)

  // Recarrega os status quando um documento muda (upload/aprovação em tempo real).
  useRealtime('documents', () => setTick((t) => t + 1))

  const targetField = TARGET_FIELD[moduleKey] || 'supplier'

  /**
   * Escopo dos documentos já anexados deste módulo:
   * - Empresa (Fornecedor): documentos do grupo corporativo (user in ids)
   *   nas categorias do módulo — o portal não preenche `supplier`.
   * - Demais módulos: tudo vinculado ao cadastro pelo campo específico.
   */
  const scopeFilter = useMemo(() => {
    const definitionIds = definitions.map((d) => d.id)
    const defsFilter = definitionIds.map((id) => `definition = "${id}"`).join(' || ')
    if (moduleKey === 'supplier') {
      const ids = supplierUserIds && supplierUserIds.length > 0 ? supplierUserIds : []
      // Sem usuários resolvidos para o grupo, não filtra por `user` (o id do
      // alvo é do cadastro `suppliers`, não de `users`) nem por definição —
      // senão o painel esconde documentos que a outra tela exibe. Mostra os
      // anexados no campo específico do módulo.
      if (ids.length === 0) return `supplier = "${targetId}"`
      const userIds = ids.map((id) => `user = "${id}"`).join(' || ')
      return definitionIds.length > 0
        ? `(${userIds}) && (${defsFilter} || definition = '')`
        : `(${userIds}) && definition = ''`
    }
    return `${targetField} = "${targetId}"`
  }, [moduleKey, targetField, targetId, definitions, supplierUserIds])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const docs = await pb.collection('documents').getFullList({
          filter: scopeFilter,
          sort: '-created',
          requestKey: null,
        })
        if (cancelled) return
        const map: Record<string, ExistingDoc> = {}
        for (const doc of docs) {
          const defId = (doc as { definition?: string }).definition
          if (defId && !map[defId]) map[defId] = doc as unknown as ExistingDoc
        }
        if (!cancelled) {
          setStatuses(map)
          setAllDocs(docs)
          setLoading(false)
        }
      } catch (err) {
        console.error('Erro ao carregar status dos documentos:', err)
        if (!cancelled) {
          setStatuses({})
          setAllDocs([])
          setLoading(false)
        }
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [scopeFilter, tick, refreshKey])

  if (loading) {
    return (
      <div className="flex justify-center p-8" role="status">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <span className="sr-only">Carregando documentos...</span>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={onBack}
          aria-label="Retornar para os módulos do fornecedor"
        >
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{label}</h1>
          <p className="text-sm text-muted-foreground">
            Documentos exigidos para este cadastro e os já anexados, em um só lugar.
          </p>
        </div>
      </div>

      {/* 1. Documentos exigidos, com obrigatoriedade e status do envio. */}
      <section className="space-y-2" aria-labelledby="reqs-title">
        <h2 id="reqs-title" className="text-base font-semibold flex items-center gap-2">
          <FileText className="w-4 h-4 text-primary" aria-hidden />
          Documentos exigidos
        </h2>
        {definitions.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
            Nenhum requisito de documento cadastrado para este módulo.
          </div>
        )}
        {definitions.map((def) => {
          const doc = statuses[def.id]
          return (
            <div key={def.id} className="rounded-lg border p-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{def.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {def.is_mandatory ? 'Obrigatório' : 'Opcional'}
                    {def.validity_days ? ` • Validade: ${def.validity_days} dias` : ''}
                    {def.allowed_formats ? ` • Formatos: ${def.allowed_formats}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {doc && (
                    <Badge variant={statusVariant(doc.status)}>
                      {doc.status}
                      {doc.expiration_date
                        ? ` • ${new Date(doc.expiration_date).toLocaleDateString('pt-BR', {
                            timeZone: 'UTC',
                          })}`
                        : ''}
                    </Badge>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-2"
                    aria-label={`Anexar ${def.name}`}
                    onClick={() => onAnexar(def)}
                  >
                    <FileText className="w-4 h-4" />
                    Anexar
                  </Button>
                </div>
              </div>
            </div>
          )
        })}
      </section>

      {/* 2. Documentos já anexados deste módulo/cadastro (todos juntos). */}
      <section className="space-y-2" aria-labelledby="attached-title">
        <h2 id="attached-title" className="text-base font-semibold flex items-center gap-2">
          <Paperclip className="w-4 h-4 text-primary" aria-hidden />
          Documentos já anexados
          <span className="text-xs font-normal text-muted-foreground">
            ({allDocs.length} documento{allDocs.length === 1 ? '' : 's'})
          </span>
        </h2>
        <AttachedDocsList docs={allDocs} onDeleted={() => setTick((t) => t + 1)} />
      </section>
    </div>
  )
}
