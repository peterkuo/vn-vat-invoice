// Pure UTC calendar date validation, span & effective denominator safety,
// floor anniversary tenure, statutory workday / holiday rules, and half-open ruleSet selection.

const DAY_MS = 86_400_000;

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}

export function daysInMonthUtc(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function parseStrictIsoDate(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return { status: 'missing', value: null, reason: 'empty-date' };
  }
  if (typeof raw !== 'string') {
    return { status: 'invalid', value: null, reason: 'not-string' };
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) return { status: 'invalid', value: null, reason: 'bad-iso-format' };

  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1) {
    return { status: 'invalid', value: null, reason: 'out-of-calendar-bounds' };
  }
  const maxDay = daysInMonthUtc(year, month);
  if (day > maxDay) {
    return { status: 'invalid', value: null, reason: 'nonexistent-calendar-day' };
  }
  const ms = Date.UTC(year, month - 1, day);
  const dt = new Date(ms);
  const roundTrip = dt.toISOString().slice(0, 10);
  if (roundTrip !== raw.trim()) {
    return { status: 'invalid', value: null, reason: 'utc-roundtrip-mismatch' };
  }
  return {
    status: 'ok',
    value: Object.freeze({
      iso: roundTrip,
      year,
      month,
      day,
      dayIndex: Math.trunc(ms / DAY_MS),
      weekday: dt.getUTCDay()
    })
  };
}

export function dayIndexToIso(dayIndex) {
  return new Date(dayIndex * DAY_MS).toISOString().slice(0, 10);
}

export function computeDateSpan(startRaw, endRaw, {
  includeStart = true,
  includeEnd = false,
  excludedDays = 0n,
  requirePositiveActive = false
} = {}) {
  const s = typeof startRaw === 'object' && startRaw?.iso ? { status: 'ok', value: startRaw } : parseStrictIsoDate(startRaw);
  if (s.status !== 'ok') return { status: s.status, value: null, field: 'start', reason: s.reason };
  const e = typeof endRaw === 'object' && endRaw?.iso ? { status: 'ok', value: endRaw } : parseStrictIsoDate(endRaw);
  if (e.status !== 'ok') return { status: e.status, value: null, field: 'end', reason: e.reason };

  const excl = typeof excludedDays === 'bigint' ? Number(excludedDays) : Number(excludedDays ?? 0);
  if (!Number.isInteger(excl) || excl < 0) {
    return { status: 'invalid', value: null, field: 'excluded', reason: 'negative-excluded-days' };
  }

  let rawSpan = e.value.dayIndex - s.value.dayIndex;
  if (includeStart && includeEnd) rawSpan += 1;
  else if (!includeStart && !includeEnd) rawSpan -= 1;

  if (rawSpan <= 0) {
    return { status: 'invalid', value: null, field: 'end', reason: 'non-positive-span' };
  }

  const activeDays = rawSpan - excl;
  if (requirePositiveActive && activeDays <= 0) {
    // R214 / R254: never substitute 1 for a zero or negative effective denominator!
    return { status: 'invalid', value: null, field: 'excluded', reason: 'non-positive-effective-denominator', denominator: activeDays };
  }
  if (!requirePositiveActive && activeDays < 0) {
    return { status: 'invalid', value: null, field: 'excluded', reason: 'excluded-exceeds-span', denominator: activeDays };
  }

  return {
    status: 'ok',
    value: Object.freeze({
      calendarDays: BigInt(rawSpan),
      excludedDays: BigInt(excl),
      activeDays: BigInt(activeDays)
    })
  };
}

