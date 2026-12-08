//
// Regras de acesso para o perfil Colaborador operar em nome de qualquer
// fornecedor (mesmas capacidades do Fornecedor, com seleção do fornecedor),
// mantendo o Fornecedor restrito aos próprios registros.
//
migrate(
  (app) => {
    const col = (name) => {
      try {
        return app.findCollectionByNameOrId(name)
      } catch (_) {
        return null
      }
    }

    // Regra padrão de equipe (Admin nativo, role Admin e role Colaborador).
    const adminRule =
      "@request.auth.isAdmin = true || @request.auth.role = 'Admin' || @request.auth.role = 'Colaborador'"

    // employees: Colaborador precisa PODER criar funcionários para o
    // fornecedor selecionado (create estava restrito a isAdmin || user próprio).
    const employees = col('employees')
    if (employees) {
      employees.createRule = `${adminRule} || @request.body.user = @request.auth.id`
      app.save(employees)
    }

    // vehicles / contracts: create estava aberto a qualquer usuário autenticado
    // (@request.auth.id != '') — um Fornecedor podia criar registros para outro
    // fornecedor. Agora: equipe OU registros vinculados ao próprio usuário.
    for (const name of ['vehicles', 'contracts']) {
      const c = col(name)
      if (c) {
        c.createRule = `${adminRule} || @request.body.user = @request.auth.id`
        app.save(c)
      }
    }

    // documents: create aberto demais (mesmo problema) e update restrito ao
    // dono — o Colaborador precisa poder reenviar/atualizar documentos de
    // qualquer fornecedor (fluxo de reupload do /admin/upload-documentos).
    const documents = col('documents')
    if (documents) {
      documents.createRule = `${adminRule} || @request.body.user = @request.auth.id`
      documents.updateRule = `${adminRule} || user = @request.auth.id`
      app.save(documents)
    }

    // forest_areas: create/update/delete apenas isAdmin — Colaborador também
    // opera os cadastros do fornecedor (áreas usadas em funcionários/veículos).
    const forest = col('forest_areas')
    if (forest) {
      forest.createRule = adminRule
      forest.updateRule = adminRule
      forest.deleteRule = adminRule
      app.save(forest)
    }
  },
  (app) => {},
)
