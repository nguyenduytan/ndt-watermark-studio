// No network or external dependencies. Keep paths and filenames separate.
(() => {
  const config = window.NDT_CONFIG;
  const invoke = window.__TAURI__?.core?.invoke;
  const demo = new URLSearchParams(location.search).has('demo');
  const prefix = demo ? 'ndt.sample.' : 'ndt.';
  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(prefix + key)) ?? fallback; }
    catch { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(prefix + key, JSON.stringify(value)); return true; }
    catch { return false; }
  }
  const editable = config.mode === 'personal' && config.showSettings;
  const custom = editable ? read('limits', {}) : {};
  const limits = {};
  for (const [key, max] of Object.entries(config.limits)) {
    const n = custom[key];
    limits[key] = Number.isInteger(n) && n > 0 && n <= max ? n : max;
  }
  function filename(pattern, original, ext, index, client) {
    const base = original.replace(/\.[^.]+$/, '');
    const today=new Date();
    const date=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
    const tokens = {filename:base, client, index, date, year:date.slice(0,4),project:document.getElementById('project').value};
    let result = pattern.replace(/\{(filename|client|index|project|date|year)(?::0?([1-9]))?\}/g,
      (_, key, pad) => String(tokens[key]).padStart(key === 'index' ? Number(pad) : 0, '0'))
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/^[. ]+|[. ]+$/g, '');
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(result)) result = '_' + result;
    return (Array.from(result).slice(0,60).join('') || 'proof') + '.' + ext;
  }
  function unique(name, used) {
    let candidate = name;
    for (let i = 2; used.has(candidate.toLowerCase()); i++)
      candidate = name.replace(/(\.[^.]+)$/, ' (' + i + ')$1');
    used.add(candidate.toLowerCase());
    return candidate;
  }
  let selectedFolder;
  function showFolder(path) {
    selectedFolder = path;
    const field=document.getElementById('folderName');
    field.title=field.value=path;
    document.getElementById('chooseFolder').textContent = 'Change…';
    requestAnimationFrame(()=>field.scrollLeft=field.scrollWidth);
  }
  const restored = invoke ? invoke('folders').then(({output}) => {
    if (output && config.folderExport) showFolder(output);
  }).catch(e=>console.warn('Cannot restore folder', e)) : Promise.resolve();
  async function desktopWrite(blob,name) {
    const header = new TextEncoder().encode(name+'\0');
    const data = blob.pixels || new Uint8Array(await blob.arrayBuffer());
    const packet = new Uint8Array(header.length+data.length);
    packet.set(header);
    packet.set(data,header.length);
    const headers = blob.pixels ? {
      'x-width':String(blob.width),'x-height':String(blob.height),'x-quality':String(blob.quality)
    } : {};
    try { return await invoke('write_output',packet,{headers}); }
    catch (error) { throw new Error(String(error)); }
  }
  async function pickFolder() {
    if (invoke && config.folderExport) {
      await restored;
      const result = await invoke('choose_directory',{output:true, remaining:0});
      if (!result) throw new DOMException('Canceled','AbortError');
      showFolder(result[0]);
      return;
    }
    if (!config.folderExport || !window.showDirectoryPicker) throw new Error('Use Download / ZIP or open the editor in Edge or Chrome.');
    const dir = await window.showDirectoryPicker({id:'ndt-output',mode:'readwrite'});
    showFolder(dir.name);
    selectedFolder = dir;
  }
  async function destination() {
    await restored;
    if (!selectedFolder) await pickFolder();
    if (invoke) return desktopWrite;
    const dir = selectedFolder;
    if (dir.requestPermission && await dir.requestPermission({mode:'readwrite'}) !== 'granted')
      throw new Error('Write access denied. Change the folder or choose Download / ZIP.');
    const folders=new Map();
    return async (blob, path) => {
      const parts=path.split('/'), name=parts.pop(), key=parts.join('/');
      if (!folders.has(key)) {
        let parent=dir;
        for(const part of parts){
          if(!part||part==='.'||part==='..'||part.includes('\\'))throw Error('Invalid folder');
          parent=await parent.getDirectoryHandle(part,{create:true});
        }
        const used=new Set();
        for await (const n of parent.keys()) used.add(n.toLowerCase());
        folders.set(key,{parent,used});
      }
      const {parent,used}=folders.get(key);
      let output;
      for(;;){
        output=unique(name,used);
        try{await parent.getFileHandle(output);}
        catch(err){if(err.name==='NotFoundError')break;throw err;}
      }
      const file = await parent.getFileHandle(output, {create:true});
      const stream = await file.createWritable();
      try { await stream.write(blob); await stream.close(); }
      catch (error) { await stream.abort().catch(()=>{}); throw error; }
      return output;
    };
  }
  window.NDT = {demo, read, save, editable, limits, filename, unique, destination, pickFolder, invoke};
})();
