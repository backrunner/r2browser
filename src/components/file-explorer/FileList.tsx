import React, { useEffect, useMemo } from 'react'
import { List, useListCallbackRef, type RowComponentProps } from 'react-window'
import { AutoSizer } from 'react-virtualized-auto-sizer'
import { useTranslation } from 'react-i18next'
import { Icons } from '@/components/ui/icons'
import { FileItem } from '@/types'
import { VirtualFileList } from './VirtualFileList'
import { FileContextMenu } from './FileContextMenu'
import { useDragAndDrop } from '@/hooks/use-drag-and-drop'
import { getFileTypeLabel, formatFileSize, formatSafeDate } from '@/lib/file'

interface FileListProps {
  files: FileItem[]
  currentPath?: string
  viewMode: 'list' | 'grid'
  selectedFiles: string[]
  onFileClick: (file: FileItem, e: React.MouseEvent) => void
  onFileDoubleClick: (file: FileItem) => void
  onFileSelect: (key: string, selected: boolean) => void
  onFilesMove?: (files: FileItem[], targetPath: string) => void
  onFilesDrop?: (files: File[], targetPath: string) => void
  onPreview?: (file: FileItem) => void
  onDownload?: (files: FileItem[]) => void
  onRename?: (file: FileItem) => void
  onDelete?: (files: FileItem[]) => void
  onCopy?: (files: FileItem[]) => void
  onCut?: (files: FileItem[]) => void
  onPaste?: (targetPath?: string) => void
  hasClipboardContent?: boolean
  onCreateFolder?: () => void
  onUpload?: () => void
  onRefresh?: () => void
  isLoading?: boolean
  suppressDrop?: boolean
  isFiltering?: boolean
  searchQuery?: string
}

interface GridRowData {
  files: FileItem[]
  columns: number
  renderFile: (file: FileItem) => React.ReactNode
}

function GridRow({ index, style, ariaAttributes, files, columns, renderFile }: RowComponentProps<GridRowData>) {
  return <div {...ariaAttributes} data-grid-columns={columns} style={{ ...style, display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: 8, paddingBottom: 8 }}>
    {files.slice(index * columns, (index + 1) * columns).map(renderFile)}
  </div>
}

function FileGrid({ files, renderFile, selectedKey }: Omit<GridRowData, 'columns'> & { selectedKey?: string }) {
  const [list, setList] = useListCallbackRef(null)
  useEffect(() => {
    const index = files.findIndex(file => file.key === selectedKey)
    if (index < 0 || !list?.element) return
    const columns = Math.max(1, Math.floor((list.element.clientWidth + 8) / 144))
    list.scrollToRow({ index: Math.floor(index / columns), align: 'auto' })
  }, [files, selectedKey, list])
  return <div className="h-full min-h-0 p-5"><AutoSizer renderProp={({ height = 0, width = 0 }) => {
    const columns = Math.max(1, Math.floor((width + 8) / 144))
    return <List listRef={setList} style={{ height, width }} rowCount={Math.ceil(files.length / columns)} rowHeight={140}
      rowComponent={GridRow} rowProps={{ files, columns, renderFile }} />
  }} /></div>
}

