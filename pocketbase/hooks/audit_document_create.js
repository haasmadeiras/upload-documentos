onRecordAfterCreateSuccess((e) => {
  const auditLogs = $app.findCollectionByNameOrId('audit_logs')
  const record = new Record(auditLogs)
  record.set('action', 'Create')

  if (e.auth) {
    // Colaborador é admin de nível 2: o log de auditoria dele vai para
    // admin_user (mesmo treatment de Admin), junto com a origem do envio.
    if (
      e.auth.getString('role') === 'Admin' ||
      e.auth.getBool('isAdmin') ||
      e.auth.getString('role') === 'Colaborador'
    ) {
      record.set('admin_user', e.auth.id)
    } else {
      record.set('target_user', e.auth.id)
    }
  }

  record.set('details', {
    collection: 'documents',
    recordId: e.record.id,
    title: e.record.getString('title'),
    message: 'Document created',
  })

  $app.save(record)
  return e.next()
}, 'documents')
