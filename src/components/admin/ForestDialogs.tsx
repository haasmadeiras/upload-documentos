import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  updateForestArea,
  getForestStatusHistory,
  FOREST_STATUS_OPTIONS,
  type ForestArea,
  type ForestStatusHistory,
} from '@/services/forest_areas'

/** Diálogo de edição da área florestal: dados + status (ATIVA/INATIVA/EM HOMOLOGAÇÃO). */
export function ForestEditDialog({
  forest,
  open,
  onOpenChange,
  onSaved,
}: {
  forest: ForestArea | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: () => void
}) {
  const [form, setForm] = useState({
    name: '',
    registration_number: '',
    location: '',
    status: 'ATIVA',
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (forest) {
      setForm({
        name: forest.name || '',
        registration_number: forest.registration_number || '',
        location: forest.location || '',
        status: forest.status || (forest.is_active === false ? 'INATIVA' : 'ATIVA'),
      })
    }
  }, [forest])

  const handleSave = async () => {
    if (!forest || !form.name.trim()) return
    setSaving(true)
    try {
      await updateForestArea(forest.id, {
        name: form.name,
        registration_number: form.registration_number,
        location: form.location,
        status: form.status as ForestArea['status'],
      })
      toast.success('Floresta atualizada com sucesso')
      onOpenChange(false)
      onSaved?.()
    } catch (err) {
      console.error(err)
      toast.error('Erro ao atualizar floresta')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar Área Florestal</DialogTitle>
          <DialogDescription>
            Atualize os dados e o status da área. Cada mudança de status fica registrada no
            histórico.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="forest-edit-name">Nome</Label>
            <Input
              id="forest-edit-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="forest-edit-registration">Número da Matrícula</Label>
            <Input
              id="forest-edit-registration"
              value={form.registration_number}
              onChange={(e) => setForm({ ...form, registration_number: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="forest-edit-location">Localização</Label>
            <Input
              id="forest-edit-location"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="forest-edit-status">Status</Label>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <SelectTrigger id="forest-edit-status" className="w-full">
                <SelectValue placeholder="Selecione o status" />
              </SelectTrigger>
              <SelectContent>
                {FOREST_STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving || !form.name.trim()}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Salvar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Diálogo com o histórico de mudanças de status da área florestal. */
export function ForestHistoryDialog({
  forest,
  open,
  onOpenChange,
}: {
  forest: ForestArea | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [history, setHistory] = useState<ForestStatusHistory[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open || !forest) return
    setLoading(true)
    getForestStatusHistory(forest.id)
      .then(setHistory)
      .catch(() => toast.error('Erro ao carregar histórico de status'))
      .finally(() => setLoading(false))
  }, [open, forest])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
                <span className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0" aria-hidden />
                <div>
                  <p className="font-medium">
                    {h.from_status || '—'} → {h.to_status}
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