export function addMonthsClampedDate(dateObj, addMonths, { feb29Policy = 'feb28' } = {}) {
  const totalMonths = dateObj.year * 12 + (dateObj.month - 1) + addMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  let targetDay = dateObj.day;
  const maxDay = daysInMonthUtc(targetYear, targetMonth);
  if (targetDay > maxDay) {
    if (dateObj.month === 2 && dateObj.day === 29 && targetMonth === 2 && feb29Policy === 'mar01') {
      return parseStrictIsoDate(`${String(targetYear).padStart(4, '0')}-03-01`).value;
    }
    targetDay = maxDay;
  }
  const iso = `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
  return parseStrictIsoDate(iso).value;
}

// Completed anniversary service tenure: NEVER rounds 0.5 or 1.5 years up (AU-REDUNDANCY-PAY-P0-001).
export function computeCompletedTenure(startRaw, endRaw, { feb29Policy = 'feb28' } = {}) {
  const s = typeof startRaw === 'object' && startRaw?.iso ? { status: 'ok', value: startRaw } : parseStrictIsoDate(startRaw);
  if (s.status !== 'ok') return { status: s.status, value: null, reason: s.reason };
  const e = typeof endRaw === 'object' && endRaw?.iso ? { status: 'ok', value: endRaw } : parseStrictIsoDate(endRaw);
  if (e.status !== 'ok') return { status: e.status, value: null, reason: e.reason };

  if (e.value.dayIndex < s.value.dayIndex) {
    return { status: 'invalid', value: null, reason: 'end-before-start' };
  }

  let totalMonths = (e.value.year - s.value.year) * 12 + (e.value.month - s.value.month);
  let anchor = addMonthsClampedDate(s.value, totalMonths, { feb29Policy });
  if (anchor.dayIndex > e.value.dayIndex) {
    totalMonths -= 1;
    anchor = addMonthsClampedDate(s.value, totalMonths, { feb29Policy });
  }

  const fullYears = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;
  const remDays = e.value.dayIndex - anchor.dayIndex;

  return {
    status: 'ok',
    value: Object.freeze({
      fullYears: BigInt(fullYears),
      fullMonths: BigInt(totalMonths),
      remMonths: BigInt(remMonths),
      remDays: BigInt(remDays)
    })
  };
}

// Declarative workday helper (supports German BGH 3. Werktag with excludeWeekdays=[0] + static holiday table).
export function nthWorkdayOfMonth(year, month, nth, { excludeWeekdays = [0, 6], holidays = [] } = {}) {
  const y = Number(year);
  const m = Number(month);
  const n = Number(nth);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(n) || n < 1) {
    return { status: 'invalid', value: null, reason: 'invalid-workday-query' };
  }
  const holidaySet = new Set(holidays);
  const excludedDow = new Set(excludeWeekdays);
  const maxDay = daysInMonthUtc(y, m);
  let count = 0;
  for (let d = 1; d <= maxDay; d++) {
    const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const parsed = parseStrictIsoDate(iso).value;
    if (!excludedDow.has(parsed.weekday) && !holidaySet.has(iso)) {
      count++;
      if (count === n) return { status: 'ok', value: parsed };
    }
  }
  return { status: 'outOfRange', value: null, reason: 'insufficient-workdays-in-month' };
}

// Half-open [from, toExclusive) ruleSet selector: never silently substitutes an adjacent year.
export function selectRuleSetByDate(ruleSets, evalDateRaw) {
  if (!Array.isArray(ruleSets) || ruleSets.length === 0) {
    return { status: 'blocked', ruleSet: null, reason: 'no-rulesets' };
  }
  const parsed = typeof evalDateRaw === 'object' && evalDateRaw?.iso
    ? { status: 'ok', value: evalDateRaw }
    : parseStrictIsoDate(evalDateRaw);
  if (parsed.status !== 'ok') {
    return { status: parsed.status, ruleSet: null, reason: parsed.reason };
  }
  const targetIdx = parsed.value.dayIndex;
  const matches = [];
  for (const rs of ruleSets) {
    const fromP = parseStrictIsoDate(rs.from);
    const toP = rs.toExclusive ? parseStrictIsoDate(rs.toExclusive) : null;
    if (fromP.status !== 'ok' || (toP && toP.status !== 'ok')) {
      return { status: 'blocked', ruleSet: null, reason: `malformed-ruleset-bounds:${rs.id}` };
    }
    const inLower = targetIdx >= fromP.value.dayIndex;
    const inUpper = toP ? targetIdx < toP.value.dayIndex : true;
    if (inLower && inUpper) matches.push(rs);
  }
  if (matches.length === 0) {
    return { status: 'notApplicable', ruleSet: null, reason: 'date-outside-all-rulesets' };
  }
  if (matches.length > 1) {
    return { status: 'blocked', ruleSet: null, reason: 'overlapping-rulesets' };
  }
  return { status: 'ok', ruleSet: matches[0] };
}

export function checkLawReviewDue(lawMeta, now = new Date()) {
  if (!lawMeta || !lawMeta.reviewDue) return { due: false, localDate: null };
  const dueParsed = parseStrictIsoDate(lawMeta.reviewDue);
  if (dueParsed.status !== 'ok') return { due: true, localDate: null };
  const tz = lawMeta.timeZone || 'UTC';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(now).map(p => [p.type, p.value])
  );
  const localIso = `${parts.year}-${parts.month}-${parts.day}`;
  const todayParsed = parseStrictIsoDate(localIso);
  if (todayParsed.status !== 'ok') return { due: true, localDate: localIso };
  return {
    due: todayParsed.value.dayIndex > dueParsed.value.dayIndex,
    localDate: localIso
  };
}
