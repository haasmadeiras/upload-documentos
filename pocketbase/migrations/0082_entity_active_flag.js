// Adiciona `is_active` (bool, default true) a employees, vehicles e contracts e
// garante que Admin/Colaborador (equipe) possam atualizar e excluir esses
// cadastros — a regra antiga não cobria Colaborador em update/delete.
migrate(
  (app) => {
    for (const name of ['employees', 'vehicles', 'contracts']) {
      const col = app.findCollectionByNameOrId(name)
      if (!col.fields.getByName('is_active')) {
        col.fields.add(new BoolField({ name: 'is_active' }))
      }
      col.updateRule =
        "@request.auth.isAdmin = true || @request.auth.role = 'Admin' || @request.auth.role = 'Colaborador' || user = @request.auth.id"
      col.deleteRule =
        "@request.auth.isAdmin = true || @request.auth.role = 'Admin' || @request.auth.role = 'Colaborador' || user = @request.auth.id"
      app.save(col)
      // Backfill idempotente: registros antigos passam a ser ativos.
      app.db().newQuery(`UPDATE ${name} SET is_active = TRUE WHERE is_active IS NULL`).execute()
    }
  },
  (app) => {
    for (const name of ['employees', 'vehicles', 'contracts']) {
      const col = app.findCollectionByNameOrId(name)
      if (col.fields.getByName('is_active')) {
        col.fields.removeByName('is_active')
        app.save(col)
      }
    }
  },
)
