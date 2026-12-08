import { useState } from 'react'
import { Loader2, UserPlus, Truck, FileSignature } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { formatCPF, isValidCPF, formatCNPJ, isValidCNPJ } from '@/lib/utils'
import { useAuth } from '@/hooks/use-auth'
import { createEmployee, type Employee } from '@/services/employees'
import { createVehicle, type Vehicle } from '@/services/vehicles'
import { createContract, type Contract } from '@/services/contracts'
import type { ForestArea } from '@/services/forest_areas'

/** Campos de vínculo no `documents` por tipo de módulo (igual ao AdminDocumentUploadForm). */
export const TARGET_FIELD: Record<string, string> = {
  supplier: 'supplier',
  employee: 'employee',
  vehicle: 'vehicle',
  contract: 'contract',
  forest: 'forest_area',
}

interface EntityCreateDialogsProps {
  /** Módulo aberto ('Dados do Fornecedor' não tem cadastro próprio). */
  module: 'employee' | 'vehicle' | 'contract' | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Fornecedor dono dos registros (usuário da role Fornecedor). */
  supplierUserId: string
  forestAreas: ForestArea[]
  onCreated: (record: any) => void
}

/**
 * Diálogos de cadastro rápido de Funcionário / Veículo / Contratado
 * dentro da visão de um fornecedor em /admin/upload-documentos.
 * Reutiliza os mesmos campos e validações das telas administrativas
 * existentes (portal/Employees e admin/Contracts).
 */
