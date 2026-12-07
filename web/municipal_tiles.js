'use strict';
// Municipal map tiles: web-map style squares that stay on screen while new ones
// load. Unit tiles carry only which native unit owns each pixel; this layer
// colours them from the released values already in the page, so every metric
// and statistic shares one cached tile set. No municipal vectors are fetched.
(function () {
  const TAU=2*Math.PI,RAD=Math.PI/180,TILE=512;
  const RAMP=['#e5f0e8','#a4d7cb','#4bafa9','#237d7d','#1B3B39'],MISSING=[205,206,205],SELECTED=[233,137,54],SELECTED_ALPHA=38/255;
  const finite=value=>typeof value==='number'&&Number.isFinite(value);
  const mercatorY=latitude=>-Math.log(Math.tan(Math.PI/4+Math.max(-85.05112878,Math.min(85.05112878,latitude))*RAD/2));
  const pack=(r,g,b,a=255)=>((a<<24)|(b<<16)|(g<<8)|r)>>>0;
  const tileKey=(z,x,y)=>z+'/'+x+'/'+y;

  // Tile level for a camera (CSS px per radian): a 512 px tile is never
  // stretched more than about 15% on this screen, so edges stay sharp.
  function tileZoom(scale,pixelRatio,maxZoom) {
    const level=Math.log2(scale*TAU*Math.max(1,pixelRatio||1)/TILE);
    return Math.max(0,Math.min(maxZoom,Math.ceil(level-.2)));
  }
  function tileRect(camera,z,x,y) {
    const span=TAU/2**z;
    return {left:camera.tx+camera.scale*(-Math.PI+x*span),top:camera.ty+camera.scale*(-Math.PI+y*span),size:camera.scale*span};
  }
  function projectedBounds(bounds) {
    if(!Array.isArray(bounds)||bounds.length!==4||!bounds.every(finite))return null;
    const [west,south,rawEast,north]=bounds,east=rawEast<west?rawEast+360:rawEast;
    return [west*RAD,mercatorY(north),east*RAD,mercatorY(south)];
  }
  // Tiles covering both the viewport and the country/area, including world
  // copies across the dateline. x is the on-screen column; wx is the column
  // to request (wrapped into the world). Nearest the centre first.
  function visibleTiles(camera,width,height,z,bounds) {
    const n=2**z,span=TAU/n,box=projectedBounds(bounds)||[-Math.PI,-Math.PI,Math.PI,Math.PI];
    const view=[-camera.tx/camera.scale,-camera.ty/camera.scale,(width-camera.tx)/camera.scale,(height-camera.ty)/camera.scale];
    const top=Math.max(view[1],box[1]),bottom=Math.min(view[3],box[3]);
    if(!(bottom>top))return [];
    const y0=Math.max(0,Math.floor((top+Math.PI)/span)),y1=Math.min(n-1,Math.ceil((bottom+Math.PI)/span)-1),tiles=[],seen=new Set();
    for(let copy=Math.floor((view[0]-box[2])/TAU);copy<=Math.ceil((view[2]-box[0])/TAU);copy++){
      const left=Math.max(view[0],box[0]+copy*TAU),right=Math.min(view[2],box[2]+copy*TAU);
      if(!(right>left))continue;
      const x0=Math.floor((left+Math.PI)/span),x1=Math.ceil((right+Math.PI)/span)-1;
      for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const key=tileKey(z,x,y);if(seen.has(key))continue;seen.add(key);tiles.push({z,x,y,wx:((x%n)+n)%n});}
    }
    const cx=width/2,cy=height/2;
    return tiles.map(tile=>{const r=tileRect(camera,z,tile.x,tile.y);return {...tile,distance:Math.hypot(r.left+r.size/2-cx,r.top+r.size/2-cy)};}).sort((a,b)=>a.distance-b.distance);
  }
  // Minimal decoder for this server's own greyscale tiles. Reading the PNG
  // numbers directly avoids canvas read-back, which privacy protections may
  // perturb; a perturbed unit position would colour the wrong municipality.
  async function inflate(bytes) {
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function decodePNG(buffer) {
    const bytes=new Uint8Array(buffer),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),signature=[137,80,78,71,13,10,26,10];
    if(bytes.length<8||signature.some((value,i)=>bytes[i]!==value))throw Error('Unexpected map tile format.');
    let offset=8,width=0,height=0,depth=0,type=-1;const parts=[];
    while(offset+12<=bytes.length){
      const length=view.getUint32(offset),name=String.fromCharCode(...bytes.subarray(offset+4,offset+8)),start=offset+8;
      if(start+length+4>bytes.length)throw Error('Truncated map tile.');
      if(name==='IHDR'){width=view.getUint32(start);height=view.getUint32(start+4);depth=bytes[start+8];type=bytes[start+9];if(bytes[start+10]||bytes[start+11]||bytes[start+12])throw Error('Unexpected map tile format.');}
      else if(name==='IDAT')parts.push(bytes.subarray(start,start+length));
      else if(name==='IEND')break;
      offset=start+length+4;
    }
    if(type!==0||(depth!==8&&depth!==16)||width!==TILE||height!==TILE||!parts.length)throw Error('Unexpected map tile format.');
    const joined=new Uint8Array(parts.reduce((sum,part)=>sum+part.length,0));let at=0;for(const part of parts){joined.set(part,at);at+=part.length;}
    const raw=await inflate(joined),bpp=depth/8,stride=width*bpp,out=new Uint8Array(stride*height);
    if(raw.length<(stride+1)*height)throw Error('Truncated map tile.');
    for(let y=0;y<height;y++){
      const filter=raw[y*(stride+1)],source=y*(stride+1)+1,row=y*stride,previous=row-stride;
      if(filter>4)throw Error('Unexpected map tile format.');
      for(let i=0;i<stride;i++){
        const x=raw[source+i],a=i>=bpp?out[row+i-bpp]:0,b=y?out[previous+i]:0,c=y&&i>=bpp?out[previous+i-bpp]:0;
        let predictor=0;
        if(filter===1)predictor=a;else if(filter===2)predictor=b;else if(filter===3)predictor=(a+b)>>1;
        else if(filter===4){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);predictor=pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
        out[row+i]=(x+predictor)&255;
      }
    }
    return {width,height,depth,data:out};
  }
  // 16-bit big-endian unit positions; anything beyond the ID list is no unit.
  function decodeIndex(data,count) {
    const output=new Uint16Array(data.length/2);
    for(let i=0,j=0;i<output.length;i++,j+=2){const value=(data[j]<<8)|data[j+1];output[i]=value<=count?value:0;}
    return output;
  }
  // Same colours as the server renderer and legend: log1p scale on the
  // released value, zero at the start of the ramp, missing grey, units outside the
  // selected area transparent. The selected unit (or each unit in a Set of
  // selected ids, such as places chosen to compare) gets a tint.
  function unitColour(value,maximum,ramp,rgb) {
    if(!finite(value))return MISSING;
    const fraction=finite(maximum)&&maximum>0?Math.log1p(Math.max(value,0)/maximum*100)/Math.log(101):0;
    const colour=rgb(ramp(Math.max(0,Math.min(1,fraction))));
    return [colour.r,colour.g,colour.b];
  }
  // options.aligned: rows[i] is ids[i]'s row (the world's 50,000), so no lookup is built.
  function unitPalette(ids,rows,options) {
    const palette=new Uint32Array(ids.length+1),byId=options.aligned?null:new Map(rows.map(row=>[row.id,row])),ramp=options.d3.interpolateRgbBasis(RAMP);
    ids.forEach((id,index)=>{
      const row=byId?byId.get(id):rows[index];if(!row)return;
      // A caller may supply its own colour (for example the site's scale);
      // otherwise the server renderer's log1p ramp is used.
      let colour=options.colour?options.colour(row):unitColour(options.value(row),options.maximum,ramp,options.d3.rgb);
      if(!colour)return;
      const tint=options.selectedColour||SELECTED;
      if(options.selected instanceof Set?options.selected.has(id):id===options.selected)colour=colour.map((channel,i)=>Math.round(channel+(tint[i]-channel)*SELECTED_ALPHA));
      palette[index+1]=pack(...colour);
    });
    return palette;
  }
  // National borders, drawn by the municipal squares themselves so they lie
  // exactly on the units' edges (the countries' outlines are another map's,
  // and drift off them close in; Ed, 7 Dec 2026). In the world's squares,
  // where a unit meets another country's (countryOf: each unit's country); in a
  // country's own, where its units meet a unit in another country's square of
  // the same place (others: their unit tiles). Two countries' shapes are
  // simplified apart, so they can be a few texels apart (or overlap): a unit
  // meeting the other country across a gap of up to NATION_GAP texels counts
  // too, and in a country's own squares the gap's texels nearest it are inked,
  // so the line has no hole. A coast (no other country beyond it) gets none.
  // Returns a mask, or null: 2 on the line (over a unit or in a gap), 1 for
  // the unit's next texel in, drawn lighter, so the line reads at any size.
  const NATION_INK=[38,48,61],NATION_ALPHA=.8,NATION_GAP=5,NATION_FILL=2;
  function nations(index,countryOf,others) {
    if(!countryOf&&!(others&&others.length))return null;
    const out=new Uint8Array(TILE*TILE),land=j=>{for(const o of others)if(o[j])return true;return false;},DX=[-1,1,0,0],DY=[0,0,-1,1],last=TILE-1;
    let any=false;
    for(let y=0,i=0;y<TILE;y++)for(let x=0;x<TILE;x++,i++){
      const u=index[i];if(!u)continue;
      // most texels are inside their unit: nothing to look for
      if(x>0&&x<last&&y>0&&y<last&&index[i-1]===u&&index[i+1]===u&&index[i-TILE]===u&&index[i+TILE]===u)continue;
      const cu=countryOf?countryOf[u]:0;
      for(let d=0;d<4;d++){
        const dx=DX[d],dy=DY[d],step=dy*TILE+dx;
        for(let k=1,X=x+dx,Y=y+dy,j=i+step;k<=NATION_GAP;k++,X+=dx,Y+=dy,j+=step){
          if(X<0||Y<0||X>=TILE||Y>=TILE)break;
          const v=index[j];
          if(countryOf?v&&countryOf[v]===cu:v)break; // the same country again: no border this way
          if(countryOf?!v:!land(j))continue; // a gap: look further
          out[i]=2;any=true;
          if(!countryOf)for(let g=1;g<Math.min(k,NATION_FILL+1);g++)out[i+step*g]=2;
          const X0=x-dx,Y0=y-dy,i0=i-step;
          if(X0>=0&&Y0>=0&&X0<TILE&&Y0<TILE&&index[i0]&&(!countryOf||countryOf[index[i0]]===cu)&&!out[i0])out[i0]=1;
          break;
        }
      }
    }
    return any?out:null;
  }
  // Each unit's country in a tile set holding several (the world's: its
  // countries list of [country, first position - 1, count]), or null.
  function countriesOf(tileset) {
    if(!Array.isArray(tileset?.countries)||!Array.isArray(tileset.ids))return null;
    const out=new Uint16Array(tileset.ids.length+1);
    tileset.countries.forEach(([,first,count],k)=>out.fill(k+1,first+1,first+1+count));
    return out;
  }

  // Borders are white with antialiased coverage, drawn only over coloured units.
  // info, if given, gets any: whether any pixel is coloured. nation (nations())
  // inks national borders over the colours, and in the gaps beside them unless
  // bare is false (the world's squares, where uncoloured units are drawn by
  // their country's own squares).
  function colourPixels(output,index,border,palette,info,nation,bare=true) {
    let any=false;
    const ink=pack(NATION_INK[0],NATION_INK[1],NATION_INK[2],NATION_ALPHA*255|0);
    for(let i=0;i<index.length;i++){
      const colour=palette[index[i]],n=nation?nation[i]:0;
      if(!colour){output[i]=n===2&&bare?ink:0;if(output[i])any=true;continue;}
      any=true;
      if(n){const k=NATION_ALPHA*n/2;output[i]=pack((colour&255)*(1-k)+NATION_INK[0]*k|0,((colour>>>8)&255)*(1-k)+NATION_INK[1]*k|0,((colour>>>16)&255)*(1-k)+NATION_INK[2]*k|0);continue;}
      const a=border?border[i]:0;
      if(!a){output[i]=colour;continue;}
      const r=colour&255,g=(colour>>>8)&255,b=(colour>>>16)&255;
      output[i]=pack(r+((255-r)*a+127)/255|0,g+((255-g)*a+127)/255|0,b+((255-b)*a+127)/255|0);
    }
    if(info)info.any=any;
    return output;
  }

  // A tile set's coverage map (municipal_tiles.coverage) as covers(z, x, y):
  // squares outside it hold nothing and are not asked for. Squares finer than
  // its last level use their ancestor. Null when the tile set has none.
  function coverOf(tileset) {
    if(!Array.isArray(tileset?.coverage)||!tileset.coverage.length||typeof atob!=='function')return null;
    const levels=tileset.coverage.map(([x0,y0,cols,rows,b64])=>{const text=atob(b64),bits=new Uint8Array(text.length);for(let i=0;i<text.length;i++)bits[i]=text.charCodeAt(i);return {x0,y0,cols,rows,bits};});
    const top=levels.length-1;
    return (z,x,y)=>{
      if(z>top){const d=z-top;x=Math.floor(x/2**d);y=Math.floor(y/2**d);z=top;}
      const c=levels[z],n=2**z,i=((x-c.x0)%n+n)%n,j=y-c.y0;
      if(i>=c.cols||j<0||j>=c.rows)return false;
      const k=j*c.cols+i;return Boolean(c.bits[k>>3]&(128>>(k&7)));
    };
  }

  // One canvas for the chosen country's tile set and, drawn beneath it, those
  // of neighbouring countries in view (setNeighbours), each with its own
  // palette, over the world's (setWorld: every country in one set of squares,
  // up to its last zoom, then stretched). A country whose own squares are all
  // drawn is left out of the world's colours, so its coarser world coastline
  // never shows beside its own. The chosen country's squares mark the map busy
  // (the world's when no country is chosen): the rest fill in as they arrive.
  function create(options) {
    const doc=options.document||document,canvas=doc.createElement('canvas');
    canvas.className='municipal-tiles';canvas.setAttribute('aria-hidden','true');options.container.append(canvas);
    const context=canvas.getContext('2d'),limit=options.concurrency||8;
    const layer=key=>({key,tileset:null,covers:null,palette:null,paletteVersion:0,selected:0,tiles:new Map(),outlines:new Map(),fetchZoom:null,zoomTimer:null});
    const main=layer(''),others=new Map(),world=layer('WLD');
    // The world's palette as given, and the countries left out of it (their own squares are drawn).
    let worldBase=null,worldMasked='',worldCountries=null;
    let frame=null,inFlight=0,destroyed=false,idle=false,clock=0;
    // Drawn in this order, so the chosen country is on top; picked the other way round.
    const layers=()=>[world,...others.values(),main];

    function view(L){
      const v=options.view();if(!L.tileset||!v||!v.width||!v.height)return null;
      const ratio=window.devicePixelRatio||1,z=tileZoom(v.camera.scale,ratio,L.tileset.max_zoom);
      return {...v,ratio,z,list:visibleTiles(v.camera,v.width,v.height,z,L===main&&v.bounds||L.tileset.bounds)};
    }
    async function blob(L,url,signal){
      const response=await fetch(url,{signal,headers:{Accept:'image/png'}});
      if(response.status===204)return null;
      if(response.status===404){options.onStale?.(L.key);throw Error('Map tiles changed on the server.');}
      if(!response.ok)throw Error('Municipal shading could not be loaded.');
      return response.blob();
    }
    async function decoded(data,depth){const image=await decodePNG(await data.arrayBuffer());if(image.depth!==depth)throw Error('Unexpected map tile format.');return image.data;}
    function start(L,entry){
      const controller=new AbortController(),path=entry.z+'/'+entry.wx+'/'+entry.y+'.png',tileset=L.tileset;
      entry.state='loading';entry.controller=controller;inFlight++;
      const loading=entry.unit
        ?blob(L,tileset.path+'/outline/'+entry.unit+'/'+path,controller.signal).then(async data=>{if(!data)return null;return createImageBitmap(data);}).then(bitmap=>{entry.bitmap=bitmap;entry.state=bitmap?'ready':'empty';})
        :Promise.all([blob(L,tileset.path+'/units/'+path,controller.signal),blob(L,tileset.path+'/borders/'+path,controller.signal)]).then(async([units,borders])=>{
          if(!units){entry.state='empty';return;}
          const [index,border]=await Promise.all([decoded(units,16),borders?decoded(borders,8):null]);
          if(controller.signal.aborted)throw new DOMException('Superseded map tile','AbortError');
          entry.index=decodeIndex(index,tileset.ids.length);entry.border=border;entry.coloured=-1;entry.nation=undefined;entry.state='ready';
          if(L!==world)renation(L,tileKey(entry.z,entry.wx,entry.y));
        });
      loading.catch(error=>{if(controller.signal.aborted||error.name==='AbortError'){entry.state='aborted';return;}entry.state='error';entry.retry=Date.now()+4000;if(L===main)options.onError?.(error);})
        .finally(()=>{inFlight--;if(entry.controller===controller)entry.controller=null;if(!destroyed){invalidate();pump();}});
    }
    function wanted(entry){return entry.state===undefined||entry.state==='aborted'||(entry.state==='error'&&Date.now()>entry.retry);}
    // The chosen country's squares first, then each neighbour's, then the
    // world's, nearest the centre first. Squares the coverage map rules out are empty.
    function pump(){
      for(const L of [main,...others.values(),world]){
        const current=view(L);if(!current||L.fetchZoom===null)continue;
        const jobs=[];
        for(const t of current.list){if(t.z!==L.fetchZoom)continue;const key=tileKey(t.z,t.wx,t.y);let entry=L.tiles.get(key);if(!entry){entry={z:t.z,wx:t.wx,y:t.y};if(L.covers&&!L.covers(t.z,t.wx,t.y))entry.state='empty';L.tiles.set(key,entry);}if(wanted(entry))jobs.push(entry);}
        if(L.selected)for(const t of current.list){
          if(t.z!==L.fetchZoom||L.tiles.get(tileKey(t.z,t.wx,t.y))?.state!=='ready')continue;
          const key=L.selected+':'+tileKey(t.z,t.wx,t.y);let entry=L.outlines.get(key);if(!entry){entry={z:t.z,wx:t.wx,y:t.y,unit:L.selected};L.outlines.set(key,entry);}if(wanted(entry))jobs.push(entry);
        }
        for(const entry of jobs){if(inFlight>=limit)return;start(L,entry);}
      }
    }
    function retarget(L,current){
      // Pans fetch at once; zoom changes wait until the wheel or pinch settles,
      // so intermediate levels are not requested. Loaded tiles keep showing.
      if(L.fetchZoom===current.z){clearTimeout(L.zoomTimer);L.zoomTimer=null;return;}
      if(L.fetchZoom===null){L.fetchZoom=current.z;return;}
      clearTimeout(L.zoomTimer);L.zoomTimer=setTimeout(()=>{L.zoomTimer=null;const latest=view(L);if(latest){L.fetchZoom=latest.z;cancelUnwanted(L,latest);pump();invalidate();}},140);
    }
    function cancelUnwanted(L,current){
      const keep=new Set(current.list.map(t=>tileKey(t.z,t.wx,t.y)));
      for(const map of [L.tiles,L.outlines])for(const [key,entry]of map){const tile=entry.unit?key.slice(key.indexOf(':')+1):key;if(entry.state==='loading'&&(!keep.has(tile)||entry.z!==L.fetchZoom||(entry.unit&&entry.unit!==L.selected)))entry.controller?.abort();}
    }
    // A square's national borders (nations()): the world's from its own units,
    // a country's from the other countries' squares of the same place, worked
    // out again when one of those arrives or its country goes.
    function nationOf(L,entry){
      if(options.nations===false)return null;
      if(entry.nation===undefined){
        const key=tileKey(entry.z,entry.wx,entry.y);
        entry.nation=L===world?nations(entry.index,worldCountries,null)
          :nations(entry.index,null,[main,...others.values()].filter(M=>M!==L&&M.tileset).map(M=>M.tiles.get(key)).filter(e=>e?.state==='ready').map(e=>e.index));
      }
      return entry.nation;
    }
    function renation(except,key){for(const L of [main,...others.values()]){if(L===except)continue;for(const [k,entry]of L.tiles)if((key===undefined||k===key)&&entry.nation!==undefined){entry.nation=undefined;entry.coloured=-1;}}}
    function colour(L,entry){
      if(entry.coloured===L.paletteVersion)return;
      if(!entry.canvas){entry.canvas=doc.createElement('canvas');entry.canvas.width=entry.canvas.height=TILE;}
      const target=entry.canvas.getContext('2d'),image=target.createImageData(TILE,TILE);
      // A square with nothing coloured (the world's, where every country has its own squares) is not drawn.
      const info={};colourPixels(new Uint32Array(image.data.buffer),entry.index,entry.border,L.palette,info,nationOf(L,entry),L!==world);entry.blank=!info.any;
      target.putImageData(image,0,0);entry.coloured=L.paletteVersion;
    }
    function blit(source,sx,sy,size,rect,ratio){
      if(!source)return;
      // Snap to device pixels so neighbouring tiles share exact edges.
      const x0=Math.round(rect.left*ratio),y0=Math.round(rect.top*ratio),x1=Math.round((rect.left+rect.size)*ratio),y1=Math.round((rect.top+rect.size)*ratio);
      if(x1<=0||y1<=0||x0>=canvas.width||y0>=canvas.height||x1<=x0||y1<=y0)return;
      context.drawImage(source,sx,sy,size,size,x0,y0,x1-x0,y1-y0);
    }
    function sourceOf(L,entry,isOutline){if(isOutline)return entry.bitmap;colour(L,entry);return entry.blank?null:entry.canvas;}
    function paintLayer(L,current,map,prefix,isOutline){
      let complete=true;
      for(const t of current.list){
        const rect=tileRect(current.camera,t.z,t.x,t.y),entry=map.get(prefix+tileKey(t.z,t.wx,t.y));
        if(entry?.state==='ready'){entry.used=clock;blit(sourceOf(L,entry,isOutline),0,0,TILE,rect,current.ratio);continue;}
        if(entry?.state==='empty'){entry.used=clock;continue;}
        if(!isOutline||L.tiles.get(tileKey(t.z,t.wx,t.y))?.state==='ready')complete=false;
        // Until this square arrives, show the nearest loaded coarser square
        // (cropped to this square), else any loaded finer squares inside it.
        let drawn=false;
        for(let dz=1;dz<=Math.min(t.z,8)&&!drawn;dz++){
          const f=2**dz,ax=Math.floor(t.x/f),ay=Math.floor(t.y/f),n=2**(t.z-dz),ancestor=map.get(prefix+tileKey(t.z-dz,((ax%n)+n)%n,ay));
          if(ancestor?.state==='empty'){ancestor.used=clock;drawn=true;}
          else if(ancestor?.state==='ready'){ancestor.used=clock;const size=TILE/f;blit(sourceOf(L,ancestor,isOutline),(t.x-ax*f)*size,(t.y-ay*f)*size,size,rect,current.ratio);drawn=true;}
        }
        if(!drawn&&t.z<L.tileset.max_zoom)for(let i=0;i<2;i++)for(let j=0;j<2;j++){
          const child=map.get(prefix+tileKey(t.z+1,(t.wx*2+i)%(2**(t.z+1)),t.y*2+j));
          if(child?.state==='ready'){child.used=clock;blit(sourceOf(L,child,isOutline),0,0,TILE,{left:rect.left+i*rect.size/2,top:rect.top+j*rect.size/2,size:rect.size/2},current.ratio);}
        }
      }
      return complete;
    }
    // Squares kept for going back: fewer for a neighbour than for the chosen country or the world.
    function prune(L,current){
      const cap=Math.max(L===main||L===world?64:16,current.list.length*2);
      for(const map of [L.tiles,L.outlines]){
        if(map.size<=cap)continue;
        const old=[...map].filter(([,entry])=>entry.used!==clock&&entry.state!=='loading').sort((a,b)=>(a[1].used||0)-(b[1].used||0));
        for(const [key,entry]of old.slice(0,map.size-cap)){entry.bitmap?.close?.();map.delete(key);}
      }
    }
    function draw(){
      frame=null;if(destroyed)return;
      const ratio=window.devicePixelRatio||1,v=options.view(),width=Math.max(1,Math.round((v?.width||1)*ratio)),height=Math.max(1,Math.round((v?.height||1)*ratio));
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      context.setTransform(1,0,0,1,0,0);context.clearRect(0,0,canvas.width,canvas.height);
      clock++;context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
      let ready=false;const own=[];
      for(const L of layers()){
        const current=view(L);if(!current||!L.palette)continue;
        const complete=paintLayer(L,current,L.tiles,'',false);
        const outlined=L.selected?paintLayer(L,current,L.outlines,L.selected+':',true):true;
        prune(L,current);
        const done=complete&&outlined&&current.z===L.fetchZoom;
        // Once a country's own squares have all been drawn it stays out of the
        // world's colours (its own coarser squares fill in while it zooms), so
        // the world's squares are not recoloured at every zoom.
        if(done)L.drawn=true;
        if(L!==world&&L.drawn&&L.tileset?.country)own.push(L.tileset.country);
        if(L===(main.tileset?main:world))ready=done;
      }
      maskWorld(own);
      if(!(main.tileset?main:world).tileset||!(main.tileset?main:world).palette)return;
      if(ready&&!idle){idle=true;options.onIdle?.();}
      else if(!ready)idle=false;
    }
    // The world's colours without the countries whose own squares are all
    // drawn: the next frame recolours the world's squares in view.
    function maskWorld(own){
      const key=own.sort().join();
      if(key===worldMasked||!worldBase||!world.tileset)return;
      worldMasked=key;
      const out=key?worldBase.slice():worldBase,skip=new Set(own);
      if(key)for(const [country,first,count]of world.tileset.countries||[])if(skip.has(country))out.fill(0,first+1,first+1+count);
      world.palette=out;world.paletteVersion++;invalidate();
    }
    function invalidate(){if(frame===null&&!destroyed)frame=requestAnimationFrame(draw);}
    function update(){
      for(const L of layers()){const current=view(L);if(!current)continue;retarget(L,current);if(L.fetchZoom===current.z)cancelUnwanted(L,current);}
      pump();invalidate();
    }
    function setLayerTileset(L,next){reset(L);L.tileset=next?.available?next:null;L.covers=coverOf(L.tileset);}
    function reset(L){for(const map of [L.tiles,L.outlines]){for(const entry of map.values()){entry.controller?.abort();entry.bitmap?.close?.();}map.clear();}L.fetchZoom=null;L.drawn=false;clearTimeout(L.zoomTimer);L.zoomTimer=null;if(L===main)idle=false;}
    function select(L,index){const next=Number.isInteger(index)&&index>0?index:0;if(next===L.selected)return;L.selected=next;for(const [key,entry]of L.outlines)if(entry.unit!==L.selected){entry.controller?.abort();entry.bitmap?.close?.();L.outlines.delete(key);}if(L===main)idle=false;update();}
    // Which unit (1-based position in the layer's ID list) is drawn at a CSS
    // pixel of the map, read from tiles already loaded; 0 if none.
    function unitIn(L,px,py){
      const current=view(L);if(!current||!L.palette)return 0;
      // Only a unit drawn here: the world leaves out countries drawn by their own squares.
      const pick=(entry,rect,x0,y0,size)=>{const fx=(px-rect.left)/rect.size,fy=(py-rect.top)/rect.size;const ix=Math.min(TILE-1,Math.max(0,Math.floor(x0+fx*size))),iy=Math.min(TILE-1,Math.max(0,Math.floor(y0+fy*size)));const unit=entry.index[iy*TILE+ix]||0;return unit&&L.palette[unit]?unit:0;};
      for(const t of current.list){
        const rect=tileRect(current.camera,t.z,t.x,t.y);
        if(px<rect.left||py<rect.top||px>=rect.left+rect.size||py>=rect.top+rect.size)continue;
        const entry=L.tiles.get(tileKey(t.z,t.wx,t.y));
        if(entry?.state==='ready')return pick(entry,rect,0,0,TILE);
        if(entry?.state==='empty')return 0;
        for(let dz=1;dz<=Math.min(t.z,8);dz++){
          const f=2**dz,ax=Math.floor(t.x/f),ay=Math.floor(t.y/f),n=2**(t.z-dz),ancestor=L.tiles.get(tileKey(t.z-dz,((ax%n)+n)%n,ay));
          if(ancestor?.state==='ready'){const size=TILE/f;return pick(ancestor,rect,(t.x-ax*f)*size,(t.y-ay*f)*size,size);}
          if(ancestor?.state==='empty')return 0;
        }
        return 0;
      }
      return 0;
    }
    return {
      setTileset(next){if(main.tileset?.token===next?.token&&main.tileset?.country===next?.country)return;setLayerTileset(main,next);renation(main);update();},
      // Every country's municipalities in one tile set (/api/municipal/tileset?country=WLD), or null.
      setWorld(next){if(world.tileset?.token===next?.token&&world.tileset?.country===next?.country)return;setLayerTileset(world,next);worldCountries=countriesOf(world.tileset);worldBase=null;worldMasked='';world.palette=null;update();},
      setWorldPalette(next){worldBase=next;worldMasked='';world.palette=next;world.paletteVersion++;idle=false;invalidate();},
      world(){return world.tileset?{tileset:world.tileset,drawn:Boolean(world.palette)}:null;},
      // Every change is reported as finished once drawn (the page dims and
      // blocks the map while it is marked busy), even when no tile is needed.
      setPalette(next){main.palette=next;main.paletteVersion++;idle=false;invalidate();},
      setSelection(index){select(main,index);},
      // Neighbouring countries: [{key, tileset}]. A layer whose tile set is
      // unchanged keeps its loaded squares; one left out is dropped.
      setNeighbours(list){
        const want=new Map((list||[]).filter(n=>n?.tileset?.available).map(n=>[n.key,n.tileset]));
        let gone=false;
        for(const [key,L]of others)if(!want.has(key)||want.get(key).token!==L.tileset.token){reset(L);others.delete(key);gone=true;}
        if(gone)renation(null);
        for(const [key,tileset]of want)if(!others.has(key)){const L=layer(key);L.tileset=tileset;L.covers=coverOf(tileset);others.set(key,L);}
        update();
      },
      setNeighbourPalette(key,next){const L=others.get(key);if(!L)return;L.palette=next;L.paletteVersion++;invalidate();},
      setNeighbourSelection(key,index){for(const L of others.values())select(L,L.key===key?index:0);},
      neighbours(){return [...others.keys()];},
      update,invalidate,
      unitAt(px,py){return unitIn(main,px,py);},
      // The country layer (its key, '' for the chosen country, 'WLD' for the
      // world's squares) and unit drawn at a CSS pixel, the chosen country
      // first and the world last; null if none.
      hitAt(px,py){for(const L of [main,...others.values(),world]){const unit=unitIn(L,px,py);if(unit)return {key:L.key,unit};}return null;},
      // The part of a unit drawn on screen, from the squares loaded at the
      // current zoom, as {x0,y0,x1,y1} in CSS pixels of the map; null if none.
      unitBox(unit,key=''){
        const L=key==='WLD'?world:key?others.get(key):main,current=L&&unit>0?view(L):null;if(!current)return null;
        let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
        for(const t of current.list){
          const entry=L.tiles.get(tileKey(t.z,t.wx,t.y));if(entry?.state!=='ready')continue;
          const index=entry.index;let a=TILE,b=TILE,c=-1,d=-1;
          for(let y=0,i=0;y<TILE;y++)for(let x=0;x<TILE;x++,i++)if(index[i]===unit){if(x<a)a=x;if(x>c)c=x;if(y<b)b=y;if(y>d)d=y;}
          if(c<0)continue;
          const rect=tileRect(current.camera,t.z,t.x,t.y),k=rect.size/TILE;
          x0=Math.min(x0,rect.left+a*k);x1=Math.max(x1,rect.left+(c+1)*k);y0=Math.min(y0,rect.top+b*k);y1=Math.max(y1,rect.top+(d+1)*k);
        }
        return x1>x0?{x0,y0,x1,y1}:null;
      },
      stats(){const count=map=>[...map.values()].reduce((sum,entry)=>{sum[entry.state||'queued']=(sum[entry.state||'queued']||0)+1;return sum;},{});const current=view(main),w=view(world);return {zoom:current?.z??null,fetchZoom:main.fetchZoom,needed:current?.list.length||0,inFlight,tiles:count(main.tiles),outlines:count(main.outlines),neighbours:Object.fromEntries([...others].map(([key,L])=>[key,count(L.tiles)])),world:w?{zoom:w.z,needed:w.list.length,tiles:count(world.tiles),masked:worldMasked}:null};},
      destroy(){destroyed=true;for(const L of layers())reset(L);others.clear();if(frame!==null)cancelAnimationFrame(frame);frame=null;canvas.remove();},
    };
  }
  const api={create,tileZoom,tileRect,visibleTiles,projectedBounds,coverOf,decodePNG,decodeIndex,unitPalette,unitColour,colourPixels,nations,countriesOf,TILE};
  if(typeof window!=='undefined')window.SPOTMunicipalTiles=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
