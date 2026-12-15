import { useState } from 'react'
import { ArchiveRestore, Loader2, Power, PowerOff, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { getErrorMessage } from '@/lib/pocketbase/errors'

type EntityKind = 'employee' | 'vehicle' | 'contract'

/** Coleção e campo de vínculo em `documents` por tipo de cadastro. */
const ENTITY: Record<EntityKind, { collection: string; docField: string }> = {
  employee: { collection: 'employees', docField: 'employee' },
  vehicle: { collection: 'vehicles', docField: 'vehicle' },
  contract: { collection: 'contracts', docField: 'contract' },
}

const LABELS: Record<EntityKind, { one: string }> = {
  employee: { one: 'colaborador' },
  vehicle: { one: 'veículo' },
  contract: { one: 'contratado' },
}

/**
 * Ações Inativar/Reativar, Excluir e Restaurar de um cadastro (Colaboradores,
 * Veículos, Contratados) em /admin/upload-documentos. A exclusão é um soft
 * delete: grava `deleted_at` em vez de apagar o registro, preservando o
 * histórico de documentos anexados (documents.employee/vehicle/contract) —
 * o cadastro sai da listagem ativa e fica consultável na seção "Histórico".
 */
export function EntityRowActions({
  kind,
  record,
  onChanged,
}: {
  kind: EntityKind
  record: { id: string; is_active?: boolean; deleted_at?: string }
  onChanged: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmToggle, setConfirmToggle] = useState(false)

  const inactive = record.is_active === false
  const entity = ENTITY[kind]
  const labels = LABELS[kind]

  const setInactive = async (value: boolean) => {
    setBusy(true)
    try {
      await pb.collection(entity.collection).update(record.id, { is_active: value })
      toast.success(value ? 'Cadastro reativado com sucesso!' : 'Cadastro inativado com sucesso!')
      onChanged()
    } catch (err: any) {
      toast.error(`Erro ao ${value ? 'reativar' : 'inativar'} ${labels.one}.`, {
        description: getErrorMessage(err),
      })
    } finally {
      setBusy(false)
      setConfirmToggle(false)
    }
  }

  /** Soft delete: o cadastro e os documentos anexados permanecem salvos. */
  const remove = async () => {
    setBusy(true)
    try {
      await pb
        .collection(entity.collection)
        .update(record.id, { deleted_at: new Date().toISOString().replace('T', ' ') })
      toast.success('Cadastro excluído. O histórico de documentos dele permanece consultável.')
      onChanged()
    } catch (err: any) {
      toast.error(`Erro ao excluir ${labels.one}.`, { description: getErrorMessage(err) })
    } finally {
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  /** Volta o cadastro para a listagem ativa (histórico de documentos intacto). */
  const restore = async () => {
    setBusy(true)
    try {
      await pb.collection(entity.collection).update(record.id, { deleted_at: null })
      toast.success('Cadastro restaurado para a listagem ativa.')
      onChanged()
    } catch (err: any) {
      toast.error(`Erro ao restaurar ${labels.one}.`, { description: getErrorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  if (record.deleted_at) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="gap-1.5 text-muted-foreground hover:text-foreground"
        disabled={busy}
        aria-label={`Restaurar ${labels.one} para a listagem ativa`}
        onClick={() => void restore()}
      >
        {busy ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <ArchiveRestore className="w-4 h-4" />
        )}
        Restaurar
      </Button>
    )
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="gap-1.5 text-muted-foreground hover:text-foreground"
        disabled={busy}
        aria-label={inactive ? `Reativar ${labels.one}` : `Inativar ${labels.one}`}
        onClick={() => setConfirmToggle(true)}
      >
        {busy ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : inactive ? (
          <Power className="w-4 h-4" />
        ) : (
          <PowerOff className="w-4 h-4" />
        )}
        {inactive ? 'Reativar' : 'Inativar'}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="gap-1.5 text-destructive hover:text-destructive"
        disabled={busy}
        aria-label={`Excluir ${labels.one}`}
        onClick={() => setConfirmDelete(true)}
      >
        <Trash2 className="w-4 h-4" />
        Excluir
      </Button>

      {/* Confirmação de inativar/reativar. */}
      <AlertDialog open={confirmToggle} onOpenChange={setConfirmToggle}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {inactive ? 'Reativar' : 'Inativar'} este {labels.one}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {inactive
                ? 'O cadastro volta a valer e as exigências de documento voltam a ser cobradas.'
                : 'O cadastro continua listado, marcado como inativo, e deixa de ter documentos exigidos — mas nada é apagado.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void setInactive(!inactive)}>
              {inactive ? 'Reativar' : 'Inativar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação de exclusão (soft delete — histórico preservado). */}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este {labels.one}?</AlertDialogTitle>
            <AlertDialogDescription>
              O {labels.one} sai da listagem ativa e vai para o Histórico desta tela. Os documentos
              já anexados a ele permanecem salvos e continuam consultáveis — nada é apagado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void remove()}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
