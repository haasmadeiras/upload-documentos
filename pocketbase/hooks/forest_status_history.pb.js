/// <reference path="../pb_data/types.d.ts" />
// Grava um registro em forest_status_history sempre que o campo `status` de uma
// área florestal muda (ou recebe o primeiro valor). Roda server-side: nem
// Admin/Colaborador precisa de createRule na coleção de histórico.
// onRecordAfterUpdateRequest foi removido no PocketBase v0.23 — usa-se
// onRecordAfterUpdateSuccess (roda após a gravação efetivar, e.next() no fim).
onRecordAfterUpdateSuccess((e) => {
  const before = e.record.original()
  const after = e.record
  const from = before.get('status') || ''
  const to = after.get('status') || ''
  if (!to || from === to) return e.next()

  let changedBy = ''
  try {
    changedBy = e.requestInfo().auth?.id || ''
  } catch {}

  try {
    const collection = $app.findCollectionByNameOrId('forest_status_history')
    const history = new Record(collection)
    history.set('forest', after.id)
    if (from) history.set('from_status', from)
    history.set('to_status', to)
    if (changedBy) history.set('changed_by', changedBy)
    $app.save(history)
  } catch (err) {
    console.log('Error saving forest status history: ' + err.message)
  }
  return e.next()
}, 'forest_areas')
