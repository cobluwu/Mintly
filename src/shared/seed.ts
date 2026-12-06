import type { MintlyWorkspaceState, Transaction } from './types';
import { toIstDateKey } from './finance';

/**
 * Authoritative varied IST clock times (hour, minute) for every seed transaction.
 * Used both for fresh seeds and to repair legacy persisted workspaces whose seed
 * timestamps collapsed onto a single time-of-day (e.g. 4:58 AM).
 */
export const SEED_TX_IST_TIME_MAP: Record<string, { hour: number; minute: number }> = {
  tx_01: { hour: 10, minute: 35 },
  tx_02: { hour: 9, minute: 10 },
  tx_03: { hour: 23, minute: 25 },
  tx_04: { hour: 13, minute: 15 },
  tx_05: { hour: 11, minute: 5 },
  tx_06: { hour: 19, minute: 45 },
  tx_07: { hour: 18, minute: 10 },
  tx_08: { hour: 17, minute: 0 },
  tx_09: { hour: 22, minute: 40 },
  tx_10: { hour: 19, minute: 30 },
  tx_11: { hour: 16, minute: 30 },
  tx_12: { hour: 11, minute: 20 },
  tx_13: { hour: 15, minute: 10 },
  tx_14: { hour: 8, minute: 45 },
  tx_15: { hour: 17, minute: 25 },
  tx_16: { hour: 12, minute: 10 },
  tx_17: { hour: 0, minute: 25 },
  tx_18: { hour: 18, minute: 50 },
  tx_19: { hour: 20, minute: 15 },
  tx_20: { hour: 10, minute: 25 },
  tx_21: { hour: 16, minute: 20 },
  tx_22: { hour: 6, minute: 40 },
  tx_23: { hour: 11, minute: 0 },
  tx_24: { hour: 9, minute: 5 },
  tx_25: { hour: 12, minute: 30 },
  tx_26: { hour: 14, minute: 15 },
  tx_27: { hour: 17, minute: 45 },
  tx_28: { hour: 10, minute: 0 },
  tx_29: { hour: 17, minute: 20 },
  tx_30: { hour: 20, minute: 15 },
  tx_31: { hour: 11, minute: 15 },
  tx_32: { hour: 13, minute: 0 },
  tx_33: { hour: 7, minute: 55 },
  tx_34: { hour: 13, minute: 15 },
  tx_35: { hour: 15, minute: 45 },
  tx_36: { hour: 22, minute: 50 },
  tx_37: { hour: 10, minute: 10 },
  tx_38: { hour: 17, minute: 30 },
  tx_39: { hour: 11, minute: 0 },
  tx_40: { hour: 9, minute: 0 },
};

/**
 * Builds a UTC ISO timestamp corresponding to an exact IST calendar date
 * (shifted by deltaDays from baseIso's IST date) and IST hour/minute.
 */
export function buildIstTimestamp(
  istDateKey: string,
  istHour: number,
  istMinute: number
): string {
  const [y, m, d] = istDateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 0, 0, 0, 0));
  const totalMinutesUtc = istHour * 60 + istMinute - 330; // IST = UTC+05:30
  dt.setUTCMinutes(totalMinutesUtc);
  return dt.toISOString();
}

function addDaysIstIso(baseIso: string, deltaDays: number, istHour = 14, istMinute = 15): string {
  const baseKey = toIstDateKey(baseIso);
  const [y, m, d] = baseKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays, 0, 0, 0, 0));
  const totalMinutesUtc = istHour * 60 + istMinute - 330; // subtract 5h30m
  dt.setUTCMinutes(totalMinutesUtc);
  return dt.toISOString();
}

/**
 * Keeps all 24 current-month seed transactions inside the active IST calendar month
 * even when seeded on days 1..13 of a month, while preserving exact offsets on day >= 14.
 */
function resolveSeedDeltaDays(baseIso: string, nominalDeltaDays: number): number {
  const baseKey = toIstDateKey(baseIso);
  const [y, m, d] = baseKey.split('-').map(Number);
  const dayOfMonth = d || 14;
  if (dayOfMonth >= 14) {
    return nominalDeltaDays;
  }

  // Current-month items have nominalDeltaDays in [0, -13]
  if (nominalDeltaDays >= -13) {
    if (dayOfMonth === 1) return 0;
    const maxOffset = dayOfMonth - 1;
    return -Math.min(maxOffset, Math.round((Math.abs(nominalDeltaDays) / 13) * maxOffset));
  }

  // Previous-month items (nominalDeltaDays in [-16, -44]) map cleanly inside the previous IST month
  const prevMonthLastDay = new Date(Date.UTC(y || 2026, (m || 1) - 1, 0)).getUTCDate();
  const ratio = Math.min(1, Math.max(0, (Math.abs(nominalDeltaDays) - 16) / 28));
  const daysIntoPrevFromEnd = Math.round(ratio * Math.max(1, prevMonthLastDay - 1));
  return -(dayOfMonth + daysIntoPrevFromEnd);
}

function addSeedTxIstIso(baseIso: string, nominalDeltaDays: number, istHour: number, istMinute: number): string {
  return addDaysIstIso(baseIso, resolveSeedDeltaDays(baseIso, nominalDeltaDays), istHour, istMinute);
}

function nextFirstOfMonth(dateKey: string): string {
  const [y, m] = dateKey.split('-').map(Number);
  const nextMonth = (m || 1) === 12 ? 1 : (m || 1) + 1;
  const nextYear = (m || 1) === 12 ? (y || 2026) + 1 : (y || 2026);
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
}

function firstOfCurrentMonth(dateKey: string): string {
  return `${dateKey.slice(0, 7)}-01`;
}