export function EntityCreateDialogs({
  module,
  open,
  onOpenChange,
  supplierUserId,
  forestAreas,
  onCreated,
}: EntityCreateDialogsProps) {
  const { user } = useAuth()
  const [saving, setSaving] = useState(false)

  const close = () => onOpenChange(false)

  const wrapSave = async (fn: () => Promise<any>, successMsg: string) => {
    setSaving(true)
    try {
      const record = await fn()
      toast.success(successMsg)
      onCreated(record)
      close()
    } catch (err: any) {
      toast.error('Erro ao salvar cadastro.', { description: getErrorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  /** Rastreabilidade: quem fez o cadastro (equipe ou o próprio fornecedor). */
  const provenance = {
    created_by: user?.id,
    created_by_role: (user?.role as 'Admin' | 'Colaborador' | 'Fornecedor') || 'Fornecedor',
  }

  return (
    <>
      <EmployeeCreateDialog
        open={open && module === 'employee'}
        onOpenChange={onOpenChange}
        supplierUserId={supplierUserId}
        forestAreas={forestAreas}
        saving={saving}
        onSave={(data) =>
          wrapSave(
            () => createEmployee({ ...provenance, ...data } as Partial<Employee>),
            'Funcionário cadastrado com sucesso!',
          )
        }
      />
      <VehicleCreateDialog
        open={open && module === 'vehicle'}
        onOpenChange={onOpenChange}
        supplierUserId={supplierUserId}
        forestAreas={forestAreas}
        saving={saving}
        onSave={(data) =>
          wrapSave(
            () => createVehicle({ ...provenance, ...data } as Partial<Vehicle>),
            'Veículo cadastrado com sucesso!',
          )
        }
      />
      <ContractCreateDialog
        open={open && module === 'contract'}
        onOpenChange={onOpenChange}
        supplierUserId={supplierUserId}
        saving={saving}
        onSave={(data) =>
          wrapSave(
            () => createContract({ ...provenance, ...data } as Partial<Contract>),
            'Contratado cadastrado com sucesso!',
          )
        }
      />
    </>
  )
}

function ForestAreaSelect({
  value,
  onChange,
  forestAreas,
}: {
  value: string
  onChange: (v: string) => void
  forestAreas: ForestArea[]
}) {
  return (
    <div className="space-y-2">
      <Label>Área Florestal</Label>
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder="Selecione a área florestal" />
        </SelectTrigger>
        <SelectContent>
          {forestAreas.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              {f.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {forestAreas.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Nenhuma área florestal vinculada a este fornecedor.
        </p>
      )}
    </div>
  )
}

function EmployeeCreateDialog({
  open,
  onOpenChange,
  supplierUserId,
  forestAreas,
  saving,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  supplierUserId: string
  forestAreas: ForestArea[]
  saving: boolean
  onSave: (data: any) => void
}) {
  const [name, setName] = useState('')
  const [taxId, setTaxId] = useState('')
  const [empRole, setEmpRole] = useState<'motorista' | 'operador' | 'outros'>('motorista')
  const [forestArea, setForestArea] = useState('')

  const taxIdCleaned = taxId.replace(/\D/g, '')
  const invalid =
    !name.trim() || taxIdCleaned.length !== 11 || !isValidCPF(taxIdCleaned) || !forestArea

  const handleSave = () => {
    if (invalid) return
    onSave({
      name: name.trim(),
      tax_id: taxIdCleaned,
      role: empRole,
      user: supplierUserId,
      forest_area: forestArea,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-primary" />
            Cadastrar Funcionário
          </DialogTitle>
          <DialogDescription>
            Os mesmos dados exigidos no cadastro de funcionários do fornecedor.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="emp-name">Nome Completo</Label>
            <Input
              id="emp-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome do funcionário"
              autoComplete="off"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="emp-taxid">CPF</Label>
            <Input
              id="emp-taxid"
              value={formatCPF(taxId) || ''}
              onChange={(e) => setTaxId(e.target.value)}
              placeholder="000.000.000-00"
              inputMode="numeric"
              autoComplete="off"
            />
          </div>
          <div className="space-y-2">
            <Label>Função</Label>
            <Select value={empRole} onValueChange={(v: any) => setEmpRole(v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a função" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="motorista">Motorista</SelectItem>
                <SelectItem value="operador">Operador</SelectItem>
                <SelectItem value="outros">Outros</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <ForestAreaSelect value={forestArea} onChange={setForestArea} forestAreas={forestAreas} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={invalid || saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function VehicleCreateDialog({
  open,
  onOpenChange,
  supplierUserId,
  forestAreas,
  saving,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  supplierUserId: string
  forestAreas: ForestArea[]
  saving: boolean
  onSave: (data: any) => void
}) {
  const [plate, setPlate] = useState('')
  const [model, setModel] = useState('')
  const [brand, setBrand] = useState('')
  const [year, setYear] = useState('')
  const [forestArea, setForestArea] = useState('')

  const invalid = !plate.trim() || !model.trim() || !brand.trim() || !forestArea

  const handleSave = () => {
    if (invalid) return
    onSave({
      plate: plate.trim().toUpperCase(),
      model: model.trim(),
      brand: brand.trim(),
      year: year ? Number(year) : undefined,
      user: supplierUserId,
      forest_area: forestArea,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-primary" />
            Cadastrar Veículo
          </DialogTitle>
          <DialogDescription>Placa, modelo, marca e área florestal do veículo.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="veh-plate">Placa</Label>
            <Input
              id="veh-plate"
              value={plate}
              onChange={(e) => setPlate(e.target.value.toUpperCase())}
              placeholder="ABC1D23"
              maxLength={8}
              autoComplete="off"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="veh-model">Modelo</Label>
              <Input
                id="veh-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Ex.: FH 540"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="veh-brand">Marca</Label>
              <Input
                id="veh-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Ex.: Volvo"
                autoComplete="off"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="veh-year">Ano</Label>
            <Input
              id="veh-year"
              value={year}
              onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="2024"
              inputMode="numeric"
              autoComplete="off"
            />
          </div>
          <ForestAreaSelect value={forestArea} onChange={setForestArea} forestAreas={forestAreas} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={invalid || saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ContractCreateDialog({
  open,
  onOpenChange,
  supplierUserId,
  saving,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  supplierUserId: string
  saving: boolean
  onSave: (data: any) => void
}) {
  const [contractNumber, setContractNumber] = useState('')
  const [description, setDescription] = useState('')

  const invalid = !contractNumber.trim()

  const handleSave = () => {
    if (invalid) return
    onSave({
      contract_number: contractNumber.trim(),
      description: description.trim(),
      user: supplierUserId,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSignature className="w-5 h-5 text-primary" />
            Cadastrar Contratado
          </DialogTitle>
          <DialogDescription>
            Contrato de prestação de serviços vinculado ao fornecedor.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="ct-number">Número do Contrato</Label>
            <Input
              id="ct-number"
              value={contractNumber}
              onChange={(e) => setContractNumber(e.target.value)}
              placeholder="Ex.: 2026-001"
              autoComplete="off"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ct-desc">Descrição</Label>
            <Textarea
              id="ct-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrição do contrato"
              autoComplete="off"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={invalid || saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
