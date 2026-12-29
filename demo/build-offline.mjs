import esbuild from 'esbuild'; import fs from 'fs'; const S='./';
const r=await esbuild.build({entryPoints:[S+'js/main.js'],bundle:true,format:'iife',minify:true,write:false,target:'es2022',alias:{three:process.cwd()+'/node_modules/three/build/three.module.js','three/addons':process.cwd()+'/node_modules/three/examples/jsm'}});
const js=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'); const A={}; for(const n of ['board.json','parts.json','top.jpg','top-orm.jpg','top-bump.jpg','bot.jpg','bot-orm.jpg']) A[n]=fs.readFileSync(S+n).toString('base64');
let h=fs.readFileSync(S+'index.html','utf8'); h=h.replace(/<script type="importmap">.*?<\/script>/s,'').replace('<script type="module" src="js/main.js"></script>',()=>`<script>self.ASSETS=${JSON.stringify(A)}</script>\n<script>${js}</script>`);
fs.writeFileSync('./drive-by-wire-demo-offline.html',h); console.log((h.length/1e6).toFixed(2)+' MB');