function makeSeedTransactions(
  nowIso: string,
  ownerId: string
): Transaction[] {
  // 24 transactions in current IST month + 16 transactions in previous IST month = 40 total
  const raw: Transaction[] = [
    // --- TODAY (14 Nov) ---
    {
      id: 'tx_01',
      ownerId,
      accountId: 'acc_cash',
      type: 'expense',
      status: 'posted',
      amountCents: 4500, // ₹45
      currency: 'INR',
      category: 'dining',
      merchant: 'Chai Tapri (Main Gate)',
      note: 'Masala chai + bun maska before OS lab',
      paymentMode: 'cash',
      occurredAtUtc: addSeedTxIstIso(nowIso, 0, 10, 35),
      idempotencyKey: 'seed-in-tx-01',
    },
    {
      id: 'tx_02',
      ownerId,
      accountId: 'acc_upi_lite',
      type: 'expense',
      status: 'posted',
      amountCents: 7000, // ₹70
      currency: 'INR',
      category: 'transport',
      merchant: 'Rapido Bike Taxi',
      note: 'Quick ride from hostel to Academic Block',
      paymentMode: 'upi_lite',
      upiRef: '431910284712',
      paidToUpiId: 'rapido@yesbank',
      occurredAtUtc: addSeedTxIstIso(nowIso, 0, 9, 10),
      idempotencyKey: 'seed-in-tx-02',
    },
    // --- YESTERDAY (13 Nov) ---
    {
      id: 'tx_03',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 74500, // ₹745
      currency: 'INR',
      category: 'dining',
      merchant: 'Swiggy',
      note: 'Paneer tikka rolls & shakes with hostel wing after late lab',
      paymentMode: 'upi',
      upiRef: '431884920114',
      paidToUpiId: 'swiggy@icici',
      roundUpPaise: 500,
      occurredAtUtc: addSeedTxIstIso(nowIso, -1, 23, 25),
      idempotencyKey: 'seed-in-tx-03',
    },
    {
      id: 'tx_04',
      ownerId,
      accountId: 'acc_mess',
      type: 'expense',
      status: 'posted',
      amountCents: 13500, // ₹135
      currency: 'INR',
      category: 'dining',
      merchant: 'College Canteen',
      note: 'Lunch thali + buttermilk',
      paymentMode: 'card',
      occurredAtUtc: addSeedTxIstIso(nowIso, -1, 13, 15),
      idempotencyKey: 'seed-in-tx-04',
    },
    {
      id: 'tx_05',
      ownerId,
      accountId: 'acc_cash',
      type: 'expense',
      status: 'posted',
      amountCents: 4800, // ₹48
      currency: 'INR',
      category: 'textbooks',
      merchant: 'Local Xerox Shop',
      note: 'DBMS past-year papers (24 pages @ ₹2)',
      paymentMode: 'cash',
      occurredAtUtc: addSeedTxIstIso(nowIso, -1, 11, 5),
      idempotencyKey: 'seed-in-tx-05',
    },
    // --- THIS WEEK EARLIER (12 Nov - 9 Nov) ---
    {
      id: 'tx_06',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 54000, // ₹540
      currency: 'INR',
      category: 'groceries',
      merchant: 'Blinkit',
      note: 'Maggi pack, oats, peanut butter & curd',
      paymentMode: 'upi',
      upiRef: '431772019382',
      paidToUpiId: 'blinkit@hdfcbank',
      occurredAtUtc: addSeedTxIstIso(nowIso, -2, 19, 45),
      idempotencyKey: 'seed-in-tx-06',
    },
    {
      id: 'tx_07',
      ownerId,
      accountId: 'acc_upi_lite',
      type: 'expense',
      status: 'posted',
      amountCents: 11000, // ₹110
      currency: 'INR',
      category: 'transport',
      merchant: 'Campus Auto Stand',
      note: 'Shared auto back from railway station',
      paymentMode: 'upi_lite',
      upiRef: '431655210941',
      paidToUpiId: 'rameshauto@okicici',
      occurredAtUtc: addSeedTxIstIso(nowIso, -3, 18, 10),
      idempotencyKey: 'seed-in-tx-07',
    },
    {
      id: 'tx_08',
      ownerId,
      accountId: 'acc_bank',
      type: 'income',
      status: 'posted',
      amountCents: 120000, // ₹1,200
      currency: 'INR',
      category: 'income',
      merchant: 'DSA Peer Tutoring',
      note: '2 group sessions for first-year batch',
      paymentMode: 'upi',
      upiRef: '431591204455',
      incomeSource: 'tutoring',
      occurredAtUtc: addSeedTxIstIso(nowIso, -4, 17, 0),
      idempotencyKey: 'seed-in-tx-08',
    },
    {
      id: 'tx_09',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 62000, // ₹620
      currency: 'INR',
      category: 'dining',
      merchant: 'Zomato',
      note: 'Masala dosa, idli & filter coffee late-night study order',
      paymentMode: 'upi',
      upiRef: '431543891002',
      paidToUpiId: 'zomato@okaxis',
      occurredAtUtc: addSeedTxIstIso(nowIso, -4, 22, 40),
      idempotencyKey: 'seed-in-tx-09',
    },
    {
      id: 'tx_10',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 40000, // ₹400
      currency: 'INR',
      category: 'fun',
      merchant: 'PVR Cinemas',
      note: 'Evening show ticket + caramel popcorn split',
      paymentMode: 'upi',
      upiRef: '431490123418',
      paidToUpiId: 'bookmyshow@icici',
      occurredAtUtc: addSeedTxIstIso(nowIso, -5, 19, 30),
      idempotencyKey: 'seed-in-tx-10',
    },
    {
      id: 'tx_11',
      ownerId,
      accountId: 'acc_upi_lite',
      type: 'expense',
      status: 'posted',
      amountCents: 39500, // ₹395
      currency: 'INR',
      category: 'groceries',
      merchant: 'Zepto',
      note: 'Cold coffee cans, protein bars & biscuits for hostel',
      paymentMode: 'upi_lite',
      upiRef: '431411882710',
      paidToUpiId: 'zepto@ybl',
      roundUpPaise: 500,
      occurredAtUtc: addSeedTxIstIso(nowIso, -5, 16, 30),
      idempotencyKey: 'seed-in-tx-11',
    },
    // --- EARLIER IN NOVEMBER (8 Nov - 1 Nov) ---
    {
      id: 'tx_12',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 45000, // ₹450
      currency: 'INR',
      category: 'transport',
      merchant: 'Metro Card Recharge',
      note: 'Smart card top-up at Campus Metro gate',
      paymentMode: 'upi',
      upiRef: '431378450199',
      paidToUpiId: 'dmrc@sbi',
      occurredAtUtc: addSeedTxIstIso(nowIso, -6, 11, 20),
      idempotencyKey: 'seed-in-tx-12',
    },
    {
      id: 'tx_13',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 11000, // ₹110
      currency: 'INR',
      category: 'textbooks',
      merchant: 'Vidya Book Store',
      note: 'Spiral lab records + graph sheets',
      paymentMode: 'upi',
      upiRef: '431290441122',
      paidToUpiId: 'vidyabooks@okhdfc',
      occurredAtUtc: addSeedTxIstIso(nowIso, -7, 15, 10),
      idempotencyKey: 'seed-in-tx-13',
    },
    {
      id: 'tx_14',
      ownerId,
      accountId: 'acc_cash',
      type: 'expense',
      status: 'posted',
      amountCents: 8000, // ₹80
      currency: 'INR',
      category: 'laundry',
      merchant: 'Hostel Block Laundry',
      note: 'Weekly wash + steam iron (8 pieces)',
      paymentMode: 'cash',
      occurredAtUtc: addSeedTxIstIso(nowIso, -7, 8, 45),
      idempotencyKey: 'seed-in-tx-14',
    },
    {
      id: 'tx_15',
      ownerId,
      accountId: 'acc_upi_lite',
      type: 'expense',
      status: 'posted',
      amountCents: 8000, // ₹80
      currency: 'INR',
      category: 'health',
      merchant: 'Apollo Pharmacy',
      note: 'Paracetamol + ORS + band-aids',
      paymentMode: 'upi_lite',
      upiRef: '431183459012',
      paidToUpiId: 'apollo@icici',
      occurredAtUtc: addSeedTxIstIso(nowIso, -8, 17, 25),
      idempotencyKey: 'seed-in-tx-15',
    },
    {
      id: 'tx_16',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 14900, // ₹149
      currency: 'INR',
      category: 'subscriptions',
      merchant: 'Airtel Prepaid 5G',
      note: 'Campus data add-on recharge pack',
      paymentMode: 'upi',
      upiRef: '431099231845',
      paidToUpiId: 'airtel@okbank',
      roundUpPaise: 100,
      occurredAtUtc: addSeedTxIstIso(nowIso, -9, 12, 10),
      idempotencyKey: 'seed-in-tx-16',
    },
    {
      id: 'tx_17',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 5900, // ₹59
      currency: 'INR',
      category: 'subscriptions',
      merchant: 'Spotify Student Plan',
      note: 'Monthly student auto-debit',
      paymentMode: 'upi',
      upiRef: '431010482910',
      paidToUpiId: 'spotify@icici',
      roundUpPaise: 100,
      occurredAtUtc: addSeedTxIstIso(nowIso, -10, 0, 25),
      idempotencyKey: 'seed-in-tx-17',
    },
    {
      id: 'tx_18',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 55000, // ₹550
      currency: 'INR',
      category: 'fun',
      merchant: 'TechFest Cultural Night',
      note: 'Pro-show pass + food coupons',
      paymentMode: 'upi',
      upiRef: '430982110443',
      paidToUpiId: 'techfest@sbi',
      occurredAtUtc: addSeedTxIstIso(nowIso, -10, 18, 50),
      idempotencyKey: 'seed-in-tx-18',
    },
    {
      id: 'tx_19',
      ownerId,
      accountId: 'acc_mess',
      type: 'expense',
      status: 'posted',
      amountCents: 30000, // ₹300
      currency: 'INR',
      category: 'dining',
      merchant: 'College Canteen',
      note: 'Egg fried rice + cold coffee with project group',
      paymentMode: 'card',
      occurredAtUtc: addSeedTxIstIso(nowIso, -11, 20, 15),
      idempotencyKey: 'seed-in-tx-19',
    },
    {
      id: 'tx_20',
      ownerId,
      accountId: 'acc_cash',
      type: 'expense',
      status: 'posted',
      amountCents: 21500, // ₹215
      currency: 'INR',
      category: 'groceries',
      merchant: 'Sharma Kirana Store',
      note: 'Detergent sachet, banana & milk tetra',
      paymentMode: 'cash',
      occurredAtUtc: addSeedTxIstIso(nowIso, -11, 10, 25),
      idempotencyKey: 'seed-in-tx-20',
    },
    {
      id: 'tx_21',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 7000, // ₹70
      currency: 'INR',
      category: 'festivals',
      merchant: "Haldiram's Festive Box",
      note: 'Diwali sweets share for hostel wing',
      paymentMode: 'upi',
      upiRef: '430720118932',
      paidToUpiId: 'haldirams@hdfcbank',
      occurredAtUtc: addSeedTxIstIso(nowIso, -12, 16, 20),
      idempotencyKey: 'seed-in-tx-21',
    },
    {
      id: 'tx_22',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 7000, // ₹70
      currency: 'INR',
      category: 'trips',
      merchant: 'Nandi Hills Shuttle',
      note: 'Sunday sunrise bus seat booking',
      paymentMode: 'upi',
      upiRef: '430619042188',
      paidToUpiId: 'redbus@icici',
      occurredAtUtc: addSeedTxIstIso(nowIso, -12, 6, 40),
      idempotencyKey: 'seed-in-tx-22',
    },
    {
      id: 'tx_23',
      ownerId,
      accountId: 'acc_bank',
      type: 'income',
      status: 'posted',
      amountCents: 250000, // ₹2,500
      currency: 'INR',
      category: 'income',
      merchant: 'Merit-cum-Means Scholarship',
      note: 'Monthly B.Tech academic stipend',
      paymentMode: 'bank',
      incomeSource: 'scholarship',
      occurredAtUtc: addSeedTxIstIso(nowIso, -11, 11, 0),
      idempotencyKey: 'seed-in-tx-23',
    },
    {
      id: 'tx_24',
      ownerId,
      accountId: 'acc_bank',
      type: 'income',
      status: 'posted',
      amountCents: 1200000, // ₹12,000
      currency: 'INR',
      category: 'income',
      merchant: 'Monthly Pocket Money',
      note: 'From Mom & Dad (1st of month)',
      paymentMode: 'bank',
      incomeSource: 'pocket_money',
      occurredAtUtc: addSeedTxIstIso(nowIso, -13, 9, 5),
      idempotencyKey: 'seed-in-tx-24',
    },

    // --- PREVIOUS MONTH (OCTOBER 2026) — 16 transactions for Monthly Report comparison ---
    {
      id: 'tx_25',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 31000, // ₹310
      currency: 'INR',
      category: 'dining',
      merchant: 'Swiggy',
      note: 'Chole bhature Sunday brunch',
      paymentMode: 'upi',
      upiRef: '429910382190',
      occurredAtUtc: addSeedTxIstIso(nowIso, -16, 12, 30),
      idempotencyKey: 'seed-in-tx-25',
    },
    {
      id: 'tx_26',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 49900, // ₹499
      currency: 'INR',
      category: 'textbooks',
      merchant: 'Amazon India',
      note: 'USB-C hub + graph notebooks',
      paymentMode: 'upi',
      upiRef: '429822901841',
      occurredAtUtc: addSeedTxIstIso(nowIso, -18, 14, 15),
      idempotencyKey: 'seed-in-tx-26',
    },
    {
      id: 'tx_27',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 65000, // ₹650
      currency: 'INR',
      category: 'health',
      merchant: 'Campus Fitness Gym',
      note: 'Monthly student gym pass',
      paymentMode: 'upi',
      upiRef: '429710394812',
      occurredAtUtc: addSeedTxIstIso(nowIso, -19, 17, 45),
      idempotencyKey: 'seed-in-tx-27',
    },
    {
      id: 'tx_28',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 320000, // ₹3,200
      currency: 'INR',
      category: 'rent',
      merchant: 'Hostel Mess Monthly Fee',
      note: 'October mess dining bill',
      paymentMode: 'bank',
      occurredAtUtc: addSeedTxIstIso(nowIso, -21, 10, 0),
      idempotencyKey: 'seed-in-tx-28',
    },
    {
      id: 'tx_29',
      ownerId,
      accountId: 'acc_cash',
      type: 'expense',
      status: 'posted',
      amountCents: 2500, // ₹25
      currency: 'INR',
      category: 'dining',
      merchant: 'Chai Tapri (Main Gate)',
      note: 'Adrak chai after evening tutorial',
      paymentMode: 'cash',
      occurredAtUtc: addSeedTxIstIso(nowIso, -22, 17, 20),
      idempotencyKey: 'seed-in-tx-29',
    },
    {
      id: 'tx_30',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 42000, // ₹420
      currency: 'INR',
      category: 'groceries',
      merchant: 'Blinkit',
      note: 'Hostel snacks & cold brew bottles',
      paymentMode: 'upi',
      upiRef: '429501293844',
      occurredAtUtc: addSeedTxIstIso(nowIso, -24, 20, 15),
      idempotencyKey: 'seed-in-tx-30',
    },
    {
      id: 'tx_31',
      ownerId,
      accountId: 'acc_cash',
      type: 'expense',
      status: 'posted',
      amountCents: 5000, // ₹50
      currency: 'INR',
      category: 'transport',
      merchant: 'Campus Auto Stand',
      note: 'Auto to city library',
      paymentMode: 'cash',
      occurredAtUtc: addSeedTxIstIso(nowIso, -25, 11, 15),
      idempotencyKey: 'seed-in-tx-31',
    },
    {
      id: 'tx_32',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 29900, // ₹299
      currency: 'INR',
      category: 'subscriptions',
      merchant: 'Airtel Prepaid 5G',
      note: 'Monthly student pack',
      paymentMode: 'upi',
      upiRef: '429410293811',
      occurredAtUtc: addSeedTxIstIso(nowIso, -27, 13, 0),
      idempotencyKey: 'seed-in-tx-32',
    },
    {
      id: 'tx_33',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 5900, // ₹59
      currency: 'INR',
      category: 'subscriptions',
      merchant: 'Spotify Student Plan',
      note: 'October renewal',
      paymentMode: 'upi',
      upiRef: '429388102933',
      occurredAtUtc: addSeedTxIstIso(nowIso, -28, 7, 55),
      idempotencyKey: 'seed-in-tx-33',
    },
    {
      id: 'tx_34',
      ownerId,
      accountId: 'acc_mess',
      type: 'expense',
      status: 'posted',
      amountCents: 8500, // ₹85
      currency: 'INR',
      category: 'dining',
      merchant: 'College Canteen',
      note: 'Rajma chawal plate',
      paymentMode: 'card',
      occurredAtUtc: addSeedTxIstIso(nowIso, -29, 13, 15),
      idempotencyKey: 'seed-in-tx-34',
    },
    {
      id: 'tx_35',
      ownerId,
      accountId: 'acc_cash',
      type: 'expense',
      status: 'posted',
      amountCents: 7200, // ₹72
      currency: 'INR',
      category: 'textbooks',
      merchant: 'Local Xerox Shop',
      note: 'Algorithms bound notes (36 pages)',
      paymentMode: 'cash',
      occurredAtUtc: addSeedTxIstIso(nowIso, -31, 15, 45),
      idempotencyKey: 'seed-in-tx-35',
    },
    {
      id: 'tx_36',
      ownerId,
      accountId: 'acc_bank',
      type: 'expense',
      status: 'posted',
      amountCents: 48000, // ₹480
      currency: 'INR',
      category: 'fun',
      merchant: 'PVR Cinemas',
      note: 'Mid-sem break movie & fries',
      paymentMode: 'upi',
      upiRef: '429102938471',
      occurredAtUtc: addSeedTxIstIso(nowIso, -33, 22, 50),
      idempotencyKey: 'seed-in-tx-36',
    },
    {
      id: 'tx_37',
      ownerId,
      accountId: 'acc_cash',
      type: 'expense',
      status: 'posted',
      amountCents: 16000, // ₹160
      currency: 'INR',
      category: 'laundry',
      merchant: 'Hostel Block Laundry',
      note: 'October laundry bundle',
      paymentMode: 'cash',
      occurredAtUtc: addSeedTxIstIso(nowIso, -35, 10, 10),
      idempotencyKey: 'seed-in-tx-37',
    },
    {
      id: 'tx_38',
      ownerId,
      accountId: 'acc_bank',
      type: 'income',
      status: 'posted',
      amountCents: 100000, // ₹1,000
      currency: 'INR',
      category: 'income',
      merchant: 'DSA Peer Tutoring',
      note: 'October C++ lab mentoring',
      paymentMode: 'upi',
      upiRef: '428910293811',
      incomeSource: 'tutoring',
      occurredAtUtc: addSeedTxIstIso(nowIso, -37, 17, 30),
      idempotencyKey: 'seed-in-tx-38',
    },
    {
      id: 'tx_39',
      ownerId,
      accountId: 'acc_bank',
      type: 'income',
      status: 'posted',
      amountCents: 250000, // ₹2,500
      currency: 'INR',
      category: 'income',
      merchant: 'Merit-cum-Means Scholarship',
      note: 'October stipend credit',
      paymentMode: 'bank',
      incomeSource: 'scholarship',
      occurredAtUtc: addSeedTxIstIso(nowIso, -41, 11, 0),
      idempotencyKey: 'seed-in-tx-39',
    },
    {
      id: 'tx_40',
      ownerId,
      accountId: 'acc_bank',
      type: 'income',
      status: 'posted',
      amountCents: 1200000, // ₹12,000
      currency: 'INR',
      category: 'income',
      merchant: 'Monthly Pocket Money',
      note: 'From Mom & Dad (1st Oct)',
      paymentMode: 'bank',
      incomeSource: 'pocket_money',
      occurredAtUtc: addSeedTxIstIso(nowIso, -44, 9, 0),
      idempotencyKey: 'seed-in-tx-40',
    },
  ];

  // Guarantee distinct IST HH:MM on every calendar day even when early-month clamping shares days
  const seenByDay = new Map<string, Set<string>>();
  return raw.map((tx) => {
    const dayKey = toIstDateKey(tx.occurredAtUtc);
    const seedSlot = SEED_TX_IST_TIME_MAP[tx.id];
    let hour = seedSlot?.hour ?? 12;
    let minute = seedSlot?.minute ?? 15;
    if (!seenByDay.has(dayKey)) seenByDay.set(dayKey, new Set());
    const used = seenByDay.get(dayKey)!;
    while (used.has(`${hour}:${minute}`)) {
      minute += 17;
      if (minute >= 60) {
        minute -= 60;
        hour = (hour + 1) % 24;
      }
    }
    used.add(`${hour}:${minute}`);
    return {
      ...tx,
      occurredAtUtc: buildIstTimestamp(dayKey, hour, minute),
    };
  });
}

