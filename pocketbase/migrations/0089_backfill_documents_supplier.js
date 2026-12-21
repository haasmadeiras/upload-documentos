// Backfill de `documents.supplier` em documentos gravados SEM o cadastro do
// fornecedor (ex.: anexos feitos pela equipe interna quando o formulário não
// preenchia supplier: CAR de 21/12, Inscrição Estadual e CNF Federal de 18/12
// — todos apareciam com o nome de quem anexou na coluna FORNECEDOR de
// DOCUMENTOS POR CATEGORIA em vez do fornecedor).
//
// Ordem de inferência (primeira que se aplica vence):
//   1. forest_area vinculada -> forest_areas.supplier (relação direta);
//      sem supplier na floresta, tenta pelo usuário dono da floresta.
//   2. Alvo do anexo: employee/vehicle/contract -> supplier do cadastro.
//   3. tax_id do usuário do upload: CNPJ completo OU raiz de CNPJ
//      (8 primeiros dígitos) — cobre matriz/filial e os usuários do portal
//      que têm supplier vazio (padrão do Register.tsx).
//   4. CNPJ/CPF extraído do PDF (extracted_text), casando contra suppliers.
//
// Sem inferência possível, o supplier fica vazio (a exibição cai no fallback
// pelo nome do usuário). Idempotente: só toca em documents com supplier vazio.
/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const documents = app.findCollectionByNameOrId('documents')
    const suppliersCol = app.findCollectionByNameOrId('suppliers')

    const supplierById = new Map()
    const suppliersByTaxId = new Map()
    const suppliersByCnpjRoot = new Map()
    for (const s of app.findRecordsByFilter(suppliersCol, '', '', 0, 0)) {
      supplierById.set(s.id, s.id)
      const digits = String(s.get('tax_id') || '').replace(/\D/g, '')
      if (digits.length === 14) {
        suppliersByTaxId.set(digits, s.id)
        suppliersByCnpjRoot.set(digits.slice(0, 8), s.id)
      } else if (digits.length === 11) {
        suppliersByTaxId.set(digits, s.id)
      }
    }

    const usersCol = app.findCollectionByNameOrId('users')
    const userIdToSupplier = new Map()
    for (const u of app.findRecordsByFilter(usersCol, '', '', 0, 0)) {
      if (u.get('supplier')) userIdToSupplier.set(u.id, u.get('supplier'))
    }

    const forests = app.findCollectionByNameOrId('forest_areas')
    const forestSupplier = new Map()
    const forestUser = new Map()
    for (const f of app.findRecordsByFilter(forests, '', '', 0, 0)) {
      if (f.get('supplier')) forestSupplier.set(f.id, f.get('supplier'))
      if (f.get('user')) forestUser.set(f.id, f.get('user'))
    }

    const docs = app.findRecordsByFilter(documents, "supplier = ''", '-created', 0, 0)
    let fixed = 0
    for (const doc of docs) {
      let supplierId = ''

      // 1. Floresta vinculada (relação direta forest_areas.supplier).
      const faId = doc.get('forest_area')
      if (faId && !Array.isArray(faId)) {
        supplierId = forestSupplier.get(faId) || ''
        if (!supplierId) {
          const owner = forestUser.get(faId)
          if (owner) supplierId = userIdToSupplier.get(owner) || ''
        }
      }

      // 2. Alvo do anexo (employee/vehicle/contract -> supplier do cadastro).
      if (!supplierId) {
        for (const targetField of ['employee', 'vehicle', 'contract']) {
          const targetId = doc.get(targetField)
          if (targetId && !Array.isArray(targetId)) {
            try {
              const target = app.findRecordById(targetField, targetId)
              const ts = target.get('supplier')
              if (ts && !Array.isArray(ts)) {
                supplierId = ts
                break
              }
            } catch (_) {
              // registro alvo pode ter sido removido: segue para a próxima pista
            }
          }
        }
      }

      // 3. tax_id do usuário do upload (CNPJ completo ou raiz de CNPJ).
      if (!supplierId) {
        const userId = doc.get('user') || doc.get('upload_by')
        if (userId && !Array.isArray(userId)) {
          try {
            const uploader = app.findRecordById(usersCol, userId)
            const digits = String(uploader.get('tax_id') || '').replace(/\D/g, '')
            if (digits.length === 14) {
              supplierId =
                suppliersByTaxId.get(digits) || suppliersByCnpjRoot.get(digits.slice(0, 8)) || ''
            } else if (digits.length === 11) {
              supplierId = suppliersByTaxId.get(digits) || ''
            }
            // usuário do portal com supplier preenchido no cadastro de usuário
            if (!supplierId && uploader.get('supplier')) {
              const us = uploader.get('supplier')
              if (!Array.isArray(us) && supplierById.get(us)) supplierId = us
            }
          } catch (_) {
            // usuário removido: sem inferência por esta via
          }
        }
      }

      // 4. CNPJ/CPF extraído do próprio documento (extracted_text).
      if (!supplierId) {
        const text = String(doc.get('extracted_text') || '')
        const matches = text.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{14}|\d{11}/g) || []
        for (const m of matches) {
          const digits = m.replace(/\D/g, '')
          supplierId =
            (digits.length === 14
              ? suppliersByTaxId.get(digits) || suppliersByCnpjRoot.get(digits.slice(0, 8))
              : suppliersByTaxId.get(digits)) || ''
          if (supplierId) break
        }
      }

      if (supplierId) {
        doc.set('supplier', supplierId)
        app.save(doc)
        fixed++
      }
    }
    console.log(`[0089] documents com supplier vazio: ${docs.length}, backfill: ${fixed}`)
  },
  (app) => {},
)
