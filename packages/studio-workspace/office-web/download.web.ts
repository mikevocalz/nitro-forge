/// <reference lib="dom" />
export function download(name: string, bytes: ArrayBuffer) {
  const link = document.createElement('a');
  link.download = name.replace(/[/\\]/g, '-');
  link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
