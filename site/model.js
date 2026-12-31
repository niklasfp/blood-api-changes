// How two releases are compared. The page and split.mjs both run this file, so the counts on the
// timeline and the lists under it cannot disagree.
(()=>{
const push=(m,k,v)=>{const a=m.get(k);a?a.push(v):m.set(k,[v])};
const tail=n=>n.slice(n.lastIndexOf('.')+1),parent=n=>{const i=n.lastIndexOf('.');return i<0?'':n.slice(0,i)};
const less=(a,b)=>[...a].filter(x=>!b.has(x));
const TOK=/"(?:[^"\\]|\\.)*"|@?[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*|\d[\w.]*|->|=>|\.\.\.|\s+|./g;
const KW=new Set('fn struct enum const type service layer trait impl for linear shareable extern bundle default needs fails where from requires ensures mut move view dyn bool str buf u8 u16 u32 u64 i8 i16 i32 i64 f16 f32 f64 Self true false self'.split(' '));
// Generic parameters and value names are not references.
const generics=s=>{const o=new Set(),m=/^[^(<]*<(.*)$/.exec(s);if(!m)return o;let d=0,st=1;for(const t of m[1].match(TOK)){if(t==='<'||t==='('||t==='[')d++;else if(t==='>'||t===')'||t===']'){if(d--===0)break}
  else if(d===0&&t===',')st=1;else if(st&&/^\w/.test(t)){o.add(t);st=0}}return o};
const cut=(s,sep=',')=>{const o=[];let d=0,b='',p='';for(const t of s.match(TOK)||[]){if('([{<'.includes(t))d++;if(')]}'.includes(t)||t==='>')d--;if(t===sep&&d===0){o.push(b.trim());b=''}else b+=t;p=t}if(b.trim())o.push(b.trim());return o};
const parts=s=>{const t=s.match(TOK)||[];let d=0,a=-1,b=-1;for(let i=0;i<t.length;i++){const c=t[i];if(c==='<')d++;else if(c==='>')d--;else if(c==='('&&d===0){a=i;let e=0;for(let j=i;j<t.length;j++){if(t[j]==='(')e++;if(t[j]===')'&&--e===0){b=j;break}}break}}
  if(a<0||b<0)return null;const rest=t.slice(b+1).join('');
  const cl={};let cur='ret',d2=0,buf='';for(const c of rest.match(TOK)||[]){if('([{<'.includes(c))d2++;if(')]}'.includes(c)||c==='>')d2--;if(d2===0&&/^(needs|fails|where|from|requires|ensures)$/.test(c)){cl[cur]=buf.trim();cur=c;buf=''}else buf+=c}cl[cur]=buf.trim();
  return{head:t.slice(0,a).join(''),ps:cut(t.slice(a+1,b).join('')),cl}};
const pname=p=>(/([A-Za-z_]\w*)\s*:/.exec(p)||[,p])[1],ptype=p=>p.replace(/^.*?:\s*/,'').replace(/ = .*$/,'')+'|'+(/^(?:\.\.\.|@\w+ )*(mut|move|view)?/.exec(p)[1]||'');
const set=s=>new Set(cut((s||'').replace(/^\{\s*|\s*\}$/g,'')));

const cls=t=>t==='private'?'removed':t,count=l=>{const o={added:0,removed:0,moved:0,changed:0,docs:0,body:0};for(const c of l)o[cls(c.t)]++;return o};

// The range (a, b] as pre-merged blocks of 8 releases where they line up, else one at a time.
const SPANS=[8],pieces=(a,b)=>{const o=[];for(let i=a;i<b;){const w=SPANS.find(w=>i%w===0&&i+w<=b)||1;o.push([i,i+w]);i+=w}return o};

// A declaration stored as what differs from another version of it. null: the other has it, this does not.
const pack=(x,base)=>{const o={};for(const k of new Set([...Object.keys(x),...Object.keys(base)]))if(JSON.stringify(x[k])!==JSON.stringify(base[k]))o[k]=x[k]??null;return o};
const unpack=(o,base)=>{const x={...base,...o};for(const k in x)if(x[k]===null)delete x[k];return x};
const is=x=>typeof x==='object';
// The entries of one r file, and the versions of one name in an s file, back in full.
const readPiece=e=>Object.entries(e).map(([n,[o,s,b]])=>[n,[is(o)&&is(s)?unpack(o,s):o,s,b]]);
const readVersions=h=>{let was={};return h.map(([i,s])=>[i,is(s)?was=unpack(s,was):s])};

// Documentation is most of the bytes. `trim` leaves it to the s files and keeps its fingerprint, so
// two versions can still be compared for it.
const hash=t=>{let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
  a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);return(4294967296*(2097151&b)+(a>>>0)).toString(36)};
