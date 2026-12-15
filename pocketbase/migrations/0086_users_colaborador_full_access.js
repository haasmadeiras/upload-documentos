migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('users')

    // Admin e Colaborador gerenciam usuários igualmente (exceto logs/auditoria).
    // Delete: Admin OU Colaborador; nunca na própria conta; nunca o último Admin.
    const anotherAdmin =
      '(@collection.users.id ?!= id && @collection.users.isAdmin ?= true || ' +
      "@collection.users.id ?!= id && @collection.users.role ?= 'Admin')"
    collection.deleteRule =
      "(@request.auth.isAdmin = true || @request.auth.role = 'Admin' || " +
      "@request.auth.role = 'Colaborador') && " +
      "(isAdmin = false || role != 'Admin' || (id != @request.auth.id && " +
      anotherAdmin +
      '))'
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('users')
    collection.deleteRule = null
    app.save(collection)
  },
)
