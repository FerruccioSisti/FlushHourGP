{
const $=id=>document.getElementById(id), W=384,H=216,HZ=74,F=200,CH=48,HALF=76,WS=2048;
const cv=$('g'),c=cv.getContext('2d'); c.imageSmoothingEnabled=false;
const atlas=new Image();
// Drivers are looks only. Karts carry the stats [top speed, launch, grip] and a perk. Any driver can use any kart.
const R=[['hammoudi','Hammoudi'],['violet','Violet'],['rooch','Rooch'],['youssef','Youssef'],['moe','Moe'],['marko','Marko'],['julian','Julian "Larper" Macioce'],['eric','Eric'],['adam','Adam "Catdog" Youssef'],['arsh','Arsh'],['zein','Dark Lord Zein']];
const KT=[['hammoudi','The Wolf Wagon','Recovers from hits faster.'],['violet','The Iced Capp','Best launch, and iced capps last longer.'],['rooch','The Banana Boat','Heavy. Shoves lighter karts aside.'],['youssef','The Broccoli','Drift boosts charge faster.'],['moe','The Flamingo','Barely slows down off the road.'],['marko','The Chalkboard','Sharpest turning.'],['julian','The Guitar','Drift boosts last longer.'],['eric','The Rocket Chair','High top speed, but spins out longer.'],['adam','The Paw Mobile','Blocks the first hit every lap.'],['arsh','The Champ Bike','Gains speed right behind another kart.'],['zein','The Golden Bidet','Fastest and heaviest, slow to get going.']];
const ST={hammoudi:[1,1,1],violet:[.99,1.4,1.03],rooch:[1.01,.88,.96],youssef:[.99,1.1,1.05],moe:[.995,1.05,1],marko:[.99,1,1.16],julian:[1,1,1.02],eric:[1.03,.85,.95],adam:[.995,1,1.04],arsh:[1,1.05,.98],zein:[1.035,.7,.9]};
const HV={rooch:2.6,zein:3,adam:1.5,arsh:.9,youssef:.6,violet:.7};
const IT={capp:['Iced capp','A brain freeze speed boost.'],blast:['Bidet blaster','A quick spray that spins out karts right in front of you.'],baggreen:['Green money bag','Flies straight and bounces off the edges. It can hit you too.'],bagred:['Red money bag','Chases down the next kart ahead of you.'],crutch:['Eric\'s crutch','Flies out and comes back like a boomerang, so it can hit twice.'],ticket:['Flight to Cancun','Swap places with whoever is in first.'],wifi:['Internet cut out','The leader gets a black screen for a second.'],hair:['Youssef\'s hair','Your hair turns into a giant broccoli and blocks the view of everyone behind you.'],capp3:['Triple iced capp','Three speed boosts, used one at a time.'],baggreen3:['Triple green bags','Three bouncing money bags.'],bagred3:['Triple red bags','Three money bags that chase karts down.'],vape:['The vape','Last place only. It drives itself, shoots past the pack and leaves a trail of clouds.'],gcapp:['Golden iced capp','Invincible and faster. Mostly for whoever is near the back.']};
// ---- courses. Each has a loop of points, a floor painter (zones) and its own item box.
const CO={
 jackson:{n:'Jackson Park',d:'Night race around the sunken garden, with shades lurking on the grass.',laps:3,box:'box_jackson',music:'jackson',loop:[.5,74.7541],p:[[1024,1780],[1104,1783],[1184,1786],[1264,1789],[1344,1788],[1423,1780],[1501,1760],[1573,1726],[1636,1677],[1680,1610],[1705,1535],[1708,1455],[1686,1378],[1650,1307],[1629,1230],[1631,1151],[1655,1075],[1699,1009],[1742,941],[1764,865],[1771,785],[1770,705],[1762,626],[1745,548],[1715,474],[1665,411],[1603,362],[1534,321],[1460,291],[1380,282],[1302,296],[1230,331],[1167,379],[1093,408],[1014,417],[935,403],[864,367],[799,321],[723,295],[644,286],[564,286],[485,295],[408,319],[342,363],[293,426],[263,500],[248,578],[243,658],[248,737],[277,812],[324,876],[379,934],[418,1004],[435,1082],[430,1162],[402,1236],[355,1300],[311,1367],[287,1443],[288,1523],[311,1599],[353,1667],[411,1722],[482,1757],[561,1773],[640,1780],[720,1783],[800,1783],[880,1781],[960,1780]],z:[{g:['#26352b','#2c3d31'],o:['tree_night']}],zone:()=>0,r:['#4a4756','#524f60'],k:['#8c8378','#b98a3a'],sky:['#0d0e17','#191a2b','#2a2833'],fog:[20,20,32],dim:.86},
 gym:{n:"Moe's Gym",d:'Race through the whole club: pool, sauna, machines, free weights, cardio, change rooms and Moe\'s office.',laps:3,box:'box_gym',music:'gym',loop:[.5,59.5769],p:[[1024,1740],[1104,1745],[1183,1754],[1263,1763],[1342,1771],[1422,1772],[1501,1760],[1575,1730],[1642,1687],[1701,1633],[1748,1569],[1775,1494],[1781,1414],[1771,1335],[1751,1258],[1717,1186],[1666,1124],[1601,1078],[1533,1037],[1478,979],[1443,908],[1428,830],[1437,751],[1467,677],[1493,602],[1500,523],[1484,445],[1444,376],[1388,321],[1318,283],[1240,264],[1161,270],[1087,299],[1024,348],[976,412],[947,486],[912,557],[857,615],[787,654],[709,668],[629,668],[552,686],[482,726],[426,783],[389,853],[373,931],[378,1011],[395,1089],[391,1168],[365,1243],[321,1310],[291,1384],[284,1463],[302,1541],[340,1610],[394,1669],[458,1718],[530,1750],[609,1762],[689,1762],[769,1757],[849,1750],[928,1743]],
  z:[{s:'desk',g:['#cfc6b8','#d9d1c4'],o:['plant']},{s:'chg',g:['#dfeaf0','#cfdde6'],o:['locker']},{s:'pool',g:['#e2eef2','#d3e3ea'],o:['flamingo','plant'],w:1},{s:'sauna',g:['#b98350','#ad7845'],o:['sauna'],pl:1},{s:'mach',g:['#5b586c','#55526a'],o:['bench_press','rack']},{s:'free',g:['#2d2b36','#33313d'],o:['rack','bench_press'],sp:1},{s:'cardio',g:['#3c5f86','#42668f'],o:['treadmill']},{s:'office',g:['#8a5a6a','#926271'],o:['moedesk','plant']}],
  zone:(x,y)=>{const a=Math.min(2,x/683|0),b=Math.min(2,y/683|0);return[[5,4,3],[6,2,2],[7,0,1]][b][a]},r:['#c4544a','#cb5f55'],k:['#ffffff','#3a3658'],sky:['#d8dde8','#e6eaf2','#c3cad8'],fog:[205,212,224],dim:1},
 cards:{n:'The Card Shop',d:'You are tiny, the track is a board game, and the shelves are full of booster packs.',laps:3,box:'box_cards',music:'cards',loop:[.5,62.2959],p:[[426,1743],[493,1787],[569,1810],[648,1817],[728,1813],[807,1803],[885,1782],[955,1744],[1012,1689],[1071,1636],[1143,1601],[1222,1589],[1301,1600],[1375,1630],[1452,1648],[1532,1645],[1607,1619],[1673,1574],[1723,1512],[1752,1438],[1758,1359],[1741,1281],[1703,1211],[1662,1143],[1639,1066],[1639,987],[1662,910],[1704,843],[1749,777],[1778,703],[1784,623],[1766,546],[1729,475],[1682,410],[1629,351],[1566,302],[1493,270],[1414,260],[1335,273],[1262,303],[1198,351],[1150,414],[1122,489],[1117,569],[1130,647],[1145,726],[1143,805],[1119,881],[1075,948],[1018,1003],[951,1047],[876,1074],[797,1077],[720,1056],[648,1022],[569,1006],[490,1015],[416,1044],[353,1093],[308,1158],[282,1234],[278,1313],[291,1392],[305,1471],[322,1549],[346,1625],[383,1696]],z:[{g:['#3a2f5c','#403464'],o:['cardstack','d20','games','meeple','booster','cardtable','moecard']}],zone:()=>0,r:['#e9dcb8','#dccda4'],k:['#17121f','#f5c542'],sky:['#4a3527','#5b4231','#3a2a20'],fog:[58,44,60],dim:1},
 bank:{n:'Bay Street HQ',d:'Start on Bay Street, cut through the big marble lobby, climb over the tracks in the sky park, then raid the vault.',laps:3,box:'box_bank',music:'bank',loop:[.5,53.8333],p:[[1024,1720],[1104,1723],[1183,1731],[1263,1740],[1342,1750],[1422,1757],[1502,1758],[1580,1743],[1651,1707],[1709,1653],[1749,1584],[1768,1506],[1763,1427],[1736,1352],[1689,1287],[1646,1220],[1624,1144],[1627,1064],[1654,989],[1701,925],[1752,864],[1785,791],[1801,713],[1806,633],[1804,553],[1792,474],[1762,401],[1712,338],[1647,291],[1573,263],[1494,246],[1415,236],[1336,237],[1260,263],[1195,309],[1146,372],[1115,445],[1067,510],[1004,559],[930,588],[851,592],[774,573],[705,532],[644,481],[571,448],[492,437],[414,450],[341,482],[280,533],[237,600],[215,677],[216,757],[230,835],[263,908],[315,969],[374,1022],[419,1088],[442,1164],[441,1244],[418,1320],[384,1393],[370,1471],[378,1550],[408,1624],[456,1687],[521,1734],[596,1761],[675,1766],[755,1755],[833,1741],[912,1729]],
  z:[{s:'bay',g:['#a9a7b0','#b2b0b9'],o:['tower','streetcar','planter']},{s:'lobby',g:['#ddcfb2','#d3c4a5'],o:['turnstile','planter']},{s:'sky',g:['#5f9a55','#68a45d'],o:['planter','tree_day'],t:1},{s:'vaultz',g:['#6e4a1c','#7a5422'],o:['gold_pile']}],zone:(x,y)=>y>1300?0:y<700?2:x>1000?1:3,r:['#5a5866','#62606f'],k:['#ffffff','#8a1f33'],sky:['#f0a878','#f6c79a','#fbe0bd'],fog:[232,196,170],dim:1},
 round:{n:'Windsor Roundabout',d:'5 laps in live traffic. Nobody here knows how to merge, and the wrecks stay on the road.',laps:5,traffic:9,box:'box_round',music:'round',loop:[.5,44.1364],p:[[968,1192],[1048,1189],[1126,1207],[1198,1241],[1271,1274],[1345,1304],[1419,1335],[1498,1349],[1577,1340],[1652,1312],[1720,1269],[1772,1209],[1807,1137],[1827,1060],[1826,980],[1804,903],[1767,832],[1713,773],[1644,732],[1569,706],[1489,697],[1411,712],[1337,744],[1267,782],[1202,829],[1128,859],[1049,866],[971,849],[900,812],[831,771],[759,736],[688,700],[612,673],[533,669],[454,684],[381,716],[315,761],[264,822],[228,894],[205,971],[201,1050],[218,1129],[250,1202],[296,1268],[357,1319],[429,1355],[505,1377],[585,1381],[663,1363],[735,1328],[804,1287],[866,1236]],z:[{g:['#6aa653','#72af5b'],o:['house','tree_day','tree_day','rsign']}],zone:()=>0,r:['#55535f','#5b5966'],k:['#dfe1e8','#dfe1e8'],sky:['#6fbfec','#a0d8f5','#dff3fb'],fog:[205,230,240],dim:1}};
const rnd=s=>()=>(s=Math.imul(s^s>>>15,2246822519)+0x9e3779b9|0,((s^s>>>13)>>>0)/4294967296);
function build(id){
 const o=CO[id]; if(o.pts)return o; const P=o.p,n=P.length,raw=[];
 for(let i=0;i<n;i++){const a=P[(i+n-1)%n],b=P[i],d=P[(i+1)%n],e=P[(i+2)%n];for(let j=0;j<40;j++){const t=j/40,t2=t*t,t3=t2*t;raw.push([0,1].map(k=>.5*(2*b[k]+(d[k]-a[k])*t+(2*a[k]-5*b[k]+4*d[k]-e[k])*t2+(3*b[k]-a[k]-3*d[k]+e[k])*t3)))}}
 let L=0;const cum=[0];for(let i=0;i<raw.length;i++){const a=raw[i],b=raw[(i+1)%raw.length];L+=Math.hypot(b[0]-a[0],b[1]-a[1]);cum.push(L)}
 const N=Math.round(L/16),pts=[];let k=0;for(let i=0;i<N;i++){const s=i*L/N;while(cum[k+1]<s)k++;const u=(s-cum[k])/(cum[k+1]-cum[k]),a=raw[k],b=raw[(k+1)%raw.length];pts.push([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u])}
 const dir=pts.map((p,i)=>{const a=pts[(i+N-2)%N],b=pts[(i+2)%N];return Math.atan2(b[1]-a[1],b[0]-a[0])});
 o.pts=pts;o.dir=dir;o.N=N;o.L=L;o.step=L/N;
 const t=document.createElement('canvas');t.width=t.height=1024;const x=t.getContext('2d',{willReadFrequently:true}),r=rnd(id.length*77);
 for(let i=0;i<64;i++)for(let j=0;j<64;j++){const z=o.z[o.zone(i*32+16,j*32+16)];x.fillStyle=z.pl?z.g[j&1]:z.g[(i+j)&1];x.fillRect(i*16,j*16,16,16);
  if(z.w||z.pl||z.t){x.fillStyle='rgba(0,0,0,.1)';if(z.pl){x.fillRect(i*16,j*16,16,1);x.fillRect(i*16,j*16+8,16,1)}else if(z.w){x.fillRect(i*16,j*16,16,1);x.fillRect(i*16,j*16,1,16)}}}
 if(id==='jackson'||id==='round'||id==='gym')for(let i=0;i<5000;i++){const X=r()*512<<1,Y=r()*512<<1,z=o.z[o.zone(X*2,Y*2)];if(z.w||z.pl||id==='gym'&&!z.sp)continue;x.fillStyle=z.sp?(r()<.5?'#8d8ba0':'#c4544a'):z.g[r()*2|0];x.globalAlpha=.8;x.fillRect(X,Y,z.sp?2:4,2)}x.globalAlpha=1;
 const RR=(X,Y,w,h,f)=>{x.fillStyle=f;x.fillRect(X/2,Y/2,w/2,h/2)};
 if(id==='gym'){const pool=(X,Y,w,h)=>{RR(X-14,Y-14,w+28,h+28,'#ffffff');RR(X,Y,w,h,'#35b3dd');for(let i=1;i<w/60;i++)for(let q=0;q<h;q+=24){RR(X+i*60-3,Y+q,6,14,(q/24)&1?'#ffffff':'#c4263c')}for(let i=0;i<w*h/2600;i++)RR(X+r()*(w-30),Y+r()*h,22,4,'#9fe4f7')};pool(760,790,520,480);x.fillStyle='#fff';x.beginPath();x.arc(955,600,44,0,7);x.fill();x.fillStyle='#4fd0e8';x.beginPath();x.arc(955,600,37,0,7);x.fill();x.fillStyle='#d8f8ff';for(let i=0;i<40;i++)x.fillRect(930+r()*50|0,576+r()*48|0,2,2);
  x.fillStyle='#2a2736';for(const[X,Y,w,h]of[[678,0,10,683],[1361,0,10,683],[678,1366,10,682],[1361,1366,10,682],[0,678,2048,10],[0,1361,683,10],[1366,1361,682,10],[678,683,10,683]])x.fillRect(X/2,Y/2,w/2,h/2)}
 if(id==='cards')for(let i=0;i<46;i++){x.save();x.translate(r()*1024,r()*1024);x.rotate(r()*6.3);const b=r()<.55;x.fillStyle='#17121f';x.fillRect(-22,-31,44,62);x.fillStyle=b?'#f5c542':'#f2e3b8';x.fillRect(-20,-29,40,58);x.fillStyle=b?'#4a2a7a':['#c4544a','#3f7fb0','#4f9a5a','#b9862a'][r()*4|0];x.fillRect(-16,-25,32,b?50:28);if(b){x.fillStyle='#ffe99a';x.beginPath();x.moveTo(0,-16);x.lineTo(4,-4);x.lineTo(12,0);x.lineTo(4,4);x.lineTo(0,16);x.lineTo(-4,4);x.lineTo(-12,0);x.lineTo(-4,-4);x.fill()}else{x.fillStyle='#17121f';x.beginPath();x.arc(0,-11,8,0,7);x.fill();x.fillStyle='#8a7a5a';for(let q=0;q<3;q++)x.fillRect(-14,10+q*6,28,2)}x.restore()}
 if(id==='bank'){for(let X=1010;X<2048;X+=64)for(let Y=710;Y<1296;Y+=64){x.fillStyle='#c0ae8a';x.beginPath();x.moveTo((X+32)/2,Y/2);x.lineTo((X+64)/2,(Y+32)/2);x.lineTo((X+32)/2,(Y+64)/2);x.lineTo(X/2,(Y+32)/2);x.closePath();x.stroke();if(((X+Y)/64|0)&1){x.globalAlpha=.35;x.fill();x.globalAlpha=1}}
  for(const Y of[440,520]){RR(0,Y-30,2048,60,'#6b6270');for(let X=0;X<2048;X+=30)RR(X,Y-24,12,48,'#4a3a34');RR(0,Y-17,2048,6,'#c8ccd8');RR(0,Y+11,2048,6,'#c8ccd8')}RR(0,1700,2048,6,'#7b7986');for(const Y of[1560,1580])RR(0,Y,2048,5,'#7d7b88');RR(0,1290,2048,14,'#8a1f33');RR(0,690,2048,14,'#ffffff');RR(990,704,14,590,'#f5c542')}
 if(id==='round'){x.strokeStyle='#55535f';x.lineWidth=66;for(const[a,b,e,f]of[[1500,694,1500,0],[1500,1354,1500,2048],[1830,1024,2048,1024],[560,664,560,0],[560,1384,560,2048],[200,1024,0,1024]]){x.beginPath();x.moveTo(a/2,b/2);x.lineTo(e/2,f/2);x.stroke();x.setLineDash([10,14]);x.strokeStyle='#ffd23c';x.lineWidth=2;x.stroke();x.setLineDash([]);x.strokeStyle='#55535f';x.lineWidth=66}
  for(const[X,Y,q]of[[1500,1024,215],[560,1024,245]]){for(const[k,f]of[[1,'#4f8f42'],[.7,'#5fa34f'],[.42,'#c4263c'],[.34,'#ffd23c'],[.24,'#4f8f42'],[.12,'#c8ccd8']]){x.fillStyle=f;x.beginPath();x.arc(X/2,Y/2,q*k/2,0,7);x.fill()}}}
 x.lineJoin=x.lineCap='round';
 if(id==='jackson'){const fx=512,fy=480;for(const[a,b]of[[128,'#3d5a44'],[112,'#b04a5f'],[104,'#3d5a44'],[84,'#6b6675'],[58,'#8c8378'],[50,'#2b5f8f'],[22,'#8fd0ee'],[12,'#d8f3ff']]){x.fillStyle=b;x.beginPath();x.arc(fx,fy,a*.8,0,7);x.fill()}for(let i=0;i<300;i++){x.fillStyle=['#b98a3a','#8a5a2a','#d2a24a'][r()*3|0];x.fillRect(r()*1024|0,r()*1024|0,3,2)}}
 const pa=w=>{x.lineWidth=w;x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p[0]/2,p[1]/2):x.moveTo(p[0]/2,p[1]/2));x.closePath();x.stroke()};
 x.lineCap='butt';x.strokeStyle=o.k[0];pa(HALF+10);x.setLineDash([14,14]);x.strokeStyle=o.k[1];pa(HALF+10);x.setLineDash([]);x.strokeStyle=o.r[0];pa(HALF);x.setLineDash([24,24]);x.strokeStyle=o.r[1];pa(HALF);x.setLineDash([10,18]);x.strokeStyle='#d8d4c4';if(id!=='cards')pa(id==='round'?3:2);x.setLineDash([]);
 if(id==='cards')for(let i=0;i<N;i+=3){const p=pts[i],a=dir[i];x.save();x.translate(p[0]/2,p[1]/2);x.rotate(a);x.fillStyle=['#e8837a','#8fc7e8','#f2d56b','#93cf8a','#c9a0e0'][(i/3|0)%5];x.fillRect(-10,-HALF/2+4,20,HALF-8);x.fillStyle='#fff6dc';x.fillRect(-12,-HALF/2+4,2,HALF-8);x.restore()}
 const at=(i,f)=>{const p=pts[i%N];x.save();x.translate(p[0]/2,p[1]/2);x.rotate(dir[i%N]);f();x.restore()};
 at(6,()=>{for(let i=0;i<3;i++)for(let j=-6;j<6;j++){x.fillStyle=(i+j)&1?'#17121f':'#fff';x.fillRect(i*6,j*6.4,6,6.5)}});
 o.pads=[.2,.47,.74].map((f,i)=>({i:Math.round(f*N),o:[-28,30,0][i]}));
 for(const q of o.pads)at(q.i,()=>{x.fillStyle='#1f6fc4';x.fillRect(0,q.o/2-11,34,22);x.fillStyle='#d8f6ff';for(let k=0;k<3;k++){x.beginPath();x.moveTo(k*11+2,q.o/2-9);x.lineTo(k*11+9,q.o/2);x.lineTo(k*11+2,q.o/2+9);x.lineTo(k*11+5,q.o/2);x.fill()}});
 o.obj=[];const put=(s,i,off,k,m)=>{const p=pts[(i+N)%N],a=dir[(i+N)%N];o.obj.push({s,x:p[0]-Math.sin(a)*off,y:p[1]+Math.cos(a)*off,k,...m})};
 const free=(q,m)=>pts.every(p=>Math.hypot(p[0]-q.x,p[1]-q.y)>m);
 const edge=q=>q.x>30&&q.y>30&&q.x<2018&&q.y<2018;
 for(let i=0,w=0;i<N;i+=id==='jackson'?7:9,w++){const sd=w&1?1:-1,p=pts[i],off=sd*(136+r()*(id==='jackson'?66:50)),zl=o.z[o.zone(p[0]-Math.sin(dir[i])*off,p[1]+Math.cos(dir[i])*off)].o,s=zl[(w>>1)%zl.length],big={tower:2.5,sauna:1.9,house:2.2,streetcar:1.7,flamingo:1.5,plant:1.3}[s]||(id==='jackson'?1.9+r()*.5:1.55);put(s,i,off,big,{bob:s==='flamingo'});const q=o.obj[o.obj.length-1];if(!free(q,s==='tower'||s==='sauna'||s==='house'||s==='streetcar'?128:110)||!edge(q))o.obj.pop()}
 if(id==='jackson')for(let i=10;i<N;i+=24){const sd=(i/24|0)&1?1:-1;put('lamp',i,sd*104,1.9,{lit:1});const q=o.obj[o.obj.length-1];if(!free(q,96)){o.obj.pop();continue}const gr=x.createRadialGradient(q.x/2,q.y/2,4,q.x/2,q.y/2,62);gr.addColorStop(0,'rgba(255,226,150,.5)');gr.addColorStop(1,'rgba(255,226,150,0)');x.fillStyle=gr;x.fillRect(q.x/2-64,q.y/2-64,128,128);if(i%48<24)put('bench',i+4,sd*112,1.5)}
 if(id==='jackson')for(let i=16;i<N;i+=37){put(['shade','crawler'][(i/37|0)%2],i,((i/37|0)&1?-1:1)*118,1.5,{bob:1});if(!free(o.obj[o.obj.length-1],100))o.obj.pop()}
 if(o.z.length>1){let z0=o.zone(...pts[8]),since=0;for(let i=9;i<N;i++){const z=o.zone(...pts[i]);since++;if(z!==z0&&since>5){z0=z;since=0;put('sg_'+o.z[z].s,i+3,0,2.6,{over:1})}else if(z!==z0)z0=z}}
 if(id==='round')for(const[i,q]of[[.05,-96],[.3,96],[.52,-96],[.8,96]])put('cone',Math.round(i*N),q,1.3);
 put('arch',7,0,2.35,{over:1}); if(id==='jackson')put('gate',Math.round(N*.55),0,2.9,{over:1});
 o.boxes=[];for(const f of id==='round'?[.12,.4,.7]:[.1,.33,.58,.84])for(const q of[-48,-16,16,48]){const i=Math.round(f*N),p=pts[i],a=dir[i];o.boxes.push({x:p[0]-Math.sin(a)*q,y:p[1]+Math.cos(a)*q,i,o:q,t:0})}
 o.tex=new Uint32Array(x.getImageData(0,0,1024,1024).data.buffer);o.tc=t;
 const s=o.bg=document.createElement('canvas');s.width=1024;s.height=HZ+1;const b=s.getContext('2d');o.sky.forEach((q,i)=>{b.fillStyle=q;b.fillRect(0,i*HZ/3,1024,HZ/3+2)});
 if(id==='jackson'){b.fillStyle='#fff';for(let i=0;i<120;i++){b.globalAlpha=.3+r()*.6;b.fillRect(r()*1024|0,r()*50|0,1,1)}b.globalAlpha=1;b.fillStyle='#dfe4f5';b.beginPath();b.arc(300,24,13,0,7);b.fill();b.fillStyle='#b4bcd8';b.fillRect(294,20,5,4);b.fillRect(303,27,4,3);for(let i=0;i<1024;i+=22){const h=12+r()*20;b.fillStyle=i&2?'#14131c':'#1b1a26';b.beginPath();b.arc(i+8,HZ-h*.6,h*.8,0,7);b.fill();b.fillRect(i,HZ-h*.6,24,h)}}
 if(id==='gym')for(let i=0;i<1024;i+=64){b.fillStyle='#9fd3ee';b.fillRect(i+6,20,52,34);b.fillStyle='#d8f0fa';b.fillRect(i+6,20,52,8);b.fillStyle='#6f7c96';b.fillRect(i+31,20,2,34);b.fillRect(i,54,64,3);b.fillStyle='#fff8d8';b.fillRect(i+14,5,36,4);b.fillStyle='#c4263c';b.fillRect(i,62,64,4)}
 if(id==='cards')for(let i=0;i<1024;i+=8)for(let j=0;j<3;j++){const h=14+r()*5|0;b.fillStyle=['#c4544a','#3f7fb0','#4f9a5a','#d9a42c','#7a4fc0','#dfe5f2','#d9762b'][r()*7|0];b.fillRect(i,(j+1)*23-h,7,h);if(!i||i%64===0){b.fillStyle='#2b1d14';b.fillRect(i,0,4,HZ+1)}b.fillStyle='#7a5636';b.fillRect(i,(j+1)*23,8,3)}
 if(id==='bank'){for(let i=0;i<1024;i+=26){const h=16+r()*34|0;b.fillStyle=r()<.5?'#8a6a86':'#745a7c';b.fillRect(i,HZ-h,24,h+1);b.fillStyle='#ffe0a0';for(let q=0;q<h/3;q++)if(r()<.6)b.fillRect(i+3+(r()*6|0)*3,HZ-h+3+(r()*(h-6)|0),1,2)}b.fillStyle='#5f4a6c';b.fillRect(520,8,3,66);b.fillRect(514,24,15,6);b.fillRect(517,21,9,3);b.fillRect(521,0,1,9)}
 if(id==='round'){b.fillStyle='#fff';for(let i=0;i<14;i++){const X=r()*1024|0,Y=8+r()*26|0;b.fillRect(X,Y,34,5);b.fillRect(X+6,Y-4,18,4)}for(let i=0;i<1024;i+=20){const h=8+r()*10;b.fillStyle=i&4?'#4f8f5a':'#5b9c64';b.beginPath();b.arc(i+8,HZ-h*.5,h,0,7);b.fill();b.fillRect(i,HZ-h*.5,22,h)}}
 return o}
