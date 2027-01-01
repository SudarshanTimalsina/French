import { cp, lstat, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { themeCSS } from './theme-css.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const project = await realpath(resolve(here, '..'));
const source = await realpath(resolve(project, 'french-app'));
const output = resolve(process.argv[2] || '');
const configPath = process.argv[3];
if (!configPath || output === project || output === source || output.startsWith(source + sep)) {
  throw new Error('Usage: node french-auth/build.mjs <new-output-directory> <firebase-public-config.json>');
}
try { await lstat(output); throw new Error('The output path already exists; use a new directory.'); }
catch (e) { if (e.code !== 'ENOENT') throw e; }
const cfg = JSON.parse(await readFile(configPath, 'utf8'));
const keys = ['apiKey', 'authDomain', 'projectId', 'appId'];
const config = {};
for (const k of keys) {
  if (typeof cfg[k] !== 'string' || !cfg[k].trim()) throw new Error('Missing public Firebase config field: '+k);
  config[k] = cfg[k].trim();
}
if (!/^[a-z0-9-]+$/.test(config.projectId) ||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(config.authDomain) ||
    !/^[\w-]+$/.test(config.apiKey) ||
    !/^\d+:\d+:web:[0-9a-f]+$/i.test(config.appId)) {
  throw new Error('Use the web app configuration copied from Firebase.');
}
const html = (await readdir(source)).filter(name => name.endsWith('.html'));
await mkdir(dirname(output),{recursive:true});
await cp(source,output,{recursive:true,errorOnExist:true,force:false});
for (const file of ['auth.css','auth-app.mjs','email-auth.mjs','progress-store.mjs','progress-merge.mjs','theme.mjs','themes.css','profile-photo.mjs','input-shortcuts.mjs','study-history.mjs','site-navigation.mjs','site-navigation.css','login.html']) {
  await cp(resolve(here,file),resolve(output,file),{errorOnExist:true,force:false});
}
await writeFile(resolve(output,'firebase-public-config.mjs'),'export default '+JSON.stringify(config)+';\n',{flag:'wx'});
for (const name of html) {
  const path = resolve(output,name);
  let page = await readFile(path,'utf8');
  // Add the owner's visible credit to the shared navigation and footer.
  page = page.replace(/(<a class="site-brand"[^>]*><span class="site-mark"[^>]*>é<\/span>)French Practice<\/a>/g,
    '$1<span class="brand-label">French Practice<small class="brand-creator">By Sudarshan Timalsina</small></span></a>');
  page = page.replace(/(<span class="site-mark"[^>]*>)é(<\/span>)/g,'$1🥐$2');
  page = page.replace(/(<footer class="site-footer"><span>)French Practice(<\/span>)/g,
    '$1French Practice · Created by Sudarshan Timalsina$2');
  // Keep global navigation consistent. Exercise-specific tab bars stay intact.
  const groups=[
    {id:'learn',title:'Learn French',links:[['Learn_French.html','Guided lessons'],['Practice_Grammar.html','Tenses & grammar'],['Noun_Gender.html','Noun gender practice'],['Future_Stems.html','Future &amp; conditional stems'],['Graded_Reading.html','Graded reading']]},
    {id:'mock',title:'TCF Canada Mock',links:[['tcf.html','TCF prep'],['TCF_Reading.html','Reading'],['TCF_Listening.html','Listening'],['TCF_Writing.html','Writing'],['TCF_Speaking.html','Speaking'],['TCF_Exam_Lab.html','Exam Lab']]},
    {id:'other',title:'Other Tools',links:[['Review.html','Study history & review'],['Help.html','Help & privacy']]}
  ];
  const current=['Passe.html','shadow.html','Conj.html','daily.html'].includes(name)?'Practice_Grammar.html':name;
  const dashboard=name==='index.html';
  const toggle='<button type="button" class="site-nav-toggle" aria-expanded="'+dashboard+'" aria-controls="site-sidebar" aria-label="'+(dashboard?'Collapse':'Expand')+' site navigation"><span class="site-chevron" aria-hidden="true">'+(dashboard?'‹':'›')+'</span></button>';
  const navLink=([url,label])=>'<a href="'+url+'"'+(url===current?' aria-current="page"':'')+'>'+label+'</a>';
  const groupedNav=navLink(['index.html','Home'])+groups.map(g=>'<section class="site-side-group" aria-labelledby="site-side-'+g.id+'"><h2 id="site-side-'+g.id+'">'+g.title+'</h2>'+g.links.map(navLink).join('')+'</section>').join('');
  const dropdowns='<nav class="site-top-nav" aria-label="Quick navigation">'+groups.map(g=>'<details class="site-top-group"'+(g.links.some(([url])=>url===current)?' data-current="true"':'')+'><summary>'+(g.id==='mock'?'TCF Canada':g.title)+'<span aria-hidden="true" class="site-drop-chevron"></span></summary><div class="site-dropdown-links">'+g.links.map(navLink).join('')+'</div></details>').join('')+'</nav>';
  const sidebar='<aside id="site-sidebar" class="site-sidebar"'+(dashboard?'':' hidden')+'><div class="site-sidebar-heading"><strong>Navigation</strong><button type="button" class="site-nav-close" aria-label="Collapse site navigation"><span aria-hidden="true">‹</span></button></div><nav class="site-side-nav" aria-label="Site">'+groupedNav+'</nav></aside>';
  if(/<nav class="site-nav"[^>]*>/i.test(page)){
    page=page.replace(/<nav class="site-nav"[^>]*>[\s\S]*?<\/nav>/i,toggle+dropdowns);
    page=page.replace(/(<header class="site-header"[^>]*>[\s\S]*?<\/header>)/i,'$1'+sidebar);
  }else{
    // Direct grammar routes have navigation; embedded children use their parent.
    page=page.replace(/(<body\b[^>]*>)/i,'$1<header class="site-header site-nav-generated"><div class="site-header__inner"><a class="site-brand" href="index.html"><span class="site-mark" aria-hidden="true">🥐</span><span class="brand-label">French Practice<small class="brand-creator">By Sudarshan Timalsina</small></span></a>'+toggle+dropdowns+'</div></header>'+sidebar);
  }
  if(name==='index.html')page=page.replace('<body class="french-site">','<body class="french-site french-dashboard">');
  // These curated static sources have classic scripts only. On authenticated pages
  // they run in original parser order, after cloud state is available.
  page = page.replace(/(<script\b)([^>]*)(>[\s\S]*?<\/script>)/gi,(_,open,attrs,tail)=>{
    if (/\btype\s*=/i.test(attrs)) throw new Error('Review non-classic script on '+name);
    return open+' type="application/x-french-lesson"'+attrs+tail.replace(/\blocalStorage\b/g,'window.frenchProgressStorage');
  });
  page=page.replace(/(href="(?:[a-z-]+)\.css)(?:\?[^"]*)?"/gi,'$1?v=theme-2"');
  page=page.replace(/href="tcf-expression\.css\?v=theme-2"/g,'href="tcf-expression.css?v=accents-1"');
  // Apply one theme to all legacy CSS styles, while keeping the existing public login page.
  page = page.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,(_,open,css,close)=>open+themeCSS(css)+close);
  page = page.replace(/<\/head>/i,
    '<link rel="stylesheet" href="auth.css?v=email-1"><link rel="stylesheet" href="themes.css?v=controls-1"><script type="module" src="auth-app.mjs?v=controls-1"></script></head>');
  page = page.replace(/<\/head>/i,'<link rel="stylesheet" href="site-navigation.css?v=3"><script type="module" src="site-navigation.mjs?v=2"></script></head>');
  page = page.replace(/<html\b/i, '<html data-account-guard data-ui-theme="original"'+(dashboard?' data-site-nav-open':'') );
  // Preserve the exact source-bank version associated with future session records.
  if(name==='TCF_Reading.html'||name==='TCF_Listening.html'){
    const filename=name==='TCF_Reading.html'?'data.json':'lisdata.json';
    const bankHash=createHash('sha256').update(await readFile(resolve(source,filename))).digest('hex');
    page=page.replace(/<html\b/i,'<html data-bank-version="sha256:'+bankHash+'"');
  }

  // Keep a helpful message visible even while the authenticated page is hidden.
  page = page.replace(/(<body\b[^>]*>)/i,'$1<div id="account-gate" role="status"><p>Opening French Practice…</p><noscript>Turn on JavaScript to sign in.</noscript></div>');
  if (!page.includes('id="account-gate"')) throw new Error('No body on '+name);
  await writeFile(path,page);
}
for (const name of await readdir(source)) {
  if (name.endsWith('.css')) { const path=resolve(output,name); await writeFile(path,themeCSS(await readFile(path,'utf8'))); continue; }
  if (!name.endsWith('.js')) continue;
  const path = resolve(output,name);
  const original = await readFile(path,'utf8');
  if (/\blocalStorage\b/.test(original) || name==='tcf-expression.js') {
    let page=original.replace(/\blocalStorage\b/g,'window.frenchProgressStorage');
    // Existing recordings remain in their original browser-only database until explicitly imported.
    if(name==='tcf-expression.js'){
      page=page.replace('indexedDB.open("french-tcf-speaking-local",1)',
        'indexedDB.open(window.frenchRecordingDatabase || "french-tcf-speaking-local",1)');
    }
    await writeFile(path,page);
  }
}
console.log('Prepared authenticated build with '+html.length+' guarded pages at '+output);
