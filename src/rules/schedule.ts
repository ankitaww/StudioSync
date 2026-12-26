import { weekday } from './dates'
import type { Batch, ISODate, Schedule } from './types'

/** Where a batch's first schedule starts: before any class the app can show. */
export const FROM_THE_START: ISODate = '2000-01-01'

export const scheduleOn = (batch: Batch, date: ISODate): Schedule => {
  const schedule = batch.schedules.findLast((s) => s.from <= date) ?? batch.schedules[0]
  if (!schedule) throw new Error('This batch has no days')
  return schedule
}
export const daysOn = (batch: Batch, date: ISODate) => scheduleOn(batch, date).days
export const meetsOn = (batch: Batch, date: ISODate) => daysOn(batch, date).includes(weekday(date))
/** A change of days still to come, if there is one. */
export const nextSchedule = (batch: Batch, date: ISODate) => batch.schedules.find((s) => s.from > date)
