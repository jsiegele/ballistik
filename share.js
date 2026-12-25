// Liefert true, wenn die Datei ausgegeben wurde, false beim Abbrechen.
// Datei ausgeben: in der Android-App über den Teilen-Dialog, im Browser als Download.

function toBase64(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(blob);
  });
}

export async function shareFile(filename, blob) {
  if (window.Capacitor?.Plugins?.Share) {
    const { Filesystem, Share } = window.Capacitor.Plugins;
    const { uri } = await Filesystem.writeFile({ path: filename, data: await toBase64(blob), directory: 'CACHE' });
    // Abbrechen im Teilen-Dialog wird als Fehler gemeldet, ist aber keiner.
    return Share.share({ files: [uri] }).then(() => true, () => false);
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  return true;
}
