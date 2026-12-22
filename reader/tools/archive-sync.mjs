// Builds the reader site's content from the Claude archive's data. Used by the hourly sync (a scheduled Claude task).
//   node tools/archive-sync.mjs <dump folder>
// The dump folder holds one file per collection (fandoms, ocs, events, aus, chapters, guide).txt, each the Claude
// archive's database list output: one JSON object per line, with id and data.
// Writes public/content/archive.json when the content changed (keeping the seed otherwise) and prints a JSON summary:
//   {changed, missingImages:[ids with no public/content/media/<id>.jpg yet], stories, ocs}
// The conversion below is copied from the Claude archive page so both make the same result.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { DOMParser as LDP } from 'linkedom';
class DOMParser { parseFromString(s, t) { return new LDP().parseFromString('<!doctype html><html><head></head><body>' + s + '</body></html>', t); } }
globalThis.DOMParser = DOMParser;
const ROOT = path.resolve(import.meta.dirname, '..');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const col=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:'#9a90a8';
const byOrder=(a,b)=>(+a.order||0)-(+b.order||0)||(a.title||'').localeCompare(b.title||'');
const aOrd=(a,b)=>((a.order??1e9)-(b.order??1e9))||(a.title||'').localeCompare(b.title||'');
const grp=a=>a.nsfw?'nsfw':a.kind==='canon'?'canon':'au';
const ORD=['b','i','u','s'];
function cleanHtml(html){
  const doc=new DOMParser().parseFromString(String(html||''),'text/html');
  const paras=[];let cur='',open={};
  const shut=()=>{for(const k of ORD.slice().reverse())if(open[k])cur+='</'+k+'>';open={}};
  const setSt=st=>{if(ORD.every(k=>!!open[k]===!!st[k]))return;shut();for(const k of ORD)if(st[k]){cur+='<'+k+'>';open[k]=1}};
  const flush=()=>{shut();const p=cur.trim();if(p.replace(/<[^>]+>/g,'').trim())paras.push(p);cur=''};
  const walk=(n,st)=>{
    if(n.nodeType===3){const t=n.nodeValue.replace(/\s+/g,' ');if(!t||(t===' '&&!cur))return;setSt(st);cur+=esc(t);return}
    if(n.nodeType!==1)return;const tag=n.tagName.toUpperCase();
    if(/^(SCRIPT|STYLE|HEAD|TITLE|META|LINK|TEMPLATE|NOSCRIPT|IFRAME|OBJECT|SVG|IMG|VIDEO|AUDIO|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(tag))return;
    if(tag==='BR'){cur+='<br>';return}
    const s=n.style,x={...st};
    if(/^(B|STRONG|TH|H[1-6])$/.test(tag))x.b=1;
    if(/^(I|EM|CITE|DFN|VAR)$/.test(tag))x.i=1;
    if(tag==='U'||tag==='INS')x.u=1;
    if(/^(S|STRIKE|DEL)$/.test(tag))x.s=1;
    if(s){const w=s.fontWeight;if(w)x.b=(w==='bold'||w==='bolder'||+w>=600)?1:0;const f=s.fontStyle;if(f)x.i=(f==='italic'||f==='oblique')?1:0;const d=s.textDecorationLine||s.textDecoration||'';if(/underline/.test(d))x.u=1;if(/line-through/.test(d))x.s=1}
    const blk=/^(P|DIV|H[1-6]|LI|BLOCKQUOTE|PRE|TR|SECTION|ARTICLE|HEADER|FOOTER|UL|OL|TABLE|DL|DT|DD)$/.test(tag);
    if(blk&&cur)flush();
    if(tag==='LI'){shut();cur+='• '}
    for(const c of n.childNodes)walk(c,x);
    if(blk)flush();
  };
  walk(doc.body,{});flush();
  return paras.map(p=>'<p>'+p+'</p>').join('');
}
const plainHtml=t=>String(t||'').split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean).map(p=>`<p>${esc(p).replace(/\n/g,'<br>')}</p>`).join('');
const rich=(o,k)=>o[k+'Html']!=null?cleanHtml(o[k+'Html']):plainHtml(o[k]);
const wc=t=>(String(t||'').trim().match(/\S+/g)||[]).length;
const KINDS=['text','comic','image'];
const kindOf=c=>KINDS.includes(c.kind)?c.kind:(wc(c.body)>300?'text':c.pageType==='image'?'image':(c.images||[]).length?'comic':'text');
// top-level stories in order, each followed by the stories inside it (a collection: arcs whose parent is its id)
const arcsOf=a=>{const all=(a.arcs||[]).filter(r=>r&&r.id).slice().sort((x,y)=>(+x.order||0)-(+y.order||0)),has=r=>r.parent&&all.some(x=>x.id===r.parent);return all.filter(r=>!has(r)).flatMap(r=>[r,...all.filter(k=>k.parent===r.id)])};
const SITE_MEDIA='/content/media/';
const media=id=>id?SITE_MEDIA+id+'.jpg':null;
function siteData(X){
  const used=new Set(),img=id=>{if(!id)return null;used.add(id);return media(id)};
  const nz=h=>h&&h.replace(/<[^>]+>/g,'').trim()?h:'';
  const tags=t=>Array.isArray(t)?t.map(s=>String(s).trim()).filter(Boolean):String(t||'').split(',').map(s=>s.trim()).filter(Boolean);
  const fandoms=X.fandoms.map(f=>({id:f.id,name:f.name||'',color:col(f.color),photos:(f.photos||[]).filter(x=>x&&x.id).map(x=>({src:img(x.id),caption:x.caption||''}))}));
  const ocs=X.ocs.slice().sort((a,b)=>(a.name||'').localeCompare(b.name||'')).map(o=>{
    const fields={};for(const k of ['appearance','personality','backstory','abilities','notes']){const h=nz(rich(o,k));if(h)fields[k]=h}
    return {id:o.id,name:o.name||'',fandomId:o.fandomId||'',aliases:o.aliases||'',role:o.role||'',age:o.age||'',species:o.species||'',tags:tags(o.tags),instagram:o.instagram||'',art:img(o.imageId),fields,rels:(o.rels||[]).filter(r=>r&&r.id).map(r=>({id:r.id,label:r.label||''}))};
  });
  const events=X.events.slice().sort(byOrder).map(e=>({id:e.id,fandomId:e.fandomId||'',title:e.title||'',when:e.when||'',order:+e.order||0,text:rich(e,'text'),ocIds:e.ocIds||[]}));
  const gOrd={canon:0,au:1,nsfw:2};
  const stories=X.aus.slice().sort((a,b)=>(gOrd[grp(a)]-gOrd[grp(b)])||aOrd(a,b)).map(a=>{
    const arcs=arcsOf(a),pos=c=>{const i=arcs.findIndex(r=>r.id===c.arcId);return i<0?arcs.length:i};
    const inStory=(x,y)=>pos(x)-pos(y)||KINDS.indexOf(kindOf(x))-KINDS.indexOf(kindOf(y))||byOrder(x,y);
    const s={id:a.id,nsfw:!!a.nsfw,title:a.title||'',kind:a.kind==='canon'?'canon':'au',fandomId:a.fandomId||'',summary:rich(a,'summary'),ocIds:a.ocIds||[],cover:img(a.imageId),
      gallery:(a.gallery||[]).filter(x=>x&&x.id).map(x=>({src:img(x.id),caption:x.caption||''})),
      arcs:arcs.map(r=>{const o={id:r.id,title:r.title||'',summary:r.summary||''};if(r.parent)o.parent=r.parent;if(r.coll)o.coll=true;if((r.links||[]).length)o.links=r.links;return o}),
      chapters:X.chapters.filter(c=>c.auId===a.id).sort(inStory).map(c=>({id:c.id,arcId:pos(c)<arcs.length?c.arcId:'',kind:kindOf(c),title:c.title||'',body:rich(c,'body'),images:(c.images||[]).filter(Boolean).map(img)}))};
    if(a.order!=null&&a.order!=='')s.order=+a.order||0;
    return s;
  });
  const html=h=>h?cleanHtml(h):'';
  const card=c=>({label:c.label||'',title:c.title||'',text:html(c.text),chips:c.chips||[],tone:c.tone||''});
  const guide=X.guide.slice().sort(byOrder).map(g=>{
    const o={id:g.id,order:+g.order||0,eyebrow:g.eyebrow||'',title:g.title||'',intro:html(g.intro),cards:(g.cards||[]).map(card),
      trees:(g.trees||[]).map(t=>({title:t.title||'',parents:(t.parents||[]).map(p=>({name:p.name||'',sub:p.sub||''})),children:(t.children||[]).map(p=>({name:p.name||'',sub:p.sub||''}))})),
      galleries:(g.galleries||[]).map(x=>({title:x.title||'',items:(x.items||[]).filter(i=>i&&i.image).map(i=>({src:img(i.image),caption:i.caption||''}))}))};
    const f=g.feature;if(f&&(f.image||f.title||f.text))o.feature={eyebrow:f.eyebrow||'',title:f.title||'',text:html(f.text),chips:f.chips||[],tone:f.tone||'',image:img(f.image),alt:f.alt||''};
    return o;
  });
  return {data:{fandoms,ocs,events,stories,guide},images:[...used]};
}

