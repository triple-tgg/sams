/** Id prefix of a file added in the THF form that the server doesn't know yet. */
export const NEW_ATTACH_FILE_PREFIX = 'uploaded-'

type AttachFileLike = {
  id: string | null
  storagePath?: string
  realName?: string
  isDelete: boolean
}

const isNew = (file: AttachFileLike) => !!file.id?.startsWith(NEW_ATTACH_FILE_PREFIX)

/**
 * The attachment list to show: the files saved on the server plus the changes not saved yet
 * (added files and deletions). An added file that has since been saved is not repeated.
 */
export function mergeAttachFiles<T extends AttachFileLike>(saved: T[], local: T[]): T[] {
  const deletedIds = new Set(local.filter((file) => !isNew(file) && file.isDelete).map((file) => file.id))
  // Only an uploaded file (it has a storage path) can already be on the server
  const isSaved = (file: T) =>
    !!file.storagePath &&
    saved.some((s) => s.storagePath === file.storagePath || (!!file.realName && s.realName === file.realName))

  return [
    ...saved.map((file) => (deletedIds.has(file.id) ? { ...file, isDelete: true } : file)),
    ...local.filter((file) => isNew(file) && !isSaved(file)),
  ]
}
