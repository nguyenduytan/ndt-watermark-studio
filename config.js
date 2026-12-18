// GitHub Pages may redirect visitors to HTTP on the inherited custom domain.
if (location.protocol === 'http:' && location.hostname === 'new.id.vn') {
  const secure = new URL(location.href);
  secure.protocol = 'https:';
  location.replace(secure.href);
}

// Site defaults. Public mode locks the limits and hides their controls.
window.NDT_CONFIG = {
  mode: ['nguyenduytan.github.io', 'new.id.vn'].includes(location.hostname) ? 'public' : 'personal', // 'public' or 'personal'
  showSettings: true,
  folderExport: true,
  filename: '{filename}-proof',
  limits: { sources: 5000, outputs: 10000, layers: 32, zipMiB: 250 }
};
