//
// documents: libera a exclusão de documentos para a equipe interna
// (isAdmin, role Admin e role Colaborador) — necessária para o fluxo
// "remover documento anexado" em /admin/upload-documentos. O fornecedor
// continua podendo excluir apenas os seus próprios documentos.
// (Admin/Colaborador já tinham update/create; delete era só do dono.)
//
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('documents')
    col.deleteRule =
      "@request.auth.isAdmin = true || @request.auth.role = 'Admin' || @request.auth.role = 'Colaborador' || user = @request.auth.id"
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('documents')
    col.deleteRule = "@request.auth.id != '' && user = @request.auth.id"
    app.save(col)
  },
)
