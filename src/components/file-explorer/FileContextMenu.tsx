import React from 'react'
import { useTranslation } from 'react-i18next'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { Icons } from '@/components/ui/icons'
import { FileItem } from '@/types'

interface FileContextMenuProps {
  children: React.ReactNode
  file?: FileItem
  selectedFiles: string[]
  selectedFileObjects?: FileItem[] // The actual FileItem objects for selected files
  onOpen?: (file: FileItem) => void
  onPreview?: (file: FileItem) => void
  onDownload?: (files: FileItem[]) => void
  onRename?: (file: FileItem) => void
  onDelete?: (files: FileItem[]) => void
  onCopy?: (files: FileItem[]) => void
  onCut?: (files: FileItem[]) => void
  onPaste?: (targetPath?: string) => void
  hasClipboardContent?: boolean
  onProperties?: (file: FileItem) => void
  onCreateFolder?: () => void
  onUpload?: () => void
  onRefresh?: () => void
}

export function FileContextMenu({
  children,
  file,
  selectedFiles,
  selectedFileObjects = [],
  onOpen,
  onPreview,
  onDownload,
  onRename,
  onDelete,
  onCopy,
  onCut,
  onPaste,
  hasClipboardContent = false,
  onProperties,
  onCreateFolder,
  onUpload,
  onRefresh,
}: FileContextMenuProps) {
  const { t } = useTranslation()
  const isMultipleSelected = !!file && selectedFiles.includes(file.key) && selectedFiles.length > 1
  const isFileSelected = file && selectedFiles.includes(file.key)

  // Get files to operate on (either selected files or the right-clicked file)
  const getTargetFiles = (): FileItem[] => {
    if (file && isFileSelected) {
      // If the right-clicked file is in selection, operate on all selected files
      return selectedFileObjects
    } else if (file) {
      // If right-clicked file is not selected, operate only on it
      return [file]
    }
    return []
  }

  const targetFiles = getTargetFiles()
  const canDownload = targetFiles.some((item) => item.type === 'file')
  const pasteTargetPath = !isMultipleSelected && file?.type === 'folder' ? file.key : undefined

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        {file ? (
          // File/Folder context menu
          <>
            <ContextMenuItem
              onClick={() => file && onOpen?.(file)}
              disabled={file?.type !== 'folder'}
            >
              <Icons.folderOpen className="mr-2 h-4 w-4" />
              {t('contextMenu.open')}
            </ContextMenuItem>

            <ContextMenuItem
              onClick={() => file && onPreview?.(file)}
              disabled={file?.type !== 'file' || isMultipleSelected}
            >
              <Icons.eye className="mr-2 h-4 w-4" />
              {t('contextMenu.preview')}
            </ContextMenuItem>

            <ContextMenuSeparator />

            <ContextMenuItem
              onClick={() => {
                if (targetFiles.length > 0) onDownload?.(targetFiles)
              }}
              disabled={!canDownload}
            >
              <Icons.download className="mr-2 h-4 w-4" />
              {isMultipleSelected
                ? t('contextMenu.downloadItems', { count: selectedFiles.length })
                : t('contextMenu.download')}
            </ContextMenuItem>

            <ContextMenuSeparator />

            <ContextMenuItem
              onClick={() => {
                const files = getTargetFiles()
                if (files.length > 0) onCopy?.(files)
              }}
            >
              <Icons.copy className="mr-2 h-4 w-4" />
              {isMultipleSelected
                ? t('contextMenu.copyItems', { count: selectedFiles.length })
                : t('contextMenu.copy')}
            </ContextMenuItem>

            <ContextMenuItem
              onClick={() => {
                const files = getTargetFiles()
                if (files.length > 0) onCut?.(files)
              }}
            >
              <Icons.move className="mr-2 h-4 w-4" />
              {isMultipleSelected
                ? t('contextMenu.cutItems', { count: selectedFiles.length })
                : t('contextMenu.cut')}
            </ContextMenuItem>

            <ContextMenuItem
              onClick={() => onPaste?.(pasteTargetPath)}
              disabled={!hasClipboardContent}
            >
              <Icons.plus className="mr-2 h-4 w-4" />
              {t('contextMenu.paste')}
            </ContextMenuItem>

            <ContextMenuSeparator />

            <ContextMenuItem
              onClick={() => file && onRename?.(file)}
              disabled={isMultipleSelected}
            >
              <Icons.edit className="mr-2 h-4 w-4" />
              {t('contextMenu.rename')}
            </ContextMenuItem>

            <ContextMenuItem
              onClick={() => {
                const files = getTargetFiles()
                if (files.length > 0) onDelete?.(files)
              }}
              className="text-destructive focus:text-destructive"
            >
              <Icons.delete className="mr-2 h-4 w-4" />
              {isMultipleSelected
                ? t('contextMenu.deleteItems', { count: selectedFiles.length })
                : t('contextMenu.delete')}
            </ContextMenuItem>

            <ContextMenuSeparator />

            {onProperties ? (
              <ContextMenuSub>
                <ContextMenuSubTrigger>
                  <Icons.moreHorizontal className="mr-2 h-4 w-4" />
                  {t('common.moreActions')}
                </ContextMenuSubTrigger>
                <ContextMenuSubContent>
                  <ContextMenuItem onClick={onRefresh}>
                    <Icons.refresh className="mr-2 h-4 w-4" />
                    {t('contextMenu.refresh')}
                  </ContextMenuItem>
                  <ContextMenuItem
                    onClick={() => file && onProperties(file)}
                    disabled={isMultipleSelected}
                  >
                    <Icons.info className="mr-2 h-4 w-4" />
                    {t('contextMenu.properties')}
                  </ContextMenuItem>
                </ContextMenuSubContent>
              </ContextMenuSub>
            ) : (
              <ContextMenuItem onClick={onRefresh}>
                <Icons.refresh className="mr-2 h-4 w-4" />
                {t('contextMenu.refresh')}
              </ContextMenuItem>
            )}
          </>
        ) : (
          // Empty space context menu
          <>
            <ContextMenuItem onClick={onUpload}>
              <Icons.upload className="mr-2 h-4 w-4" />
              {t('contextMenu.uploadFiles')}
            </ContextMenuItem>

            <ContextMenuItem onClick={onCreateFolder}>
              <Icons.folder className="mr-2 h-4 w-4" />
              {t('contextMenu.newFolder')}
            </ContextMenuItem>

            <ContextMenuSeparator />

            <ContextMenuItem
              onClick={() => onPaste?.()}
              disabled={!hasClipboardContent}
            >
              <Icons.plus className="mr-2 h-4 w-4" />
              {t('contextMenu.paste')}
            </ContextMenuItem>

            <ContextMenuSeparator />

            <ContextMenuItem onClick={onRefresh}>
              <Icons.refresh className="mr-2 h-4 w-4" />
              {t('contextMenu.refresh')}
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}