// ---- drawing helpers
const S=DATA.pos,made={};
// stack kart back, driver, kart front
const combo=(key,w,h,parts)=>{if(!made[key]){const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d');for(const[k,X,Y]of parts){const p=S[k];x.drawImage(atlas,p[0],p[1],p[2],p[3],X,Y,p[2],p[3])}made[key]=t}return made[key]};
const rear=(d,k,f)=>combo('r'+d+k+f,52,52,[[`rb_${k}_${f}`,0,0],[`rd_${d}_${f}`,0,k==='vape'?-7:0],[`rf_${k}_${f}`,0,0],...(k==='arsh'?[['rl_'+d,0,0]]:[])]);
const side=(d,k)=>{const[X,Y]=DATA.seat[k]||[33,59];return combo('s'+d+k,78,72,[['sb_'+k,0,0],...(d?[['d_'+d,X-30,Y-54]]:[]),...(d&&k==='eric'?[['lw_'+d,0,0]]:[]),['sf_'+k,0,0],...(d&&k==='arsh'?[['lm_'+d,0,0]]:[])])};
const blit=(t,x,y,s)=>c.drawImage(t,Math.round(x-t.width*s/2),Math.round(y-t.height*s),Math.max(1,Math.round(t.width*s)),Math.max(1,Math.round(t.height*s)));
const spr=(k,x,y,s=1,g=c)=>{const p=S[k];if(p)g.drawImage(atlas,p[0],p[1],p[2],p[3],Math.round(x-p[2]*s/2),Math.round(y-p[3]*s),Math.max(1,Math.round(p[2]*s)),Math.max(1,Math.round(p[3]*s)))};
const tint={};
const font=q=>{if(!tint[q]){const p=S.font,t=document.createElement('canvas');t.width=p[2];t.height=p[3];const x=t.getContext('2d');x.drawImage(atlas,p[0],p[1],p[2],p[3],0,0,p[2],p[3]);x.globalCompositeOperation='source-in';x.fillStyle=q;x.fillRect(0,0,p[2],p[3]);tint[q]=t}return tint[q]};
const tw=(s,k=1)=>[...s].reduce((a,q)=>a+(DATA.font[q]||[0,6])[1],0)*k;
function text(s,x,y,q='#ffffff',k=1,al=0,g=c,sh='#17121f'){s=String(s);x=Math.round(x-(al===1?tw(s,k)/2:al===2?tw(s,k):0));y=Math.round(y);for(const[col,o]of sh?[[sh,k],[q,0]]:[[q,0]]){const f=font(col);let u=x+o;for(const h of s){const m=DATA.font[h];if(m){g.drawImage(f,m[0],0,m[1],12,u,y+o,m[1]*k,12*k);u+=m[1]*k}}}}
const box=(x,y,w,h,f,b='#17121f',g=c)=>{g.fillStyle=b;g.fillRect(x,y,w,h);g.fillStyle=f;g.fillRect(x+2,y+2,w-4,h-4)};
// ---- state
let me='hammoudi',kt='hammoudi',lob=null,cid='jackson',co,mode='title',ks=[],pl,time=0,cd=0,bolts=[],npc=[],parts=[],flash=0,fly=0,black=0,done=[],msg='',msgT=0,shake=0,cutUsed=false,tick=false,roll=0;
const key={};
const CFG={cpu:'normal',items:'normal',cam:'normal',laps:'course',equal:'off',gas:'off',racers:'6'};try{Object.assign(CFG,JSON.parse(localStorage.getItem('fhgp')||'{}'))}catch(e){}
const eq=()=>CFG.equal==='on', has=(k,p)=>k.kart===p&&!eq();
const laps=()=>CFG.laps==='course'?co.laps:+CFG.laps, cam=()=>({near:78,normal:95,far:122})[CFG.cam]||95, stat=k=>eq()?[1,1,1]:ST[k.kart];
const wrap=(a)=>Math.atan2(Math.sin(a),Math.cos(a));
const FO=['zein','arsh','eric','moe','julian','adam','youssef','rooch','marko','violet','hammoudi'],FK={eric:'moe',moe:'zein',julian:'arsh'};
const place=(k,i,o)=>{const n=co.N,j=((Math.floor(i)%n)+n)%n,f=i-Math.floor(i),p=co.pts[j],q=co.pts[(j+1)%n],a=co.dir[j];k.x=p[0]+(q[0]-p[0])*f-Math.sin(a)*o;k.y=p[1]+(q[1]-p[1])*f+Math.cos(a)*o;return a};
function reset(m){
 co=build(cid);mode=m;time=0;cd=m==='race'?3.4:0;bolts=[];npc=[];parts=[];flash=0;fly=0;black=0;done=[];cutUsed=false;tick=false;msg='';msgT=0;co.boxes.forEach(b=>b.t=0);
 const o=R.map(r=>r[0]).filter(n=>n!==me).sort(()=>Math.random()-.5).slice(0,+CFG.racers-1);if(lob&&m==='race'){o.length=0;o.push(...lob)}o.splice(Math.max(0,o.length-1),0,me);
 ks=o.map((n,i)=>{const k={n,i,kart:n===me?kt:lob&&m==='race'?FK[n]||n:Math.random()<.7?n:KT[Math.random()*11|0][0],shL:-1,cpu:n!==me||m==='title',s:4-i*5+co.N*0,off:i&1?34:-34,v:0,a:0,lap:0,spin:0,boost:0,gold:0,vape:0,hair:0,blind:0,uses:1,cd:0,cut:0,item:null,iT:3+Math.random()*5,sk:.93+Math.random()*.075,lane:i&1?34:-34,drift:0,dT:0,steer:0,fin:0,hitT:0};k.a=place(k,k.s,k.off);k.prog=k.s;return k});
 pl=ks.find(k=>k.n===me);
 if(co.traffic)for(let i=0;i<co.traffic;i++)npc.push(mk((.12+.86*i/co.traffic)*co.N))}
const mk=s=>{const bus=Math.random()<.22,v={bus,img:bus?'bus':'car'+(Math.random()*3|0),s,o:Math.random()<.5?-36:36,v:bus?95:105+Math.random()*75,t:0,ln:2+Math.random()*4,x:0,y:0,a:0};v.a=place(v,s,v.o);v.lane=v.o;return v};
const puff=(x,y,s,q)=>{if(parts.length<90)parts.push({x:x+Math.random()*24-12,y:y+Math.random()*24-12,h:8+Math.random()*10,vh:26+Math.random()*30,t:.8,s,q})};
const burst=(k,s,q,n=10)=>{for(let i=0;i<n;i++)puff(k.x,k.y,s,q)};
const say=(s,t=1.6)=>{msg=s;msgT=t};
const rankOf=k=>1+ks.filter(q=>q!==k&&(q.fin&&(!k.fin||q.fin<k.fin)||!k.fin&&!q.fin&&q.prog>k.prog)).length;
const safe=k=>k.gold>0||k.vape>0; // can't be hit
const hit=(k,t=1.1)=>{if(safe(k)||k.hitT>0||k.fin)return false;if(has(k,'adam')&&k.shL!==k.lap){k.shL=k.lap;k.hitT=1;burst(k,null,'#ffe99a');if(k===pl){say('Paw block!');sfx('good')}return false}k.spin=t*(has(k,'eric')?1.35:has(k,'hammoudi')?.65:1);k.hitT=t+1.6;k.v*=.25;k.boost=0;if(k===pl){shake=.3;sfx('hit')}return true};
const POW=()=>({rare:.35,normal:1,chaos:1})[CFG.items]??1;
// odds by position: [item, weight]
const ODDS={first:{baggreen:22,capp:20,blast:16,crutch:14,hair:20,baggreen3:8},front:{bagred:17,baggreen:12,capp:12,blast:10,crutch:11,wifi:9,hair:12,capp3:9,baggreen3:8},back:{bagred:14,capp3:14,gcapp:15,ticket:14,wifi:10,bagred3:12,baggreen3:9,crutch:6,capp:6},last:{vape:32,gcapp:14,ticket:16,bagred3:14,capp3:12,wifi:8,bagred:4}};
const draw1=o=>{let q=Math.random()*Object.values(o).reduce((a,b)=>a+b);for(const k in o)if((q-=o[k])<0)return k;return Object.keys(o)[0]};
function give(k,force){if(!force&&(CFG.items==='off'||Math.random()>POW()))return;const r=rankOf(k),n=ks.length,lead=Math.max(...ks.map(q=>q.prog)),
 last=r===n&&(n>2||lead-k.prog>25); // in a 1v1 you have to be well behind to count as last
 let it=force||draw1(ODDS[last?'last':r===1?'first':r<=3?'front':'back']);k.uses=it.endsWith('3')?3:1;k.item=it.replace('3','');if(k===pl){roll=.9;sfx('box')}}
const swapF=['x','y','a','s','off','prog','lap','v','lane'];
const THROW={blast:1,bagred:1,baggreen:1,crutch:1};
// d is 1 to throw ahead, -1 to throw behind. Items you don't throw work the same either way.
function use(k,d=1){const it=k.item;if(!it||k.spin>0||cd>0||k.vape>0||k.cd>0)return;const lead=ks.filter(z=>z!==k&&!z.fin).sort((x,y)=>y.prog-x.prog)[0];
 if((it==='ticket'||it==='wifi')&&(!lead||safe(lead)||it==='ticket'&&lead.prog<k.prog)){if(k===pl)say(it==='ticket'&&lead?'You are already in first':'Nobody to use it on');return}
 k.cd=.25;if(--k.uses>0)k.iT=.7+Math.random();else{k.item=null;k.uses=1;k.iT=(CFG.items==='chaos'?1.5:4)+Math.random()*6}const a=k.a;
 if(it==='capp'){k.boost=has(k,'violet')?2.2:1.5;if(k===pl)sfx('boost')}
 if(it==='hair'){k.hair=5;const v=ks.filter(q=>q!==k&&!q.fin&&q.prog<k.prog&&!safe(q));for(const q of v)q.blind=4.5;if(k===pl){sfx('good');say(v.length?'Broccoli blocked '+(v.length===1?nm(v[0]):v.length+' karts'):'Nobody is behind you')}else if(v.includes(pl)){sfx('hair');say(nm(k)+' grew the broccoli!',2)}}
 if(it==='vape'){k.vape=3.6;k.cut=0;k.blind=0;k.drift=0;k.dT=0;if(k===pl)sfx('fly');else if(Math.abs(k.prog-pl.prog)<60)say(nm(k)+' hit the vape!')}
 if(it==='gcapp'){k.gold=6;if(k===pl)sfx('gold')}
 if(it==='blast'){bolts.push({k:'blast',s:k.prog+2*d,o:k.off,v:d>0?k.v+420:-330,t:.8,d,by:k});if(k===pl)sfx('shot')}
 if(it==='bagred'){bolts.push({k:'bagred',s:k.prog+3*d,o:k.off,v:d>0?k.v+230:-300,t:d>0?6:3,d,by:k});if(k===pl)sfx('shot')}
 if(it==='baggreen'){bolts.push({k:'baggreen',x:k.x+Math.cos(a)*36*d,y:k.y+Math.sin(a)*36*d,a:d>0?a:a+Math.PI,v:d>0?Math.max(420,k.v+190):340,t:5,n:0,age:0,prog:k.prog+2*d,by:k});if(k===pl)sfx('shot')}
 if(it==='crutch'){bolts.push({k:'crutch',s:k.prog+2*d,o:k.off,v:0,t:5,out:.75,d,by:k,got:new Set()});if(k===pl)sfx('shot')}
 if(it==='ticket'){for(const f of swapF){const q=k[f];k[f]=lead[f];lead[f]=q}for(const z of[k,lead]){z.drift=0;z.dT=0;z.hitT=Math.max(z.hitT,1.2);z.spin=0}fly=1.5;if(k===pl||lead===pl){flash=.35;sfx('fly')}say(k===pl?'Cancun! You swapped with '+nm(lead):lead===pl?nm(k)+' flew off with first!':nm(k)+' swapped with '+nm(lead),2.2)}
 if(it==='wifi'){lead.cut=2;if(lead===pl){black=1.7;sfx('off')}else if(k===pl){say(nm(lead)+': internet cut out',2);sfx('off')}}}
const nm=k=>({julian:'Julian',adam:'Adam',zein:'Zein'}[k.n]||R.find(r=>r[0]===k.n)[1]);
function near(k){const n=co.N;let b=1e9,bi=0;const g=Math.floor(k.prog);for(let d=-14;d<=14;d++){const i=((g+d)%n+n)%n,p=co.pts[i],q=(p[0]-k.x)**2+(p[1]-k.y)**2;if(q<b){b=q;bi=g+d}}const j=(bi%n+n)%n,p=co.pts[j],a=co.dir[j];k.off=-(k.x-p[0])*Math.sin(a)+(k.y-p[1])*Math.cos(a);k.prog=bi+((k.x-p[0])*Math.cos(a)+(k.y-p[1])*Math.sin(a))/co.step;return a}
function step(dt){
 time+=dt;if(msgT>0)msgT-=dt;if(shake>0)shake-=dt;if(roll>0)roll-=dt;if(black>0)black-=dt;if(flash>0)flash-=dt;if(fly>0)fly-=dt;
 if(cd>0){const b=Math.ceil(cd);cd-=dt;if(Math.ceil(cd)!==b&&mode==='race')sfx(cd<=.4?'go':'tick');if(cd>.4)return;if(cd<0)cd=0}
 for(const k of ks){
  const st=stat(k),MX=335*st[0];const wasV=k.vape>0;for(const q of['spin','boost','gold','cut','hitT','hair','blind','cd','vape'])if(k[q]>0)k[q]-=dt;
  if(wasV&&k.vape<=0){k.v=MX;k.hitT=Math.max(k.hitT,1.2);k.a=co.dir[((Math.floor(k.prog)+3)%co.N+co.N)%co.N];burst(k,'cloud',null,8)}
  if(k.vape>0&&rankOf(k)===1&&k.vape>.6)k.vape=.6; // eases off once it takes the lead
  const auto=k.cpu||k.cut>0||k.vape>0||k.fin>0;
  if(auto){if(k===pl)key.item=key.back=0;
   const ah=co.dir[((Math.floor(k.prog)+10)%co.N+co.N)%co.N],nowA=co.dir[((Math.floor(k.prog))%co.N+co.N)%co.N],turn=Math.abs(wrap(ah-nowA));
   let T=MX*k.sk*({easy:.9,normal:1,hard:1.045})[CFG.cpu]*(1-Math.min(.2,turn*.16));if(mode==='race'&&k!==pl&&!pl.fin){const d=k.prog-pl.prog;T*=1-Math.max(-.07,Math.min(.1,d*.0022))}
   if(k.boost>0)T*=1.35;if(k.gold>0)T*=1.2;if(k.blind>0&&k!==pl){T*=.9;if(Math.random()<dt*3)k.lane=(Math.random()-.5)*124}if(k.spin>0)T*=.12;if(k.cut>0)T*=k===pl?.6:.15;if(k.fin)T*=.6;if(k.vape>0){T=MX*1.75;k.v=Math.max(k.v,MX);if(Math.random()<dt*24){const b=k===pl?14:-22,e=k===pl?(Math.random()<.5?-22:22):0;puff(k.x+Math.cos(k.a)*b-Math.sin(k.a)*e,k.y+Math.sin(k.a)*b+Math.cos(k.a)*e,'cloud')}}
   k.v+=(T-k.v)*Math.min(1,dt*(k.vape>0?5:k.v<T?1.3*st[1]:3));if(Math.random()<dt*.5)k.lane=(Math.random()-.5)*96;for(const v of npc){const d=v.s-k.prog-Math.round((v.s-k.prog)/co.N)*co.N;if(d>0&&d<15&&Math.abs(v.o-k.off)<40&&k.sk>.95)k.lane=v.o>0?-44:44}
   const inn=wrap(ah-nowA)*50,want=Math.max(-56,Math.min(56,k.lane+inn));k.off+=(want-k.off)*Math.min(1,dt*1.4);k.prog+=k.v*dt/co.step;const a=place(k,k.prog,k.off);k.steer=Math.max(-1,Math.min(1,wrap(ah-a)*2));k.a=k===pl?k.a+wrap(a-k.a)*Math.min(1,dt*6):a;
   if(mode==='race'&&!k.fin&&k!==pl&&k.vape<=0){k.iT-=dt;if(k.item&&k.iT<0){if(k.item==='wifi'&&(rankOf(pl)>1||cutUsed||time<8))k.item='capp';if(k.item==='wifi')cutUsed=true;if(k.item==='ticket'&&(tick||time<14))k.item='bagred';if(k.item==='ticket')tick=true;const bh=ks.some(q=>q!==k&&k.prog-q.prog>2&&k.prog-q.prog<16),ah=ks.some(q=>q!==k&&q.prog-k.prog>0&&q.prog-k.prog<45);const u0=k.uses;use(k,THROW[k.item]&&bh&&!ah?-1:1);if(k.item&&k.uses===u0&&k.cd<=0){k.item=null;k.uses=1}}}
  }else{
   const l=key.left?1:0,r=key.right?1:0,gas=key.up||touch||CFG.gas==='on',brk=key.down;let sd=r-l;k.steer+=(sd-k.steer)*Math.min(1,dt*9);
   const off=Math.abs(k.off)>HALF+4,grip=st[2];let T=gas?MX:0;if(off&&k.boost<=0&&k.gold<=0)T*=has(k,'moe')?.86:.45;if(k.boost>0)T=MX*1.38;if(k.gold>0)T=Math.max(T,MX*1.2);if(brk)T=k.v>10?0:-70;if(k.spin>0)T=0;
   k.v+=(T-k.v)*Math.min(1,dt*(brk?2.6:k.v<T?1.15*st[1]:off?2.6:.9));
   if(key.drift&&sd&&k.v>150&&k.spin<=0){if(!k.drift)k.drift=sd;k.dT+=dt*(has(k,'youssef')?1.45:1);if(Math.random()<dt*14){if(k.kart==='julian')puff(k.x,k.y,'note');if(k.kart==='marko')puff(k.x,k.y,null,['#ffffff','#ff8fc0','#ffe05a','#8fc7e8'][Math.random()*4|0])}}else{if(k.drift&&k.dT>.7){k.boost=Math.max(k.boost,(k.dT>1.5?1:.55)*(has(k,'julian')?1.6:1));sfx('boost')}k.drift=0;k.dT=0}
   const w=(k.drift?1.05*k.drift+.95*k.steer:1.62*k.steer)*grip*Math.min(1,k.v/130);if(k.spin<=0)k.a+=w*dt*(k.v<0?-1:1);
   const sl=k.drift?-k.drift*.2:0;k.x+=Math.cos(k.a+sl)*k.v*dt;k.y+=Math.sin(k.a+sl)*k.v*dt;const ta=near(k);
   if(Math.abs(k.off)>176){const e=Math.sign(k.off)*176;place(k,k.prog,e);k.off=e;k.v*=.96;k.a+=wrap(ta-k.a)*Math.min(1,dt*4)}
   if(key.item||key.back){const d=key.back?-1:1;key.item=key.back=0;if(roll<=0)use(k,d)}
  }
  if(has(k,'arsh')&&k.spin<=0)for(const q of ks)if(q!==k){const d=q.prog-k.prog;if(d>1&&d<9&&Math.abs(q.off-k.off)<30){k.v+=dt*55;break}}
  for(const q of co.pads){const d=((k.prog-q.i)%co.N+co.N)%co.N;if(d<5&&Math.abs(k.off-q.o)<26&&k.boost<.5){k.boost=.8;if(k===pl&&mode==='race')sfx('boost')}}
  if(!k.item)for(const b of co.boxes)if(b.t<=0&&Math.hypot(b.x-k.x,b.y-k.y)<24){b.t=CFG.items==='chaos'?1:4;give(k);break}
  for(const v of npc)if(Math.hypot(v.x-k.x,v.y-k.y)<(v.bus?31:27)){if(safe(k)){if(!v.w){v.w=5;v.gone=1;burst(v,null,'#ffd23c');if(k===pl)sfx('hit')}}else{hit(k,.9);if(!k.cpu&&k.cut<=0){const d=Math.hypot(k.x-v.x,k.y-v.y)||1;k.x+=(k.x-v.x)/d*3;k.y+=(k.y-v.y)/d*3}else k.off+=(k.off>v.o?1:-1)*2}}
  const lap=Math.floor((k.prog-8)/co.N)+1;if(lap>k.lap){k.lap=lap;if(k===pl&&mode==='race'&&lap>1&&lap<=laps()){say(lap===laps()?'FINAL LAP':'LAP '+lap);sfx('lap')}}
  if(mode==='race'&&k.lap>laps()&&!k.fin){k.fin=time;done.push(k);if(k===pl){sfx('win')}}
 }
 for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++){const a=ks[i],b=ks[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d<24&&d>0){if(safe(a)&&!safe(b))hit(b);else if(safe(b)&&!safe(a))hit(a);if(a.vape>0||b.vape>0)continue;const wa=eq()?1:HV[a.kart]||1,wb=eq()?1:HV[b.kart]||1;for(const[k,s,m]of[[a,-1,(24-d)*wb/(wa+wb)],[b,1,(24-d)*wa/(wa+wb)]]){if(k.cpu||k.cut>0){const t=co.dir[((Math.floor(k.prog))%co.N+co.N)%co.N];k.off=Math.max(-66,Math.min(66,k.off+s*m*(-dx*Math.sin(t)+dy*Math.cos(t))/d))}else{k.x+=dx/d*m*s;k.y+=dy/d*m*s}}}}
 for(const b of co.boxes)if(b.t>0)b.t-=dt;
 for(const v of npc){if(v.w>0){v.w-=dt;if(!v.gone&&Math.random()<dt*7)puff(v.x,v.y,null,['#8d8d9c','#5e5e70','#ff9a3a'][Math.random()*3|0]);if(v.w<=0){Object.assign(v,mk(v.s+co.N*(.35+Math.random()*.3)));v.w=0}continue}
  v.s+=v.v*dt/co.step;v.ln-=dt;if(v.ln<0){v.ln=2.5+Math.random()*4;v.lane=-v.lane}v.o+=(v.lane-v.o)*Math.min(1,dt*1.6);v.a=place(v,v.s,v.o);
  for(const u of npc)if(u!==v&&!u.gone&&Math.hypot(u.x-v.x,u.y-v.y)<36){const near2=Math.hypot(pl.x-v.x,pl.y-v.y)<900;for(const z of[u,v]){if(!z.w){z.w=9;z.img0=z.img}}burst(v,null,'#ff9a3a',12);burst(v,null,'#5e5e70',8);if(near2&&mode==='race'){sfx('crash')}break}}
 for(const p of parts){p.t-=dt;p.h+=p.vh*dt}parts=parts.filter(p=>p.t>0);
 for(const b of bolts){b.t-=dt;
  if(b.k==='baggreen'){b.age+=dt;b.x+=Math.cos(b.a)*b.v*dt;b.y+=Math.sin(b.a)*b.v*dt;const ta=near(b);if(Math.abs(b.off)>HALF+34){const e=Math.sign(b.off);place(b,b.prog,e*(HALF+33));if(Math.sin(wrap(b.a-ta))*e>0){b.a=2*ta-b.a;b.n++;if(b.n>7)b.t=0}}}
  else if(b.k==='crutch'){b.out-=dt;if(b.out>0)b.s+=(b.by.v+430*b.d)*dt/co.step;else{if(!b.back){b.back=1;b.got.clear()}const e=b.by.prog-b.s;b.s+=(b.by.v+Math.sign(e)*430)*dt/co.step;b.o+=(b.by.off-b.o)*Math.min(1,dt*3);if(Math.abs(e)<2)b.t=0}place(b,b.s,b.o)}
  else{if(b.k==='bagred'&&b.d>0){const q=ks.filter(k=>k!==b.by&&!k.fin&&k.prog>b.s-2).sort((x,y)=>x.prog-y.prog)[0];if(q)b.o+=(q.off-b.o)*Math.min(1,dt*6)}b.s+=b.v*dt/co.step;place(b,b.s,b.o)}
  for(const v of npc)if(!v.gone&&Math.hypot(v.x-b.x,v.y-b.y)<28&&b.k!=='blast'&&b.k!=='crutch'){b.t=0;if(!v.w)v.w=7;burst(v,'bill',null,8)}
  for(const k of ks)if((k!==b.by||b.age>.6)&&!b.got?.has(k)&&Math.hypot(k.x-b.x,k.y-b.y)<(b.k==='blast'?44:28)){if(b.got)b.got.add(k);else b.t=0;if(hit(k,b.k==='blast'?.8:1.2)){burst(k,b.got||b.k==='blast'?null:'bill',b.got?'#f1ecdf':'#6fe0ff',9);if(b.by===pl&&k!==pl){say(({blast:'You soaked ',crutch:'You whacked '}[b.k]||'You bagged ')+nm(k)+'!');sfx('good')}}break}}
 bolts=bolts.filter(b=>b.t>0);
}
const img=c.createImageData(W,H-HZ),px=new Uint32Array(img.data.buffer);
function draw(){
 const ca=Math.cos(pl.a),sa=Math.sin(pl.a),CD=cam(),cx=pl.x-ca*CD,cy=pl.y-sa*CD,T=co.tex,[fr,fg,fb]=co.fog;
 const bx=((pl.a/(2*Math.PI)*1024%1024)+1024)%1024;c.drawImage(co.bg,-bx|0,0);c.drawImage(co.bg,1024-(bx|0),0);
 for(let y=0;y<H-HZ;y++){const z=CH*F/Math.max(.6,y),st=z/F;let wx=cx+ca*z-(-sa)*192*st,wy=cy+sa*z-ca*192*st;const dx=-sa*st,dy=ca*st;const f=Math.min(1,Math.max(0,(z-260)/1300)),m=(1-f)*co.dim,r0=fr*f,g0=fg*f,b0=fb*f;let o=y*W;
  for(let x=0;x<W;x++){let u=wx>>1,v=wy>>1;u=u<0?0:u>1023?1023:u;v=v<0?0:v>1023?1023:v;const q=T[v<<10|u];px[o++]=0xff000000|((q>>16&255)*m+b0)<<16|((q>>8&255)*m+g0)<<8|(q&255)*m+r0;wx+=dx;wy+=dy}}
 c.putImageData(img,0,HZ);
 const L=[],add=(x,y,f)=>{const ex=x-cx,ey=y-cy,z=ex*ca+ey*sa,s=-ex*sa+ey*ca;if(z>42&&z<1500){const X=192+s*F/z;if(X>-160&&X<W+160)L.push([z,X,HZ+CH*F/z,95/z,f])}};
 for(const o of co.obj)if(o.over||(o.x-cx)*ca+(o.y-cy)*sa>CD+4)add(o.x,o.y,(X,Y,s)=>spr(o.s,X,Y-(o.bob?Math.abs(Math.sin(time*2+o.x))*8*s:0),s*o.k));
 for(const b of co.boxes)if(b.t<=0)add(b.x,b.y,(X,Y,s)=>{const p=S[co.box],w=Math.max(.25,Math.abs(Math.cos(time*2+b.o)))*p[2]*s*1.35,h=p[3]*s*1.35,y=Y-(7+Math.sin(time*4+b.o)*2)*s;c.globalAlpha=.3;c.fillStyle='#000';c.fillRect(X-9*s,Y-2*s,18*s,3*s);c.globalAlpha=1;c.drawImage(atlas,p[0],p[1],p[2],p[3],X-w/2|0,y-h|0,Math.max(1,w|0),Math.max(1,h|0))});
 for(const v of npc)if(!v.gone)add(v.x,v.y,(X,Y,s)=>v.w>0&&!v.bus?spr('wreck',X,Y,s*1.15):spr(v.img,X+(v.w>0?Math.sin(time*30)*s:0),Y,s*(v.bus?1.35:1.2)));
 for(const p of parts)add(p.x,p.y,(X,Y,s)=>{if(p.s){if(p.s!=='cloud'||s<1.9)spr(p.s,X,Y-p.h*s,s*(p.s==='cloud'?1.5:.9))}else{c.fillStyle=p.q;const w=Math.max(2,5*s);c.fillRect(X-w/2|0,Y-p.h*s|0,w,w)}});
 for(const b of bolts)add(b.x,b.y,(X,Y,s)=>{if(b.k==='blast')for(let i=0;i<3;i++)spr('blast',X+(i-1)*9*s,Y-(8+i%2*6)*s,s*1.5);else if(b.k==='crutch'){const p=S.crutch;c.save();c.translate(X,Y-14*s);c.rotate(Math.round(time*20/.785)*.785);c.drawImage(atlas,p[0],p[1],p[2],p[3],-p[2]*s*.7,-p[3]*s*.7,p[2]*s*1.4,p[3]*s*1.4);c.restore()}else spr(b.k,X,Y-Math.abs(Math.sin(time*14))*6*s,s*1.1)});
 for(const k of ks)add(k.x,k.y,(X,Y,s)=>{
  c.globalAlpha=.35;c.fillStyle='#000';c.beginPath();c.ellipse(X,Y-2*s,22*s,5*s,0,0,7);c.fill();c.globalAlpha=1;
  let t=k===pl?k.steer+(k.drift?k.drift*.6:0):wrap(k.a-pl.a)*1.6;t=t<-.35?0:t>.35?2:1;const jy=k.spin>0?0:Math.abs(Math.sin(time*22+k.i))*(k.v>60?1:0)*s;
  if(k.gold>0){c.fillStyle=['#ffd23c','#fff6c2'][time*12&1];for(let i=0;i<7;i++){const a=time*5+i*.9;c.fillRect(X+Math.cos(a)*25*s,Y-(22+Math.sin(a*1.3)*22)*s,2,2)}}
  if(k.boost>0){c.fillStyle='#8fe0ff';for(const q of[-6,6])c.fillRect(X+(q-2)*s,Y-(6+Math.random()*2)*s,4*s,(5+Math.random()*8)*s);c.fillStyle='#fff';for(const q of[-6,6])c.fillRect(X+(q-1)*s,Y-5*s,2*s,4*s)}
  if(k.vape>0)blit(rear(k.n,'vape',t),X+Math.sin(time*40)*s,Y-5*s,s*1.25);else if(k.spin>0){const p=side(k.n,k.kart),q=time*16&3;if(q&1){const w=78*s*.8,h=72*s*.8;c.save();c.translate(X,Y);if(q===1)c.scale(-1,1);c.drawImage(p,-w/2,-h,w,h);c.restore()}else blit(rear(k.n,k.kart,q),X,Y,s)}else blit(rear(k.n,k.kart,t),X,Y-jy,s);
  if(k===pl&&k.drift){c.fillStyle=k.dT>1.5?'#ff6fae':k.dT>.7?'#ffd23c':'#ffffff';for(const q of[-17,17])for(let i=0;i<3;i++)c.fillRect(X+q+Math.random()*8-4,Y-Math.random()*8,2,2)}
  if(k.hair>0&&k.vape<=0){const q=Math.min(1,(5-k.hair)*3,k.hair*2),b=S.bighair,w=b[2]*s*(k===pl?.42:.62)*q,h=b[3]*s*(k===pl?.42:.62)*q;c.drawImage(atlas,b[0],b[1],b[2],b[3],X-w/2|0,Y-(k===pl?30:26)*s-h*.8|0,w|0,h|0)}
  if(k.cut>0&&k!==pl)spr('wifi',X,Y-52*s,Math.max(.6,s));
  if(k!==pl&&s>.5&&s<1.3&&mode==='race')text(nm(k),X,Y-(k.n==='youssef'?62:52)*s-13,'#ffffff',1,1)});
 L.sort((a,b)=>b[0]-a[0]);if(shake>0)c.translate((Math.random()*4-2)|0,0);for(const q of L)q[4](q[1],q[2],q[3]);c.setTransform(1,0,0,1,0,0);
 if(pl.boost>0&&!calm){c.fillStyle='rgba(255,255,255,.5)';for(let i=0;i<10;i++){const a=Math.random()*6.28,d=130+Math.random()*60;c.fillRect(192+Math.cos(a)*d*1.3,108+Math.sin(a)*d*.8,Math.random()*14+3,1)}}
 mode==='title'?title():hud();
 if(pl.blind>0&&mode==='race'&&!pl.fin){const q=Math.min(1,(4.5-pl.blind)*2.5,pl.blind*1.6);for(const[x,y,k,p]of[[88,8,1.05,0],[296,12,1.05,1.4],[192,-14,1.15,2.6],[60,58,.75,3.3],[318,60,.75,4.4],[186,62,.8,5.2]]){const b=S.bighair,w=b[2]*k,h=b[3]*k;c.drawImage(atlas,b[0],b[1],b[2],b[3],x-w/2+Math.sin(time*1.7+p)*6|0,y-h/2+Math.sin(time*2.3+p)*4-(1-q)*170|0,w|0,h|0)}}
 if(fly>0&&mode==='race')spr('plane',-40+(1.5-fly)*320,64-(1.5-fly)*16,1.6);
 if(flash>0&&mode==='race'&&!calm){c.globalAlpha=Math.min(1,flash*2.5);c.fillStyle='#ffffff';c.fillRect(0,0,W,H);c.globalAlpha=1}
 if(black>0&&mode==='race'){c.fillStyle='#000';c.fillRect(0,0,W,H);text('Sorry my internet cut out',192,102,'#ffffff',1,1,c,null)}
}
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
function mini(g,o,x,y,k){g.lineJoin='round';for(const[w,q]of[[5,'#17121f'],[3,'#ffffff']]){g.strokeStyle=q;g.lineWidth=w;g.beginPath();o.pts.forEach((p,i)=>i%3||(i?g.lineTo(x+p[0]*k,y+p[1]*k):g.moveTo(x+p[0]*k,y+p[1]*k)));g.closePath();g.stroke()}}
const col={hammoudi:'#c79a4b',violet:'#ffffff',rooch:'#ffd23c',youssef:'#5fae4a',moe:'#ff6fae',marko:'#8fb3d9',julian:'#ef8579',eric:'#3a78c9',adam:'#6a73e8',arsh:'#a9688f',zein:'#f5c542'};
const fmt=t=>(t/60|0)+':'+(t%60).toFixed(2).padStart(5,'0');
function hud(){
 const r=rankOf(pl),suf=['st','nd','rd'][r-1]||'th';text(r,8,176,r===1?'#ffd23c':'#ffffff',3);text(suf,30,192,'#ffffff');
 text('LAP '+Math.max(1,Math.min(laps(),pl.lap))+'/'+laps(),8,6);text(fmt(pl.fin||Math.max(0,time-3)),W-8,6,'#ffe48a',1,2);
 box(174,4,36,30,'#2b2a3a','#ffffff');const it=roll>0?Object.keys(IT)[time*14%13|0]:pl.item;if(it){const q={blast:'hose',baggreen3:'baggreen',bagred3:'bagred',capp3:'capp'}[it]||it,h=S[q][3];spr(q,192,h>28?33:30,h>28?.8:1);if(roll<=0&&pl.uses>1){c.fillStyle='#17121f';c.fillRect(212,10,20,16);text('x'+pl.uses,215,14,'#ffd23c')}};
 mini(c,co,W-62,H-64,.028);for(const k of[...ks].reverse()){c.fillStyle='#17121f';const X=W-62+k.x*.028|0,Y=H-64+k.y*.028|0,s=k===pl?3:2;c.fillRect(X-s,Y-s,s*2+1,s*2+1);c.fillStyle=k===pl?'#ff3040':col[k.n];c.fillRect(X-s+1,Y-s+1,s*2-1,s*2-1)}
 [...ks].sort((a,b)=>rankOf(a)-rankOf(b)).forEach((k,i)=>{const p=S['h_'+k.n];c.fillStyle=k===pl?'#ffd23c':'rgba(23,18,31,.65)';const st=ks.length>6?18:21;c.fillRect(6,24+i*st,22,st-1);c.drawImage(atlas,p[0],p[1],p[2],Math.min(p[3],22),7+(20-Math.min(20,p[2]))/2,25+i*st,Math.min(20,p[2]),st-3)});
 if(cd>.4)text(Math.ceil(cd-.4),192,70,'#ffd23c',4,1);else if(cd>0||time<4.2&&time>3)text('GO!',192,70,'#7fe07a',4,1);
 if(msgT>0)text(msg,192,46,'#ffffff',tw(msg)<150?2:1,1);
 if(pl.fin&&time>pl.fin+.6){const n=ks.length,h=62+n*15,y=Math.max(4,108-h/2|0);box(92,y,200,h,'#f7efe0');const o=[...ks].sort((a,b)=>rankOf(a)-rankOf(b));text(r===1?'YOU WIN!':'YOU CAME '+r+suf.toUpperCase(),192,y+5,'#c4263c',2,1,c,null);o.forEach((k,i)=>{const Y=y+32+i*15;if(k===pl){c.fillStyle='#ffd23c';c.fillRect(98,Y-2,188,15)}text(i+1+'. '+nm(k),106,Y,'#1c1830',1,0,c,null);if(k.fin)text(fmt(k.fin-3),278,Y,'#1c1830',1,2,c,null)});text('Enter or tap to race again',192,y+h-19,'#1c1830',1,1,c,null)}}
function title(){c.fillStyle='rgba(23,18,31,.35)';c.fillRect(0,0,W,58);text('FLUSH HOUR GP',192,10,'#ffd23c',3,1);text(co.n,192,44,'#ffffff',1,1);if(calm||time%1.2<.85){const s=touch?'Tap to race':'Press Enter or click to race';box(192-tw(s)/2-10|0,186,tw(s)+20,20,'#c4263c','#ffffff');text(s,192,190,'#ffffff',1,1,c,null)}}
// ---- sound
let ac,mg,src,mus=true;const bufs={};
function audio(){if(ac)return;try{ac=new(window.AudioContext||webkitAudioContext)();mg=ac.createGain();mg.gain.value=.32;mg.connect(ac.destination)}catch(e){ac=null}}
async function song(){if(!ac)return;const id=cid;if(src){try{src.stop()}catch(e){}src=null}if(!mus)return;try{bufs[id]??=await fetch(CO[id].music+'.mp3').then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b));if(id!==cid||!mus||src||mode!=='race')return;src=ac.createBufferSource();src.buffer=bufs[id];src.loop=true;[src.loopStart,src.loopEnd]=CO[id].loop;src.connect(mg);src.start(0,src.loopStart)}catch(e){console.warn('music unavailable')}}
const SF={tick:[[440,440,.12]],go:[[880,880,.35]],box:[[660,990,.08],[990,1320,.1]],boost:[[200,900,.3]],shot:[[900,250,.2]],hit:[[300,60,.35]],gold:[[523,523,.08],[659,659,.08],[784,784,.08],[1047,1047,.2]],lap:[[784,784,.1],[1047,1047,.2]],win:[[523,523,.12],[659,659,.12],[784,784,.12],[1047,1047,.4]],good:[[700,1200,.15]],off:[[500,40,.5]],crash:[[180,40,.22],[90,30,.25]],fly:[[300,1400,.5]],hair:[[160,90,.3]]};
function sfx(n){if(!ac||mode!=='race')return;let t=ac.currentTime;if(n==='boost'&&pl.kart==='julian'){for(const f of[165,247,330]){const o=ac.createOscillator(),g=ac.createGain();o.type='sawtooth';o.frequency.value=f;g.gain.setValueAtTime(.06,t);g.gain.exponentialRampToValueAtTime(.001,t+.6);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.6)}return}for(const[a,b,d]of SF[n]){const o=ac.createOscillator(),g=ac.createGain();o.type='square';o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(Math.max(30,b),t+d);g.gain.setValueAtTime(.07,t);g.gain.linearRampToValueAtTime(0,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d);t+=d}}
// ---- input
let touch=matchMedia('(pointer:coarse)').matches;
const start=()=>{audio();ac?.resume();reset('race');song();cv.focus({preventScroll:true})};
const KM={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',Space:'drift',KeyE:'item',KeyQ:'back',ShiftLeft:'item',ShiftRight:'item'};
const canGo=()=>mode==='title'||pl.fin&&time>pl.fin+1;
addEventListener('keydown',e=>{const b=e.target.closest?.('button');if(e.code==='Enter'&&!b&&canGo()){e.preventDefault();start();return}if(mode!=='race'||pl.fin||b&&(e.code==='Space'||e.code==='Enter'))return;const k=KM[e.code];if(k&&!e.ctrlKey&&!e.metaKey){e.preventDefault();if(k!=='item'&&k!=='back'||!e.repeat)key[k]=1}});
const tap=k=>k==='item'||k==='back'; // taps stay set until the race loop reads them
addEventListener('keyup',e=>{const k=KM[e.code];if(k&&!tap(k))key[k]=0});addEventListener('blur',()=>{for(const k in key)key[k]=0});
cv.addEventListener('click',()=>canGo()&&start());
for(const b of $('pad').children){const k=b.dataset.k,on=e=>{e.preventDefault();touch=true;if(canGo())start();key[k]=1},off=()=>{if(!tap(k))key[k]=0};b.addEventListener('pointerdown',on);for(const q of['pointerup','pointercancel','pointerleave'])b.addEventListener(q,off);b.addEventListener('contextmenu',e=>e.preventDefault())}
$('mus').onclick=()=>{mus=!mus;$('mus').textContent=mus?'Music on':'Music off';$('mus').setAttribute('aria-pressed',mus);audio();mode==='race'?song():0;if(!mus&&src){src.stop();src=null}};
// ---- page
const pic=(k,s)=>{const p=S[k];return`<canvas width="${p[2]}" height="${p[3]}" data-s="${k}" ${s?`style="width:${p[2]*s}px"`:''} aria-hidden="true"></canvas>`};
const pics=r=>r.querySelectorAll('canvas[data-s]').forEach(q=>{const p=S[q.dataset.s];q.getContext('2d').drawImage(atlas,p[0],p[1],p[2],p[3],0,0,p[2],p[3])});
const mark=(r,v)=>[...r.children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===v));
const toTop=()=>document.querySelector('.race').scrollIntoView({behavior:calm?'auto':'smooth'});
const LB={fr:3,fill:true};
const cvs=(d,k,s=2)=>`<canvas width="78" height="72" data-d="${d||''}" data-k="${k}" aria-hidden="true"></canvas>`;
const rides=r=>r.querySelectorAll('canvas[data-k]').forEach(q=>{const x=q.getContext('2d');x.clearRect(0,0,78,72);x.drawImage(side(q.dataset.d,q.dataset.k),0,0)});
const full=n=>R.find(r=>r[0]===n)[1],kn=k=>KT.find(q=>q[0]===k);
function setCfg(k,v){CFG[k]=v;try{localStorage.setItem('fhgp',JSON.stringify(CFG))}catch(e){}const q=$('c-'+k);if(q)q.value=v;ui();if(mode==='title')reset('title')}
function pick(d,k){if(d)me=d;if(k)kt=k;if(src){src.stop();src=null}lob=null;reset('title');ui()}
function ui(){
 mark($('ros'),me);mark($('krt'),kt);mark($('co'),cid);
 $('krt').classList.toggle('same',eq());$('eqb').setAttribute('aria-pressed',eq());$('eqb').textContent=eq()?'Equal karts: on':'Equal karts: off';
 $('ride').innerHTML=cvs(me,kt)+`<span><h3>${full(me)} in ${kn(kt)[1]}</h3>${eq()?'Same stats for everyone. Kart choice is just looks.':kn(kt)[2]}</span>`;rides($('ride'));
 const fr=FO.filter(n=>n!==me).slice(0,LB.fr),cp=FO.filter(n=>n!==me&&!fr.includes(n)).slice(0,LB.fill?7-fr.length:0),tot=1+fr.length+cp.length;
 $('slots').innerHTML=[[me,kt,'You, host'],...fr.map(n=>[n,FK[n]||n,'Player']),...cp.map(n=>[n,FK[n]||n,'CPU'])].map(q=>`<div class="${q[2]}">${cvs(q[0],q[1])}<b>${nm({n:q[0]})}</b><span>${q[2]}</span></div>`).join('')+'<div class="open"><span>Open</span></div>'.repeat(8-tot);rides($('slots'));
 $('lch').innerHTML=R.map(([n])=>`<button data-v="${n}" aria-pressed="${n===me}" ${fr.includes(n)?'disabled':''} aria-label="${full(n).replace(/"/g,'')}${fr.includes(n)?', taken':''}">${pic('h_'+n,2)}${fr.includes(n)?'<i>Taken</i>':''}</button>`).join('');pics($('lch'));
 for(const b of $('lch').children)b.onclick=()=>{pick(b.dataset.v);$('lch').querySelector(`[data-v=${me}]`)?.focus({preventScroll:true})};
 for(const b of $('fil').children)b.setAttribute('aria-pressed',(b.dataset.v==='1')===LB.fill);$('leq').setAttribute('aria-pressed',eq());$('leq').textContent=eq()?'Equal karts: on':'Equal karts: off';
 $('go').disabled=tot<2;$('go').textContent=tot<2?'Need 2 racers':tot===2?'Start 1v1':`Start ${tot} player race`;$('go').onclick=()=>{toTop();audio();ac?.resume();lob=[...fr,...cp].sort(()=>Math.random()-.5);const L=lob;reset('race');lob=L;song();cv.focus({preventScroll:true})}}
