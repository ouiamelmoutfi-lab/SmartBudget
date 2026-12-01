import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyReportHtml,
  buildTransactionsCsv,
} from '../src/services/reportService.ts';

const sampleEntry = {
  title: '="Livres"; <solde>',
  date: '2026-05-10',
  type: 'EXPENSE',
  category: 'Éducation',
  amount: 12550,
  payment_method: 'Carte',
  description: 'Reçu "A"\nDeuxième ligne',
};

const emptyStats = {
  from: '2026-05-01',
  to: '2026-05-31',
  income: 0,
  expense: 0,
  balance: 0,
  savingsRate: null,
  breakdown: [],
};

test('CSV français avec accents, guillemets, lignes multiples et cellules littérales', () => {
  const csv = buildTransactionsCsv([sampleEntry], 'MAD');
  assert.ok(csv.startsWith('\uFEFF"Date";'));
  assert.ok(csv.includes('"125,50";"MAD"'));
  assert.ok(csv.includes('"\'=""Livres""; <solde>"'));
  assert.ok(csv.includes('"Reçu ""A""\nDeuxième ligne"'));
});

test('le rapport échappe les textes du journal et présente les périodes sans revenu', () => {
  const html = buildMonthlyReportHtml(emptyStats, [sampleEntry], 'MAD');
  assert.ok(html.includes('&lt;solde&gt;'));
  assert.ok(!html.includes('<solde>'));
  assert.ok(html.includes('Indéfini'));
  assert.ok(html.includes('−125,50 MAD'));
  assert.ok(html.includes('color: #000000'));
  assert.ok(!html.includes('#63233e') && !html.includes('#762d4c'));
  assert.ok(
    buildMonthlyReportHtml(emptyStats, [], 'MAD').includes(
      'Aucune transaction sur la période.',
    ),
  );
});
