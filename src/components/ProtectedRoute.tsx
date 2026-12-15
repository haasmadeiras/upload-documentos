import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'

export function ProtectedRoute({
  adminOnly = false,
  auditOnly = false,
}: {
  adminOnly?: boolean
  auditOnly?: boolean
}) {
  const { user, isAuthenticated, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="text-sm text-slate-500">Verificando sessão...</p>
        </div>
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  // adminOnly: Admin e Colaborador acessam as telas de gestão; Fornecedor não.
  // auditOnly: apenas Admin (logs/auditoria).
  const isStaff = user.isAdmin === true || user.role === 'Admin' || user.role === 'Colaborador'
  const isAdmin = user.isAdmin === true || user.role === 'Admin'

  if (adminOnly && !isStaff) {
    return <Navigate to="/login" replace />
  }

  if (auditOnly && !isAdmin) {
    return <Navigate to="/admin" replace />
  }

  return <Outlet />
}
