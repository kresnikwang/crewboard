#!/usr/bin/env node
/**
 * update-holidays.js
 * Fetch Chinese public holiday data for next year from timor.tech API
 * and update the dates in db/holidays.js. Commit the result: deploy.sh stashes
 * uncommitted changes on the server.
 *
 * Usage:  node scripts/update-holidays.js [year]
 * If year is omitted, fetches next year's data.
 *
 * Designed to run via cron on Dec 15 each year.
 */

const https = require('https');
const http  = require('http');
const fs    = require('fs');
const path  = require('path');

const HOLIDAYS_FILE = path.join(__dirname, '..', 'db', 'holidays.js');

/* ---- HTTP GET with redirect support ---- */
function httpGet(url) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    mod.get(url, { headers: { 'User-Agent': 'CrewBoard/1.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return httpGet(res.headers.location).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error('HTTP ' + res.statusCode));
      }
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve(data));
      res.on('error', reject);
    }).on('error', reject);
  });
}

/* ---- Fetch holiday data for a given year ---- */
async function fetchYear(year) {
  const url = `https://timor.tech/api/holiday/year/${year}`;
  console.log(`Fetching holidays for ${year} from ${url} ...`);
  const raw = await httpGet(url);
  const json = JSON.parse(raw);

  if (json.code !== 0) {
    throw new Error(`API returned error: ${json.code} - ${json.msg || 'unknown'}`);
  }

  const entries = {};
  const data = json.holiday || {};

  Object.keys(data).forEach((key) => {
    const item = data[key];
    const dateStr = item.date; // YYYY-MM-DD
    const name = item.name;
    const isHoliday = item.holiday; // true = 放假, false = 调休上班

    entries[dateStr] = {
      name: isHoliday ? name : name + '调休',
      type: isHoliday ? 'holiday' : 'workday'
    };
  });

  return entries;
}

/* ---- Put new dates into holidays.js, leaving its code as it is ---- */
const DATA_BLOCK = /const holidays = \{[\s\S]*?\n\};/;

function renderFile(source, allEntries) {
  if (!DATA_BLOCK.test(source)) throw new Error('No holiday data block found in ' + HOLIDAYS_FILE);

  let block = 'const holidays = {\n';
  let currentYear = '';
  Object.keys(allEntries).sort().forEach((dateStr) => {
    const year = dateStr.slice(0, 4);
    if (year !== currentYear) {
      currentYear = year;
      block += `\n  // ===== ${year} =====\n`;
    }
    const e = allEntries[dateStr];
    block += `  '${dateStr}': { name: '${e.name}', type: '${e.type}' },\n`;
  });
  block += '};';

  return source
    .replace(/^\/\/ Last updated: .*$/m, () => '// Last updated: ' + new Date().toISOString().slice(0, 10))
    .replace(DATA_BLOCK, () => block);
}

/* ---- Main ---- */
async function main() {
  const argYear = parseInt(process.argv[2], 10);
  const currentYear = new Date().getFullYear();
  const targetYear = argYear || (currentYear + 1);

  // Always fetch current year + target year to keep both
  const yearsToFetch = [...new Set([currentYear, targetYear])].sort();

  let allEntries = {};

  for (const year of yearsToFetch) {
    try {
      const entries = await fetchYear(year);
      Object.assign(allEntries, entries);
      console.log(`  Got ${Object.keys(entries).length} entries for ${year}`);
    } catch (err) {
      console.error(`  Failed to fetch ${year}: ${err.message}`);
      // If we can't fetch, try to preserve existing data for that year
      try {
        const existing = require(HOLIDAYS_FILE);
        Object.keys(existing.holidays || {}).forEach((dateStr) => {
          if (dateStr.startsWith(String(year))) {
            allEntries[dateStr] = existing.holidays[dateStr];
          }
        });
        console.log(`  Preserved existing data for ${year}`);
      } catch (_) {
        // no existing data either
      }
    }
  }

  if (Object.keys(allEntries).length === 0) {
    console.error('No holiday data obtained. Aborting.');
    process.exit(1);
  }

  const content = renderFile(fs.readFileSync(HOLIDAYS_FILE, 'utf8'), allEntries);
  fs.writeFileSync(HOLIDAYS_FILE, content, 'utf8');
  console.log(`\nWrote ${Object.keys(allEntries).length} entries to ${HOLIDAYS_FILE}`);
  console.log('Done.');
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Fatal:', err);
    process.exit(1);
  });
}

module.exports = { renderFile };
