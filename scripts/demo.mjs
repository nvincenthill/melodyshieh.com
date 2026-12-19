// Stage a standalone GitHub Pages preview, leaving the production build unchanged.
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const base = '/melodyshieh.com/';
const root = '.audit/bay-light'+base;
await mkdir(root+'designs',{recursive:true});
await cp('dist',root,{recursive:true});
await writeFile(root+'.nojekyll','');
const robots = '<meta name="robots" content="noindex,nofollow">';
for(const path of ['index.html','contact/index.html']){
  const html = (await readFile('dist/'+path,'utf8'))
    .replace('<head>','<head>'+robots)
    .replace(/(href="|src="|url\()\//g,'$1'+base)
    .replace(/srcset="[^"]+"/g, list=>list.replaceAll('/images/',base+'images/'));
  await writeFile(root+path,html);
}
// The original client link now opens the selected design.
await writeFile(root+'designs/index.html',`<!doctype html>
<html lang="en"><head><meta charset="utf-8">${robots}
<meta http-equiv="refresh" content="0;url=../">
<title>Melody Shieh</title></head><body><a href="../">View Melody Shieh’s portfolio</a></body></html>`);
console.log('Branch preview staged in '+root);
