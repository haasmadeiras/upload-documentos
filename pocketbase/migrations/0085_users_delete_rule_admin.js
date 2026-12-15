migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('users')

    // Delete only for Admin (isAdmin flag true or role 'Admin').
    // Never the last remaining Admin (there must exist ANOTHER admin user),
    // and never the currently logged-in user.
    // @collection.users self-join = implicit EXISTS: there is another record
    // in users, different from the one being deleted, that is an admin.
    const anotherAdmin =
      '(@collection.users.id ?!= id && @collection.users.isAdmin ?= true || ' +
      "@collection.users.id ?!= id && @collection.users.role ?= 'Admin')"
    collection.deleteRule =
      "(@request.auth.isAdmin = true || @request.auth.role = 'Admin') && " +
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
