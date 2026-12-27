import { UA } from './src/feeds.mjs';
const div=y=>y<=2003||(y>=2020&&y<=2022)||y>=2025?'E0':(y>=2007&&y<=2009)?'E2':'E1';
for(let y=1993;y<=2025;y++){const s=String(y).slice(2)+String(y+1).slice(2),u=`https://www.football-data.co.uk/mmz4281/${s}/${div(y)}.csv`;
 try{const r=await fetch(u,{headers:{'user-agent':UA}});const t=await r.text();const [h,...rows]=t.replace(/^\uFEFF/,'').split(/\r?\n/).map(l=>l.split(','));const i=k=>h.indexOf(k);let n=0;
 for(const c of rows){const H=c[i('HomeTeam')],A=c[i('AwayTeam')];if(H!=='Leeds'&&A!=='Leeds')continue;const [d,m,yy]=c[i('Date')].split('/');const Y=yy.length===2?(+yy>50?'19':'20')+yy:yy;console.log('G',`${Y}-${m}-${d}|${H==='Leeds'?A:H}|${H==='Leeds'?'H':'A'}|${H==='Leeds'?c[i('FTHG')]:c[i('FTAG')]}|${H==='Leeds'?c[i('FTAG')]:c[i('FTHG')]}|${div(y)}`);n++}
 console.log('S',s,div(y),r.status,n);}catch(e){console.log('S',s,'FAIL',e.message)} await new Promise(r=>setTimeout(r,400));}
