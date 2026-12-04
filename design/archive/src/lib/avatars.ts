/** Аватарки ботов: Vite подхватывает файлы и (при assetsInlineLimit) вшивает их как data URL. */
const modules = import.meta.glob('../assets/avatars/*.{png,webp,jpg,jpeg}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const byFile: Record<string, string> = {};
for (const [path, url] of Object.entries(modules)) {
  const file = path.split('/').pop();
  if (file) byFile[file] = url;
}

export function avatarUrl(filename?: string): string | undefined {
  if (!filename) return undefined;
  return byFile[filename];
}
