import pb from '@/lib/pocketbase/client'

export type ForestStatus = 'ATIVA' | 'INATIVA' | 'EM HOMOLOGAÇÃO'

export const FOREST_STATUS_OPTIONS: ForestStatus[] = ['ATIVA', 'INATIVA', 'EM HOMOLOGAÇÃO']

export const statusVariantFor = (s?: string): 'default' | 'secondary' | 'destructive' | 'outline' =>
  s === 'ATIVA' ? 'default' : s === 'INATIVA' ? 'destructive' : 'outline'

export const forestStatusLabel = (s?: string) => s || '—'

export interface ForestArea {
  id: string
  name: string
  registration_number: string
  location: string
  user: string
  supplier?: string
  start_date?: string
  end_date?: string
  is_active?: boolean
  status?: ForestStatus | ''
  created: string
  updated: string
  expand?: {
    user?: {
      name: string
      email: string
    }
    supplier?: {
      name: string
    }
  }
}

export interface ForestStatusHistory {
  id: string
  forest: string
  from_status?: ForestStatus | ''
  to_status: ForestStatus
  changed_by?: string
  created: string
  expand?: {
    changed_by?: {
      name: string
      email: string
    }
  }
}

export const getForestAreas = (filter?: string) =>
  pb
    .collection('forest_areas')
    .getFullList<ForestArea>({ sort: '-created', expand: 'user', filter })
export const createForestArea = (data: Partial<ForestArea>) =>
  pb.collection('forest_areas').create<ForestArea>(data)
export const updateForestArea = (id: string, data: Partial<ForestArea>) =>
  pb.collection('forest_areas').update<ForestArea>(id, data)
export const deleteForestArea = (id: string) => pb.collection('forest_areas').delete(id)

export const getForestStatusHistory = (forestId: string) =>
  pb.collection('forest_status_history').getFullList<ForestStatusHistory>({
    sort: '-created',
    filter: `forest="${forestId}"`,
    expand: 'changed_by',
  })
