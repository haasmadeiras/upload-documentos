import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  UploadCloud,
  FileText,
  Building2,
  Users,
  Car,
  FileSignature,
  TreePine,
  ArrowLeft,
  Search,
  X,
  UserPlus,
  Truck,
} from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { History, ChevronDown, ChevronRight, Pencil } from 'lucide-react'
import { EntityRowActions } from '@/components/admin/EntityRowActions'
import { AdminDocumentUploadForm } from '@/components/admin/AdminDocumentUploadForm'
// Passa o id do CADASTRO do fornecedor para o formulário: é ele que o
// documento grava no campo `supplier` (fornecedor responsável), nunca o
// usuário interno que anexou o arquivo (user/upload_by).
import { EntityCreateDialogs } from '@/components/admin/EntityCreateDialogs'
import { ModuleRequirements } from '@/components/admin/ModuleRequirements'
import { getDocumentDefinitions } from '@/services/document_definitions'
import type { DocumentDefinition } from '@/services/document_definitions'
import { getCorporateGroupUserIds } from '@/services/suppliers'

import type { ForestArea, ForestStatus } from '@/services/forest_areas'
import { ForestEditDialog, ForestHistoryDialog } from '@/components/admin/ForestDialogs'
import { statusVariantFor } from '@/services/forest_areas'

/** Módulos/áreas que um fornecedor pode ter, com o campo de vínculo em `documents`. */
const MODULES = [
  { key: 'supplier', label: 'Empresa (Fornecedor)', icon: Building2, docField: 'supplier' },
  { key: 'employee', label: 'Colaboradores', icon: Users, docField: 'employee' },
  { key: 'vehicle', label: 'Veículos', icon: Car, docField: 'vehicle' },
  { key: 'contract', label: 'Contratados', icon: FileSignature, docField: 'contract' },
  { key: 'forest', label: 'Áreas Florestais', icon: TreePine, docField: 'forest_area' },
] as const

type ModuleKey = (typeof MODULES)[number]['key']

/** Linha exibida nos módulos do passo 2 (itens ativos e do histórico). */
interface ModuleItem {
  id: string
  label: string
  subtitle?: string
  inactive?: boolean
}

/** Monta as linhas de um módulo a partir dos registros brutos. */
function toItems(
  list: any[],
  subtitleOf: (r: any) => string,
  labelOf: (r: any) => string,
  inactiveOf?: (r: any) => boolean,
): ModuleItem[] {
  return list.map((r) => ({
    id: r.id,
    label: labelOf(r),
    subtitle: subtitleOf(r),
    inactive: inactiveOf ? inactiveOf(r) : undefined,
  }))
}

interface SelectedModule {
  key: ModuleKey
  /** Id do cadastro vinculado ao documento (fornecedor, funcionário, veículo...). */
  targetId: string
  label: string
}

/** Categorias que aparecem como requisitos na visão do fornecedor, por módulo. */
const MODULE_CATEGORY_NAMES: Record<ModuleKey, string[]> = {
  supplier: ['Fornecedor', 'Matrícula', 'Floresta'],
  employee: ['Funcionário'],
  vehicle: ['Veículos'],
  contract: ['Contratados'],
  forest: ['Floresta', 'Matrícula'],
}

