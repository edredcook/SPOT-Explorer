'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const tiles=require('../web/municipal_tiles.js'),map=require('../web/map.js'),d3=require('../web/vendor/d3.v7.9.0.min.js');
const TAU=2*Math.PI;

// A reference encoder for this server's tile format, using each PNG filter.
function crcTable(){const table=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0;}return table;}
const CRC=crcTable();
function chunk(type,data){const out=Buffer.alloc(12+data.length);out.writeUInt32BE(data.length,0);out.write(type,4,'latin1');data.copy(out,8);let c=0xffffffff;for(const b of out.subarray(4,8+data.length))c=CRC[(c^b)&255]^(c>>>8);out.writeUInt32BE((c^0xffffffff)>>>0,8+data.length);return out;}
function encodePNG(rows,depth,filters){
  const size=rows.length,bpp=depth/8,stride=size*bpp,raw=Buffer.alloc((stride+1)*size);
  const bytes=rows.map(row=>{const b=Buffer.alloc(stride);row.forEach((v,i)=>{if(depth===16)b.writeUInt16BE(v,i*2);else b[i]=v;});return b;});
  bytes.forEach((row,y)=>{const filter=filters[y%filters.length],prev=y?bytes[y-1]:Buffer.alloc(stride),at=y*(stride+1);raw[at]=filter;
    for(let i=0;i<stride;i++){const a=i>=bpp?row[i-bpp]:0,b=prev[i],c=i>=bpp?prev[i-bpp]:0;let p=0;
      if(filter===1)p=a;else if(filter===2)p=b;else if(filter===3)p=(a+b)>>1;else if(filter===4){const q=a+b-c,pa=Math.abs(q-a),pb=Math.abs(q-b),pc=Math.abs(q-c);p=pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
      raw[at+1+i]=(row[i]-p)&255;}});
  const header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=depth;header[9]=0;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}

test('tile zoom keeps 512 px tiles within about 15% of their native sharpness',()=>{
  for(const ratio of[1,2,3])for(let scale=50;scale<5e7;scale*=1.37){
    const z=tiles.tileZoom(scale,ratio,20),device=scale*TAU/2**z*ratio;
    if(z>0&&z<20){assert.ok(device<=512*2**.2+1e-6,`too stretched at ${scale}`);assert.ok(device>512*2**-.8-1e-6,`too small at ${scale}`);}
  }
  assert.equal(tiles.tileZoom(1e12,2,20),20);assert.equal(tiles.tileZoom(1,2,20),0);
});

test('visible tiles cover the viewport inside the country, nearest the centre first',()=>{
  const width=900,height=600,bounds=[20.26,43.62,29.72,48.27],k=3,base=map.fitBounds(bounds,width,height);
  const camera=map.cameraOf(base,{k,x:width/2-k*width/2,y:height/2-k*height/2}),z=tiles.tileZoom(camera.scale,2,20);
  const list=tiles.visibleTiles(camera,width,height,z,bounds),box=tiles.projectedBounds(bounds);
  assert.ok(list.length>0);
  for(const tile of list){
    const r=tiles.tileRect(camera,tile.z,tile.x,tile.y);
    assert.ok(r.left<width&&r.left+r.size>0&&r.top<height&&r.top+r.size>0,'tile must touch the viewport');
    const span=TAU/2**z,west=-Math.PI+tile.x*span,north=-Math.PI+tile.y*span;
    assert.ok(west<box[2]&&west+span>box[0]&&north<box[3]&&north+span>box[1],'tile must touch the country');
  }
  for(let i=1;i<list.length;i++)assert.ok(list[i].distance>=list[i-1].distance);
  // Every on-screen point of the country falls in a listed tile.
  for(const [x,y]of[[10,10],[450,300],[890,590]]){
    const lon=(x-camera.tx)/camera.scale,merc=(y-camera.ty)/camera.scale;
    if(lon<box[0]||lon>box[2]||merc<box[1]||merc>box[3])continue;
    const n=2**z,tx=Math.floor((lon+Math.PI)/TAU*n),ty=Math.floor((merc+Math.PI)/TAU*n);
    assert.ok(list.some(t=>t.x===tx&&t.y===ty),`missing tile at ${x},${y}`);
  }
  assert.deepEqual(tiles.visibleTiles(camera,width,height,z,[-80,-50,-70,-40]),[]);
});

test('dateline countries request wrapped columns but draw them beside each other',()=>{
  const bounds=[176.9,-21.0,-178.2,-12.5],box=tiles.projectedBounds(bounds),scale=3000,width=1000,height=600;
  const centre=(box[0]+box[2])/2,camera={scale,tx:width/2-centre*scale,ty:height/2-(box[1]+box[3])/2*scale},z=tiles.tileZoom(scale,1,20),n=2**z;
  const list=tiles.visibleTiles(camera,width,height,z,bounds),columns=[...new Set(list.map(t=>t.x))].sort((a,b)=>a-b);
  assert.ok(columns.some(x=>x>=n),'east of the dateline continues to the right');
  for(const tile of list){assert.ok(tile.wx>=0&&tile.wx<n);assert.equal(tile.wx,((tile.x%n)+n)%n);}
  for(let i=1;i<columns.length;i++)assert.equal(columns[i],columns[i-1]+1);
});

test('the PNG decoder reads 16-bit unit positions and 8-bit borders through every filter',async()=>{
  const size=tiles.TILE,units=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>((x*7+y*13)%600)+(x>400?60000:0)));
  const decoded=await tiles.decodePNG(encodePNG(units,16,[0,1,2,3,4]));
  assert.equal(decoded.depth,16);
  const index=tiles.decodeIndex(decoded.data,61000);
  for(const [x,y]of[[0,0],[1,0],[0,1],[511,511],[401,17],[250,300]])assert.equal(index[y*size+x],units[y][x]);
  const capped=tiles.decodeIndex(decoded.data,500);
  assert.equal(capped[0],0);assert.equal(capped[size+40],units[1][40]>500?0:units[1][40]);
  const borders=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>(x+y)%256));
  const alpha=await tiles.decodePNG(encodePNG(borders,8,[4,3,2,1,0]));
  assert.equal(alpha.depth,8);assert.equal(alpha.data[3*size+5],8);assert.equal(alpha.data[size*size-1],(511+511)%256);
  await assert.rejects(tiles.decodePNG(new Uint8Array([1,2,3,4,5,6,7,8,9]).buffer));
  await assert.rejects(tiles.decodePNG(encodePNG([[1,2],[3,4]],8,[0])));
});