let last=0,acc=0;
function frame(t){requestAnimationFrame(frame);const d=Math.min(.1,(t-last)/1000||0);last=t;if(document.hidden)return;acc+=d;while(acc>=1/60){step(1/60);acc-=1/60}draw()}
atlas.onload=()=>{
 $('ros').innerHTML=R.map(r=>`<button data-v="${r[0]}" id="r-${r[0]}">${pic('h_'+r[0],4)}<b>${r[1]}</b></button>`).join('');
 $('krt').innerHTML=KT.map(q=>`<button data-v="${q[0]}" id="k-${q[0]}">${cvs('',q[0])}<b>${q[1]}</b><span>${q[2]}</span></button>`).join('');
 $('it').innerHTML=Object.entries(IT).map(([k,v])=>[{blast:'hose'}[k]||k,...v]).map(v=>`<div>${pic(v[0],Math.min(2.6,62/S[v[0]][2]))}<span><h3>${v[1]}</h3>${v[2]}</span></div>`).join('');
 $('co').innerHTML=Object.entries(CO).map(([k,o])=>`<button data-v="${k}" id="c-${k}"><canvas width="240" height="150" aria-hidden="true"></canvas><b>${o.n}</b><span>${o.d}</span><span class="bx">${pic(o.box,1.6)}${o.laps} laps</span></button>`).join('');
 pics(document);rides($('krt'));
 for(const b of $('co').children){const o=build(b.dataset.v),g=b.firstElementChild.getContext('2d');g.imageSmoothingEnabled=false;g.fillStyle='#17121f';g.fillRect(0,0,240,150);g.save();g.translate(120,75);g.rotate(Math.PI/2);g.drawImage(o.tc,0,0,1024,1024,-75*1.0,-120,150,240);g.restore();
  b.onclick=()=>{cid=b.dataset.v;pick();toTop();cv.focus({preventScroll:true})}}
 for(const b of $('ros').children)b.onclick=()=>pick(b.dataset.v);for(const b of $('krt').children)b.onclick=()=>pick('',b.dataset.v);
 $('eqb').onclick=$('leq').onclick=()=>setCfg('equal',eq()?'off':'on');$('now').onclick=()=>{toTop();lob=null;start()};
 $('frs').onchange=()=>{LB.fr=+$('frs').value;ui()};for(const b of $('fil').children)b.onclick=()=>{LB.fill=b.dataset.v==='1';ui()};
 for(const q of $('cfg').querySelectorAll('select')){const k=q.id.slice(2);q.value=CFG[k];if(q.selectedIndex<0){q.selectedIndex=0;CFG[k]=q.value}q.onchange=()=>{lob=null;setCfg(k,q.value)}}
 reset('title');ui();requestAnimationFrame(frame);
 window.GP={give,get s(){return{mode,time,cd,black,ks,pl,co,key,npc,bolts,CFG,laps:laps(),rank:rankOf(pl)}},step,draw,use,start,set:(a,b,k)=>{if(a)me=kt=a;if(b)cid=b;if(k)kt=k;lob=null}};
};
atlas.src='atlas.png';
}
