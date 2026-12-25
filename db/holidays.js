// 中国法定节假日数据 (auto-generated)
// Last updated: 2026-12-15
// type: 'holiday' = 放假, 'workday' = 调休上班

const { listDates } = require('../utils/dates');

const holidays = {

  // ===== 2026 =====
  '2026-01-01': { name: '元旦', type: 'holiday' },
  '2026-01-02': { name: '元旦', type: 'holiday' },
  '2026-01-03': { name: '元旦', type: 'holiday' },
  '2026-01-04': { name: '元旦后补班调休', type: 'workday' },
  '2026-02-14': { name: '春节前补班调休', type: 'workday' },
  '2026-02-15': { name: '春节', type: 'holiday' },
  '2026-02-16': { name: '除夕', type: 'holiday' },
  '2026-02-17': { name: '初一', type: 'holiday' },
  '2026-02-18': { name: '初二', type: 'holiday' },
  '2026-02-19': { name: '初三', type: 'holiday' },
  '2026-02-20': { name: '初四', type: 'holiday' },
  '2026-02-21': { name: '初五', type: 'holiday' },
  '2026-02-22': { name: '初六', type: 'holiday' },
  '2026-02-23': { name: '初七', type: 'holiday' },
  '2026-02-28': { name: '春节后补班调休', type: 'workday' },
  '2026-04-04': { name: '清明节', type: 'holiday' },
  '2026-04-05': { name: '清明节', type: 'holiday' },
  '2026-04-06': { name: '清明节', type: 'holiday' },
  '2026-05-01': { name: '劳动节', type: 'holiday' },
  '2026-05-02': { name: '劳动节', type: 'holiday' },
  '2026-05-03': { name: '劳动节', type: 'holiday' },
  '2026-05-04': { name: '劳动节', type: 'holiday' },
  '2026-05-05': { name: '劳动节', type: 'holiday' },
  '2026-05-09': { name: '劳动节后补班调休', type: 'workday' },
  '2026-06-19': { name: '端午节', type: 'holiday' },
  '2026-06-20': { name: '端午节', type: 'holiday' },
  '2026-06-21': { name: '端午节', type: 'holiday' },
  '2026-09-20': { name: '国庆节前补班调休', type: 'workday' },
  '2026-09-25': { name: '中秋节', type: 'holiday' },
  '2026-09-26': { name: '中秋节', type: 'holiday' },
  '2026-09-27': { name: '中秋节', type: 'holiday' },
  '2026-10-01': { name: '国庆节', type: 'holiday' },
  '2026-10-02': { name: '国庆节', type: 'holiday' },
  '2026-10-03': { name: '国庆节', type: 'holiday' },
  '2026-10-04': { name: '国庆节', type: 'holiday' },
  '2026-10-05': { name: '国庆节', type: 'holiday' },
  '2026-10-06': { name: '国庆节', type: 'holiday' },
  '2026-10-07': { name: '国庆节', type: 'holiday' },
  '2026-10-10': { name: '国庆节后补班调休', type: 'workday' },

  // ===== 2027 =====
  '2027-01-01': { name: '元旦', type: 'holiday' },
  '2027-01-02': { name: '元旦', type: 'holiday' },
  '2027-01-03': { name: '元旦', type: 'holiday' },
  '2027-01-31': { name: '春节前补班调休', type: 'workday' },
  '2027-02-05': { name: '除夕', type: 'holiday' },
  '2027-02-06': { name: '初一', type: 'holiday' },
  '2027-02-07': { name: '初二', type: 'holiday' },
  '2027-02-08': { name: '初三', type: 'holiday' },
  '2027-02-09': { name: '初四', type: 'holiday' },
  '2027-02-10': { name: '初五', type: 'holiday' },
  '2027-02-11': { name: '初六', type: 'holiday' },
  '2027-02-12': { name: '初七', type: 'holiday' },
  '2027-02-13': { name: '初八', type: 'holiday' },
  '2027-02-14': { name: '春节后补班调休', type: 'workday' },
  '2027-04-03': { name: '清明节', type: 'holiday' },
  '2027-04-04': { name: '清明节', type: 'holiday' },
  '2027-04-05': { name: '清明节', type: 'holiday' },
  '2027-05-01': { name: '劳动节', type: 'holiday' },
  '2027-05-02': { name: '劳动节', type: 'holiday' },
  '2027-05-03': { name: '劳动节', type: 'holiday' },
  '2027-05-04': { name: '劳动节', type: 'holiday' },
  '2027-05-05': { name: '劳动节', type: 'holiday' },
  '2027-05-08': { name: '劳动节后补班调休', type: 'workday' },
  '2027-06-09': { name: '端午节', type: 'holiday' },
  '2027-09-15': { name: '中秋节', type: 'holiday' },
  '2027-09-26': { name: '国庆节前补班调休', type: 'workday' },
  '2027-10-01': { name: '国庆节', type: 'holiday' },
  '2027-10-02': { name: '国庆节', type: 'holiday' },
  '2027-10-03': { name: '国庆节', type: 'holiday' },
  '2027-10-04': { name: '国庆节', type: 'holiday' },
  '2027-10-05': { name: '国庆节', type: 'holiday' },
  '2027-10-06': { name: '国庆节', type: 'holiday' },
  '2027-10-07': { name: '国庆节', type: 'holiday' },
  '2027-10-09': { name: '国庆节后补班调休', type: 'workday' },
};

function getHoliday(dateStr) {
  return holidays[dateStr] || null;
}

function isHoliday(dateStr) {
  const h = holidays[dateStr];
  return h && h.type === 'holiday';
}

function isMakeupWorkday(dateStr) {
  const h = holidays[dateStr];
  return h && h.type === 'workday';
}

// Check if a date is a working day (considering holidays and makeup workdays)
function isWorkingDay(dateStr) {
  const h = holidays[dateStr];
  if (h) return h.type === 'workday';
  // A date-only string parses as UTC midnight, so read the UTC weekday too;
  // getDay() would be off by one on servers west of UTC.
  const day = new Date(dateStr).getUTCDay();
  return day !== 0 && day !== 6;
}

/** Working days from start to end, inclusive. */
function countWorkingDays(start, end) {
  if (!start || !end) return 0;
  return listDates(start, end).filter(isWorkingDay).length;
}

module.exports = { holidays, getHoliday, isHoliday, isMakeupWorkday, isWorkingDay, countWorkingDays };