test('browser colours match the server palette, legend and area/selection rules',()=>{
  const ids=['A','B','C','D','E','F','G'],rows=[{id:'A',v:0},{id:'B',v:null},{id:'C',v:-2e-14},{id:'D',v:10},{id:'E',v:5},{id:'G',v:NaN}];
  const palette=tiles.unitPalette(ids,rows,{value:row=>row.v,maximum:10,selected:'E',d3});
  const rgba=value=>[value&255,(value>>>8)&255,(value>>>16)&255,value>>>24];
  assert.equal(palette[0],0);
  assert.deepEqual(rgba(palette[1]),[229,240,232,255]);   // exact zero: first ramp colour, not grey
  assert.deepEqual(rgba(palette[2]),[205,206,205,255]);   // missing
  assert.deepEqual(rgba(palette[3]),[229,240,232,255]);   // negative residual: first ramp colour
  assert.deepEqual(rgba(palette[4]),[27,59,57,255]);      // maximum: last ramp colour
  assert.deepEqual(rgba(palette[7]),[205,206,205,255]);   // NaN is missing
  assert.equal(palette[6],0);                              // outside the selected area: transparent
  const plain=tiles.unitPalette(ids,rows,{value:row=>row.v,maximum:10,d3});
  const tinted=rgba(palette[5]),base=rgba(plain[5]);
  for(let i=0;i<3;i++)assert.equal(tinted[i],Math.round(base[i]+([233,137,54][i]-base[i])*38/255));
});

test('borders lighten coloured pixels only, and empty pixels stay transparent',()=>{
  const palette=new Uint32Array([0,((255<<24)|(0<<16)|(100<<8)|50)>>>0]),index=new Uint16Array([0,1,1,1]),border=new Uint8Array([255,0,255,128]);
  const out=tiles.colourPixels(new Uint32Array(4),index,border,palette),rgba=value=>[value&255,(value>>>8)&255,(value>>>16)&255,value>>>24];
  assert.equal(out[0],0);
  assert.deepEqual(rgba(out[1]),[50,100,0,255]);
  assert.deepEqual(rgba(out[2]),[255,255,255,255]);
  assert.deepEqual(rgba(out[3]),[50+Math.round(205*128/255),100+Math.round(155*128/255),Math.round(255*128/255),255]);
  assert.deepEqual(rgba(tiles.colourPixels(new Uint32Array(2),new Uint16Array([1,1]),null,palette)[1]),[50,100,0,255]);
});

