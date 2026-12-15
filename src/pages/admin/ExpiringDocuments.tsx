import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { FileWarning, Loader2, ArrowLeft, Trash2, Eye } from 'lucide-react'
import { Link } from 'react-router-dom'

import pb from '@/lib/pocketbase/client'
import { toast } from 'sonner'
import { useRealtime } from '@/hooks/use-realtime'
import { isExpiringSoon, ExpiryCell, docOwnerName } from '@/lib/docFilters'
import { getDocuments } from '@/services/documents'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'

export default function AdminExpiringDocuments() {
  const { user, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const [documents, setDocuments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const isMaster = user?.isAdmin === true || user?.role === 'Admin' || user?.role === 'Colaborador'

  useEffect(() => {
    if (isAuthenticated && !isMaster) {
      navigate('/dashboard')
    }
  }, [isAuthenticated, isMaster, navigate])

  const fetchExpiringDocs = async () => {
    try {
      // Vencem nos próximos 30 dias (de hoje até hoje+30, no fuso do navegador),
      // usando o expiration_date real gravado no documento. Rejeitados não entram.
      const records = await getDocuments(
        "status != 'Rejected' && expiration_date != ''",
        'supplier,definition,user,employee,vehicle,contract,forest_area',
      )
      setDocuments(
        records
          .filter((d: any) => isExpiringSoon(d))
          .sort(
            (a: any, b: any) =>
              new Date(a.expiration_date).getTime() - new Date(b.expiration_date).getTime(),
          ),
      )
    } catch (error) {
      console.error('Error fetching expiring documents:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isMaster) {
      fetchExpiringDocs()
    }
  }, [isMaster])

  useRealtime('documents', () => {
    if (isMaster) {
      fetchExpiringDocs()
    }
  })

  const handleDelete = async (id: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este documento?')) return
    try {
      await pb.collection('documents').delete(id)
      setDocuments((prev) => prev.filter((doc) => doc.id !== id))
      toast.success('Documento excluído com sucesso')
    } catch (error) {
      console.error(error)
      toast.error('Erro ao excluir documento')
    }
  }

  if (!isMaster) return null

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center space-x-4">
        <Button variant="outline" size="icon" asChild>
          <Link to="/admin">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Docs a Vencer</h1>
          <p className="text-muted-foreground mt-1">
            Documentos que irão expirar nos próximos 30 dias.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <FileWarning className="w-5 h-5 text-orange-500" />
            <span>Documentos a Vencer (30 dias)</span>
          </CardTitle>
          <CardDescription>
            Lista de documentos organizados pela data de validade mais próxima.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Documento</TableHead>
                <TableHead>Fornecedor</TableHead>
                <TableHead>Data de Criação</TableHead>
                <TableHead>Data de Validade</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center h-32">
                    <div className="flex items-center justify-center">
                      <Loader2 className="h-6 w-6 animate-spin text-primary mr-2" />
                      <span>Carregando documentos...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : documents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center h-32 text-muted-foreground">
                    Nenhum documento a vencer encontrado.
                  </TableCell>
                </TableRow>
              ) : (
                documents.map((doc) => (
                  <TableRow key={doc.id}>
                    <TableCell className="font-medium">
                      {doc.title || doc.expand?.definition?.name || 'Documento'}
                    </TableCell>
                    <TableCell>{docOwnerName(doc)}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {format(new Date(doc.created), 'dd/MM/yyyy')}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <ExpiryCell date={doc.expiration_date} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={doc.status} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-2">
                        {doc.expand?.definition?.category ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              navigate(
                                `/admin/documents/category/${doc.expand.definition.category}?review=${doc.id}`,
                              )
                            }
                          >
                            <Eye className="w-4 h-4 mr-2" /> Revisar
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">Sem categoria</span>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleDelete(doc.id)}
                          aria-label="Excluir documento"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
