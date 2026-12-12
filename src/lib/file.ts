/**
 * Normalize a path for comparison (remove trailing slashes, handle empty paths)
 */
export function normalizePath(path: string | undefined): string {
  if (!path) return ''
  // Remove trailing slashes
  return path.replace(/\/+$/, '')
}

/**
 * Extract the folder path from a file key
 */
export function getFolderFromKey(key: string): string {
  const parts = key.split('/')
  parts.pop() // Remove the filename
  return normalizePath(parts.join('/'))
}

/**
 * Detect MIME type from file extension
 */
export function getContentTypeFromExtension(filename: string): string {
  const extension = filename.split('.').pop()?.toLowerCase()

  const mimeTypes: Record<string, string> = {
    // Images
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'gif': 'image/gif',
    'webp': 'image/webp',
    'svg': 'image/svg+xml',
    'bmp': 'image/bmp',
    'ico': 'image/x-icon',

    // Videos
    'mp4': 'video/mp4',
    'avi': 'video/x-msvideo',
    'mov': 'video/quicktime',
    'wmv': 'video/x-ms-wmv',
    'flv': 'video/x-flv',
    'webm': 'video/webm',
    'mkv': 'video/x-matroska',

    // Audio
    'mp3': 'audio/mpeg',
    'wav': 'audio/wav',
    'flac': 'audio/flac',
    'aac': 'audio/aac',
    'ogg': 'audio/ogg',
    'm4a': 'audio/mp4',
    'wma': 'audio/x-ms-wma',

    // Documents
    'pdf': 'application/pdf',
    'doc': 'application/msword',
    'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xls': 'application/vnd.ms-excel',
    'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'ppt': 'application/vnd.ms-powerpoint',
    'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',

    // Text
    'txt': 'text/plain',
    'md': 'text/markdown',
    'json': 'application/json',
    'xml': 'application/xml',
    'csv': 'text/csv',
    'html': 'text/html',
    'htm': 'text/html',
    'css': 'text/css',
    'js': 'text/javascript',
    'ts': 'text/typescript',
    'jsx': 'text/jsx',
    'tsx': 'text/tsx',

    // Archives
    'zip': 'application/zip',
    'rar': 'application/x-rar-compressed',
    '7z': 'application/x-7z-compressed',
    'tar': 'application/x-tar',
    'gz': 'application/gzip',

    // Others
    'exe': 'application/x-msdownload',
    'apk': 'application/vnd.android.package-archive',
    'dmg': 'application/x-apple-diskimage',
  }

  return mimeTypes[extension || ''] || 'application/octet-stream'
}

type FileTypeTranslate = (
  key: string,
  options: { defaultValue: string; [key: string]: unknown }
) => string

/**
 * Get human-readable file type from MIME type or extension
 */
export function getFileTypeLabel(
  filename: string,
  contentType?: string,
  translate?: FileTypeTranslate
): string {
  const label = (key: string, fallback: string, options?: Record<string, unknown>) =>
    translate ? translate(key, { ...options, defaultValue: fallback }) : fallback

  // Treat generic octet-stream as unknown so extension detection can provide a helpful label
  const normalizedContentType = contentType?.split(';')[0].trim().toLowerCase()
  const mimeType =
    normalizedContentType &&
    normalizedContentType !== 'application/octet-stream' &&
    normalizedContentType !== 'binary/octet-stream'
      ? normalizedContentType
      : getContentTypeFromExtension(filename)

  if (mimeType.startsWith('image/')) return label('fileTypes.image', 'Image')
  if (mimeType.startsWith('video/')) return label('fileTypes.video', 'Video')
  if (mimeType.startsWith('audio/')) return label('fileTypes.audio', 'Audio')
  if (mimeType.startsWith('text/')) return label('fileTypes.text', 'Text')
  if (mimeType === 'application/pdf') return label('fileTypes.pdf', 'PDF')
  if (mimeType.includes('word')) return label('fileTypes.word', 'Word Document')
  if (mimeType.includes('excel') || mimeType.includes('spreadsheet')) return label('fileTypes.spreadsheet', 'Spreadsheet')
  if (mimeType.includes('powerpoint') || mimeType.includes('presentation')) return label('fileTypes.presentation', 'Presentation')
  if (mimeType === 'application/json') return label('fileTypes.json', 'JSON')
  if (mimeType === 'application/xml') return label('fileTypes.xml', 'XML')
  if (mimeType.includes('zip') || mimeType.includes('compressed') || mimeType.includes('tar') || mimeType.includes('gzip')) {
    return label('fileTypes.archive', 'Archive')
  }

  // Extract extension as fallback
  const dotIndex = filename.lastIndexOf('.')
  const extension = dotIndex > 0 ? filename.slice(dotIndex + 1).toUpperCase() : undefined
  if (extension && extension.length <= 5) {
    return label('fileTypes.extFile', `${extension} File`, { ext: extension })
  }

  return label('fileTypes.file', 'File')
}

/**
 * Format file size to human-readable string
 */
export function formatFileSize(bytes?: number): string {
  if (bytes === undefined || bytes === null || !Number.isFinite(bytes)) return 'Unknown size'

  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let size = Math.max(0, bytes)
  let unitIndex = 0

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024
    unitIndex++
  }

  return `${size.toFixed(1)} ${units[unitIndex]}`
}

/**
 * Format transfer speed in bytes/sec to human-readable string
 */
export function formatTransferSpeed(bytesPerSecond?: number): string {
  if (!bytesPerSecond || !Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return ''
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s']
  let speed = bytesPerSecond
  let unitIndex = 0

  while (speed >= 1024 && unitIndex < units.length - 1) {
    speed /= 1024
    unitIndex++
  }

  return unitIndex === 0 ? `${Math.round(speed)} ${units[unitIndex]}` : `${speed.toFixed(1)} ${units[unitIndex]}`
}

/**
 * Parse a date input and return a valid Date instance, or undefined if missing/invalid
 */
export function parseValidDate(date?: Date | string | number | null): Date | undefined {
  if (date === undefined || date === null || date === '') return undefined
  const parsed = date instanceof Date ? date : new Date(date)
  return Number.isFinite(parsed.getTime()) ? parsed : undefined
}

/**
 * Format date safely with Intl.DateTimeFormat, returning a fallback if invalid/missing
 */
export function formatSafeDate(
  date?: Date | string | number | null,
  options?: { includeTime?: boolean; locale?: string; fallback?: string }
): string {
  const { includeTime = false, locale, fallback = '-' } = options ?? {}
  const parsed = parseValidDate(date)
  if (!parsed) return fallback

  return new Intl.DateTimeFormat(locale || undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(parsed)
}

/**
 * Format date to human-readable string
 */
export function formatDate(date?: Date | string, locale?: string): string {
  return formatSafeDate(date, { includeTime: true, locale, fallback: '' })
}
