import { FileItem, FilePreview } from '@/types'

const TEXT_MIME_TYPES = new Set([
  'application/json',
  'application/xml',
  'application/javascript',
  'application/x-javascript',
  'application/typescript',
  'application/xhtml+xml',
  'application/yaml',
  'application/x-yaml',
  'application/toml',
  'application/sql',
  'application/graphql',
])

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'])
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'ogv', 'avi', 'mov', 'mkv'])
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a'])
const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'json', 'xml', 'csv', 'html', 'htm', 'css', 'scss', 'sass', 'less',
  'js', 'mjs', 'cjs', 'ts', 'mts', 'cts', 'tsx', 'jsx', 'py', 'rb', 'java', 'c', 'h', 'cpp',
  'hpp', 'cs', 'php', 'rs', 'go', 'swift', 'kt', 'sh', 'bash', 'zsh', 'yaml', 'yml', 'toml',
  'sql', 'graphql', 'ini', 'conf', 'env', 'log', 'dockerfile',
])

/**
 * Determine the preview type for a file
 */
export function getPreviewType(file: FileItem): FilePreview['type'] {
  const mimeType = file.contentType?.split(';')[0].trim().toLowerCase()

  if (mimeType) {
    if (mimeType.startsWith('image/')) return 'image'
    if (mimeType.startsWith('video/')) return 'video'
    if (mimeType.startsWith('audio/')) return 'audio'
    if (mimeType.startsWith('text/') || TEXT_MIME_TYPES.has(mimeType)) return 'text'
    if (mimeType === 'application/pdf') return 'pdf'
  }

  // Fall back to extension-based detection when contentType is missing, generic (e.g. octet-stream), or unrecognized
  const dotIndex = file.name.lastIndexOf('.')
  const ext = dotIndex > 0 ? file.name.slice(dotIndex + 1).toLowerCase() : file.name.toLowerCase()

  if (IMAGE_EXTENSIONS.has(ext)) return 'image'
  if (VIDEO_EXTENSIONS.has(ext)) return 'video'
  if (AUDIO_EXTENSIONS.has(ext)) return 'audio'
  if (TEXT_EXTENSIONS.has(ext)) return 'text'
  if (ext === 'pdf') return 'pdf'

  return 'unknown'
}

/**
 * Check if a file is previewable
 */
export function isPreviewable(file: FileItem): boolean {
  if (file.type === 'folder') return false

  const previewType = getPreviewType(file)
  return previewType !== 'unknown'
}

/**
 * Get the language for syntax highlighting based on file extension
 */
export function getLanguageFromExtension(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase()

  const languageMap: Record<string, string> = {
    'js': 'javascript',
    'jsx': 'jsx',
    'ts': 'typescript',
    'tsx': 'tsx',
    'py': 'python',
    'rb': 'ruby',
    'java': 'java',
    'c': 'c',
    'cpp': 'cpp',
    'cs': 'csharp',
    'php': 'php',
    'go': 'go',
    'rs': 'rust',
    'swift': 'swift',
    'kt': 'kotlin',
    'sh': 'bash',
    'bash': 'bash',
    'zsh': 'bash',
    'json': 'json',
    'xml': 'xml',
    'html': 'html',
    'css': 'css',
    'scss': 'scss',
    'sass': 'sass',
    'less': 'less',
    'md': 'markdown',
    'yaml': 'yaml',
    'yml': 'yaml',
    'toml': 'toml',
    'sql': 'sql',
    'graphql': 'graphql',
    'dockerfile': 'docker',
    'txt': 'text',
  }

  return languageMap[ext || ''] || 'text'
}

export { formatFileSize } from './file'

/**
 * Check if text content is binary
 */
export function isBinaryContent(content: string): boolean {
  // Check for null bytes or other binary indicators
  // eslint-disable-next-line no-control-regex
  const binaryPattern = /[\x00-\x08\x0E-\x1F]/
  return binaryPattern.test(content.substring(0, 8000)) // Check first 8KB
}

/**
 * Get preview size limits based on file type
 */
export function getPreviewSizeLimit(previewType: FilePreview['type']): number {
  const limits: Record<FilePreview['type'], number> = {
    'text': 5 * 1024 * 1024, // 5MB for text files
    'image': 20 * 1024 * 1024, // 20MB for images
    'video': 100 * 1024 * 1024, // 100MB for videos
    'audio': 50 * 1024 * 1024, // 50MB for audio
    'pdf': 50 * 1024 * 1024, // 50MB for PDFs
    'unknown': 0,
  }

  return limits[previewType]
}

/**
 * Check if file size is within preview limits
 */
export function isFileSizePreviewable(file: FileItem): boolean {
  const previewType = getPreviewType(file)
  const sizeLimit = getPreviewSizeLimit(previewType)

  if (file.size === undefined || file.size < 0 || sizeLimit === 0) return false

  return file.size <= sizeLimit
}

/** Bound actual fetched bytes as remote metadata can change after listing. */
export async function readPreviewText(response: Response, limit = 5 * 1024 * 1024): Promise<string> {
  const reader = response.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  const chunks: string[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        await reader.cancel()
        throw new Error('File is too large to preview')
      }
      chunks.push(decoder.decode(value, { stream: true }))
    }
    chunks.push(decoder.decode())
    return chunks.join('')
  } finally { reader.releaseLock() }
}
