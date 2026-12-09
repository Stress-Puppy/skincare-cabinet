import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonthsClamped, expiryInfo, todayLocal } from '../dist/domain.mjs';

test('todayLocal is a local calendar date', () => {
  const now = new Date();
  assert.equal(todayLocal(), [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-'));
});

test('month ends clamp, including leap years and cross-year dates', () => {
  assert.equal(addMonthsClamped('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonthsClamped('2024-01-31', 1), '2024-02-29');
  assert.equal(addMonthsClamped('2024-02-29', 12), '2025-02-28');
  assert.equal(addMonthsClamped('2026-10-31', 6), '2027-04-30');
  assert.equal(addMonthsClamped('2026-12-31', 1), '2027-01-31');
  assert.equal(addMonthsClamped('0099-12-31', 1), '0100-01-31');
});

test('invalid dates and PAO values never normalize silently', () => {
  for (const date of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-00-01', '2026-12-00', '0000-01-01', '2026-1-1', '', null]) {
    assert.equal(addMonthsClamped(date, 1), null);
  }
  for (const months of [0, 61, -1, 1.5, '6', null, NaN]) assert.equal(addMonthsClamped('2026-01-01', months), null);
});

test('earliest package or PAO deadline wins; coinciding bounds are both', () => {
  const product = { status: 'opened', openedDate: '2026-01-31', paoMonths: 6, expiryDate: '2026-12-31' };
  assert.deepEqual(expiryInfo(product, '2026-07-01'), { deadline: '2026-07-31', source: 'pao', days: 30, state: 'soon', incomplete: false });
  assert.equal(expiryInfo({ ...product, expiryDate: '2026-07-15' }, '2026-07-01').source, 'package');
  assert.equal(expiryInfo({ ...product, expiryDate: '2026-07-31' }, '2026-07-01').source, 'both');
});

test('deadline is inclusive and reminder threshold includes day 30', () => {
  const product = { status: 'unopened', expiryDate: '2026-12-08' };
  assert.equal(expiryInfo(product, '2026-12-08').state, 'soon');
  assert.equal(expiryInfo(product, '2026-12-08').days, 0);
  assert.equal(expiryInfo(product, '2030-01-01').state, 'expired');
  assert.equal(expiryInfo(product, '2026-11-08').state, 'soon');
  assert.equal(expiryInfo(product, '2026-11-07').state, 'ok');
});

test('either a package deadline or calculated PAO deadline is enough for opened products', () => {
  assert.deepEqual(expiryInfo({ status: 'opened' }, '2026-12-08'), { deadline: null, source: 'unknown', days: null, state: 'unknown', incomplete: true });
  assert.deepEqual(expiryInfo({ status: 'opened', expiryDate: '2027-12-08' }, '2026-12-08'), { deadline: '2027-12-08', source: 'package', days: 365, state: 'ok', incomplete: false });
  assert.deepEqual(expiryInfo({ status: 'opened', openedDate: '2026-01-08', paoMonths: 12 }, '2026-12-08'), { deadline: '2027-01-08', source: 'pao', days: 31, state: 'ok', incomplete: false });
  const monthOnly = expiryInfo({ status: 'opened', openedDate: '2026-10', paoMonths: 6 }, '2026-12-08');
  assert.equal(monthOnly.deadline, '2027-04');
  assert.equal(monthOnly.incomplete, false);
});

test('opened products still need information when neither route can calculate a deadline', () => {
  for (const product of [
    { openedDate: '2026-10-09' },
    { paoMonths: 6 },
    { expiryDate: '2026-13' },
    { openedDate: '2026-02-30', paoMonths: 6 },
    { openedDate: '2027-01-01', paoMonths: 6 },
    { openedDate: '2026-10-09', paoMonths: 0 },
    { openedDate: '2026-10-09', paoMonths: '6' },
  ]) {
    const info = expiryInfo({ status: 'opened', ...product }, '2026-12-08');
    assert.equal(info.deadline, null);
    assert.equal(info.incomplete, true);
  }
});

test('one valid deadline remains sufficient even if the other route is unusable or expired', () => {
  const packageOnly = expiryInfo({ status: 'opened', expiryDate: '2026-11', openedDate: '2027-01-01', paoMonths: 6 }, '2026-12-08');
  assert.equal(packageOnly.deadline, '2026-11');
  assert.equal(packageOnly.state, 'expired');
  assert.equal(packageOnly.incomplete, false);
  const paoOnly = expiryInfo({ status: 'opened', expiryDate: 'invalid', openedDate: '2026-01-08', paoMonths: 6 }, '2026-12-08');
  assert.equal(paoOnly.deadline, '2026-07-08');
  assert.equal(paoOnly.state, 'expired');
  assert.equal(paoOnly.incomplete, false);
});

test('unopened does not start PAO countdown', () => {
  assert.deepEqual(expiryInfo({ status: 'unopened', openedDate: '2020-01-01', paoMonths: 1, expiryDate: '2027-01-01' }, '2026-12-08'), { deadline: '2027-01-01', source: 'package', days: 24, state: 'soon', incomplete: false });
});

test('unopened with PAO waits for opening without missing-date prompts or invented deadline', () => {
  const product = { status: 'unopened', paoMonths: 12, expiryDate: '' };
  assert.deepEqual(expiryInfo(product, '2026-12-08'), { deadline: null, source: 'unknown', days: null, state: 'unopened', incomplete: false });
  assert.equal(expiryInfo({ ...product, openedDate: '2020-01-01' }, '2026-12-08').deadline, null);
  assert.equal(expiryInfo({ ...product, status: 'opened' }, '2026-12-08').incomplete, true);
  assert.equal(expiryInfo({ ...product, expiryDate: '2026-12' }, '2026-12-08').state, 'soon');
  assert.equal(expiryInfo({ ...product, expiryDate: '2026-11' }, '2026-12-08').state, 'expired');
});

test('missing or invalid PAO and malformed package dates still request correction', () => {
  for (const paoMonths of [null, 0, -1, 61, 1.5, '12']) {
    const info = expiryInfo({ status: 'unopened', paoMonths }, '2026-12-08');
    assert.equal(info.incomplete, true);
    assert.equal(info.state, 'unknown');
  }
  assert.equal(expiryInfo({ status: 'unopened', paoMonths: 12, expiryDate: '2026-13' }, '2026-12-08').incomplete, true);
});

test('finished products never enter reminder states', () => {
  assert.equal(expiryInfo({ status: 'finished', expiryDate: '2020-01-01' }, '2026-12-08').state, 'finished');
  assert.equal(expiryInfo({ status: 'finished' }, '2026-12-08').state, 'finished');
});

test('invalid input cannot yield a fabricated deadline', () => {
  assert.equal(expiryInfo({ status: 'unopened', expiryDate: '2026-02-30' }, '2026-01-01').state, 'unknown');
  assert.equal(expiryInfo({ status: 'opened', openedDate: '2027-01-01', paoMonths: 6 }, '2026-12-08').deadline, null);
  assert.equal(expiryInfo({ status: 'invalid', expiryDate: '2027-01-01' }, '2026-12-08').deadline, null);
  assert.equal(expiryInfo(null, '2026-12-08').state, 'unknown');
  assert.equal(expiryInfo({ status: 'unopened', expiryDate: '2027-01-01' }, 'not a date').state, 'unknown');
});

test('day differences ignore DST and handle leap days', () => {
  assert.equal(expiryInfo({ status: 'unopened', expiryDate: '2026-10-05' }, '2026-10-03').days, 2);
  assert.equal(expiryInfo({ status: 'unopened', expiryDate: '2024-03-01' }, '2024-02-28').days, 2);
});

test('month-only deadlines preserve their text and expire only after the month ends', () => {
  const product = { status: 'unopened', expiryDate: '2028-02' };
  assert.deepEqual(expiryInfo(product, '2028-02-01'), { deadline: '2028-02', source: 'package', days: 28, state: 'soon', incomplete: false });
  assert.equal(expiryInfo(product, '2028-02-29').days, 0);
  assert.equal(expiryInfo(product, '2028-02-29').state, 'soon');
  assert.equal(expiryInfo(product, '2028-03-01').state, 'expired');
  assert.equal(expiryInfo({ ...product, expiryDate: '2027-02' }, '2027-02-28').days, 0);
  assert.equal(expiryInfo({ ...product, expiryDate: '2026-12' }, '2027-01-01').days, -1);
  assert.equal(expiryInfo({ ...product, expiryDate: '0099-12' }, '0100-01-01').days, -1);
});

test('month-only PAO additions retain month precision and reject future opening months', () => {
  assert.equal(addMonthsClamped('2026-01', 1), '2026-02');
  assert.equal(addMonthsClamped('2026-10', 6), '2027-04');
  assert.equal(addMonthsClamped('0099-12', 1), '0100-01');
  assert.equal(addMonthsClamped('9999-12', 1), null);
  const product = { status: 'opened', openedDate: '2026-10', paoMonths: 6, expiryDate: '2028-01' };
  assert.deepEqual(expiryInfo(product, '2026-10-01'), { deadline: '2027-04', source: 'pao', days: 211, state: 'ok', incomplete: false });
  assert.equal(expiryInfo(product, '2027-04-30').state, 'soon');
  assert.equal(expiryInfo(product, '2027-05-01').state, 'expired');
  assert.equal(expiryInfo({ ...product, expiryDate: '' }, '2026-09-30').deadline, null);
  assert.equal(expiryInfo({ ...product, openedDate: '2026-10-02', expiryDate: '' }, '2026-10-01').deadline, null);
});

test('mixed precision bounds compare by effective month end and preserve real days on ties', () => {
  const monthPackage = { status: 'opened', expiryDate: '2027-04', openedDate: '2026-10-15', paoMonths: 6 };
  assert.equal(expiryInfo(monthPackage, '2026-12-01').deadline, '2027-04-15');
  assert.equal(expiryInfo(monthPackage, '2026-12-01').source, 'pao');
  const monthPao = { status: 'opened', expiryDate: '2027-04-12', openedDate: '2026-10', paoMonths: 6 };
  assert.equal(expiryInfo(monthPao, '2026-12-01').deadline, '2027-04-12');
  assert.equal(expiryInfo(monthPao, '2026-12-01').source, 'package');
  const dayPaoTie = expiryInfo({ ...monthPackage, openedDate: '2026-10-31' }, '2026-12-01');
  assert.equal(dayPaoTie.source, 'both'); assert.equal(dayPaoTie.deadline, '2027-04-30');
  const dayPackageTie = expiryInfo({ ...monthPao, expiryDate: '2027-04-30' }, '2026-12-01');
  assert.equal(dayPackageTie.source, 'both'); assert.equal(dayPackageTie.deadline, '2027-04-30');
  const monthTie = expiryInfo({ ...monthPao, expiryDate: '2027-04' }, '2026-12-01');
  assert.equal(monthTie.source, 'both'); assert.equal(monthTie.deadline, '2027-04');
});

test('invalid month values remain unknown and today still requires a complete day', () => {
  for (const date of ['2026-00', '2026-13', '0000-01', '2026-1', '2026', '2026-02-30']) {
    assert.equal(addMonthsClamped(date, 1), null, date);
    assert.equal(expiryInfo({ status: 'unopened', expiryDate: date }, '2026-01-01').deadline, null, date);
  }
  assert.equal(expiryInfo({ status: 'unopened', expiryDate: '2027-01' }, '2026-12').state, 'unknown');
});