test('world squares: a palette aligned to the tile order, and squares with nothing coloured known to be blank',()=>{
  const ids=['A','B','C'],rows=[{id:'A',v:1},{id:'X',v:10},{id:'C',v:null}];
  // aligned: rows[i] is ids[i] (the world's 50,000 units need no lookup by id)
  const palette=tiles.unitPalette(ids,rows,{value:row=>row.v,maximum:10,d3,aligned:true});
  const byId=tiles.unitPalette(ids,rows,{value:row=>row.v,maximum:10,d3});
  assert.notEqual(palette[2],0,'B takes the second row (X) by its place');assert.equal(byId[2],0,'by id, B has no row');
  assert.equal(palette[1],byId[1]);
  const info={},blank={};
  tiles.colourPixels(new Uint32Array(3),new Uint16Array([0,1,2]),null,palette,info);
  tiles.colourPixels(new Uint32Array(3),new Uint16Array([0,1,2]),null,new Uint32Array(4),blank);
  assert.equal(info.any,true);assert.equal(blank.any,false);
});

test('coverage maps say which squares a tile set has anything in',()=>{
  const bits=list=>Buffer.from(list).toString('base64');
  const covers=tiles.coverOf({coverage:[[0,0,1,1,bits([128])],[1,0,1,1,bits([128])]]});
  assert.equal(covers(0,0,0),true);assert.equal(covers(1,1,0),true);assert.equal(covers(1,0,0),false);assert.equal(covers(1,1,1),false);
  assert.equal(covers(3,4,0),true,'finer squares use their ancestor');assert.equal(covers(3,0,0),false);
  assert.equal(tiles.coverOf({}),null);
});

test('national borders: where one country\'s units meet another\'s, across a small gap, never on a coast',()=>{
  const T=tiles.TILE,N=T*T,row=(mask,y,x0,x1)=>[...mask.slice(y*T+x0,y*T+x1)].join('');
  // country A on the left (x < 200), country B from x 203: a gap of three texels; a coast below y 400 (nothing there)
  const a=new Uint16Array(N),b=new Uint16Array(N);
  for(let y=0;y<400;y++)for(let x=0;x<T;x++){if(x<200)a[y*T+x]=1;if(x>=203)b[y*T+x]=1;}
  const m=tiles.nations(a,null,[b]);
  assert.equal(row(m,100,197,204),'0122200','A\'s edge, a lighter texel in from it, and the two gap texels nearest it');
  assert.equal(m[399*T+100],0,'a coast (no other country beyond it) gets no line');
  assert.equal(tiles.nations(a,null,[]),null,'no other country\'s squares: no national borders');
  const far=new Uint16Array(N);for(let y=0;y<T;y++)for(let x=206;x<T;x++)far[y*T+x]=1;
  assert.equal(tiles.nations(a,null,[far]),null,'more than five texels away is not a border');
  // the world's squares: units of two countries side by side (units 1, 2 in country 1, unit 3 in country 2)
  const w=new Uint16Array(N);for(let y=0;y<T;y++)for(let x=0;x<T;x++)w[y*T+x]=x<100?1:x<200?2:3;
  const countryOf=tiles.countriesOf({ids:['P.1','P.2','Q.1'],countries:[['P',0,2],['Q',2,1]]});
  assert.deepEqual([...countryOf],[0,1,1,2]);
  const wm=tiles.nations(w,countryOf,null);
  assert.equal(row(wm,5,97,103),'000000','no national line between two units of one country');
  assert.equal(row(wm,5,197,203),'012210','one texel each side between countries, a lighter one further in');
  assert.equal(tiles.countriesOf({ids:['A']}),null,'a country\'s own tile set has no countries list');
  // inked over the colours; in the gap too, except in the world's squares (bare false), where an uncoloured unit is another layer's
  const palette=new Uint32Array([0,((255<<24)|(200<<16)|(200<<8)|200)>>>0]),rgba=v=>[v&255,(v>>>8)&255,(v>>>16)&255,v>>>24];
  const out=tiles.colourPixels(new Uint32Array(4),new Uint16Array([1,1,0,0]),null,palette,null,new Uint8Array([0,2,2,1]));
  assert.deepEqual(rgba(out[0]),[200,200,200,255]);
  assert.deepEqual(rgba(out[1]),[200*.2+38*.8|0,200*.2+48*.8|0,200*.2+61*.8|0,255]);
  assert.deepEqual(rgba(out[2]),[38,48,61,204],'the gap is inked');
  assert.equal(out[3],0,'a lighter texel needs a unit under it');
  assert.equal(tiles.colourPixels(new Uint32Array(1),new Uint16Array([0]),null,palette,null,new Uint8Array([2]),false)[0],0);
});
