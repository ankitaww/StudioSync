import { dateInIndia, type ISODate } from '../rules'

/** A fixed date for demos. Always null in a production build. */
export const DEMO_TODAY: ISODate | null = import.meta.env.DEV ? import.meta.env.DEMO_TODAY || null : null

export const realToday = () => dateInIndia(new Date())
