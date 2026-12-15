// Cria (ou atualiza) o usuário Colaborador juarez.pedroso@haasmadeiras.com.br.
// Idempotente: se já existir (por e-mail), apenas garante role/senha/verificação.
//
// tax_id tem índice UNIQUE e o valor vazio já pertence ao usuário Admin seed
// (ver idx_users_tax_id), então um novo registro precisa de um tax_id sentinela
// único para não violar a constraint. Sendo usuário Colaborador (interno),
// o tax_id não é usado para vínculo com fornecedor.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const email = 'juarez.pedroso@haasmadeiras.com.br'
    const sentinelTaxId = 'COLAB-JUAREZ-PEDROSO'

    try {
      const record = app.findAuthRecordByEmail('_pb_users_auth_', email)
      record.setPassword('jpf_haas')
      record.setVerified(true)
      record.set('role', 'Colaborador')
      record.set('isAdmin', false)
      record.set('active', true)
      if (!record.getString('name')) {
        record.set('name', 'Juarez Pedroso')
      }
      if (!record.getString('tax_id')) {
        record.set('tax_id', sentinelTaxId)
      }
      app.save(record)
      console.log('migration 0084: usuário existente atualizado: ' + email)
    } catch (_) {
      const record = new Record(users)
      record.setEmail(email)
      record.setPassword('jpf_haas')
      record.setVerified(true)
      record.set('name', 'Juarez Pedroso')
      record.set('role', 'Colaborador')
      record.set('isAdmin', false)
      record.set('active', true)
      record.set('tax_id', sentinelTaxId)
      app.save(record)
      console.log('migration 0084: usuário criado: ' + email)
    }
  },
  (app) => {
    try {
      const record = app.findAuthRecordByEmail(
        '_pb_users_auth_',
        'juarez.pedroso@haasmadeiras.com.br',
      )
      if (
        record.getString('name') === 'Juarez Pedroso' &&
        record.getString('role') === 'Colaborador'
      ) {
        app.delete(record)
      }
    } catch (_) {}
  },
)
