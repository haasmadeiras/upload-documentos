import React, { useState, useCallback } from 'react'
import { UploadCloud, File as FileIcon, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'

interface FileUploaderProps {
  onFileSelect: (file: File | null) => void
  file: File | null
  accept?: string
  maxSizeMb?: number
}

export function FileUploader({
  onFileSelect,
  file,
  accept = '.pdf,.jpg,.png',
  maxSizeMb = 20,
}: FileUploaderProps) {
  const [isDragging, setIsDragging] = useState(false)
  const { toast } = useToast()

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragging(true)
    } else if (e.type === 'dragleave') {
      setIsDragging(false)
    }
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelection(e.dataTransfer.files[0])
    }
  }, [])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelection(e.target.files[0])
    }
  }

  const handleFileSelection = (selectedFile: File) => {
    const extension = `.${selectedFile.name.split('.').pop()?.toLowerCase()}`
    const mime = selectedFile.type.toLowerCase()

    const acceptedTypes = accept.split(',').map((t) => t.trim().toLowerCase())
    let isValid = false

    for (const type of acceptedTypes) {
      if (type.startsWith('.')) {
        if (extension === type) isValid = true
      } else if (type.endsWith('/*')) {
        // Handle generic mime types like image/*
        if (mime.startsWith(type.replace('/*', ''))) isValid = true
      } else if (type.includes('/')) {
        if (mime === type) isValid = true
      } else {
        // Token sem ponto ("pdf", "kml", "mp4"...) vindo das regras em
        // Configurações: tratado como extensão aceita.
        if (extension === `.${type}`) isValid = true
      }
    }

    // specific check for PDF which is often required
    if (
      acceptedTypes.includes('.pdf') ||
      acceptedTypes.includes('application/pdf') ||
      acceptedTypes.includes('pdf')
    ) {
      if (extension === '.pdf' || mime === 'application/pdf') isValid = true
    }

    if (!isValid) {
      const formattedAccept = Array.from(
        new Set(
          acceptedTypes.map((t) => {
            if (t === 'application/pdf') return '.pdf'
            if (t === 'image/jpeg') return '.jpg'
            if (t === 'image/png') return '.png'
            if (t === 'application/vnd.ms-excel') return '.xls'
            if (t === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
              return '.xlsx'
            if (t === 'text/csv') return '.csv'
            if (t.includes('/')) return t
            if (!t.startsWith('.')) return `.${t}`
            return t
          }),
        ),
      )
        .join(', ')
        .toUpperCase()

      toast({
        title: 'Formato inválido',
        description: `Este formato de arquivo não é permitido. Por favor, envie arquivos nos formatos: ${formattedAccept}.`,
        variant: 'destructive',
      })
      return
    }

    if (maxSizeMb && selectedFile.size > maxSizeMb * 1024 * 1024) {
      toast({
        title: 'Tamanho excedido',
        description: `O arquivo excede o limite de ${maxSizeMb} MB. O arquivo selecionado tem ${(selectedFile.size / 1024 / 1024).toFixed(2)} MB.`,
        variant: 'destructive',
      })
      return
    }

    onFileSelect(selectedFile)
  }

  return (
    <div className="w-full">
      {!file ? (
        <div
          className={cn(
            'relative flex flex-col items-center justify-center w-full h-48 border-2 border-dashed rounded-lg transition-colors bg-secondary/30',
            isDragging
              ? 'border-primary bg-primary/5'
              : 'border-muted-foreground/25 hover:bg-secondary/50',
          )}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <div className="flex flex-col items-center justify-center pt-5 pb-6">
            <UploadCloud className="w-10 h-10 mb-3 text-muted-foreground" />
            <p className="mb-2 text-sm text-muted-foreground text-center">
              <span className="font-semibold text-foreground">Clique para fazer upload</span> ou
              arraste o arquivo
            </p>
            <p className="text-xs text-muted-foreground">
              Formatos aceitos: {accept} (Max {maxSizeMb}MB)
            </p>
          </div>
          <input
            type="file"
            className="hidden"
            accept={accept}
            onChange={handleChange}
            id="file-upload"
          />
          <label htmlFor="file-upload" className="absolute inset-0 cursor-pointer" />
        </div>
      ) : (
        <div className="flex flex-col gap-4 p-4 border rounded-lg bg-card">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="p-2 rounded-md bg-blue-500/10 text-blue-500">
                <FileIcon className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{file.name}</p>
                <p className="text-xs text-muted-foreground">
                  {(file.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={() => onFileSelect(null)}>
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
