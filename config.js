// Site defaults. Public mode locks the limits and hides their controls.
window.NDT_CONFIG = {
  mode: location.hostname === 'nguyenduytan.github.io' ? 'public' : 'personal', // 'public' or 'personal'
  showSettings: true,
  folderExport: true,
  filename: '{filename}-proof',
  limits: { sources: 5000, outputs: 10000, layers: 32, zipMiB: 250 }
};
