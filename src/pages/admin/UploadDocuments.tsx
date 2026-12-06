import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
  ChevronLeft,
} from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { AdminDocumentUploadForm } from '@/components/admin/AdminDocumentUploadForm'
import { DocumentCategory, getDocumentCategories } from '@/services/document_categories'
import { DocumentDefinition, getDocumentDefinitions } from '@/services/document_definitions'
import { getCorporateGroupUserIds } from '@/services/suppliers'

/** Módulos/áreas que um fornecedor pode ter, com o campo de vínculo em `documents`. */
const MODULES = [
  { key: 'supplier', label: 'Empresa (Fornecedor)', icon: Building2, docField: 'supplier' },
  { key: 'employee', label: 'Colaboradores', icon: Users, docField: 'employee' },
  { key: 'vehicle', label: 'Veículos', icon: Car, docField: 'vehicle' },
  { key: 'contract', label: 'Contratos', icon: FileSignature, docField: 'contract' },
  { key: 'forest', label: 'Áreas Florestais', icon: TreePine, docField: 'forest_area' },
] as const

type ModuleKey = (typeof MODULES)[number]['key']

interface SelectedModule {
  key: ModuleKey
  /** Id do cadastro vinculado ao documento (fornecedor, funcionário, veículo...). */
  targetId: string
  label: string
}

export default function AdminUploadDocuments() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [loadingSuppliers, setLoadingSuppliers] = useState(true)

  /** Fornecedor aberto no passo 2 (null = listagem). */
  const [selectedSupplier, setSelectedSupplier] = useState<any | null>(null)
  /** Módulo/cadastro selecionado no passo 3 (null = resumo do fornecedor). */
  const [selectedModule, setSelectedModule] = useState<SelectedModule | null>(null)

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

  // Título do passo 2: usa o título do documento como h1 (um h1 por tela).
  if (!isAdminOrColab) {
    return (
      <div className="p-8 text-center text-red-500">
        Acesso negado. Apenas usuários com perfil Admin ou Colaborador podem acessar esta página.
      </div>
    )
  }

  if (selectedSupplier && selectedModule) {
    return (
      <AdminDocumentUploadForm
        definition={selectedModule as any}
        target={{
          tab: selectedModule.key,
          id: selectedModule.targetId,
          label: selectedModule.label,
        }}
        onBack={() => setSelectedModule(null)}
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
   * veículos, contratos, áreas florestais) e os requisitos de documento por módulo.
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
    const [forests, setForests] = useState<any[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
      let cancelled = false
      const load = async () => {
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
          setForests(fsts)
        } catch (err) {
          console.error('Erro ao carregar cadastros do fornecedor:', err)
        } finally {
          if (!cancelled) setLoading(false)
        }
      }
      load()
      return () => {
        cancelled = true
      }
    }, [supplier.id])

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
              items={employees.map((e) => ({
                id: e.id,
                label: e.name,
                subtitle: [e.tax_id, e.role].filter(Boolean).join(' • '),
              }))}
              emptyText="Nenhum colaborador cadastrado para este fornecedor."
              onSelect={onSelectModule}
            />
            <ModuleSection
              moduleKey="vehicle"
              title="Veículos"
              icon={<Car className="w-4 h-4 text-primary shrink-0" />}
              items={vehicles.map((v) => ({
                id: v.id,
                label: v.plate + (v.model ? ` — ${v.model}` : ''),
                subtitle: [v.brand, v.model, v.year].filter(Boolean).join(' • '),
              }))}
              emptyText="Nenhum veículo cadastrado para este fornecedor."
              onSelect={onSelectModule}
            />
            <ModuleSection
              moduleKey="contract"
              title="Contratos"
              icon={<FileSignature className="w-4 h-4 text-primary shrink-0" />}
              items={contracts.map((c) => ({
                id: c.id,
                label: c.contract_number || c.title || c.id,
                subtitle: [c.start_date, c.end_date].filter(Boolean).join(' → '),
              }))}
              emptyText="Nenhum contrato cadastrado para este fornecedor."
              onSelect={onSelectModule}
            />
            <ModuleSection
              moduleKey="forest"
              title="Áreas Florestais"
              icon={<TreePine className="w-4 h-4 text-primary shrink-0" />}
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
 * Passo 3: requisitos de um cadastro (document_definitions por categoria),
 * com o status do documento existente e o botão para anexar/reenviar.
 */
function ModuleSection({
  moduleKey,
  title,
  icon,
  items,
  emptyText,
  onSelect,
}: {
  moduleKey: ModuleKey
  title: string
  icon: React.ReactNode
  items: { id: string; label: string; subtitle?: string }[]
  emptyText?: string
  onSelect: (mod: SelectedModule) => void
}) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  if (items.length === 0) {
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
          </CardTitle>
          <span className="text-xs text-muted-foreground">{items.length} registro(s)</span>
        </div>
      </CardHeader>
      <CardContent>
        <ul className="divide-y" role="list">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col sm:flex-row sm:items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{item.label}</p>
                {item.subtitle && (
                  <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-2 shrink-0"
                onClick={() => onSelect({ key: moduleKey, targetId: item.id, label: item.label })}
              >
                <FileText className="w-4 h-4" />
                Anexar documentos
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

// Requisitos e status por cadastro vivem no AdminDocumentUploadForm (passo do upload),
// que já carrega as categorias/definições e o documento existente por alvo.
export { getDocumentCategories, getDocumentDefinitions }
export type { DocumentCategory, DocumentDefinition }
export { ChevronLeft, Badge, navigate as _unusedNavigate, navigateRef }
const navigateRef = () => {}

// Placeholder para manter imports usados (removido na limpeza)
function navigate() {}