export function FileList({
  files,
  currentPath = '',
  viewMode,
  selectedFiles,
  onFileClick,
  onFileDoubleClick,
  onFileSelect,
  onFilesMove,
  onFilesDrop,
  onPreview,
  onDownload,
  onRename,
  onDelete,
  onCopy,
  onCut,
  onPaste,
  hasClipboardContent = false,
  onCreateFolder,
  onUpload,
  onRefresh,
  isLoading = false,
  suppressDrop = false,
  searchQuery = '',
  isFiltering = false,
}: FileListProps) {
  const { t, i18n } = useTranslation()
  const selectedKeys = useMemo(() => new Set(selectedFiles), [selectedFiles])
  const selectedFileObjects = useMemo(() => files.filter(file => selectedKeys.has(file.key)), [files, selectedKeys])
  const { getDragProps, getDraggableProps, isDropTarget, isDraggedFile } = useDragAndDrop({
    onFilesMove,
    onFilesDrop: suppressDrop ? undefined : onFilesDrop,
  })

  const getFileIcon = (file: FileItem) => {
    if (file.type === 'folder') {
      return <Icons.folder className="h-4 w-4 text-muted-foreground" />
    }

    const extension = file.name.split('.').pop()?.toLowerCase()
    switch (extension) {
      case 'jpg':
      case 'jpeg':
      case 'png':
      case 'gif':
      case 'webp':
      case 'svg':
        return <Icons.image className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
      case 'mp4':
      case 'avi':
      case 'mov':
      case 'wmv':
      case 'flv':
        return <Icons.video className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
      case 'mp3':
      case 'wav':
      case 'flac':
      case 'aac':
        return <Icons.music className="h-4 w-4 text-amber-600 dark:text-amber-400" />
      case 'txt':
      case 'md':
      case 'json':
      case 'xml':
      case 'csv':
        return <Icons.fileText className="h-4 w-4 text-muted-foreground" />
      default:
        return <Icons.file className="h-4 w-4 text-muted-foreground" />
    }
  }




  // Handle right-click to select file (Windows Explorer behavior)
  const handleContextMenu = (file: FileItem, e: React.MouseEvent) => {
    // Don't prevent default - let the ContextMenu component handle it
    // If right-clicked file is not in current selection, select only it
    if (!selectedKeys.has(file.key)) {
      onFileClick(file, e)
    }
    // If it's already selected (including multi-selection), keep the selection
  }

  if (isLoading) {
    return (
      <div className="h-full grid place-items-center select-none">
        <div className="text-center">
          <Icons.loading className="h-6 w-6 animate-spin mx-auto mb-2 opacity-70" />
          <p className="text-sm text-muted-foreground">{t('files.loading')}</p>
        </div>
      </div>
    )
  }

  if (files.length === 0) {
    const isSearching = searchQuery.trim().length > 0 || isFiltering

    return (
      <FileContextMenu
        selectedFiles={selectedFiles}
        onCopy={onCopy}
        onCut={onCut}
        onPaste={onPaste}
        hasClipboardContent={hasClipboardContent}
        onCreateFolder={onCreateFolder}
        onUpload={onUpload}
        onRefresh={onRefresh}
      >
        <div
          className="flex items-center justify-center py-12 h-full select-none"
          {...getDragProps(currentPath)}
        >
          <div className="text-center">
            {isSearching ? (
              <>
                <Icons.search className="h-8 w-8 mx-auto mb-4 text-muted-foreground" />
                <p className="text-muted-foreground font-medium">{t('files.noResults')}</p>
                <p className="text-sm text-muted-foreground mt-2">
                  {searchQuery ? t('files.noMatch', { query: searchQuery }) : t('files.noFilterMatch')}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t('files.adjustSearch')}
                </p>
              </>
            ) : (
              <>
                <Icons.folder className="h-8 w-8 mx-auto mb-4 text-muted-foreground" />
                <p className="text-muted-foreground font-medium">{t('files.empty')}</p>
                <p className="text-sm text-muted-foreground mt-2">
                  {t('files.emptyHint')}
                </p>
              </>
            )}
          </div>
        </div>
      </FileContextMenu>
    )
  }

  if (viewMode === 'grid') {
    return (
      <FileContextMenu
        selectedFiles={selectedFiles}
        onCopy={onCopy}
        onCut={onCut}
        onPaste={onPaste}
        hasClipboardContent={hasClipboardContent}
        onCreateFolder={onCreateFolder}
        onUpload={onUpload}
        onRefresh={onRefresh}
      >
        <div className="h-full min-h-0" {...getDragProps(currentPath)}>
          <FileGrid files={files} selectedKey={selectedFiles.length === 1 ? selectedFiles[0] : undefined} renderFile={(file) => {
            const isSelected = selectedKeys.has(file.key)
            const isDragged = isDraggedFile(file)
            const isTarget = file.type === 'folder' && isDropTarget(file.key)

            return (
              <FileContextMenu
                key={file.key}
                file={file}
                selectedFiles={selectedFiles}
                selectedFileObjects={selectedFileObjects}
                onOpen={onFileDoubleClick}
                onPreview={onPreview}
                onDownload={onDownload}
                onRename={onRename}
                onDelete={onDelete}
                onCopy={onCopy}
                onCut={onCut}
                onPaste={onPaste}
                hasClipboardContent={hasClipboardContent}
                onCreateFolder={onCreateFolder}
                onUpload={onUpload}
                onRefresh={onRefresh}
              >
                <div
                  data-file-item
                  aria-selected={isSelected}
                  title={file.name}
                  className={`explorer-tile group relative hover:bg-accent cursor-default transition-colors select-none ${
                    isSelected ? 'bg-accent' : ''
                  } ${isDragged ? 'opacity-50' : ''} ${
                    isTarget ? 'border-primary bg-primary/10' : ''
                  }`}
                  onClick={(e) => onFileClick(file, e)}
                  onDoubleClick={() => onFileDoubleClick(file)}
                  onContextMenu={(e) => handleContextMenu(file, e)}
                  {...getDraggableProps(isSelected ? selectedFileObjects : [file])}
                  {...(file.type === 'folder' ? getDragProps(file.key) : {})}
                >
                  <div className="flex flex-col items-center text-center space-y-2">
                    {getFileIcon(file)}
                    <span className="text-sm font-medium truncate w-full">
                      {file.name}
                    </span>
                    {file.type === 'file' && (
                      <span className="text-xs text-muted-foreground">
                        {formatFileSize(file.size)}
                      </span>
                    )}
                  </div>
                </div>
              </FileContextMenu>
            )
          }} />
        </div>
      </FileContextMenu>
    )
  }

  // Use virtual scrolling for list view when there are many files
  if (files.length > 100) {
    return (
      <VirtualFileList
        files={files}
        currentPath={currentPath}
        selectedFiles={selectedFiles}
        onFileClick={onFileClick}
        onFileDoubleClick={onFileDoubleClick}
        onFileSelect={onFileSelect}
        isLoading={isLoading}
        onFilesMove={onFilesMove}
        onFilesDrop={onFilesDrop}
        onPreview={onPreview}
        onDownload={onDownload}
        onRename={onRename}
        onDelete={onDelete}
        onCopy={onCopy}
        onCut={onCut}
        onPaste={onPaste}
        hasClipboardContent={hasClipboardContent}
        onCreateFolder={onCreateFolder}
        onUpload={onUpload}
        onRefresh={onRefresh}
        suppressDrop={suppressDrop}
        searchQuery={searchQuery}
        isFiltering={isFiltering}
      />
    )
  }

  return (
    <FileContextMenu
      selectedFiles={selectedFiles}
      onCopy={onCopy}
      onCut={onCut}
      onPaste={onPaste}
      hasClipboardContent={hasClipboardContent}
      onCreateFolder={onCreateFolder}
      onUpload={onUpload}
      onRefresh={onRefresh}
    >
      <div className="h-full flex flex-col overflow-hidden" {...getDragProps(currentPath)}>
        {/* Header */}
        <div className="explorer-columns explorer-heading select-none">
          <div className="col-span-6">{t('files.name')}</div>
          <div className="col-span-2">{t('files.size')}</div>
          <div className="col-span-2">{t('files.type')}</div>
          <div className="col-span-2">{t('files.modified')}</div>
        </div>

        {/* File rows - scrollable */}
        <div className="flex-1 overflow-auto">
          {files.map((file) => {
            const isSelected = selectedKeys.has(file.key)
            const isDragged = isDraggedFile(file)
            const isTarget = file.type === 'folder' && isDropTarget(file.key)

            return (
              <FileContextMenu
                key={file.key}
                file={file}
                selectedFiles={selectedFiles}
                selectedFileObjects={selectedFileObjects}
                onOpen={onFileDoubleClick}
                onPreview={onPreview}
                onDownload={onDownload}
                onRename={onRename}
                onDelete={onDelete}
                onCopy={onCopy}
                onCut={onCut}
                onPaste={onPaste}
                hasClipboardContent={hasClipboardContent}
                onCreateFolder={onCreateFolder}
                onUpload={onUpload}
                onRefresh={onRefresh}
              >
                <div
                  data-file-item
                  aria-selected={isSelected}
                  title={file.name}
                  className={`explorer-columns explorer-row hover:bg-accent cursor-default transition-colors group select-none ${
                    isSelected ? 'bg-accent' : ''
                  } ${isDragged ? 'opacity-50' : ''} ${
                    isTarget ? 'bg-primary/10 border-l-2 border-primary' : ''
                  }`}
                  onClick={(e) => onFileClick(file, e)}
                  onDoubleClick={() => onFileDoubleClick(file)}
                  onContextMenu={(e) => handleContextMenu(file, e)}
                  {...getDraggableProps(isSelected ? selectedFileObjects : [file])}
                  {...(file.type === 'folder' ? getDragProps(file.key) : {})}
                >
                  <div className="col-span-6 flex items-center space-x-3 min-w-0">
                    {getFileIcon(file)}
                    <span className="truncate">{file.name}</span>
                  </div>

                  <div className="col-span-2 flex items-center text-sm text-muted-foreground">
                    {file.type === 'file' ? formatFileSize(file.size) : '-'}
                  </div>

                  <div className="col-span-2 flex items-center text-sm text-muted-foreground">
                    {file.type === 'file' ? getFileTypeLabel(file.name, file.contentType, t) : t('files.folder')}
                  </div>

                  <div className="col-span-2 flex items-center text-sm text-muted-foreground">
                    {formatSafeDate(file.lastModified, { includeTime: true, locale: i18n.resolvedLanguage })}
                  </div>
                </div>
              </FileContextMenu>
            )
          })}
        </div>
      </div>
    </FileContextMenu>
  )
}
