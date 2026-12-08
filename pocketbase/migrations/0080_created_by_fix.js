//
// Correção da 0078: os campos created_by/created_by_role nunca chegaram ao
// banco (objetos literais em vez dos construtores de campo, erro engolido por
// try/catch). Adiciona de fato os campos em employees, vehicles e contracts
// usando os construtores corretos do PocketBase. Sem try/catch silencioso —
// qualquer falha deve interromper a migration.
//
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')

    const addField = (colName, field) => {
      const collection = app.findCollectionByNameOrId(colName)
      if (collection.fields.getByName(field.name)) return
      collection.fields.add(field)
      app.save(collection)
      console.log('0080: campo ' + field.name + ' adicionado em ' + colName)
    }

    for (const colName of ['employees', 'vehicles', 'contracts']) {
      addField(
        colName,
        new RelationField({
          name: 'created_by',
          collectionId: usersCol.id,
          maxSelect: 1,
        }),
      )
      addField(
        colName,
        new SelectField({
          name: 'created_by_role',
          values: ['Admin', 'Colaborador', 'Fornecedor'],
          maxSelect: 1,
        }),
      )
    }
  },
  (app) => {
    // down: remove os campos se existirem
    for (const colName of ['employees', 'vehicles', 'contracts']) {
      const collection = app.findCollectionByNameOrId(colName)
      for (const fieldName of ['created_by', 'created_by_role']) {
        const field = collection.fields.getByName(fieldName)
        if (field) {
          collection.fields.removeByName(fieldName)
          app.save(collection)
        }
      }
    }
  },
)
