// Collect license texts from the exact locked dependency graph at packaging time.
const fs=require('node:fs'), path=require('node:path');
const raw=require('node:child_process').execFileSync('cargo',['metadata','--format-version','1','--locked','--offline','--manifest-path','desktop/Cargo.toml','--filter-platform','x86_64-pc-windows-msvc'],{maxBuffer:100*1024*1024});
let text='Rust dependencies, including build tools\n';
for(const p of JSON.parse(raw).packages.filter(p=>p.source)){
  const dir=path.dirname(p.manifest_path);
  text+='\n\n'+p.name+' '+p.version+' ('+p.license+')\nhttps://crates.io/crates/'+p.name+'/'+p.version+'\n'+p.authors.join(', ')+'\n';
  for(const f of fs.readdirSync(dir)){
    const file=path.join(dir,f);
    if(/^(licen[sc]e|copying|notice|copyright)\b/i.test(f)&&fs.lstatSync(file).isFile())text+='\n'+fs.readFileSync(file,'utf8')+'\n';
  }
}
fs.writeFileSync(process.argv[2],text);
