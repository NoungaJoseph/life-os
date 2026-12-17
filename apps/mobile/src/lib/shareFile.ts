import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function shareRemotePdf(url: string, filename: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '-');
  const destination = new File(Paths.cache, safeName);
  if (destination.exists) destination.delete();
  const downloaded = await File.downloadFileAsync(url, destination);
  await Sharing.shareAsync(downloaded.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle });
}
