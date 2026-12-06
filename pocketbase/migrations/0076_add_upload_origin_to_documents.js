///
/// Adiciona rastreabilidade de origem ao upload de documentos:
/// - upload_origin: select ('Fornecedor' | 'Admin') — quem enviou o arquivo
/// - upload_by: relation → users — o usuário autenticado que fez o upload
///
/// O fluxo dos fornecedores continua gravando upload_origin = 'Fornecedor'
/// (definido no frontend, em src/services/documents.ts); uploads feitos por
/// Admin/Colaborador na nova tela gravam upload_origin = 'Admin' e upload_by.
///

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('documents')

    if (!col.fields.getByName('upload_origin')) {
      col.fields.add(
        new SelectField({
          name: 'upload_origin',
          type: 'select',
          values: ['Fornecedor', 'Admin'],
          maxSelect: 1,
        }),
      )
    }

    if (!col.fields.getByName('upload_by')) {
      col.fields.add(
        new RelationField({
          name: 'upload_by',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        }),
      )
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('documents')
    if (col.fields.getByName('upload_origin')) {
      col.fields.removeByName('upload_origin')
    }
    if (col.fields.getByName('upload_by')) {
      col.fields.removeByName('upload_by')
    }
    app.save(col)
  },
)
