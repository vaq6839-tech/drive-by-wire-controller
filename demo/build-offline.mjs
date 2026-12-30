import esbuild from 'esbuild'; import fs from 'fs'; const S=process.env.SRC||'./',nm=process.env.NM||process.cwd()+'/node_modules';
const r=await esbuild.build({entryPoints:[S+'js/main.js'],bundle:true,format:'iife',minify:true,write:false,target:'es2022',alias:{three:nm+'/three/build/three.module.js','three/addons':nm+'/three/examples/jsm'}});
const js=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'),A={}; for(const n of fs.readdirSync(S)) if(/\.(jpg|webp|json)$/.test(n)&&!n.startsWith('package')) A[n]=fs.readFileSync(S+n).toString('base64');
const h=fs.readFileSync(S+'index.html','utf8').replace(/<script type="importmap">.*?<\/script>/s,'').replace('<script type="module" src="js/main.js"></script>',()=>`<script>self.ASSETS=${JSON.stringify(A)}</script>\n<script>${js}</script>`);
fs.writeFileSync(process.env.OUT||'./drive-by-wire-demo-offline.html',h); console.log((h.length/1e6).toFixed(1)+' MB',Object.keys(A).length,'files');