export default function AdminUploadDocuments() {
  const { user } = useAuth()

  const [search, setSearch] = useState('')
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [loadingSuppliers, setLoadingSuppliers] = useState(true)

  /** Fornecedor aberto no passo 2 (null = listagem). */
  const [selectedSupplier, setSelectedSupplier] = useState<any | null>(null)
  /** Módulo/cadastro selecionado no passo 3 (null = resumo do fornecedor). */
  const [selectedModule, setSelectedModule] = useState<SelectedModule | null>(null)
  /** Requisito (definição de documento) selecionado no passo 4 (null = painel do módulo). */
  const [selectedDefinition, setSelectedDefinition] = useState<DocumentDefinition | null>(null)
  /** Definições de documento carregadas uma vez (com a categoria expandida). */
  const [definitions, setDefinitions] = useState<DocumentDefinition[]>([])
  /**
   * Ids de usuário do grupo corporativo do fornecedor aberto (matriz + filiais).
   * Usado no módulo Empresa (Fornecedor), onde o portal grava o documento apenas
   * com `user` (sem preencher `supplier`) — o mesmo critério das demais telas.
   */
  const [groupUserIds, setGroupUserIds] = useState<string[]>([])
  /**
   * Passo 3: cadastro alvo está inativo? (colaborador/veículo/contratado)
   * Inativo = as exigências de documento deixam de ser cobradas no painel.
   */
  const [targetInactive, setTargetInactive] = useState(false)
  const [entitiesTick, setEntitiesTick] = useState(0)

  // Perfis permitidos: Admin (ou isAdmin) e Colaborador — igual às demais telas admin.
  const isAdminOrColab =
    user?.isAdmin === true || user?.role === 'Admin' || user?.role === 'Colaborador'

  const loadSuppliers = async () => {
    try {
      const list = await pb.collection('suppliers').getFullList({
        sort: 'name',
        requestKey: null,
      })
      setSuppliers(list)
    } catch (err) {
      console.error('Erro ao carregar fornecedores:', err)
    } finally {
      setLoadingSuppliers(false)
    }
  }

  useEffect(() => {
    if (!isAdminOrColab) return
    loadSuppliers()
    // Carrega definições (com a categoria expandida) para o passo 3.
    ;(async () => {
      try {
        const defs = await getDocumentDefinitions()
        setDefinitions(defs)
      } catch (err) {
        console.error('Erro ao carregar definições de documentos:', err)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useRealtime('suppliers', () => {
    loadSuppliers()
  })

  // Carrega os ids de usuário do grupo corporativo quando um fornecedor é aberto,
  // para o painel do módulo Empresa buscar os documentos por `user`.
  useEffect(() => {
    let cancelled = false
    if (!selectedSupplier) {
      setGroupUserIds([])
      return
    }
    ;(async () => {
      try {
        const ids = await getCorporateGroupUserIds(selectedSupplier.id)
        if (!cancelled) setGroupUserIds(ids)
      } catch (err) {
        console.error('Erro ao buscar grupo corporativo:', err)
        if (!cancelled) setGroupUserIds([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selectedSupplier?.id])

  // Busca o cadastro alvo do passo 3 para saber se está inativo (is_active=false).
  // Vale para colaborador/veículo/contratado (is_active da 0082) e para áreas
  // florestais (is_active controlado pelo cadastro do fornecedor).
  useRealtime('employees', () => setEntitiesTick((t) => t + 1))
  useRealtime('vehicles', () => setEntitiesTick((t) => t + 1))
  useRealtime('contracts', () => setEntitiesTick((t) => t + 1))
  useRealtime('forest_areas', () => setEntitiesTick((t) => t + 1))
  useEffect(() => {
    let cancelled = false
    setTargetInactive(false)
    if (!selectedModule) return
    const collectionByModule: Partial<Record<ModuleKey, string>> = {
      employee: 'employees',
      vehicle: 'vehicles',
      contract: 'contracts',
      forest: 'forest_areas',
    }
    const collection = collectionByModule[selectedModule.key]
    if (!collection) return
    ;(async () => {
      try {
        const rec = await pb
          .collection(collection)
          .getOne(selectedModule.targetId, { requestKey: null })
        if (!cancelled)
          setTargetInactive((rec as any).is_active === false || (rec as any).status === 'INATIVA')
      } catch {
        if (!cancelled) setTargetInactive(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selectedModule?.key, selectedModule?.targetId, entitiesTick])

  const filteredSuppliers = suppliers.filter((s) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    const haystack = [s.name, s.legal_name, s.tax_id, s.email, s.municipio, s.uf]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })

  if (!isAdminOrColab) {
    return (
      <div className="p-8 text-center text-red-500">
        Acesso negado. Apenas usuários com perfil Admin ou Colaborador podem acessar esta página.
      </div>
    )
  }

  // Passo 4: formulário de upload do requisito (definição + alvo corretos).
  if (selectedSupplier && selectedModule && selectedDefinition) {
    return (
      <AdminDocumentUploadForm
        definition={selectedDefinition}
        target={{
          tab: selectedModule.key,
          id: selectedModule.targetId,
          label: selectedModule.label,
        }}
        supplierId={selectedSupplier.id}
        supplierUserIds={groupUserIds}
        onBack={() => setSelectedDefinition(null)}
      />
    )
  }

  // Passo 3: painel único do módulo/cadastro (requisitos + já anexados).
  if (selectedSupplier && selectedModule) {
    const categoryNames = MODULE_CATEGORY_NAMES[selectedModule.key] || []
    const moduleDefinitions = definitions.filter((d) => {
      const cat = d.expand?.category
      if (!cat) return false
      const label = cat.name || ''
      if (categoryNames.includes(label)) return true
      // Fallback: casa também por id, caso o nome da categoria mude no banco.
      return categoryNames.includes(cat.id)
    })
    return (
      <ModuleRequirements
        moduleKey={selectedModule.key}
        targetId={selectedModule.targetId}
        label={`${selectedModule.label} — ${selectedSupplier.legal_name || selectedSupplier.name}`}
        definitions={moduleDefinitions}
        supplierUserIds={groupUserIds}
        targetInactive={targetInactive}
        onBack={() => setSelectedModule(null)}
        onAnexar={(def) => setSelectedDefinition(def)}
      />
    )
  }

  const backToList = () => {
    setSelectedSupplier(null)
    setSearch('')
  }

  if (selectedSupplier) {
    return (
      <SupplierModulesView
        supplier={selectedSupplier}
        groupUserIds={groupUserIds}
        onBack={backToList}
        onSelectModule={(mod) => setSelectedModule(mod)}
      />
    )
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-start gap-4">
        <div className="p-3 rounded-lg bg-primary/10">
          <UploadCloud className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Upload de Documentos</h1>
          <p className="text-muted-foreground">
            Selecione um fornecedor para anexar os documentos de cada módulo/área dele — o mesmo
            fluxo de validação por IA do portal.
          </p>
        </div>
      </div>

      {/* Passo 1: busca/seleção do fornecedor (única aba). */}
      <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar fornecedor por nome, CNPJ/CPF..."
            className="pl-9 pr-9"
            type="search"
            aria-label="Buscar fornecedor"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
              aria-label="Limpar busca"
              onClick={() => setSearch('')}
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
        <span className="text-sm text-muted-foreground" role="status">
          {filteredSuppliers.length} fornecedor(es)
        </span>
      </div>

      {loadingSuppliers ? (
        <div className="flex justify-center p-8">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
        </div>
      ) : filteredSuppliers.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Nenhum fornecedor encontrado{search ? ` para "${search}"` : ''}.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" role="list">
          {filteredSuppliers.map((s) => {
            const label = s.legal_name || s.name
            const subtitle = [s.tax_id, s.email].filter(Boolean).join(' • ')
            return (
              <li key={s.id}>
                <Card className="flex flex-col h-full">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base truncate">{label}</CardTitle>
                    <CardDescription className="truncate">{subtitle || '\u00A0'}</CardDescription>
                  </CardHeader>
                  <CardContent className="flex-1 flex flex-col justify-end">
                    <Button
                      variant="outline"
                      className="w-full gap-2"
                      onClick={() => {
                        setSelectedSupplier(s)
                        setSearch('')
                      }}
                    >
                      <FileText className="w-4 h-4" />
                      Anexar documentos
                    </Button>
                  </CardContent>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )

  /**
   * Passo 2: módulos/áreas do fornecedor. Mostra os cadastros dele (colaboradores,
   * veículos, contratos, áreas florestais). Cada módulo com cadastro próprio tem
   * botão "Cadastrar" (EntityCreateDialogs) e "Anexar" por registro, que abre o
   * painel do módulo (ModuleRequirements) com requisitos + documentos já anexados.
   */
  function SupplierModulesView({
    supplier,
    groupUserIds,
    onBack,
    onSelectModule,
  }: {
    supplier: any
    /** Usuários do grupo corporativo (ids de `users`), já resolvidos no pai. */
    groupUserIds: string[]
    onBack: () => void
    onSelectModule: (mod: SelectedModule) => void
  }) {
    const [employees, setEmployees] = useState<any[]>([])
    const [vehicles, setVehicles] = useState<any[]>([])
    const [contracts, setContracts] = useState<any[]>([])
    const [forests, setForests] = useState<ForestArea[]>([])
    const [loading, setLoading] = useState(true)
    const [dialogModule, setDialogModule] = useState<'employee' | 'vehicle' | 'contract' | null>(
      null,
    )
    const [dialogOpen, setDialogOpen] = useState(false)
    const [editForest, setEditForest] = useState<ForestArea | null>(null)
    const [editOpen, setEditOpen] = useState(false)
    const [historyForest, setHistoryForest] = useState<ForestArea | null>(null)
    const [historyOpen, setHistoryOpen] = useState(false)

    const loadEntities = useCallback(
      async (cancelled = false) => {
        try {
          // Usuários do grupo corporativo do fornecedor (matriz + filiais).
          let userIds: string[] = []
          try {
            userIds = await getCorporateGroupUserIds(supplier.id)
          } catch (e) {
            console.error('Erro ao buscar grupo corporativo:', e)
          }
          // Sem usuários resolvidos (fornecedor sem vínculo em users), os
          // cadastros ficam simplesmente vazios — nunca filtrar `user` por um id
          // de `suppliers`, que nunca bate.
          const usersFilter = userIds.map((id) => `user = "${id}"`).join(' || ') || 'id = ""'

          const [emps, vehs, ctrs, fsts] = await Promise.all([
            pb.collection('employees').getFullList({ filter: usersFilter, requestKey: null }),
            pb.collection('vehicles').getFullList({ filter: usersFilter, requestKey: null }),
            pb.collection('contracts').getFullList({ filter: usersFilter, requestKey: null }),
            pb.collection('forest_areas').getFullList({
              filter: `supplier = "${supplier.id}"`,
              requestKey: null,
            }),
          ])
          if (cancelled) return
          setEmployees(emps)
          setVehicles(vehs)
          setContracts(ctrs)
          setForests(fsts as unknown as ForestArea[])
        } catch (err) {
          console.error('Erro ao carregar cadastros do fornecedor:', err)
        } finally {
          if (!cancelled) setLoading(false)
        }
      },
      [supplier.id],
    )

    useEffect(() => {
      void loadEntities()
    }, [loadEntities])

    // Atualiza as listas em tempo real (criações via EntityCreateDialogs e portal).
    useRealtime('employees', () => void loadEntities())
    useRealtime('vehicles', () => void loadEntities())
    useRealtime('contracts', () => void loadEntities())
    useRealtime('forest_areas', () => void loadEntities())

    // `user` nas entidades deve ser um id de `users` (não de `suppliers`):
    // sem usuário resolvido no grupo, grava vazio.
    const supplierUserId = (employees[0]?.user as string) || groupUserIds[0] || ''

    const openCreate = (mod: 'employee' | 'vehicle' | 'contract') => {
      setDialogModule(mod)
      setDialogOpen(true)
    }

    const supplierLabel = supplier.legal_name || supplier.name

    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={onBack}
            aria-label="Retornar para a lista de fornecedores"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{supplierLabel}</h1>
            <p className="text-sm text-muted-foreground">
              Anexe os documentos conforme cada módulo/área do fornecedor.
            </p>
          </div>
        </div>

        {/* Editar / histórico da área florestal. */}
        <ForestEditDialog
          forest={editForest}
          open={editOpen}
          onOpenChange={setEditOpen}
          onSaved={() => void loadEntities()}
        />
        <ForestHistoryDialog
          forest={historyForest}
          open={historyOpen}
          onOpenChange={setHistoryOpen}
        />

        {/* Diálogos de cadastro rápido (Funcionário / Veículo / Contratado). */}
        <EntityCreateDialogs
          module={dialogModule}
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open)
            if (!open) setDialogModule(null)
          }}
          supplierUserId={supplierUserId}
          forestAreas={forests}
          onCreated={() => void loadEntities()}
        />

        {loading ? (
          <div className="flex justify-center p-8">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
          </div>
        ) : (
          <div className="space-y-4">
            <ModuleSection
              moduleKey="supplier"
              title="Empresa (Fornecedor)"
              icon={<Building2 className="w-4 h-4 text-primary shrink-0" />}
              items={[
                {
                  id: supplier.id,
                  label: supplierLabel,
                  subtitle: [supplier.tax_id, supplier.email].filter(Boolean).join(' • '),
                },
              ]}
              onSelect={onSelectModule}
            />
            <ModuleSection
              moduleKey="employee"
              title="Colaboradores"
              icon={<Users className="w-4 h-4 text-primary shrink-0" />}
              items={toItems(
                employees.filter((e) => !e.deleted_at),
                (e) => [e.tax_id, e.role].filter(Boolean).join(' • '),
                (e) => e.name,
                (e) => e.is_active === false,
              )}
              records={employees}
              deletedItems={toItems(
                employees.filter((e) => !!e.deleted_at),
                (e) => [e.tax_id, e.role].filter(Boolean).join(' • '),
                (e) => e.name,
                (e) => e.is_active === false,
              )}
              deletedRecords={employees.filter((e) => !!e.deleted_at)}
              rowActionKind="employee"
              onRefresh={() => void loadEntities()}
              emptyText="Nenhum colaborador cadastrado para este fornecedor."
              onSelect={onSelectModule}
              onCreate={() => openCreate('employee')}
              createLabel="Cadastrar"
              createIcon={<UserPlus className="w-4 h-4" />}
            />
            <ModuleSection
              moduleKey="vehicle"
              title="Veículos"
              icon={<Car className="w-4 h-4 text-primary shrink-0" />}
              items={toItems(
                vehicles.filter((v) => !v.deleted_at),
                (v) => [v.brand, v.model, v.year].filter(Boolean).join(' • '),
                (v) => v.plate + (v.model ? ` — ${v.model}` : ''),
                (v) => v.is_active === false,
              )}
              records={vehicles}
              deletedItems={toItems(
                vehicles.filter((v) => !!v.deleted_at),
                (v) => [v.brand, v.model, v.year].filter(Boolean).join(' • '),
                (v) => v.plate + (v.model ? ` — ${v.model}` : ''),
                (v) => v.is_active === false,
              )}
              deletedRecords={vehicles.filter((v) => !!v.deleted_at)}
              rowActionKind="vehicle"
              onRefresh={() => void loadEntities()}
              emptyText="Nenhum veículo cadastrado para este fornecedor."
              onSelect={onSelectModule}
              onCreate={() => openCreate('vehicle')}
              createLabel="Cadastrar"
              createIcon={<Truck className="w-4 h-4" />}
            />
            <ModuleSection
              moduleKey="contract"
              title="Contratados"
              icon={<FileSignature className="w-4 h-4 text-primary shrink-0" />}
              items={toItems(
                contracts.filter((c) => !c.deleted_at),
                (c) => [c.description].filter(Boolean).join(' • '),
                (c) => c.contract_number || c.title || c.id,
                (c) => c.is_active === false,
              )}
              records={contracts}
              deletedItems={toItems(
                contracts.filter((c) => !!c.deleted_at),
                (c) => [c.description].filter(Boolean).join(' • '),
                (c) => c.contract_number || c.title || c.id,
                (c) => c.is_active === false,
              )}
              deletedRecords={contracts.filter((c) => !!c.deleted_at)}
              rowActionKind="contract"
              onRefresh={() => void loadEntities()}
              emptyText="Nenhum contratado cadastrado para este fornecedor."
              onSelect={onSelectModule}
              onCreate={() => openCreate('contract')}
              createLabel="Cadastrar"
              createIcon={<FileSignature className="w-4 h-4" />}
            />
            <ModuleSection
              moduleKey="forest"
              title="Áreas Florestais"
              icon={<TreePine className="w-4 h-4 text-primary shrink-0" />}
              items={toItems(
                forests,
                (f) => [f.location].filter(Boolean).join(' • '),
                (f) => f.name + (f.registration_number ? ` (${f.registration_number})` : ''),
                (f) => f.status === 'INATIVA' || (f.is_active === false && !f.status),
              )}
              records={forests as unknown as Record<string, any>[]}
              statusOf={(f) => (f as ForestArea | undefined)?.status || ''}
              rowActions={(f) => (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label={`Histórico de status de ${(f as ForestArea).name}`}
                    onClick={() => {
                      setHistoryForest(f as ForestArea)
                      setHistoryOpen(true)
                    }}
                  >
                    <History className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label={`Editar ${(f as ForestArea).name}`}
                    onClick={() => {
                      setEditForest(f as ForestArea)
                      setEditOpen(true)
                    }}
                  >
                    <Pencil className="w-4 h-4" />
                  </Button>
                </>
              )}
              emptyText="Nenhuma área florestal cadastrada para este fornecedor."
              onSelect={onSelectModule}
            />
          </div>
        )}
      </div>
    )
  }
}

/**
 * Passo 2 (lista de um módulo): mostra os cadastros do fornecedor naquele módulo,
 * com botão "Cadastrar" (quando o módulo tem cadastro próprio) e "Anexar" por
 * registro, que abre o painel de requisitos + documentos já anexados daquele cadastro.
 */
function ModuleSection({
  moduleKey,
  title,
  icon,
  items,
  records,
  rowActionKind,
  onRefresh,
  deletedItems,
  deletedRecords,
  emptyText,
  onSelect,
  onCreate,
  createLabel,
  createIcon,
  statusOf,
  rowActions,
}: {
  moduleKey: ModuleKey
  title: string
  icon: React.ReactNode
  items: { id: string; label: string; subtitle?: string; inactive?: boolean }[]
  /** Registros brutos (quando o módulo tem Inativar/Excluir). */
  records?: Record<string, any>[]
  /** Módulo para as ações de linha (null nas áreas florestais). */
  rowActionKind?: 'employee' | 'vehicle' | 'contract'
  /** Status exibido como badge na linha (áreas florestais). */
  statusOf?: (raw: any) => string
  /** Ações extras de linha (editar/histórico das áreas florestais). */
  rowActions?: (raw: any) => React.ReactNode
  /** Recarrega a lista após Inativar/Reativar/Excluir. */
  onRefresh?: () => void
  /** Cadastros excluídos (deleted_at) — entram na seção Histórico. */
  deletedItems?: { id: string; label: string; subtitle?: string; inactive?: boolean }[]
  /** Registros brutos dos excluídos, para a ação Restaurar. */
  deletedRecords?: Record<string, any>[]
  emptyText?: string
  onSelect: (mod: SelectedModule) => void
  onCreate?: () => void
  createLabel?: string
  createIcon?: React.ReactNode
}) {
  const [open, setOpen] = useState(true)
  const [showHistory, setShowHistory] = useState(false)
  const byId = useMemo(() => new Map((records || []).map((r) => [r.id, r])), [records])
  const deletedById = useMemo(() => new Map((deletedRecords || []).map((r) => [r.id, r])), [])
  const hasHistory = (deletedItems || []).length > 0
  if (items.length === 0 && !onCreate && !hasHistory) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            {icon}
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">{emptyText}</CardContent>
      </Card>
    )
  }

  const renderRow = (
    item: { id: string; label: string; subtitle?: string; inactive?: boolean },
    deleted: boolean,
  ) => {
    const raw = deleted ? deletedById.get(item.id) : byId.get(item.id)
    return (
      <li key={item.id} className={`py-2 ${deleted ? 'opacity-80' : ''}`}>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium truncate">{item.label}</p>
            {item.subtitle && (
              <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {deleted ? (
              <Badge variant="outline" className="text-rose-600 border-rose-600/40">
                Excluído
              </Badge>
            ) : (
              <>
                {item.inactive && !statusOf?.(raw) && (
                  <Badge variant="outline" className="text-amber-600 border-amber-600/40">
                    Inativo
                  </Badge>
                )}
                {statusOf?.(raw) && (
                  <Badge variant={statusVariantFor(statusOf(raw))}>{statusOf(raw)}</Badge>
                )}
              </>
            )}
            {rowActions?.(raw)}
            {rowActionKind && raw && (
              <EntityRowActions
                kind={rowActionKind}
                record={raw as { id: string; is_active?: boolean; deleted_at?: string }}
                onChanged={onRefresh ? () => onRefresh() : undefined}
              />
            )}
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => onSelect({ key: moduleKey, targetId: item.id, label: item.label })}
            >
              <FileText className="w-4 h-4" />
              {deleted ? 'Consultar' : 'Anexar'}
            </Button>
          </div>
        </div>
      </li>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2">
            {icon}
            {title}
            <span className="text-xs font-normal text-muted-foreground">
              ({items.length} registro{items.length === 1 ? '' : 's'})
            </span>
          </CardTitle>
          {onCreate && (
            <Button variant="outline" size="sm" className="gap-2" onClick={onCreate}>
              {createIcon}
              {createLabel || 'Cadastrar'}
            </Button>
          )}
        </div>
      </CardHeader>
      {open && (
        <CardContent>
          <ul className="divide-y" role="list">
            {items.map((item) => renderRow(item, false))}
            {items.length === 0 && (
              <li className="py-2 text-sm text-muted-foreground">{emptyText}</li>
            )}
          </ul>
          {hasHistory && (
            <div className="mt-3 border-t pt-2">
              <button
                type="button"
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                aria-expanded={showHistory}
                onClick={() => setShowHistory((v) => !v)}
              >
                {showHistory ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <History className="w-3.5 h-3.5" />
                Histórico ({deletedItems!.length} excluído{deletedItems!.length === 1 ? '' : 's'}) —
                com documentos anexados preservados
              </button>
              {showHistory && (
                <ul className="divide-y mt-1" role="list">
                  {deletedItems!.map((item) => renderRow(item, true))}
                </ul>
              )}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}
