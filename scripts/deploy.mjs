import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { extname } from 'node:path';

const destination = 's3://melodyshieh.com/';
const dryRun = process.argv.includes('--dry-run');
const types = { '.woff2':'font/woff2', '.avif':'image/avif', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.txt':'text/plain; charset=utf-8', '.html':'text/html; charset=utf-8', '.pdf':'application/pdf' };
const run = (program,args) => execFileSync(program,args,{stdio:'inherit'});
// Never upload an existing build without rerunning the gate.
run('npm',['run','build']);
const paths = readdirSync('dist',{recursive:true,withFileTypes:true})
  .filter(file=>file.isFile())
  .map(file=>(file.parentPath+'/'+file.name).slice('dist/'.length))
  .sort((a,b)=>Number(a==='index.html')-Number(b==='index.html'));
for (const path of paths) {
  const mime = types[extname(path)];
  if (!mime) throw new Error('No MIME type defined for '+path);
  const cache = path.startsWith('_astro/') ? 'public,max-age=31536000,immutable' : 'public,max-age=0,must-revalidate';
  const args = ['s3','cp','dist/'+path,destination+path,'--region','us-west-1','--cache-control',cache,'--content-type',mime];
  if (dryRun) console.log('Would upload',destination+path,mime);
  else run('aws',args);
}
