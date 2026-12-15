import pb from '@/lib/pocketbase/client'

export interface Supplier {
  id: string
  name: string
  legal_name?: string
  tax_id: string
  email: string
  person_type: 'PF' | 'PJ'
  supplier_type?: 'MATRIZ' | 'FILIAL'
  parent_supplier?: string | string[]
  phone?: string
  address?: string
  external_code?: string
  cep?: string
  municipio?: string
  uf?: string
  forest_area?: string[] | string
  floresta_info?: string
  controle_florestal?: string
  created: string
  updated: string
  expand?: {
    forest_area?:
      | {
          id: string
          name: string
        }[]
      | { id: string; name: string }
    parent_supplier?: {
      id: string
      name: string
      supplier_type?: string
    }
  }
}

export const getCorporateGroupUserIds = async (supplierId: string): Promise<string[]> => {
  const supplier = await pb.collection('suppliers').getOne<Supplier>(supplierId)
  const supplierIds = [supplierId]

  const sType = supplier.supplier_type || 'MATRIZ'

  if (sType === 'MATRIZ') {
    const filiais = await pb.collection('suppliers').getFullList({
      filter: `parent_supplier = "${supplierId}"`,
    })
    supplierIds.push(...filiais.map((f) => f.id))
  } else if (sType === 'FILIAL') {
    const parentId = Array.isArray(supplier.parent_supplier)
      ? supplier.parent_supplier[0]
      : supplier.parent_supplier
    if (parentId) supplierIds.push(parentId)
  }

  const uniqueIds = Array.from(new Set(supplierIds))
  const filterStr = uniqueIds.map((id) => `supplier = "${id}"`).join(' || ')
  const users = await pb.collection('users').getFullList({ filter: filterStr })

  // Fornecedores cadastrados pelo próprio portal (Register.tsx) podem ficar com
  // `supplier` vazio no usuário; para eles, o vínculo com o cadastro é o tax_id.
  // Sem esse fallback, os documentos deles (gravados só com `user`) não aparecem
  // em UPLOAD DE DOCUMENTOS, apesar de aparecerem em DOCUMENTOS POR CATEGORIA
  // (que filtra por `doc.user`).
  const taxIds = uniqueSupplierTaxIds(supplier)
  if (taxIds.length > 0) {
    // A igualdade exata não basta: o usuário criado pelo portal pode ter o CNPJ
    // de uma FILIAL do grupo (ex.: matriz 20.681.015/0001-70 no cadastro e
    // 20.681.015/0006-84 no usuário do portal). CPF tem 11 dígitos, CNPJ 14.
    const cnpjRoots = taxIds
      .map((t) => t.replace(/\D/g, ''))
      .filter((digits) => digits.length === 14)
      .map((digits) => digits.slice(0, 8))
    // Contenção (`~`) pela raiz, tanto formatada ("20.681.015") quanto só
    // dígitos ("20681015"), porque o campo pode estar gravado de ambas as formas.
    const taxFilter = [
      ...taxIds.map((t) => `tax_id = "${t}"`),
      ...cnpjRoots.flatMap((root) => [
        `tax_id ~ "${root.slice(0, 2)}.${root.slice(2, 5)}.${root.slice(5, 8)}"`,
        `tax_id ~ "${root}"`,
      ]),
    ].join(' || ')
    try {
      const fallbackUsers = await pb.collection('users').getFullList({
        filter: `role = "Fornecedor" && (${taxFilter})`,
      })
      for (const u of fallbackUsers) {
        if (!users.some((existing) => existing.id === u.id)) users.push(u)
      }
    } catch (err) {
      console.error('Erro ao buscar usuários por tax_id:', err)
    }
  }

  return users.map((u) => u.id)
}

/** Tax_ids do cadastro do fornecedor (não vazios). */
function uniqueSupplierTaxIds(supplier: Supplier): string[] {
  // A gravação do usuário usa o valor formatado (formatCPF/formatCNPJ em
  // Register.tsx), então busca o valor tal como está no cadastro.
  return [supplier.tax_id].filter((t): t is string => Boolean(t && t.trim()))
}

export const getSuppliers = (filter?: string) =>
  pb
    .collection('suppliers')
    .getFullList<Supplier>({ sort: '-created', expand: 'forest_area', filter })

export const createSupplier = (data: Partial<Supplier>) =>
  pb.collection('suppliers').create<Supplier>(data)

export const updateSupplier = (id: string, data: Partial<Supplier>) =>
  pb.collection('suppliers').update<Supplier>(id, data)

export const deleteSupplier = (id: string) => pb.collection('suppliers').delete(id)
