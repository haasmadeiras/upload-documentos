import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { getSuppliers, Supplier } from '@/services/suppliers'
import { getCnpjRoot } from '@/lib/exportDocuments'

export interface SupplierOwnerCtx {
  /** Cadastros de fornecedor por id. */
  byId: Map<string, Supplier>
  /** Usuários Fornecedor por id (uploads do portal, sem vínculo direto). */
  userById: Map<string, any>
}

export function createSupplierOwnerCtx(): SupplierOwnerCtx {
  return { byId: new Map(), userById: new Map() }
}

/**
 * Nome de FORNECEDOR da coluna "Fornecedor" em Documentos por Categoria.
 *
 * Prioriza o nome do CADASTRO (doc.expand?.supplier); quando o documento não
 * tem vínculo direto (uploads antigos ou feitos pelo portal), resolve o
 * cadastro pela raiz do CNPJ (8 primeiros dígitos) do usuário do upload —
 * mesmo mecanismo do exportador e do módulo Empresa. O nome do usuário que
 * anexou é só o último recurso (ex.: usuário sem cadastro correspondente).
 */
export function supplierOwnerCell(doc: any, ctx: SupplierOwnerCtx): string {
  const byId = ctx.byId
  const userById = ctx.userById

  // 1. Vínculo direto com o cadastro.
  const supId: string = doc?.supplier || ''
  const direct = supId ? byId.get(supId) : undefined
  const directName =
    doc?.expand?.supplier?.legal_name ||
    doc?.expand?.supplier?.name ||
    direct?.legal_name ||
    direct?.name
  if (directName) return directName

  // 2. Sem vínculo: resolve o cadastro pela raiz de CNPJ do usuário do upload.
  const uploader = doc?.user ? userById.get(doc.user) : undefined
  const root = getCnpjRoot(uploader?.tax_id)
  if (root) {
    for (const s of byId.values()) {
      if (getCnpjRoot(s.tax_id) === root) return s.legal_name || s.name
    }
  }

  // 3. Último recurso: nome do usuário que anexou (portal do fornecedor).
  return uploader?.name || doc?.expand?.user?.name || doc?.expand?.user?.email || '—'
}

/**
 * Carrega suppliers + usuários Fornecedor para resolver o dono comercial de
 * cada documento (cadastro por id ou pela raiz do CNPJ do usuário do upload).
 */
export function useSupplierOwnerCtx() {
  const [ctx, setCtx] = useState<SupplierOwnerCtx>(() => createSupplierOwnerCtx())

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const [sups, users] = await Promise.all([
          getSuppliers(),
          pb.collection('users').getFullList({ filter: 'role="Fornecedor"' }),
        ])
        if (cancelled) return
        setCtx({
          byId: new Map(sups.map((s) => [s.id, s])),
          userById: new Map(users.map((u) => [u.id, u])),
        })
      } catch (e) {
        console.error('Erro ao carregar fornecedores/usuários:', e)
      }
    }
    load()
    const unsubscribe = pb
      .collection('suppliers')
      .subscribe('*', () => {
        load()
      })
      .catch(() => null)
    return () => {
      cancelled = true
      unsubscribe.then((unsub) => unsub?.()).catch(() => {})
    }
  }, [])

  return ctx
}
