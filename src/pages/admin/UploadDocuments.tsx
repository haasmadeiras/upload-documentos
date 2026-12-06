import { useEffect, useState } from 'react'
import {
  UploadCloud,
  FileText,
  Building2,
  Car,
  FileSignature,
  TreePine,
  Users,
  ArrowLeft,
} from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { AdminDocumentUploadForm } from '@/components/admin/AdminDocumentUploadForm'
import { getDocumentCategories, DocumentCategory } from '@/services/document_categories'
import { getDocumentDefinitions, DocumentDefinition } from '@/services/document_definitions'

const TARGET_TABS = [
  { key: 'supplier', label: 'Fornecedores', icon: Building2 },
  { key: 'employee', label: 'Colaboradores', icon: Users },
  { key: 'vehicle', label: 'Veículos', icon: Car },
  { key: 'contract', label: 'Contratos', icon: FileSignature },
  { key: 'forest', label: 'Áreas Florestais', icon: TreePine },
] as const

type TargetKey = (typeof TARGET_TABS)[number]['key']

interface SelectedTarget {
  tab: TargetKey
  id: string
  label: string
}

export default function AdminUploadDocuments() {
  const { user } = useAuth()

  const [tab, setTab] = useState<TargetKey>('supplier')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<SelectedTarget | null>(null)

  // Perfis permitidos: Admin (ou isAdmin) e Colaborador — igual às demais telas admin.
  const isAdminOrColab =
    user?.isAdmin === true || user?.role === 'Admin' || user?.role === 'Colaborador'

  // Cadastros que podem receber documentos, por aba.
  const [targetsByTab, setTargetsByTab] = useState<Record<TargetKey, any[]>>({
    supplier: [],
    employee: [],
    vehicle: [],
    contract: [],
    forest: [],
  })
  const [loadingTargets, setLoadingTargets] = useState(true)

  useEffect(() => {
    let cancelled = false
    const loadTargets = async () => {
      try {
        const [suppliers, employees, vehicles, contracts, forests] = await Promise.all([
          pb.collection('suppliers').getFullList({ sort: 'name', requestKey: null }),
          pb.collection('employees').getFullList({ sort: 'name', requestKey: null }),
          pb.collection('vehicles').getFullList({ sort: 'plate', requestKey: null }),
          pb.collection('contracts').getFullList({ sort: 'contract_number', requestKey: null }),
          pb.collection('forest_areas').getFullList({ sort: 'name', requestKey: null }),
        ])
        if (cancelled) return
        setTargetsByTab({
          supplier: suppliers,
          employee: employees,
          vehicle: vehicles,
          contract: contracts,
          forest: forests,
        })
      } catch (err) {
        console.error('Erro ao carregar cadastros:', err)
      } finally {
        if (!cancelled) setLoadingTargets(false)
      }
    }
    loadTargets()
    return () => {
      cancelled = true
    }
  }, [])

  const targets = targetsByTab[tab]

  const filteredTargets = targets.filter((t) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    const haystack = [
      t.name,
      t.legal_name,
      t.tax_id,
      t.plate,
      t.model,
      t.brand,
      t.contract_number,
      t.description,
      t.registration_number,
      t.location,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })

  const targetLabel = (t: any, key: TargetKey) => {
    switch (key) {
      case 'supplier':
        return t.legal_name || t.name
      case 'employee':
        return t.name
      case 'vehicle':
        return `${t.plate}${t.model ? ` — ${t.model}` : ''}`
      case 'contract':
        return (t.contract_number || t.title || t.id) + (t.description ? ` — ${t.description}` : '')
      case 'forest':
        return t.name + (t.registration_number ? ` (${t.registration_number})` : '')
      default:
        return t.name || t.id
    }
  }

  const targetSubtitle = (t: any, key: TargetKey) => {
    switch (key) {
      case 'supplier':
        return [t.tax_id, t.email].filter(Boolean).join(' • ')
      case 'employee':
        return [t.tax_id, t.role].filter(Boolean).join(' • ')
      case 'vehicle':
        return [t.brand, t.model, t.year].filter(Boolean).join(' • ')
      case 'contract':
        return [t.start_date, t.end_date].filter(Boolean).join(' → ')
      case 'forest':
        return [t.location].filter(Boolean).join(' • ')
      default:
        return ''
    }
  }

  if (!isAdminOrColab) {
    return (
      <div className="p-8 text-center text-red-500">
        Acesso negado. Apenas usuários com perfil Admin ou Colaborador podem acessar esta página.
      </div>
    )
  }

  if (selected) {
    return <AdminUploadFormForTarget selected={selected} onBack={() => setSelected(null)} />
  }

  if (loadingTargets) {
    return (
      <div className="flex justify-center p-8">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
      </div>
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
            Importe documentos de qualquer tipo, seguindo as regras e requisitos cadastrados
            (validação por IA, status e justificativa — o mesmo fluxo do portal do fornecedor).
          </p>
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as TargetKey)
          setSearch('')
        }}
      >
        <TabsList className="flex flex-wrap h-auto gap-1">
          {TARGET_TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key} className="gap-2">
              <t.icon className="w-4 h-4" />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {TARGET_TABS.map((t) => (
          <TabsContent key={t.key} value={t.key} className="mt-4">
            <div className="flex flex-col sm:flex-row gap-4 sm:items-center mb-4">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Buscar ${t.label.toLowerCase()}...`}
                className="max-w-sm"
                aria-label={`Buscar ${t.label.toLowerCase()}`}
              />
              <span className="text-sm text-muted-foreground">
                {filteredTargets.length} registro(s)
              </span>
            </div>

            {filteredTargets.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  Nenhum registro encontrado para este tipo.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredTargets.map((tgt) => (
                  <Card key={tgt.id} className="flex flex-col">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base truncate">
                        {targetLabel(tgt, t.key)}
                      </CardTitle>
                      <CardDescription className="truncate">
                        {targetSubtitle(tgt, t.key) || '\u00A0'}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1">
                      <Button
                        variant="outline"
                        className="w-full gap-2"
                        onClick={() =>
                          setSelected({
                            tab: t.key,
                            id: tgt.id,
                            label: targetLabel(tgt, t.key),
                          })
                        }
                      >
                        <FileText className="w-4 h-4" />
                        Importar documentos
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}

/**
 * Passo 2: mostra os requisitos (document_definitions) cadastrados e, ao
 * clicar em um, abre o formulário de upload (AdminDocumentUploadForm),
 * idêntico ao fluxo do fornecedor.
 */
function AdminUploadFormForTarget({
  selected,
  onBack,
}: {
  selected: SelectedTarget
  onBack: () => void
}) {
  const [definitions, setDefinitions] = useState<DocumentDefinition[]>([])
  const [categories, setCategories] = useState<DocumentCategory[]>([])
  const [selectedDefinition, setSelectedDefinition] = useState<DocumentDefinition | null>(null)
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    try {
      const [cats, defs] = await Promise.all([getDocumentCategories(), getDocumentDefinitions()])
      setCategories(cats)
      setDefinitions(defs)
    } catch (err) {
      console.error('Erro ao carregar regras de documentos:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useRealtime('document_definitions', () => {
    loadData()
  })
  useRealtime('document_categories', () => {
    loadData()
  })

  const defsForCategory = (categoryId: string) =>
    definitions.filter((d) => d.category === categoryId)

  if (loading) {
    return (
      <div className="flex justify-center p-8">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
      </div>
    )
  }

  if (selectedDefinition) {
    return (
      <AdminDocumentUploadForm
        definition={selectedDefinition}
        target={selected}
        onBack={() => setSelectedDefinition(null)}
      />
    )
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Voltar">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{selected.label}</h1>
          <p className="text-sm text-muted-foreground">
            Selecione o tipo de documento conforme as regras e requisitos cadastrados.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {categories.map((c) => {
          const defs = defsForCategory(c.id)
          if (defs.length === 0) return null
          return (
            <div key={c.id}>
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                {c.name}
              </h2>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {defs.map((d) => (
                  <Card key={d.id} className="flex flex-col">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <FileText className="w-4 h-4 text-primary shrink-0" />
                        <span className="truncate">{d.name}</span>
                      </CardTitle>
                      <CardDescription>
                        {d.is_mandatory ? 'Obrigatório' : 'Opcional'}
                        {d.validity_days ? ` • Validade: ${d.validity_days} dias` : ''}
                        {d.allowed_formats ? ` • ${d.allowed_formats}` : ''}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1 flex flex-col justify-end">
                      <Button
                        variant="outline"
                        className="w-full gap-2"
                        onClick={() => setSelectedDefinition(d)}
                      >
                        <UploadCloud className="w-4 h-4" />
                        Selecionar
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )
        })}
        {categories.length === 0 && (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              Nenhum requisito de documento cadastrado.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