export function createInitialSeedState(
  nowIso = '2026-11-14T08:30:00.000Z',
  ownerId = 'student_maya_in'
): MintlyWorkspaceState {
  const istDateKey = toIstDateKey(nowIso);
  const monthKey = istDateKey.slice(0, 7);
  const lastAllowanceIso = firstOfCurrentMonth(istDateKey);
  const nextAllowanceIso = nextFirstOfMonth(istDateKey);

  return {
    profile: {
      uid: ownerId,
      displayName: 'Maya Lin',
      email: 'maya.lin@btech.campus.in',
      university: '2nd Year B.Tech · Hostel Block B',
      stayType: 'hostel',
      currency: 'INR',
      language: 'en',
      allowanceAmountCents: 1200000, // ₹12,000/month
      allowanceSource: 'pocket_money',
      allowanceDayOfMonth: 1,
      lastAllowanceIso,
      nextAllowanceIso,
      cycleDays: 30,
      onboardingCompleted: true,
      mode: 'demo',
    },
    accounts: [
      {
        id: 'acc_bank',
        ownerId,
        name: 'Student Savings',
        type: 'bank',
        currency: 'INR',
        balanceCents: 845000, // ₹8,450
        institution: 'Apex Student Bank',
        lastFour: '4821',
        upiId: 'maya.lin@okbank',
        lastSyncedIso: nowIso,
        frozen: false,
        dailyLimitCents: 1000000, // ₹10,000
      },
      {
        id: 'acc_upi_lite',
        ownerId,
        name: 'UPI Lite',
        type: 'upi_lite',
        currency: 'INR',
        balanceCents: 64000, // ₹640
        institution: 'Mintly UPI Lite',
        upiId: 'maya.lin@oklite',
        lastSyncedIso: nowIso,
        frozen: false,
        dailyLimitCents: 200000, // ₹2,000
      },
      {
        id: 'acc_cash',
        ownerId,
        name: 'Cash in Hand',
        type: 'cash',
        currency: 'INR',
        balanceCents: 112000, // ₹1,120
        institution: 'Hostel Wallet',
        lastSyncedIso: nowIso,
        frozen: false,
        dailyLimitCents: 200000, // ₹2,000
      },
      {
        id: 'acc_mess',
        ownerId,
        name: 'Mess / Canteen Card',
        type: 'mess_card',
        currency: 'INR',
        balanceCents: 98000, // ₹980
        institution: 'Hostel Mess Prepaid',
        lastFour: '8810',
        lastSyncedIso: nowIso,
        frozen: false,
        dailyLimitCents: 150000, // ₹1,500
      },
    ],
    transactions: makeSeedTransactions(nowIso, ownerId),
    budgets: [
      { id: 'bud_dining', ownerId, category: 'dining', limitCents: 300000, currency: 'INR', monthKey },
      { id: 'bud_groceries', ownerId, category: 'groceries', limitCents: 150000, currency: 'INR', monthKey },
      { id: 'bud_fun', ownerId, category: 'fun', limitCents: 120000, currency: 'INR', monthKey },
      { id: 'bud_transport', ownerId, category: 'transport', limitCents: 80000, currency: 'INR', monthKey },
      { id: 'bud_textbooks', ownerId, category: 'textbooks', limitCents: 60000, currency: 'INR', monthKey },
      { id: 'bud_subs', ownerId, category: 'subscriptions', limitCents: 50000, currency: 'INR', monthKey },
    ],
    vaults: [
      {
        id: 'vault_laptop',
        ownerId,
        title: 'Laptop Fund',
        artworkKey: 'laptop',
        goalTheme: 'laptop',
        targetCents: 11490000, // ₹1,14,900
        savedCents: 6850000, // ₹68,500 (60%)
        weeklyAutoCents: 125000, // ₹1,250/wk (~₹5,000/mo)
        currency: 'INR',
        targetDateIso: '2027-07-31',
        contributions: [
          {
            id: 'vc_1',
            amountCents: 250000, // ₹2,500
            currency: 'INR',
            occurredAtUtc: addDaysIstIso(nowIso, -4, 17, 30),
            note: 'Tutoring + scholarship sweep',
          },
          {
            id: 'vc_2',
            amountCents: 125000, // ₹1,250
            currency: 'INR',
            occurredAtUtc: addDaysIstIso(nowIso, -11, 10, 0),
            note: 'Weekly auto-save',
          },
        ],
      },
      {
        id: 'vault_goa',
        ownerId,
        title: 'Goa Trip',
        artworkKey: 'trip',
        goalTheme: 'trip',
        targetCents: 1800000, // ₹18,000
        savedCents: 940000, // ₹9,400 (52%)
        weeklyAutoCents: 50000, // ₹500/wk
        currency: 'INR',
        targetDateIso: '2027-03-15',
        contributions: [
          {
            id: 'vc_3',
            amountCents: 50000, // ₹500
            currency: 'INR',
            occurredAtUtc: addDaysIstIso(nowIso, -3, 20, 0),
            note: 'Weekly Goa fund + ₹10 round-ups',
          },
        ],
      },
      {
        id: 'vault_emergency',
        ownerId,
        title: 'Emergency Fund',
        artworkKey: 'emergency',
        goalTheme: 'emergency',
        targetCents: 1500000, // ₹15,000
        savedCents: 1120000, // ₹11,200 (75%)
        weeklyAutoCents: 40000, // ₹400/wk
        currency: 'INR',
        targetDateIso: '2027-01-20',
        contributions: [
          {
            id: 'vc_4',
            amountCents: 40000, // ₹400
            currency: 'INR',
            occurredAtUtc: addDaysIstIso(nowIso, -6, 11, 0),
            note: 'Safety buffer auto-add',
          },
        ],
      },
      {
        id: 'vault_diwali',
        ownerId,
        title: 'Diwali & Gifts',
        artworkKey: 'emergency',
        goalTheme: 'festivals',
        targetCents: 600000, // ₹6,000
        savedCents: 420000, // ₹4,200 (70%)
        weeklyAutoCents: 25000, // ₹250/wk
        currency: 'INR',
        targetDateIso: '2027-10-15',
        contributions: [
          {
            id: 'vc_5',
            amountCents: 25000,
            currency: 'INR',
            occurredAtUtc: addDaysIstIso(nowIso, -8, 18, 0),
            note: 'Festive sweets & family gifts',
          },
        ],
      },
      {
        id: 'vault_placement',
        ownerId,
        title: 'Placement Prep Kit',
        artworkKey: 'laptop',
        goalTheme: 'placement',
        targetCents: 1200000, // ₹12,000
        savedCents: 540000, // ₹5,400 (45%)
        weeklyAutoCents: 35000, // ₹350/wk
        currency: 'INR',
        targetDateIso: '2027-04-30',
        contributions: [
          {
            id: 'vc_6',
            amountCents: 35000,
            currency: 'INR',
            occurredAtUtc: addDaysIstIso(nowIso, -5, 12, 0),
            note: 'Blazer + coding prep courses',
          },
        ],
      },
    ],
    recurring: [
      {
        id: 'rec_recharge',
        ownerId,
        title: 'Mobile Recharge',
        type: 'expense',
        category: 'subscriptions',
        amountCents: 29900, // ₹299
        currency: 'INR',
        cadence: 'monthly',
        dayOfMonth: 18,
        autopayEnabled: true,
        nextDueIso: '2026-11-18',
        active: true,
      },
      {
        id: 'rec_mess',
        ownerId,
        title: 'Hostel Mess Fee',
        type: 'expense',
        category: 'rent',
        amountCents: 320000, // ₹3,200
        currency: 'INR',
        cadence: 'monthly',
        dayOfMonth: 20,
        autopayEnabled: true,
        nextDueIso: '2026-11-20',
        active: true,
      },
      {
        id: 'rec_spotify',
        ownerId,
        title: 'Spotify Student Plan',
        type: 'expense',
        category: 'subscriptions',
        amountCents: 5900, // ₹59
        currency: 'INR',
        cadence: 'monthly',
        dayOfMonth: 24,
        autopayEnabled: true,
        nextDueIso: '2026-11-24',
        active: true,
      },
      {
        id: 'rec_gym',
        ownerId,
        title: 'Gym Membership',
        type: 'expense',
        category: 'health',
        amountCents: 65000, // ₹650
        currency: 'INR',
        cadence: 'monthly',
        dayOfMonth: 28,
        autopayEnabled: true,
        nextDueIso: '2026-11-28',
        active: true,
      },
      {
        id: 'rec_semester_fee',
        ownerId,
        title: 'Semester Fee Installment',
        type: 'expense',
        category: 'rent',
        amountCents: 1500000, // ₹15,000
        currency: 'INR',
        cadence: 'monthly',
        dayOfMonth: 15,
        autopayEnabled: false,
        nextDueIso: '2026-12-15',
        active: true,
      },
      {
        id: 'rec_allowance',
        ownerId,
        title: 'Pocket Money (Parents)',
        type: 'income',
        category: 'income',
        amountCents: 1200000, // ₹12,000
        currency: 'INR',
        cadence: 'monthly',
        nextDueIso: nextAllowanceIso,
        active: true,
      },
    ],
    circles: [
      {
        id: 'cir_goa',
        ownerId,
        name: 'Goa Trip Gang',
        themeColor: '#0B3B3A',
        currency: 'INR',
        members: [
          {
            id: 'mem_maya',
            name: 'Maya (You)',
            initials: 'ML',
            color: '#A9D6B8',
            upiId: 'maya.lin@okbank',
            phone: '919800000001',
            isSelf: true,
          },
          {
            id: 'mem_aarav',
            name: 'Aarav',
            initials: 'AS',
            color: '#14504D',
            upiId: 'aarav.sharma@okicici',
            phone: '919800000002',
          },
          {
            id: 'mem_ananya',
            name: 'Ananya',
            initials: 'AK',
            color: '#E8B64C',
            upiId: 'ananya.k@okhdfc',
            phone: '919800000003',
          },
          {
            id: 'mem_rohan',
            name: 'Rohan',
            initials: 'RV',
            color: '#6B7F7C',
            upiId: 'rohan.verma@ybl',
            phone: '919800000004',
          },
        ],
        expenses: [
          {
            id: 'ce_goa_1',
            title: 'Anjuna Hostel Booking',
            amountCents: 480000, // ₹4,800
            currency: 'INR',
            paidByMemberId: 'mem_maya',
            splitBetweenIds: ['mem_maya', 'mem_aarav', 'mem_ananya', 'mem_rohan'],
            splitMode: 'equal',
            occurredAtUtc: addDaysIstIso(nowIso, -3, 19, 0),
          },
          {
            id: 'ce_goa_2',
            title: 'Sleeper Train Tickets',
            amountCents: 240000, // ₹2,400
            currency: 'INR',
            paidByMemberId: 'mem_aarav',
            splitBetweenIds: ['mem_maya', 'mem_aarav', 'mem_ananya', 'mem_rohan'],
            splitMode: 'equal',
            occurredAtUtc: addDaysIstIso(nowIso, -2, 16, 0),
          },
        ],
      },
      {
        id: 'cir_flat302',
        ownerId,
        name: 'Flat 302 Expenses',
        themeColor: '#14504D',
        currency: 'INR',
        members: [
          {
            id: 'mem_maya',
            name: 'Maya (You)',
            initials: 'ML',
            color: '#A9D6B8',
            upiId: 'maya.lin@okbank',
            phone: '919800000001',
            isSelf: true,
          },
          {
            id: 'mem_priya',
            name: 'Priya',
            initials: 'PN',
            color: '#E26D5C',
            upiId: 'priya.nair@okaxis',
            phone: '919800000005',
          },
          {
            id: 'mem_kabir',
            name: 'Kabir',
            initials: 'KM',
            color: '#E8B64C',
            upiId: 'kabir.m@ybl',
            phone: '919800000006',
          },
        ],
        expenses: [
          {
            id: 'ce_flat_1',
            title: 'Blinkit Maggi & Milk',
            amountCents: 54000, // ₹540
            currency: 'INR',
            paidByMemberId: 'mem_priya',
            splitBetweenIds: ['mem_maya', 'mem_priya', 'mem_kabir'],
            splitMode: 'equal',
            occurredAtUtc: addDaysIstIso(nowIso, -2, 20, 30),
          },
          {
            id: 'ce_flat_2',
            title: 'Wi-Fi Router Split',
            amountCents: 90000, // ₹900
            currency: 'INR',
            paidByMemberId: 'mem_kabir',
            splitBetweenIds: ['mem_maya', 'mem_priya', 'mem_kabir'],
            splitMode: 'equal',
            occurredAtUtc: addDaysIstIso(nowIso, -6, 14, 0),
          },
        ],
      },
      {
        id: 'cir_mess_swiggy',
        ownerId,
        name: 'Mess Table Swiggy Orders',
        themeColor: '#6B7F7C',
        currency: 'INR',
        members: [
          {
            id: 'mem_maya',
            name: 'Maya (You)',
            initials: 'ML',
            color: '#A9D6B8',
            upiId: 'maya.lin@okbank',
            phone: '919800000001',
            isSelf: true,
          },
          {
            id: 'mem_aarav',
            name: 'Aarav',
            initials: 'AS',
            color: '#14504D',
            upiId: 'aarav.sharma@okicici',
            phone: '919800000002',
          },
          {
            id: 'mem_dev',
            name: 'Dev',
            initials: 'DJ',
            color: '#0E2B2B',
            upiId: 'dev.joshi@okbank',
            phone: '919800000007',
          },
        ],
        expenses: [
          {
            id: 'ce_swiggy_1',
            title: 'Midnight Biryani Combo',
            amountCents: 72000, // ₹720
            currency: 'INR',
            paidByMemberId: 'mem_maya',
            splitBetweenIds: ['mem_maya', 'mem_aarav', 'mem_dev'],
            splitMode: 'equal',
            occurredAtUtc: addDaysIstIso(nowIso, -1, 23, 15),
          },
        ],
      },
    ],
    roundUp: {
      enabled: true,
      targetVaultId: 'vault_goa',
      monthlySavedCents: 14700, // ₹147
    },
    rewards: {
      coins: 240,
      streakDays: 5,
      unlockedItemIds: ['mint'],
      equippedThemeId: 'mint',
    },
    auditLogs: [
      {
        id: 'aud_1',
        action: 'ALLOWANCE_CYCLE_INITIALIZED',
        detail: 'Seeded ₹12,000 monthly pocket money cycle (1st to 1st) with 4 fixed hostel/student bills.',
        occurredAtUtc: nowIso,
      },
    ],
  };
}

