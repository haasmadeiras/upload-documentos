migrate(
  (app) => {
    // Admin e Colaborador têm as mesmas permissões de gestão, exceto logs
    // (audit_logs e registration_logs continuam restritos ao Admin).
    const staff =
      "(@request.auth.isAdmin = true || @request.auth.role = 'Admin' || " +
      "@request.auth.role = 'Colaborador')"
    const adminOnly = "@request.auth.isAdmin = true || @request.auth.role = 'Admin'"

    // Usuários: Colaborador também cria (mas nunca role Admin) e edita
    // (mas nunca promove para Admin nem ativa/desativa flag isAdmin).
    const users = app.findCollectionByNameOrId('users')
    users.createRule =
      '(' +
      adminOnly +
      ") || (@request.auth.role = 'Colaborador' && " +
      "@request.body.role != 'Admin' && @request.body.isAdmin != true)"
    users.updateRule =
      'id = @request.auth.id || ' +
      adminOnly +
      " || (@request.auth.role = 'Colaborador' && " +
      "role != 'Admin' && @request.body.role != 'Admin' && " +
      '(isAdmin = false || @request.body.isAdmin = isAdmin) && ' +
      "(role = 'Fornecedor' || @request.body.role = 'Fornecedor' || " +
      "@request.body.role = 'Colaborador'))"
    app.save(users)

    // Fornecedores: mesmo cadastro, agora também gerenciável pelo Colaborador.
    const suppliers = app.findCollectionByNameOrId('suppliers')
    suppliers.createRule = staff
    suppliers.updateRule = staff
    suppliers.deleteRule = staff
    app.save(suppliers)

    // Regras e requisitos de documentos: Colaborador também configura.
    const categories = app.findCollectionByNameOrId('document_categories')
    categories.createRule = staff
    categories.updateRule = staff
    categories.deleteRule = staff
    app.save(categories)

    const definitions = app.findCollectionByNameOrId('document_definitions')
    definitions.createRule = staff
    definitions.updateRule = staff
    definitions.deleteRule = staff
    app.save(definitions)
  },
  (app) => {
    // Rollback: volta ao estado anterior (Admin-only nas regras de escrita).
    const users = app.findCollectionByNameOrId('users')
    users.createRule =
      "(@request.auth.id != '' && (@request.auth.isAdmin = true || @request.auth.role = 'Admin')) || " +
      "(@request.body.role = 'Fornecedor' && @request.body.isAdmin = false)"
    users.updateRule =
      "id = @request.auth.id || @request.auth.isAdmin = true || @request.auth.role = 'Admin' || " +
      "(@request.auth.role = 'Colaborador' && role = 'Fornecedor')"
    app.save(users)

    const suppliers = app.findCollectionByNameOrId('suppliers')
    suppliers.createRule = "@request.auth.isAdmin = true || @request.auth.role = 'Admin'"
    suppliers.updateRule = "@request.auth.isAdmin = true || @request.auth.role = 'Admin'"
    suppliers.deleteRule = "@request.auth.isAdmin = true || @request.auth.role = 'Admin'"
    app.save(suppliers)

    const categories = app.findCollectionByNameOrId('document_categories')
    categories.createRule = '@request.auth.isAdmin = true'
    categories.updateRule = '@request.auth.isAdmin = true'
    categories.deleteRule = '@request.auth.isAdmin = true'
    app.save(categories)

    const definitions = app.findCollectionByNameOrId('document_definitions')
    definitions.createRule = '@request.auth.isAdmin = true'
    definitions.updateRule = '@request.auth.isAdmin = true'
    definitions.deleteRule = '@request.auth.isAdmin = true'
    app.save(definitions)
  },
)
