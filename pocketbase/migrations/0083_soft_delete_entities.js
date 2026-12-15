// Soft delete (histórico) para employees/vehicles/contracts em
// /admin/upload-documentos: campo `deleted_at` (date, opcional) em cada uma
// das três coleções. Excluir um cadastro passa a gravar a data/hora da
// exclusão em vez de apagar o registro, preservando o histórico de documentos
// anexados (documents.employee/vehicle/contract), que continuam consultáveis
// na tela pela seção "Histórico".
//
// Idempotente: só adiciona o campo se ele ainda não existir na coleção.
migrate(
  (app) => {
    const collections = ['employees', 'vehicles', 'contracts']
    for (const name of collections) {
      const col = app.findCollectionByNameOrId(name)
      if (col.fields.getByName('deleted_at')) continue
      col.fields.add(new DateField({ name: 'deleted_at' }))
      app.save(col)
    }
  },
  (app) => {
    for (const name of ['employees', 'vehicles', 'contracts']) {
      try {
        const col = app.findCollectionByNameOrId(name)
        if (!col.fields.getByName('deleted_at')) continue
        col.fields.removeByName('deleted_at')
        app.save(col)
      } catch (_) {
        // coleção inexistente em uma cópia nova: nada a desfazer
      }
    }
  },
)