/**
 * Creates a genuinely empty fresh-start workspace shell before onboarding finishes:
 * - 4 standard campus account shells all at ₹0
 * - 6 standard monthly budget categories at default limits (₹0 spent / 0% used)
 * - Zero transactions, zero circles, zero vaults, zero recurring bills, zero notifications
 */
export function createFreshWorkspaceShell(
  nowIso = new Date().toISOString(),
  ownerId = 'fresh-student-in'
): MintlyWorkspaceState {
  const istToday = toIstDateKey(nowIso);
  const monthKey = istToday.slice(0, 7);
  const nextAllowanceIso = nextFirstOfMonth(istToday);
  const lastAllowanceIso = firstOfCurrentMonth(istToday);

  return {
    profile: {
      uid: ownerId,
      displayName: 'You',
      university: 'Campus Workspace',
      stayType: 'hostel',
      currency: 'INR',
      language: 'en',
      allowanceAmountCents: 1200000,
      allowanceSource: 'pocket_money',
      allowanceDayOfMonth: 1,
      lastAllowanceIso,
      nextAllowanceIso,
      cycleDays: 30,
      onboardingCompleted: false,
      mode: 'fresh',
    },
    accounts: [
      {
        id: 'acc_bank',
        ownerId,
        name: 'Student Savings',
        type: 'bank',
        currency: 'INR',
        balanceCents: 0,
        institution: 'Primary Bank Account',
        lastSyncedIso: nowIso,
        frozen: false,
        dailyLimitCents: 1000000,
      },
      {
        id: 'acc_upi_lite',
        ownerId,
        name: 'UPI Lite',
        type: 'upi_lite',
        currency: 'INR',
        balanceCents: 0,
        institution: 'Mintly UPI Lite',
        lastSyncedIso: nowIso,
        frozen: false,
        dailyLimitCents: 200000,
      },
      {
        id: 'acc_cash',
        ownerId,
        name: 'Cash in Hand',
        type: 'cash',
        currency: 'INR',
        balanceCents: 0,
        institution: 'Pocket Wallet',
        lastSyncedIso: nowIso,
        frozen: false,
        dailyLimitCents: 200000,
      },
      {
        id: 'acc_mess',
        ownerId,
        name: 'Mess / Canteen Card',
        type: 'mess_card',
        currency: 'INR',
        balanceCents: 0,
        institution: 'Campus Prepaid Card',
        lastSyncedIso: nowIso,
        frozen: false,
        dailyLimitCents: 150000,
      },
    ],
    transactions: [],
    budgets: [
      { id: 'bud_dining', ownerId, category: 'dining', limitCents: 300000, currency: 'INR', monthKey },
      { id: 'bud_groceries', ownerId, category: 'groceries', limitCents: 150000, currency: 'INR', monthKey },
      { id: 'bud_fun', ownerId, category: 'fun', limitCents: 120000, currency: 'INR', monthKey },
      { id: 'bud_transport', ownerId, category: 'transport', limitCents: 80000, currency: 'INR', monthKey },
      { id: 'bud_textbooks', ownerId, category: 'textbooks', limitCents: 60000, currency: 'INR', monthKey },
      { id: 'bud_subs', ownerId, category: 'subscriptions', limitCents: 50000, currency: 'INR', monthKey },
    ],
    vaults: [],
    recurring: [],
    circles: [],
    roundUp: {
      enabled: false,
      targetVaultId: '',
      monthlySavedCents: 0,
    },
    rewards: {
      coins: 0,
      streakDays: 1,
      unlockedItemIds: ['mint'],
      equippedThemeId: 'mint',
    },
    auditLogs: [],
  };
}

