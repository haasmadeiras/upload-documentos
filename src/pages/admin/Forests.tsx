import { useState, useEffect } from 'react'
import { Plus, Trash2, Pencil, History } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import {
  getForestAreas,
  createForestArea,
  updateForestArea,
  deleteForestArea,
  getForestStatusHistory,
  FOREST_STATUS_OPTIONS,
  statusVariantFor,
  ForestArea,
  ForestStatus,
  ForestStatusHistory,
} from '@/services/forest_areas'
import { toast } from 'sonner'
import { Card, CardContent } from '@/components/ui/card'
import { useRealtime } from '@/hooks/use-realtime'

const STATUS_LABEL: Record<string, string> = {
  ATIVA: 'ATIVA',
  INATIVA: 'INATIVA',
  'EM HOMOLOGAÇÃO': 'EM HOMOLOGAÇÃO',
}

function ForestHistoryDialog({
  forest,
  onOpenChange,
}: {
  forest: ForestArea | null
  onOpenChange: (open: boolean) => void
}) {
  const [history, setHistory] = useState<ForestStatusHistory[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!forest) return
    setLoading(true)
    getForestStatusHistory(forest.id)
      .then(setHistory)
      .catch(() => toast.error('Erro ao carregar histórico de status'))
      .finally(() => setLoading(false))
  }, [forest])

  return (
    <Dialog open={!!forest} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Histórico de Status — {forest?.name}</DialogTitle>
          <DialogDescription>
            Alterações de status registradas para esta área florestal.
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <p className="py-4 text-sm text-muted-foreground">Carregando…</p>
        ) : history.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            Nenhuma alteração de status registrada.
          </p>
        ) : (
          <ol className="space-y-3 py-2 max-h-72 overflow-y-auto">
            {history.map((h) => (
              <li key={h.id} className="flex items-start gap-3 text-sm">
                <span className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0" />
                <div>
                  <p className="font-medium">
                    {h.from_status ? STATUS_LABEL[h.from_status] || h.from_status : '—'}
                    {' → '}
                    {STATUS_LABEL[h.to_status] || h.to_status}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(h.created.replace(' ', 'T')).toLocaleString('pt-BR')}
                    {h.expand?.changed_by?.name ? ` · por ${h.expand.changed_by.name}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default function AdminForests() {
  const [forests, setForests] = useState<ForestArea[]>([])
  const [loading, setLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [historyForest, setHistoryForest] = useState<ForestArea | null>(null)

  const [formData, setFormData] = useState<{
    name: string
    registration_number: string
    location: string
    status: ForestStatus
  }>({
    name: '',
    registration_number: '',
    location: '',
    status: 'ATIVA',
  })

  const load = async () => {
    try {
      const data = await getForestAreas()
      setForests(data)
    } catch (e) {
      toast.error('Erro ao carregar florestas')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  useRealtime('forest_areas', load)

  const handleOpenDialog = (f?: ForestArea) => {
    if (f) {
      setEditingId(f.id)
      setFormData({
        name: f.name,
        registration_number: f.registration_number || '',
        location: f.location || '',
        status: f.status || (f.is_active === false ? 'INATIVA' : 'ATIVA'),
      })
    } else {
      setEditingId(null)
      setFormData({
        name: '',
        registration_number: '',
        location: '',
        status: 'ATIVA' as ForestStatus,
      })
    }
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    try {
      if (editingId) {
        await updateForestArea(editingId, formData)
        toast.success('Atualizado com sucesso')
      } else {
        await createForestArea(formData)
        toast.success('Criado com sucesso')
      }
      setIsDialogOpen(false)
      load()
    } catch (err) {
      toast.error('Erro ao salvar')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Deseja excluir esta floresta?')) return
    try {
      await deleteForestArea(id)
      toast.success('Excluído com sucesso')
      load()
    } catch (err) {
      toast.error('Erro ao excluir')
    }
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Gestão de Florestas</h1>
          <p className="text-muted-foreground">Gerencie as áreas florestais e matrículas.</p>
        </div>
        <Button onClick={() => handleOpenDialog()}>
          <Plus className="w-4 h-4 mr-2" /> Nova Floresta
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Matrícula</TableHead>
                <TableHead>Localização</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {forests.length === 0 && !loading && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8">
                    Nenhuma floresta.
                  </TableCell>
                </TableRow>
              )}
              {forests.map((f) => (
                <TableRow key={f.id}>
                  <TableCell className="font-medium">{f.name}</TableCell>
                  <TableCell>{f.registration_number}</TableCell>
                  <TableCell>{f.location}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariantFor(f.status)}>{f.status || '—'}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Histórico de status de ${f.name}`}
                        onClick={() => setHistoryForest(f)}
                      >
                        <History className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleOpenDialog(f)}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(f.id)}
                        className="text-destructive"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar' : 'Nova'} Floresta</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="forest-name">Nome</Label>
              <Input
                id="forest-name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="forest-registration">Número da Matrícula</Label>
              <Input
                id="forest-registration"
                value={formData.registration_number}
                onChange={(e) => setFormData({ ...formData, registration_number: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="forest-location">Localização</Label>
              <Input
                id="forest-location"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={formData.status}
                onValueChange={(v) => setFormData({ ...formData, status: v as ForestStatus })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecione o status" />
                </SelectTrigger>
                <SelectContent>
                  {FOREST_STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {STATUS_LABEL[s] || s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleSave} disabled={!formData.name}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ForestHistoryDialog forest={historyForest} onOpenChange={() => setHistoryForest(null)} />
    </div>
  )
}