const dir = process.argv[2];
if (!dir) { console.error('usage: node tools/archive-sync.mjs <dump folder>'); process.exit(2); }
const load = c => {
  const f = path.join(dir, c + '.txt');
  if (!existsSync(f)) throw new Error('missing ' + f);
  return readFileSync(f, 'utf8').split('\n').filter(l => l.trim().startsWith('{')).map(l => { const r = JSON.parse(l); return { ...r.data, id: r.id }; });
};
const X = {};
for (const c of ['fandoms', 'ocs', 'events', 'aus', 'chapters', 'guide']) X[c] = load(c);
if (!X.fandoms.length || !X.aus.length) throw new Error('archive dump looks empty; nothing written');
const { data, images } = siteData(X);
const OUT = path.join(ROOT, 'public', 'content', 'archive.json');
const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const strip = o => { const { seed, rev, saved, ...rest } = o; return JSON.stringify(rest); };
const changed = strip(old) !== JSON.stringify(data);
if (changed) writeFileSync(OUT, JSON.stringify({ seed: new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''), rev: 0, ...data }));
const missingImages = images.filter(id => !existsSync(path.join(ROOT, 'public', 'content', 'media', id + '.jpg')));
console.log(JSON.stringify({ changed, missingImages, stories: data.stories.length, ocs: data.ocs.length }));
