import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import * as DocumentPicker from 'expo-document-picker';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getPreferences } from '../repositories/preferenceRepository';
import { listEntries } from '../repositories/transactionRepository';
import { exportBackupJson } from './backupService';
import { buildMonthlyReportHtml, buildTransactionsCsv } from './reportService';
import { computeStatistics } from './statisticsService';

async function saveExportedFile(
  fileName: string,
  mimeType: string,
  content: string | Uint8Array,
): Promise<void> {
  if (Platform.OS === 'android') {
    const destination = await Directory.pickDirectoryAsync();
    const targetFile = destination.createFile(fileName, mimeType);
    await targetFile.write(content);
    return;
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Le partage de fichiers est indisponible.');
  }

  const exportDir = new Directory(Paths.cache, 'carnet-exports');
  exportDir.create({ intermediates: true, idempotent: true });

  const localFile = new File(exportDir, fileName);
  localFile.create({ overwrite: true });
  await localFile.write(content);

  await Sharing.shareAsync(localFile.uri, {
    mimeType,
    dialogTitle: 'Enregistrer le fichier',
  });
}

export async function exportDocument(
  db: SQLiteDatabase,
  kind: 'csv' | 'backup' | 'pdf',
  monthValue: string,
): Promise<void> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

  if (kind === 'backup') {
    const backupContent = await exportBackupJson(db);
    await saveExportedFile(`carnet-${timestamp}.json`, 'application/json', backupContent);
    return;
  }

  const { currency } = await getPreferences(db);

  if (kind === 'csv') {
    const allEntries = await listEntries(db);
    const csvContent = buildTransactionsCsv(allEntries, currency);
    await saveExportedFile(`transactions-${timestamp}.csv`, 'text/csv', csvContent);
    return;
  }

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthValue)) {
    throw new Error('Choisissez un mois au format AAAA-MM.');
  }

  const stats = await computeStatistics(db, 'month', `${monthValue}-01`);
  const monthEntries = await listEntries(db, { from: stats.from, to: stats.to });
  const html = buildMonthlyReportHtml(stats, monthEntries, currency);
  const printed = await Print.printToFileAsync({ html });
  const pdfFile = new File(printed.uri);

  try {
    const bytes = await pdfFile.bytes();
    await saveExportedFile(`rapport-${monthValue}.pdf`, 'application/pdf', bytes);
  } finally {
    if (pdfFile.exists) {
      await pdfFile.delete();
    }
  }
}

export async function pickBackupFile(): Promise<{ name: string; text: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', 'application/octet-stream'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets?.length) {
    return null;
  }

  const asset = result.assets[0];
  const file = new File(asset.uri);
  const text = await file.text();
  return { name: asset.name, text };
}
