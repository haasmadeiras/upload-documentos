// 1) `status` (select: ATIVA / INATIVA / EM HOMOLOGAÇÃO) em forest_areas, com
//    backfill de is_active (ativo → ATIVA). `is_active` continua existindo:
//    a exportação ZIP e o aviso de "exigências suspensas" ainda leem o bool.
// 2) Coleção forest_status_history: histórico de mudanças de status da área
//    (status anterior, novo status e quem alterou), gravado server-side por
//    pocketbase/hooks/forest_status_history.js. Sem createRule público —
//    Admin/Colaborador e o dono (user) podem listar; a gravação é só no servidor.
migrate(
  (app) => {
    const forest = app.findCollectionByNameOrId('forest_areas')
    if (!forest.fields.getByName('status')) {
      forest.fields.add(
        new SelectField({
          name: 'status',
          values: ['ATIVA', 'INATIVA', 'EM HOMOLOGAÇÃO'],
          maxSelect: 1,
        }),
      )
    }
    // Regras: leitura igual às demais entidades de cadastro (Admin/Colaborador
    // também pelo dono); edição por Admin/Colaborador. O fornecedor do portal
    // cria/edita a própria floresta pela regra `user = @request.auth.id`,
    // preservada no update e no create.
    forest.listRule =
      forest.viewRule =
      forest.updateRule =
        "@request.auth.isAdmin = true || @request.auth.role = 'Admin' || @request.auth.role = 'Colaborador' || user = @request.auth.id"
    forest.createRule =
      "@request.auth.isAdmin = true || @request.auth.role = 'Admin' || @request.auth.role = 'Colaborador' || user = @request.auth.id"
    forest.deleteRule =
      "@request.auth.isAdmin = true || @request.auth.role = 'Admin' || @request.auth.role = 'Colaborador'"
    app.save(forest)

    // Backfill idempotente: preenche só onde o status ainda não existe.
    app
      .db()
      .newQuery(
        `UPDATE forest_areas SET status = CASE WHEN is_active = 0 THEN 'INATIVA' ELSE 'ATIVA' END WHERE status = '' OR status IS NULL`,
      )
      .execute()

    // findCollectionByNameOrId LANÇA quando a coleção não existe
    // ("sql: no rows in result set") — nunca testar existência com if (!find...).
    let history = null
    try {
      history = app.findCollectionByNameOrId('forest_status_history')
    } catch (_) {
      history = null
    }
    if (!history) {
      history = new Collection({
        name: 'forest_status_history',
        type: 'base',
        listRule:
          "@request.auth.isAdmin = true || @request.auth.role = 'Admin' || @request.auth.role = 'Colaborador' || forest.user = @request.auth.id",
        viewRule:
          "@request.auth.isAdmin = true || @request.auth.role = 'Admin' || @request.auth.role = 'Colaborador' || forest.user = @request.auth.id",
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'forest',
            type: 'relation',
            required: true,
            collectionId: forest.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'from_status',
            type: 'select',
            values: ['ATIVA', 'INATIVA', 'EM HOMOLOGAÇÃO'],
            maxSelect: 1,
          },
          {
            name: 'to_status',
            type: 'select',
            required: true,
            values: ['ATIVA', 'INATIVA', 'EM HOMOLOGAÇÃO'],
            maxSelect: 1,
          },
          {
            name: 'changed_by',
            type: 'relation',
            required: false,
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
      })
      app.save(history)
      history.addIndex('idx_forest_history_forest', false, 'forest', '')
      app.save(history)
    }
  },
  (app) => {
    const forest = app.findCollectionByNameOrId('forest_areas')
    if (forest.fields.getByName('status')) {
      forest.fields.removeByName('status')
      app.save(forest)
    }
    try {
      app.delete(app.findCollectionByNameOrId('forest_status_history'))
    } catch (_) {
      // já não existe
    }
  },
)
