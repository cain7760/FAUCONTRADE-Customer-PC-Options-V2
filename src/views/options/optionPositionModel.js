import { instruments } from './inquiryModel.js'

// Local examples for the Customer PC prototype. Prices and valuations are illustrative.
const demoContracts = [
  // code, months, start, expiry, principal, remaining, strike factor, participation, initial, premium %, breakeven, market, valuation, rules
  ['000001', '1M', '2026-11-24', '2026-12-24', 10000000, 8000000, 100, 100, 11.72, 5.20, 12.33, 11.96, 432000, 'T+1 / 协商敲出 / 分红调整'],
  ['00700', '3M', '2026-11-12', '2027-02-12', 20000000, 20000000, 100, 100, 618.00, 8.15, 668.37, 631.50, 1726000, 'T+1 / 5连板 / 分红调整'],
  ['600036', '2M', '2026-11-20', '2027-01-20', 5000000, 2500000, 95, 100, 42.36, 6.10, 42.83, 41.98, 124500, 'T+1 / 无要求 / 分红调整'],
  ['09988', '6M', '2026-11-04', '2027-05-04', 12000000, 12000000, 105, 90, 148.20, 9.40, 171.07, 152.70, 991200, 'T+1 / 协商敲出 / 无要求'],
  ['002594', '3M', '2026-11-17', '2027-02-17', 7500000, 6000000, 103, 100, 94.80, 7.20, 104.47, 96.24, 418800, 'T+1 / 5连板 / 无要求'],
  ['00388', '2M', '2026-11-26', '2027-01-26', 6000000, 6000000, 100, 80, 413.00, 6.50, 446.56, 410.80, 358800, 'T+1 / 无要求 / 分红调整'],
  ['600519', '6M', '2026-11-09', '2027-05-09', 15000000, 10000000, 90, 100, 1456.00, 8.00, 1426.88, 1432.60, 764000, 'T+1 / 协商敲出 / 无要求'],
  ['03690', '1M', '2026-11-19', '2026-12-19', 4000000, 4000000, 105, 100, 102.40, 5.90, 113.56, 98.90, 201600, 'T+1 / 5连板 / 分红调整'],
]

export function createDemoOptionPositions() {
  return demoContracts.map(([code, tenor, startDate, expiryDate, principal, remainingPrincipal, strikeFactor, participation, initialPrice, premiumRate, breakEvenPrice, marketPrice, valuation, rules]) => ({
    ...instruments.find(instrument => instrument.code === code),
    id: `demo-position-${code}`,
    type: '香草看涨',
    contractStatus: '存续',
    confirmationNo: `DEMO-OPT-${code}`,
    confirmationPath: `confirmations/options/demo-position-${code}.pdf`,
    tenor,
    structure: `${strikeFactor}C`,
    startDate,
    expiryDate,
    principal,
    remainingPrincipal,
    strikeFactor,
    participation,
    initialPrice,
    strikePrice: Math.round(initialPrice * strikeFactor) / 100,
    premiumRate,
    breakEvenPrice,
    marketPrice,
    valuation,
    rules,
  }))
}

export function closeDemoOptionPosition(rows, id, amount) {
  const position = rows.find(row => row.id === id)
  if (!position || !Number.isFinite(amount) || amount <= 0 || amount > position.remainingPrincipal) return null

  const remainingPrincipal = Math.round((position.remainingPrincipal - amount) * 100) / 100
  if (remainingPrincipal === 0) return rows.filter(row => row.id !== id)

  const valuation = Math.round(position.valuation * remainingPrincipal / position.remainingPrincipal * 100) / 100
  return rows.map(row => row.id === id ? { ...row, remainingPrincipal, valuation } : row)
}
