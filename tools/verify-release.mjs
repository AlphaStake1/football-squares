import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, realpathSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { catalog, artStyles } from '../public/play/catalog.mjs';
import { cards } from '../public/play/studio-store.mjs';
import { prints } from '../public/play/coach-prints.mjs';

const root = realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const reviewed = JSON.parse(readFileSync(path.join(root,'tools/reviewed-art.json'),'utf8'));
const play = path.join(root,'public','play');
const out = path.join(root,'out');

function relativeFiles(dir,below='') {
  assert.equal(realpathSync(dir),dir,'Export directories must be local');
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const name=below+entry.name;
    assert(!entry.isSymbolicLink(),'Links are excluded from the game');
    if(entry.isDirectory())return relativeFiles(path.join(dir,entry.name),name+'/');
    assert(entry.isFile());
    return [name];
  });
}
function checkGame(base) {
  const files = relativeFiles(base);
  const art = [];
  for(const name of files) {
    if(/\.(svg|webp)$/.test(name)) {
      const data=readFileSync(path.join(base,name));
      const hash=createHash('sha256').update(name.endsWith('.svg')?
        data.toString('utf8').replaceAll('\r',''):data).digest('hex');
      assert.equal(hash,reviewed[name],'Review public artwork before publishing '+name);
      art.push(name);
    } else assert(/^(?:index\.html|[a-z0-9-]+\.(?:css|mjs)|(?:barlow|bold|display)\.ttf|OFL\.txt|fonts\/[a-z]+(?:-OFL\.txt|\.woff2))$/.test(name),'Unexpected public game file '+name);
  }
  assert.deepEqual(art.sort(),Object.keys(reviewed).sort());
  for(const item of [...catalog,...cards,...artStyles]){
    assert(!item.private && !item.video && !item.strip && reviewed[item.src], 'Unavailable public item '+item.src);
  }
  for(const id of Object.values(prints).flat()) assert(reviewed['media/'+id+'.webp'],id);
  console.log('Checked',art.length,'reviewed illustrations and',cards.length,'public collection designs');
}
checkGame(play);
if(process.argv.includes('--export')) {
  // Next copies the entire public directory by default. Keep the historic
  // source artwork intact while excluding old unused copies from this build.
  assert.equal(realpathSync(out),out);
  for(const name of relativeFiles(out)){
    if(name.startsWith('play/')||name.startsWith('_next/')) continue;
    if(/\.html$|\.txt$/.test(name) && !/^(?:Assets|god-mode|internal|tools|api)(?:[./]|$)/i.test(name))continue;
    assert(/^(?:Assets\/)?(?:Code_mO2LdyqrjE\.png|Football Squares logo[^/]*\.(?:jpg|png))$/.test(name),'Unexpected export '+name);
    const generated=path.resolve(out,name);
    assert(generated.startsWith(out+path.sep) && realpathSync(generated)===generated && lstatSync(generated).isFile());
    assert(readFileSync(generated).equals(readFileSync(path.join(root,'public',name))));
    unlinkSync(generated);
  }
  checkGame(path.join(out,'play'));
  console.log('Checked static export');
}
