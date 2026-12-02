'use strict';
// Municipal map tiles: web-map style squares that stay on screen while new ones
// load. Unit tiles carry only which native unit owns each pixel; this layer
// colours them from the released values already in the page, so every metric
// and statistic shares one cached tile set. No municipal vectors are fetched.
(function () {
  const TAU=2*Math.PI,RAD=Math.PI/180,TILE=512;
  const RAMP=['#e5f0e8','#a4d7cb','#4bafa9','#237d7d','#1B3B39'],MISSING=[205,206,205],ZERO=[242,241,232],SELECTED=[233,137,54],SELECTED_ALPHA=38/255;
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
  // released value, exact zero cream, missing grey, units outside the
  // selected area transparent. The selected unit (or each unit in a Set of
  // selected ids, such as places chosen to compare) gets a tint.
  function unitColour(value,maximum,ramp,rgb) {
    if(!finite(value))return MISSING;
    if(value===0)return ZERO;
    const fraction=finite(maximum)&&maximum>0?Math.log1p(Math.max(value,0)/maximum*100)/Math.log(101):0;
    const colour=rgb(ramp(Math.max(0,Math.min(1,fraction))));
    return [colour.r,colour.g,colour.b];
  }
  function unitPalette(ids,rows,options) {
    const palette=new Uint32Array(ids.length+1),byId=new Map(rows.map(row=>[row.id,row])),ramp=options.d3.interpolateRgbBasis(RAMP);
    ids.forEach((id,index)=>{
      const row=byId.get(id);if(!row)return;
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
  // Borders are white with antialiased coverage, drawn only over coloured units.
  function colourPixels(output,index,border,palette) {
    for(let i=0;i<index.length;i++){
      const colour=palette[index[i]];
      if(!colour){output[i]=0;continue;}
      const a=border?border[i]:0;
      if(!a){output[i]=colour;continue;}
      const r=colour&255,g=(colour>>>8)&255,b=(colour>>>16)&255;
      output[i]=pack(r+((255-r)*a+127)/255|0,g+((255-g)*a+127)/255|0,b+((255-b)*a+127)/255|0);
    }
    return output;
  }

  function create(options) {
    const doc=options.document||document,canvas=doc.createElement('canvas');
    canvas.className='municipal-tiles';canvas.setAttribute('aria-hidden','true');options.container.append(canvas);
    const context=canvas.getContext('2d'),limit=options.concurrency||8;
    const tiles=new Map(),outlines=new Map();
    let tileset=null,palette=null,paletteVersion=0,selected=0,frame=null,zoomTimer=null,fetchZoom=null,inFlight=0,destroyed=false,idle=false,clock=0;

    function view(){
      const v=options.view();if(!tileset||!v||!v.width||!v.height)return null;
      const ratio=window.devicePixelRatio||1,z=tileZoom(v.camera.scale,ratio,tileset.max_zoom);
      return {...v,ratio,z,list:visibleTiles(v.camera,v.width,v.height,z,v.bounds||tileset.bounds)};
    }
    async function blob(url,signal){
      const response=await fetch(url,{signal,headers:{Accept:'image/png'}});
      if(response.status===204)return null;
      if(response.status===404){options.onStale?.();throw Error('Map tiles changed on the server.');}
      if(!response.ok)throw Error('Municipal shading could not be loaded.');
      return response.blob();
    }
    async function decoded(data,depth){const image=await decodePNG(await data.arrayBuffer());if(image.depth!==depth)throw Error('Unexpected map tile format.');return image.data;}
    function start(entry){
      const controller=new AbortController(),path=entry.z+'/'+entry.wx+'/'+entry.y+'.png';
      entry.state='loading';entry.controller=controller;inFlight++;
      const loading=entry.unit
        ?blob(tileset.path+'/outline/'+entry.unit+'/'+path,controller.signal).then(async data=>{if(!data)return null;return createImageBitmap(data);}).then(bitmap=>{entry.bitmap=bitmap;entry.state=bitmap?'ready':'empty';})
        :Promise.all([blob(tileset.path+'/units/'+path,controller.signal),blob(tileset.path+'/borders/'+path,controller.signal)]).then(async([units,borders])=>{
          if(!units){entry.state='empty';return;}
          const [index,border]=await Promise.all([decoded(units,16),borders?decoded(borders,8):null]);
          if(controller.signal.aborted)throw new DOMException('Superseded map tile','AbortError');
          entry.index=decodeIndex(index,tileset.ids.length);entry.border=border;entry.coloured=-1;entry.state='ready';
        });
      loading.catch(error=>{if(controller.signal.aborted||error.name==='AbortError'){entry.state='aborted';return;}entry.state='error';entry.retry=Date.now()+4000;options.onError?.(error);})
        .finally(()=>{inFlight--;if(entry.controller===controller)entry.controller=null;if(!destroyed){invalidate();pump();}});
    }
    function wanted(entry){return entry.state===undefined||entry.state==='aborted'||(entry.state==='error'&&Date.now()>entry.retry);}
    function pump(){
      const current=view();if(!current||fetchZoom===null)return;
      const jobs=[];
      for(const t of current.list){if(t.z!==fetchZoom)continue;const key=tileKey(t.z,t.wx,t.y);let entry=tiles.get(key);if(!entry){entry={z:t.z,wx:t.wx,y:t.y};tiles.set(key,entry);}if(wanted(entry))jobs.push(entry);}
      if(selected)for(const t of current.list){
        if(t.z!==fetchZoom||tiles.get(tileKey(t.z,t.wx,t.y))?.state!=='ready')continue;
        const key=selected+':'+tileKey(t.z,t.wx,t.y);let entry=outlines.get(key);if(!entry){entry={z:t.z,wx:t.wx,y:t.y,unit:selected};outlines.set(key,entry);}if(wanted(entry))jobs.push(entry);
      }
      for(const entry of jobs){if(inFlight>=limit)break;start(entry);}
    }
    function retarget(current){
      // Pans fetch at once; zoom changes wait until the wheel or pinch settles,
      // so intermediate levels are not requested. Loaded tiles keep showing.
      if(fetchZoom===current.z){clearTimeout(zoomTimer);zoomTimer=null;return;}
      if(fetchZoom===null){fetchZoom=current.z;return;}
      clearTimeout(zoomTimer);zoomTimer=setTimeout(()=>{zoomTimer=null;const latest=view();if(latest){fetchZoom=latest.z;cancelUnwanted(latest);pump();invalidate();}},140);
    }
    function cancelUnwanted(current){
      const keep=new Set(current.list.map(t=>tileKey(t.z,t.wx,t.y)));
      for(const map of [tiles,outlines])for(const [key,entry]of map){const tile=entry.unit?key.slice(key.indexOf(':')+1):key;if(entry.state==='loading'&&(!keep.has(tile)||entry.z!==fetchZoom||(entry.unit&&entry.unit!==selected)))entry.controller?.abort();}
    }
    function colour(entry){
      if(entry.coloured===paletteVersion)return;
      if(!entry.canvas){entry.canvas=doc.createElement('canvas');entry.canvas.width=entry.canvas.height=TILE;}
      const target=entry.canvas.getContext('2d'),image=target.createImageData(TILE,TILE);
      colourPixels(new Uint32Array(image.data.buffer),entry.index,entry.border,palette);
      target.putImageData(image,0,0);entry.coloured=paletteVersion;
    }
    function blit(source,sx,sy,size,rect,ratio){
      // Snap to device pixels so neighbouring tiles share exact edges.
      const x0=Math.round(rect.left*ratio),y0=Math.round(rect.top*ratio),x1=Math.round((rect.left+rect.size)*ratio),y1=Math.round((rect.top+rect.size)*ratio);
      if(x1<=0||y1<=0||x0>=canvas.width||y0>=canvas.height||x1<=x0||y1<=y0)return;
      context.drawImage(source,sx,sy,size,size,x0,y0,x1-x0,y1-y0);
    }
    function sourceOf(entry,isOutline){if(isOutline)return entry.bitmap;colour(entry);return entry.canvas;}
    function paintLayer(current,map,prefix,isOutline){
      let complete=true;
      for(const t of current.list){
        const rect=tileRect(current.camera,t.z,t.x,t.y),entry=map.get(prefix+tileKey(t.z,t.wx,t.y));
        if(entry?.state==='ready'){entry.used=clock;blit(sourceOf(entry,isOutline),0,0,TILE,rect,current.ratio);continue;}
        if(entry?.state==='empty'){entry.used=clock;continue;}
        if(!isOutline||tiles.get(tileKey(t.z,t.wx,t.y))?.state==='ready')complete=false;
        // Until this square arrives, show the nearest loaded coarser square
        // (cropped to this square), else any loaded finer squares inside it.
        let drawn=false;
        for(let dz=1;dz<=Math.min(t.z,8)&&!drawn;dz++){
          const f=2**dz,ax=Math.floor(t.x/f),ay=Math.floor(t.y/f),n=2**(t.z-dz),ancestor=map.get(prefix+tileKey(t.z-dz,((ax%n)+n)%n,ay));
          if(ancestor?.state==='empty'){ancestor.used=clock;drawn=true;}
          else if(ancestor?.state==='ready'){ancestor.used=clock;const size=TILE/f;blit(sourceOf(ancestor,isOutline),(t.x-ax*f)*size,(t.y-ay*f)*size,size,rect,current.ratio);drawn=true;}
        }
        if(!drawn&&t.z<tileset.max_zoom)for(let i=0;i<2;i++)for(let j=0;j<2;j++){
          const child=map.get(prefix+tileKey(t.z+1,(t.wx*2+i)%(2**(t.z+1)),t.y*2+j));
          if(child?.state==='ready'){child.used=clock;blit(sourceOf(child,isOutline),0,0,TILE,{left:rect.left+i*rect.size/2,top:rect.top+j*rect.size/2,size:rect.size/2},current.ratio);}
        }
      }
      return complete;
    }
    function prune(current){
      const cap=Math.max(64,current.list.length*2);
      for(const map of [tiles,outlines]){
        if(map.size<=cap)continue;
        const old=[...map].filter(([,entry])=>entry.used!==clock&&entry.state!=='loading').sort((a,b)=>(a[1].used||0)-(b[1].used||0));
        for(const [key,entry]of old.slice(0,map.size-cap)){entry.bitmap?.close?.();map.delete(key);}
      }
    }
    function draw(){
      frame=null;if(destroyed)return;
      const current=view(),ratio=window.devicePixelRatio||1,v=options.view(),width=Math.max(1,Math.round((v?.width||1)*ratio)),height=Math.max(1,Math.round((v?.height||1)*ratio));
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      context.setTransform(1,0,0,1,0,0);context.clearRect(0,0,canvas.width,canvas.height);
      if(!current||!palette)return;
      clock++;context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
      const complete=paintLayer(current,tiles,'',false);
      const outlined=selected?paintLayer(current,outlines,selected+':',true):true;
      prune(current);
      const ready=complete&&outlined&&current.z===fetchZoom;
      if(ready&&!idle){idle=true;options.onIdle?.();}
      else if(!ready)idle=false;
    }
    function invalidate(){if(frame===null&&!destroyed)frame=requestAnimationFrame(draw);}
    function update(){const current=view();if(!current){invalidate();return;}retarget(current);if(fetchZoom===current.z){cancelUnwanted(current);pump();}invalidate();}
    function reset(){for(const map of [tiles,outlines]){for(const entry of map.values()){entry.controller?.abort();entry.bitmap?.close?.();}map.clear();}fetchZoom=null;clearTimeout(zoomTimer);zoomTimer=null;idle=false;}
    return {
      setTileset(next){if(tileset?.token===next?.token&&tileset?.country===next?.country)return;reset();tileset=next?.available?next:null;update();},
      // Every change is reported as finished once drawn (the page dims and
      // blocks the map while it is marked busy), even when no tile is needed.
      setPalette(next){palette=next;paletteVersion++;idle=false;invalidate();},
      setSelection(index){const next=Number.isInteger(index)&&index>0?index:0;if(next===selected)return;selected=next;for(const [key,entry]of outlines)if(entry.unit!==selected){entry.controller?.abort();entry.bitmap?.close?.();outlines.delete(key);}idle=false;update();},
      update,invalidate,
      // Which unit (1-based position in the tileset's ID list) is drawn at a
      // CSS pixel of the map, read from tiles already loaded; 0 if none.
      unitAt(px,py){
        const current=view();if(!current)return 0;
        const pick=(entry,rect,x0,y0,size)=>{const fx=(px-rect.left)/rect.size,fy=(py-rect.top)/rect.size;const ix=Math.min(TILE-1,Math.max(0,Math.floor(x0+fx*size))),iy=Math.min(TILE-1,Math.max(0,Math.floor(y0+fy*size)));return entry.index[iy*TILE+ix]||0;};
        for(const t of current.list){
          const rect=tileRect(current.camera,t.z,t.x,t.y);
          if(px<rect.left||py<rect.top||px>=rect.left+rect.size||py>=rect.top+rect.size)continue;
          const entry=tiles.get(tileKey(t.z,t.wx,t.y));
          if(entry?.state==='ready')return pick(entry,rect,0,0,TILE);
          if(entry?.state==='empty')return 0;
          for(let dz=1;dz<=Math.min(t.z,8);dz++){
            const f=2**dz,ax=Math.floor(t.x/f),ay=Math.floor(t.y/f),n=2**(t.z-dz),ancestor=tiles.get(tileKey(t.z-dz,((ax%n)+n)%n,ay));
            if(ancestor?.state==='ready'){const size=TILE/f;return pick(ancestor,rect,(t.x-ax*f)*size,(t.y-ay*f)*size,size);}
            if(ancestor?.state==='empty')return 0;
          }
          return 0;
        }
        return 0;
      },
      stats(){const count=map=>[...map.values()].reduce((sum,entry)=>{sum[entry.state||'queued']=(sum[entry.state||'queued']||0)+1;return sum;},{});const current=view();return {zoom:current?.z??null,fetchZoom,needed:current?.list.length||0,inFlight,tiles:count(tiles),outlines:count(outlines)};},
      destroy(){destroyed=true;reset();if(frame!==null)cancelAnimationFrame(frame);frame=null;canvas.remove();},
    };
  }
  const api={create,tileZoom,tileRect,visibleTiles,projectedBounds,decodePNG,decodeIndex,unitPalette,unitColour,colourPixels,TILE};
  if(typeof window!=='undefined')window.SPOTMunicipalTiles=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
