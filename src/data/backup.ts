import type { ISODate, StudioData } from '../rules'
import { DATA_VERSION, migrate } from './migrate'
import { validate } from './validate'

export interface Backup {
  exportedOn: ISODate
  /** Made from the made-up sample records. */
  sample: boolean
  data: StudioData
}

export const backupName = (today: ISODate) => `studio-sync-backup-${today}.json`
export const makeBackup = (data: StudioData, today: ISODate, sample: boolean) => ({ app: 'studio-sync', version: DATA_VERSION, exportedOn: today, sample, data })

/** Reads and fully checks a backup file. Throws a message to show if it can't be used. */
export function readBackup(text: string): Backup {
  let file: Partial<ReturnType<typeof makeBackup>> | null
  try {
    file = JSON.parse(text)
  } catch {
    throw new Error('This file is damaged or isn’t a Studio Sync backup.')
  }
  if (!file || file.app !== 'studio-sync') throw new Error('This isn’t a Studio Sync backup.')
  if (typeof file.version === 'number' && file.version > DATA_VERSION) throw new Error('This backup was made by a newer version of Studio Sync. Update the app by reloading it, then try again.')
  try {
    if (typeof file.exportedOn !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(file.exportedOn) || typeof file.version !== 'number') throw new Error('It has no version or date.')
    const { data } = migrate({ ...file.data, version: file.version })
    validate(data)
    return { exportedOn: file.exportedOn, sample: file.sample === true, data }
  } catch (e) {
    throw new Error(`This backup is damaged, so it can’t be restored. ${e instanceof Error ? e.message : ''}`)
  }
}
