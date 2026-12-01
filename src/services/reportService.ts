import type { Entry, Statistics } from '../models/types.ts';

const frenchNumberFormat = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatDecimalAmount(cents: number): string {
  return frenchNumberFormat.format(cents / 100);
}

// Échappe les caractères spéciaux avant d'injecter du texte dans le HTML du rapport PDF.
function escapeHtml(text: string): string {
  const htmlEntities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return text.replace(/[&<>"']/g, (character) => htmlEntities[character]);
}

// Protège les cellules texte contre l'interprétation comme formules dans Excel/Calc.
function escapeCsvCell(value: string): string {
  const safeValue = /^[\s]*[=+@-]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

// Construit un export CSV UTF-8 avec BOM et séparateur point-virgule.
export function buildTransactionsCsv(entries: Entry[], currency: string): string {
  const header = [
    'Date',
    'Type',
    'Libellé',
    'Catégorie',
    'Montant',
    'Devise affichée',
    'Paiement',
    'Description',
  ];

  const rows = entries.map((entry) => [
    entry.date,
    entry.type === 'INCOME' ? 'Revenu' : 'Dépense',
    entry.title,
    entry.category,
    (entry.amount / 100).toFixed(2).replace('.', ','),
    currency,
    entry.payment_method ?? '',
    entry.description ?? '',
  ]);

  const allLines = [header, ...rows].map((columns) =>
    columns.map(escapeCsvCell).join(';'),
  );

  return `\uFEFF${allLines.join('\r\n')}\r\n`;
}

// Génère le document HTML classique noir et blanc imprimé en PDF par expo-print.
export function buildMonthlyReportHtml(
  stats: Statistics,
  entries: Entry[],
  currency: string,
): string {
  const formatMoney = (cents: number) =>
    `${formatDecimalAmount(cents)} ${escapeHtml(currency)}`;

  const categoryRows = stats.breakdown
    .map(
      (item) =>
        `<tr><td>${escapeHtml(item.name)}</td><td class="num">${formatMoney(item.amount)}</td></tr>`,
    )
    .join('');

  const entryRows = entries
    .map((entry) => {
      const sign = entry.type === 'INCOME' ? '+' : '−';
      return (
        `<tr>` +
        `<td>${escapeHtml(entry.date)}</td>` +
        `<td>${escapeHtml(entry.title)}</td>` +
        `<td>${escapeHtml(entry.category)}</td>` +
        `<td class="num">${sign}${formatMoney(entry.amount)}</td>` +
        `</tr>`
      );
    })
    .join('');

  const savingsRateLabel =
    stats.savingsRate === null
      ? 'Indéfini'
      : `${frenchNumberFormat.format(stats.savingsRate)} %`;

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>Rapport financier mensuel</title>
  <style>
    @page { margin: 18mm; }
    body {
      font-family: "Times New Roman", "Liberation Serif", Georgia, serif;
      font-size: 11pt;
      line-height: 1.45;
      color: #000000;
      background: #ffffff;
    }
    header {
      border-bottom: 2px solid #000000;
      padding-bottom: 10px;
      margin-bottom: 16px;
    }
    .app-name {
      font-size: 10pt;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      margin: 0 0 4px 0;
    }
    h1 {
      font-size: 20pt;
      color: #000000;
      margin: 0 0 4px 0;
    }
    p { margin: 4px 0; }
    h2 {
      font-size: 13pt;
      color: #000000;
      margin: 20px 0 8px 0;
      padding-bottom: 3px;
      border-bottom: 1px solid #000000;
      page-break-after: avoid;
    }
    table {
      border-collapse: collapse;
      width: 100%;
      margin-bottom: 10px;
    }
    th, td {
      padding: 6px 8px;
      border: 1px solid #000000;
      text-align: left;
      overflow-wrap: anywhere;
    }
    th {
      background: #efefef;
      color: #000000;
      font-weight: 700;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    .num { text-align: right; white-space: nowrap; }
  </style>
</head>
<body>
  <header>
    <p class="app-name">Carnet Budget</p>
    <h1>Rapport financier mensuel</h1>
    <p>Période : du ${escapeHtml(stats.from)} au ${escapeHtml(stats.to)}</p>
  </header>

  <h2>1. Synthèse du mois</h2>
  <table>
    <thead>
      <tr>
        <th>Revenus</th>
        <th>Dépenses</th>
        <th>Solde du mois</th>
        <th>Taux d’épargne</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="num">${formatMoney(stats.income)}</td>
        <td class="num">${formatMoney(stats.expense)}</td>
        <td class="num">${formatMoney(stats.balance)}</td>
        <td class="num">${savingsRateLabel}</td>
      </tr>
    </tbody>
  </table>

  <h2>2. Dépenses par catégorie</h2>
  <table>
    <thead>
      <tr>
        <th>Catégorie</th>
        <th class="num">Total des dépenses</th>
      </tr>
    </thead>
    <tbody>
      ${categoryRows || '<tr><td colspan="2">Aucune dépense sur la période.</td></tr>'}
    </tbody>
  </table>

  <h2>3. Journal des transactions</h2>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Libellé</th>
        <th>Catégorie</th>
        <th class="num">Montant</th>
      </tr>
    </thead>
    <tbody>
      ${entryRows || '<tr><td colspan="4">Aucune transaction sur la période.</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;
}
