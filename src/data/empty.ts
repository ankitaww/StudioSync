import type { Month, StudioData } from '../rules'

export const emptyData = (billingStartMonth: Month): StudioData => ({
  settings: { termFee: 3000, classCount: 8, extraClassCharge: 0, joinRule: 'part', billingStartMonth, creditExpiryMonths: null, instituteName: '', nextReceiptNo: 1 },
  students: [], batches: [], enrolments: [], holidays: [], sessions: [], terms: [], payments: [], attendance: [],
  items: [], loans: [], loanReturns: [], fines: [],
})