const docs=x=>x.z||hash(JSON.stringify([x.d||'',x.m||[]]));
const trim=x=>{if(x.z||!x.d&&!(x.m||[]).some(m=>m[2]))return x;const y={...x,z:docs(x)};delete y.d;if(x.m)y.m=x.m.map(m=>[m[0],m[1]]);return y};

// `alive(name, i)` says whether a name is public in release i. `prelude` maps bare names to full ones.
const bloodModel=(alive,prelude)=>{
  // Blood looks a name up in the namespace, then its parents, then the prelude.
  const find=(w,ns,i)=>{for(let p=ns;p;p=parent(p)){const n=p+'.'+w;if(alive(n,i))return n}
    if(alive(w,i))return w;const d=w.indexOf('.'),h=d<0?w:w.slice(0,d),q=prelude.get(h);
    return q&&alive(q+(d<0?'':w.slice(d)),i)?q+(d<0?'':w.slice(d)):null};
  const refs=(s,ns,i,fn)=>{const g=generics(s),t=s.match(TOK)||[];return t.map((w,k)=>{
    if(!/^[A-Za-z_]/.test(w)||KW.has(w)||g.has(w))return fn(w,null);
    let n=k+1;while(t[n]===' ')n++;if(t[n]===':'&&!/^[A-Z]/.test(w))return fn(w,null);
    return fn(w,find(w,ns,i))})};
  const canon=(s,ns,i)=>refs(s,ns,i,(w,r)=>r||w).join('');

  // What changed between two declarations, in words, and whether callers are likely to notice.
  const explain=(o,n,a,b)=>{const why=[];let brk=false;const say=(t,x)=>{why.push(t);if(x)brk=true};
    const cs=canon(o.s,o.ns,a),ns=canon(n.s,n.ns,b);
    if(o.k!==n.k)say(`${o.k} became ${n.k}`,1);
    else if(cs!==ns){const p=parts(cs),q=parts(ns);
      if(o.k==='fn'&&p&&q){
        if(p.head!==q.head)say(o.k!==n.k?'':'generics changed',1);
        const pn=p.ps.map(pname),qn=q.ps.map(pname);
        if(p.ps.join()!==q.ps.join()){const k=p.ps.length,same=p.ps.every((x,i)=>q.ps[i]&&ptype(x)===ptype(q.ps[i]));
          if(same&&q.ps.length>k)say(`new parameter ${qn.slice(k).join(', ')}`,!q.ps.slice(k).every(x=>/ = /.test(x)));
          else if(same&&q.ps.length===k){const r=pn.map((x,i)=>x!==qn[i]?`${x} → ${qn[i]}`:0).filter(Boolean);say(r.length?`parameter renamed ${r.join(', ')}`:'parameter default changed',0)}
          else{const A=less(new Set(qn),new Set(pn)),D=less(new Set(pn),new Set(qn)),T=p.ps.filter((x,i)=>{const y=q.ps[qn.indexOf(pn[i])];return y&&ptype(x)!==ptype(y)}).map(pname);
            say([A.length&&`new parameter ${A.join(', ')}`,D.length&&`dropped parameter ${D.join(', ')}`,T.length&&`${T.join(', ')} changed type`].filter(Boolean).join('; ')||'parameters reordered',1)}}
        if((p.cl.ret||'')!==(q.cl.ret||''))say(`returns ${(q.cl.ret||'nothing').replace(/^->\s*/,'').slice(0,60)}`,1);
        for(const[k,l]of[['needs','needs'],['fails','fails with']]){const x=set(p.cl[k]),y=set(q.cl[k]),A=less(y,x),D=less(x,y);if(A.length)say(`now ${l} ${A.map(z=>z||'nothing').join(', ')}`,1);if(D.length)say(`no longer ${l} ${D.join(', ')}`,k==='fails')}
        if(!why.length)say('clauses changed',1)}
      else if(o.k==='const'){const t=s=>s.split(' = ')[0];t(cs)===t(ns)?say('value changed',0):say('type changed',1)}
      else say('declaration changed',1)}
    const om=new Map((o.m||[]).map(x=>[x[0],x])),nm=new Map((n.m||[]).map(x=>[x[0],x])),w={struct:'field',enum:'variant'}[n.k]||'operation';
    const A=[...nm.keys()].filter(k=>!om.has(k)),D=[...om.keys()].filter(k=>!nm.has(k)),C=[...nm.keys()].filter(k=>om.has(k)&&canon(om.get(k)[1],o.ns,a)!==canon(nm.get(k)[1],n.ns,b));
    const few=l=>l.slice(0,3).join(', ')+(l.length>3?` and ${l.length-3} more`:'');
    if(A.length)say(`new ${w} ${few(A)}`,n.k==='enum'||!(n.x&&o.x)&&!A.every(k=>/ = | \{ … \}$/.test(nm.get(k)[1])));
    if(D.length)say(`dropped ${w} ${few(D)}`,1);if(C.length)say(`${w} ${few(C)} changed`,1);
    if(!o.x&&n.x)say('now has private fields',1);if(o.x&&!n.x)say('no private fields left',0);
    if((o.a||'')!==(n.a||'')){const x=new Set((o.a||'').match(/@derive\(([^)]*)/)?.[1].split(', ')),y=new Set((n.a||'').match(/@derive\(([^)]*)/)?.[1].split(', ')),P2=less(y,x).filter(Boolean),M=less(x,y).filter(Boolean),no=s=>(s||'').replace(/@derive\([^)]*\)/g,'').trim();
      if(P2.length)say(`derives ${P2.join(', ')}`,0);if(M.length)say(`no longer derives ${M.join(', ')}`,1);if(no(o.a)!==no(n.a))say(`attribute ${no(n.a)||'dropped'}`,0)}
    if(JSON.stringify(o.v)!==JSON.stringify(n.v))say('per-target variant changed',1);
    return{why:why.filter(Boolean).join('; '),brk}};

  // `entries`: name -> [state in a, state in b, body changed], where a state is an object, 0 for
  // absent or 1 for declared but not exported. `rules`: [release, rule] published in (a, b].
  const classify=(a,b,entries,rules)=>{const out=new Map(),gone=new Map(),fresh=new Map(),shut=new Set();
    for(const[n,[x,y,bd]]of entries){const o=x&&x!==1?x:null,s=y&&y!==1?y:null;if(y===1)shut.add(n);
      if(o&&!s)gone.set(n,o);else if(!o&&s)fresh.set(n,s);
      else if(o&&s){const e=explain(o,s,a,b);if(e.why)out.set(n,{n,t:'changed',o,s,...e});else if(docs(o)!==docs(s))out.set(n,{n,t:'docs',o,s,why:'documentation'});
        else if(bd)out.set(n,{n,t:'body',o,s,why:'implementation'})}}
    // Published renames first, chained across the range, then unambiguous same-shape pairs.
    const pair=(f,t,likely)=>{const o=gone.get(f),s=fresh.get(t);if(!o||!s)return;const e=likely?{}:explain({...o,s:o.s.replace(f,t)},s,a,b);out.set(t,{n:t,t:'moved',from:f,o,s,likely,brk:true,why:`from ${f}`+(e.why&&e.why!=='generics changed'?`; ${e.why}`:'')});gone.delete(f);fresh.delete(t)};
    const to=new Map();for(const[,r]of rules)if(r.kind==='Rename'){let hit=0;for(const[k,x]of to)if(x===r.from){to.set(k,r.to);hit=1}if(!hit)to.set(r.from,r.to)}
    for(const[f,t]of to)pair(f,t,false);
    const shape=(n,s)=>s.k+' '+tail(n)+' '+s.s.replace(n,'').replace(/[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+/g,tail)+(s.m||[]).map(m=>m[1]).join();
    const by=m=>{const o=new Map();for(const[n,s]of m)if(s.k!=='impl')push(o,shape(n,s),n);return o},G=by(gone),F=by(fresh);
    for(const[k,x]of G){const y=F.get(k);if(x.length===1&&y&&y.length===1)pair(x[0],y[0],true)}
    for(const[n,o]of gone){const p=shut.has(n);out.set(n,{n,t:p?'private':'removed',o,brk:true,why:[p&&'no longer exported',to.has(n)&&`use ${to.get(n)} instead`].filter(Boolean).join('; ')})}
    for(const[n,s]of fresh)out.set(n,{n,t:'added',s,why:''});
    return out};
  return{find,refs,canon,explain,classify}};
Object.assign(globalThis,{bloodModel:Object.assign(bloodModel,{push,tail,parent,less,TOK,KW,cut,parts,cls,count,pieces,SPANS,pack,unpack,readPiece,readVersions,docs,trim})});
})();
