'use client'

import { useRef } from 'react'
import { Loader2, Play, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'

export const ACCEPTED_FILE_TYPES = '.csv,.pdf,.png,.jpg,.jpeg,.webp,.txt,text/csv,application/pdf,image/*,text/plain'

type TopBarProps = {
  runningMode: 'sample' | 'upload' | null
  uploadedFiles: string[]
  onRunSample: () => void
  onUpload: (files: File[]) => void
}

export function TopBar({ runningMode, uploadedFiles, onRunSample, onUpload }: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const isRunning = runningMode !== null

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 md:px-6">
        <div className="flex items-center gap-2.5 lg:hidden">
          <LedgerMark />
          <span className="text-[15px] font-semibold tracking-tight">ClearLedger</span>
          <span className="hidden border-l pl-2.5 text-xs text-muted-foreground sm:inline">
            Accounts Receivable
          </span>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {uploadedFiles.length > 0 && (
            <span
              className="hidden max-w-48 truncate text-xs text-muted-foreground md:inline"
              title={uploadedFiles.join(', ')}
            >
              {uploadedFiles.length === 1 ? uploadedFiles[0] : `${uploadedFiles.length} files`}
            </span>
          )}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_FILE_TYPES}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? [])
              event.target.value = ''
              if (files.length > 0) onUpload(files)
            }}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={isRunning}
            onClick={() => fileInputRef.current?.click()}
          >
            {runningMode === 'upload' ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Upload aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {runningMode === 'upload' ? 'Reconciling…' : 'Upload Files'}
            </span>
            <span className="sr-only sm:hidden">Upload files</span>
          </Button>
          <Button size="sm" onClick={onRunSample} disabled={isRunning}>
            {runningMode === 'sample' ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Play aria-hidden="true" />
            )}
            {runningMode === 'sample' ? (
              'Reconciling…'
            ) : (
              <>
                <span className="sm:hidden">Run Sample</span>
                <span className="hidden sm:inline">Run Sample Reconciliation</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </header>
  )
}

function LedgerMark() {
  return (
    <span
      aria-hidden="true"
      className="grid size-6 grid-cols-2 gap-0.5 rounded-md bg-primary p-1"
    >
      <span className="rounded-[1px] bg-primary-foreground" />
      <span className="rounded-[1px] bg-primary-foreground/40" />
      <span className="rounded-[1px] bg-primary-foreground/40" />
      <span className="rounded-[1px] bg-primary-foreground" />
    </span>
  )
}
