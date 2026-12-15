import { useState } from 'react'
import { Loader2, Power, PowerOff, Trash2 } from 'lucide-react'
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

const LABELS: Record<EntityKind, { one: string; delete: string }> = {
  employee: {
    one: 'colaborador',
    delete:
      'O colaborador será removido permanentemente. Os documentos já anexados a ele também serão excluídos.',
  },
  vehicle: {
    one: 'veículo',
    delete:
      'O veículo será removido permanentemente. Os documentos já anexados a ele também serão excluídos.',
  },
  contract: {
    one: 'contratado',
    delete:
      'O contratado será removido permanentemente. Os documentos já anexados a ele também serão excluídos.',
  },
}

/**
 * Ações Inativar/Reativar e Excluir de um cadastro (Colaboradores, Veículos,
 * Contratados) em /admin/upload-documentos. A exclusão remove junto os
 * documentos vinculados (documents.employee/vehicle/contract) para não deixar
 * anexos órfãos inflando o painel de documentos do fornecedor.
 */
export function EntityRowActions({
  kind,
  record,
  onChanged,
}: {
  kind: EntityKind
  record: { id: string; is_active?: boolean }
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

  const remove = async () => {
    setBusy(true)
    try {
      // Remove primeiro os documentos vinculados; a listagem some via realtime.
      const docs = await pb.collection('documents').getFullList({
        filter: `${entity.docField} = "${record.id}"`,
        requestKey: null,
      })
      await Promise.all(docs.map((d) => pb.collection('documents').delete(d.id)))
      await pb.collection(entity.collection).delete(record.id)
      toast.success('Cadastro excluído com sucesso!')
      onChanged()
    } catch (err: any) {
      toast.error(`Erro ao excluir ${labels.one}.`, { description: getErrorMessage(err) })
    } finally {
      setBusy(false)
      setConfirmDelete(false)
    }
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

      {/* Confirmação de exclusão. */}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este {labels.one}?</AlertDialogTitle>
            <AlertDialogDescription>{labels.delete}</AlertDialogDescription>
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
