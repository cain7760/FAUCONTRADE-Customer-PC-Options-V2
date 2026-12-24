import { instruments } from '../options/inquiryModel.js'

// 独立演示记录，模拟后台导入的已了结合约。
export const demoClosedOptions = [
  {
    id: 'demo-closed-1', code: '000001', type: '香草', tenor: '1M', structure: '100C',
    startDate: '2026-10-30', expiryDate: '2026-11-30', closeDate: '2026-11-30', paymentDate: null,
    closedPrincipal: 4000000, initialPrice: 11.50, closePrice: 12.25,
    settlementAmount: 260869.57, netPnl: 80869.57, paymentStatus: '待支付',
    confirmations: { opening: 'DEMO-OPT-CLOSED-001-OPEN', closing: ['DEMO-OPT-CLOSED-001-CLOSE-01'] },
  },
  {
    id: 'demo-closed-2', code: '00700', type: '香草', tenor: '2M', structure: '100C',
    startDate: '2026-09-27', expiryDate: '2026-11-27', closeDate: '2026-11-26', paymentDate: '2026-11-27',
    closedPrincipal: 10000000, initialPrice: 600, closePrice: 648,
    settlementAmount: 800000, netPnl: 200000, paymentStatus: '已支付',
    confirmations: { opening: 'DEMO-OPT-CLOSED-002-OPEN', closing: ['DEMO-OPT-CLOSED-002-CLOSE-01', 'DEMO-OPT-CLOSED-002-CLOSE-02'] },
  },
  {
    id: 'demo-closed-3', code: '600036', type: '香草', tenor: '1M', structure: '100C',
    startDate: '2026-10-20', expiryDate: '2026-11-20', closeDate: '2026-11-20', paymentDate: '2026-11-23',
    closedPrincipal: 5000000, initialPrice: 42.50, closePrice: 41.75,
    settlementAmount: 0, netPnl: -225000, paymentStatus: '已支付',
    confirmations: { opening: 'DEMO-OPT-CLOSED-003-OPEN', closing: ['DEMO-OPT-CLOSED-003-CLOSE-01'] },
  },
].map(record => ({ ...instruments.find(instrument => instrument.code === record.code), ...record }))
