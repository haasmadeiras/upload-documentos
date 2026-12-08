//
// Rastreabilidade dos cadastros feitos pela equipe (Admin/Colaborador) no
// /admin/upload-documentos: campos created_by/created_by_role em employees,
// vehicles e contracts, para saber QUEM cadastrou em nome de qual fornecedor.
// Idempotente: nada acontece se os campos já existirem.
//
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')

    const addField = (colName, field) => {
      try {
        const collection = app.findCollectionByNameOrId(colName)
        if (collection.fields.getByName(field.name)) return
        collection.fields.add(field)
        app.save(collection)
      } catch (err) {
        console.error(`0078: falha ao adicionar campo em ${colName}:`, err)
      }
    }

    for (const colName of ['employees', 'vehicles', 'contracts']) {
      addField(colName, {
        type: 'relation',
        name: 'created_by',
        required: false,
        collectionId: usersCol.id,
        maxSelect: 1,
      })
      addField(colName, {
        type: 'select',
        name: 'created_by_role',
        required: false,
        maxSelect: 1,
        values: ['Admin', 'Colaborador', 'Fornecedor'],
      })
    }
  },
  (app) => {},
)
