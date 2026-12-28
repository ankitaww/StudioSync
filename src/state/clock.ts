import { dateInIndia, type ISODate } from '../rules'

/** A fixed date for demos, with the sample data. Always null in a production build, unless it's the demo site's. */
export const DEMO_TODAY: ISODate | null = import.meta.env.DEV || import.meta.env.MODE === 'demo' ? import.meta.env.DEMO_TODAY || null : null

export const realToday = () => dateInIndia(new Date())
