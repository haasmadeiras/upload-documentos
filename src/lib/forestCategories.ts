/** Categorias de documentos unificadas na página "Floresta/Matrícula". */
export const FOREST_CATEGORY_NAMES = ['Floresta', 'Matrícula'] as const

export const FOREST_UNIFIED_TITLE = 'Floresta/Matrícula'
export const FOREST_UNIFIED_PATH = '/admin/documents/floresta-matricula'

export const isForestCategoryName = (name?: string | null): boolean =>
  !!name && (FOREST_CATEGORY_NAMES as readonly string[]).includes(name)
