import { useEffect, useState } from 'react'
import { ArrowLeft, FileText, Loader2 } from 'lucide-react'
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
 * Passo 3 (refeito): lista de REQUISITOS (document_definitions por categoria),
 * com o status do documento existente e o botão Anexar que abre o formulário
 * de upload (AdminDocumentUploadForm) com a definição e o alvo corretos.
 */
export function ModuleRequirements({
  moduleKey,
  targetId,
  label,
  definitions,
  onBack,
  onAnexar,
}: ModuleRequirementsProps) {
  const [statuses, setStatuses] = useState<Record<string, ExistingDoc>>({})
  const [docsByDefinition, setDocsByDefinition] = useState<Record<string, any[]>>({})
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)

  // Recarrega os status quando um documento muda (upload/aprovação em tempo real).
  useRealtime('documents', () => setTick((t) => t + 1))

  useEffect(() => {
    let cancelled = false
    const loadStatuses = async () => {
      try {
        const targetField = TARGET_FIELD[moduleKey] || 'supplier'
        const definitionIds = definitions.map((d) => d.id)
        if (definitionIds.length === 0) {
          if (!cancelled) {
            setStatuses({})
            setLoading(false)
          }
          return
        }
        const defsFilter = definitionIds.map((id) => `definition = "${id}"`).join(' || ')
        const docs = await pb.collection('documents').getFullList({
          filter: `(${targetField} = "${targetId}") && (${defsFilter})`,
          sort: '-created',
          requestKey: null,
        })
        if (cancelled) return
        const map: Record<string, ExistingDoc> = {}
        const byDef: Record<string, any[]> = {}
        for (const doc of docs) {
          const defId = (doc as { definition?: string }).definition
          if (defId && !map[defId]) map[defId] = doc as unknown as ExistingDoc
          if (defId) {
            if (!byDef[defId]) byDef[defId] = []
            byDef[defId].push(doc)
          }
        }
        if (!cancelled) {
          setStatuses(map)
          setDocsByDefinition(byDef)
          setLoading(false)
        }
      } catch (err) {
        console.error('Erro ao carregar status dos documentos:', err)
        if (!cancelled) {
          setStatuses({})
          setLoading(false)
        }
      }
    }
    loadStatuses()
    return () => {
      cancelled = true
    }
  }, [moduleKey, targetId, definitions, tick])

  if (loading) {
    return (
      <div className="flex justify-center p-8" role="status">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <span className="sr-only">Carregando requisitos...</span>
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
            Documentos exigidos para este cadastro, com o status do envio.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {definitions.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
            Nenhum requisito de documento cadastrado para este módulo.
          </div>
        )}
        {definitions.map((def) => {
          const doc = statuses[def.id]
          const attached = docsByDefinition[def.id] || []
          return (
            <div key={def.id} className="rounded-lg border p-4 space-y-3">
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
                        ? ` • ${new Date(doc.expiration_date).toLocaleDateString('pt-BR')}`
                        : ''}
                    </Badge>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-2"
                    onClick={() => onAnexar(def)}
                  >
                    <FileText className="w-4 h-4" />
                    Anexar
                  </Button>
                </div>
              </div>
              {/* Documentos já anexados para este requisito (com validade e ações). */}
              {attached.length > 0 && (
                <AttachedDocsList docs={attached} onDeleted={() => setTick((t) => t + 1)} />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
