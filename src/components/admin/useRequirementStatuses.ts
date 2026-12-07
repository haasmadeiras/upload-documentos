import { useEffect, useState } from 'react'
import { Loader2, FileText } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Badge } from '@/components/ui/badge'

/** Campos de vínculo no `documents` por tipo de módulo. */
const TARGET_FIELD: Record<string, string> = {
  supplier: 'supplier',
  employee: 'employee',
  vehicle: 'vehicle',
  contract: 'contract',
  forest: 'forest_area',
}

export interface ExistingDoc {
  id: string
  status: string
  expiration_date?: string
  updated: string
}

export function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'Approved') return 'default'
  if (status === 'Rejected' || status === 'Vencido') return 'destructive'
  if (status === 'Pending' || status === 'Aguardando Aprovação') return 'secondary'
  return 'outline'
}

/**
 * Carrega, para cada definição do módulo, o documento existente (mais recente)
 * vinculado ao cadastro alvo — seja fornecedor, colaborador, veículo, contrato
 * ou área florestal. Retorna { definitionId → documento }.
 */
export function useRequirementStatuses(
  moduleKey: string,
  targetId: string,
  definitionIds: string[],
  refreshKey: number,
): { statuses: Record<string, ExistingDoc>; loading: boolean } {
  const [statuses, setStatuses] = useState<Record<string, ExistingDoc>>({})
  const [loading, setLoading] = useState(true)
  const idsKey = definitionIds.join(',')

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const targetField = TARGET_FIELD[moduleKey] || 'supplier'
        if (!targetId || idsKey === '') {
          if (!cancelled) setStatuses({})
          return
        }
        const defFilter = definitionIds.map((id) => `definition = "${id}"`).join(' || ')
        const docs = await pb.collection('documents').getFullList({
          filter: `(${targetField} = "${targetId}") && (${defFilter})`,
          sort: '-created',
          requestKey: null,
        })
        if (cancelled) return
        const map: Record<string, ExistingDoc> = {}
        for (const doc of docs as any[]) {
          const defId = doc.definition as string
          if (defId && !map[defId]) map[defId] = doc as ExistingDoc
        }
        if (!cancelled) setStatuses(map)
      } catch (err) {
        console.error('Erro ao carregar status dos documentos:', err)
        if (!cancelled) setStatuses({})
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleKey, targetId, idsKey, refreshKey])

  return { statuses, loading }
}
