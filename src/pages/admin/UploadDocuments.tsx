import { useCallback, useEffect, useState } from 'react'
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
import { AdminDocumentUploadForm } from '@/components/admin/AdminDocumentUploadForm'
import { EntityCreateDialogs } from '@/components/admin/EntityCreateDialogs'
import { ModuleRequirements } from '@/components/admin/ModuleRequirements'
import { Loader2 } from 'lucide-react'
import { getDocumentDefinitions } from '@/services/document_definitions'
import type { DocumentDefinition } from '@/services/document_definitions'
import { AttachedDocsList, useAttachedDocs } from '@/components/admin/AttachedDocsList'

import type { ForestArea } from '@/services/forest_areas'
import { getCorporateGroupUserIds } from '@/services/suppliers'

/** Módulos/áreas que um fornecedor pode ter, com o campo de vínculo em `documents`. */
const MODULES = [
  { key: 'supplier', label: 'Empresa (Fornecedor)', icon: Building2, docField: 'supplier' },
  { key: 'employee', label: 'Colaboradores', icon: Users, docField: 'employee' },
  { key: 'vehicle', label: 'Veículos', icon: Car, docField: 'vehicle' },
  { key: 'contract', label: 'Contratados', icon: FileSignature, docField: 'contract' },
  { key: 'forest', label: 'Áreas Florestais', icon: TreePine, docField: 'forest_area' },
] as const

type ModuleKey = (typeof MODULES)[number]['key']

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
  /** Requisito (definição de documento) selecionado no passo 4 (null = lista de requisitos). */
  const [selectedDefinition, setSelectedDefinition] = useState<DocumentDefinition | null>(null)
  /** Definições de documento carregadas uma vez (com a categoria expandida). */
  const [definitions, setDefinitions] = useState<DocumentDefinition[]>([])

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
        onBack={() => setSelectedDefinition(null)}
      />
    )
  }

  // Passo 3: requisitos do módulo/cadastro selecionado.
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
          <h1 className="text-3xl font-bold tracking-tight">UPLOAD DE DOCUMENTOS</h1>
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
   * botão "Cadastrar" (EntityCreateDialogs) e "Anexar documentos" por registro.
   */
  function SupplierModulesView({
    supplier,
    onBack,
    onSelectModule,
  }: {
    supplier: any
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
          if (userIds.length === 0) userIds = [supplier.id]
          const usersFilter = userIds.map((id) => `user = "${id}"`).join(' || ')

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
    // Novos documentos (upload/aprovação) atualizam as listas de anexados.
    const [docTick, setDocTick] = useState(0)
    useRealtime('documents', () => setDocTick((t) => t + 1))

    const supplierUserId = (employees[0]?.user as string) || supplier.id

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
              docField="supplier"
              refreshKey={docTick}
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
              docField="employee"
              refreshKey={docTick}
              items={employees.map((e) => ({
                id: e.id,
                label: e.name,
                subtitle: [e.tax_id, e.role].filter(Boolean).join(' • '),
              }))}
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
              docField="vehicle"
              refreshKey={docTick}
              items={vehicles.map((v) => ({
                id: v.id,
                label: v.plate + (v.model ? ` — ${v.model}` : ''),
                subtitle: [v.brand, v.model, v.year].filter(Boolean).join(' • '),
              }))}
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
              docField="contract"
              refreshKey={docTick}
              items={contracts.map((c) => ({
                id: c.id,
                label: c.contract_number || c.title || c.id,
                subtitle: [c.description].filter(Boolean).join(' • '),
              }))}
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
              docField="forest_area"
              refreshKey={docTick}
              items={forests.map((f) => ({
                id: f.id,
                label: f.name + (f.registration_number ? ` (${f.registration_number})` : ''),
                subtitle: [f.location].filter(Boolean).join(' • '),
              }))}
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
 * com botão "Cadastrar" (quando o módulo tem cadastro próprio) e "Anexar documentos"
 * por registro, que leva à lista de requisitos daquele cadastro.
 */
function ModuleSection({
  moduleKey,
  title,
  icon,
  items,
  emptyText,
  onSelect,
  onCreate,
  createLabel,
  createIcon,
  docField,
  refreshKey,
}: {
  moduleKey: ModuleKey
  title: string
  icon: React.ReactNode
  items: { id: string; label: string; subtitle?: string }[]
  emptyText?: string
  onSelect: (mod: SelectedModule) => void
  onCreate?: () => void
  createLabel?: string
  createIcon?: React.ReactNode
  /** Campo de vínculo no `documents` (supplier/employee/vehicle/contract/forest_area). */
  docField?: string
  /** Muda para recarregar os documentos anexados (realtime/remoção). */
  refreshKey?: number
}) {
  const [open, setOpen] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const hook = useAttachedDocs(docField || 'supplier', expandedId || '__none__', refreshKey || 0)
  const { docs: attachedDocs, loading: docsLoading, reload: reloadDocs } = hook

  if (items.length === 0 && !onCreate) {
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
            {items.map((item) => {
              const isExpanded = expandedId === item.id
              return (
                <li key={item.id} className="py-2">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{item.label}</p>
                      {item.subtitle && (
                        <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      >
                        <FileText className="w-4 h-4" />
                        {isExpanded ? 'Ocultar anexados' : 'Documentos anexados'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={() =>
                          onSelect({ key: moduleKey, targetId: item.id, label: item.label })
                        }
                      >
                        <FileText className="w-4 h-4" />
                        Anexar
                      </Button>
                    </div>
                  </div>
                  {isExpanded && docField && (
                    <div className="mt-2 pl-2 border-l-2">
                      {docsLoading && expandedId === item.id ? (
                        <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Carregando documentos...
                        </div>
                      ) : expandedId === item.id ? (
                        <AttachedDocsList
                          docs={expandedId === item.id ? attachedDocs : []}
                          onDeleted={reloadDocs}
                        />
                      ) : null}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </CardContent>
      )}
    </Card>
  )
}
