/** Calendar-day helpers for YYYY-MM-DD strings (UTC maths, so no DST drift). */

function addDaysYmd(ymd, delta) {
  const d = new Date(ymd + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Every date from start to end, inclusive. */
function listDates(start, end) {
  const out = [];
  for (let cur = start; cur <= end; cur = addDaysYmd(cur, 1)) out.push(cur);
  return out;
}

/** Number of days from start to end, inclusive. */
function spanDays(start, end) {
  return Math.round((Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86400000) + 1;
}

module.exports = { addDaysYmd, listDates, spanDays };
