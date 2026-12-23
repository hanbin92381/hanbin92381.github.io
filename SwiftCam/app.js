const $ = id => document.getElementById(id);
const colors = {source:'#009b87',arc_left:'#ff6657',arc_right:'#7572ed',arc_up:'#df9211',
  main:'#009b87',static:'#7572ed',dynamic:'#ff6657'};
const original=['arc_left','arc_right','arc_up'];
const originalColors=original.map(k=>colors[k]);
const sceneTracks={
  'motor-crane-sweep':['crane_over','arc_right','sweep_back'],
  'race-car-retakes':['sky_pull','side_push','low_pass'],
  'blue-race-retakes':['dive','fixed_left','arc_left'],
  'snow-retakes':['snow_fixed_high','arc_left','arc_up'],
  'marathon-retakes':['marathon_lift','marathon_dive','marathon_fixed_right']
};
let arcs=original;
const views=['main','static','dynamic'];
const identity = [[1,0,0,0],[0,1,0,0],[0,0,1,0]];
const {cos,sin,abs,min,max} = Math;
const position = m => m.map(r => r[3]);
const point = (m,x,y,z) => m.map(([a,b,c,d])=>a*x+b*y+c*z+d);

// Camera-to-world poses in the moving reference frame of View 1.
function relativePoses(data) {
  const result={...data,main:data.main.map(()=>identity)};
  for(const key of views.slice(1)){
    result[key]=data[key].map((m,n)=>{
      const ref=data.main[n];
      // R1^T Rj and R1^T (tj - t1), using the two poses at the same instant.
      return [0,1,2].map(i=>[0,1,2,3].map(j=>
        ref.reduce((sum,row,k)=>sum+row[i]*(m[k][j]-(j===3 ? row[3] : 0)),0)
      ));
    });
  }
  return result;
}

function diagram(canvas, path, video, relative=false) {
  const ctx=canvas.getContext('2d'), gta=!!video;
  const data=relative ? relativePoses(captures[path]) : gta ? captures[path] : poses;
  const points=Object.fromEntries((gta?views:Object.keys(poses)).map(k=>[k,data[k].map(position)]));
  const end=gta && points.main.at(-1);
  const extent=relative ? max(...Object.values(points).flat().map(p=>Math.hypot(...p)))
    : gta ? max(7,Math.hypot(...end)) : 0;
  const length=relative ? extent*.17 : gta ? extent*.084 : .076;
  const top=gta?30:42;
  let yaw, pitch, frame=0, down, width, height;
  function reset() {
    yaw=relative ? -.32 : gta ? Math.atan2(end[2],end[0])+.40 : path==='crane_over' ? -.46 : path==='sweep_back' ? .16 : (path==='arc_left'||path==='low_pass') ? -.68 : path==='all' ? .31 : .68;
    pitch=relative ? .54 : gta ? .65 : .53;
    draw(frame);
  }
  function draw(n) {
    frame=n;
    if(!width)return;
    const tracks=gta ? views : path==='all' ? arcs : [path];
    const all=tracks.flatMap(k=>points[k]);
    if(!gta)all.push([0,0,0],[0,0,.306]);
    const screen=([x,y,z])=>[x*cos(yaw)+z*sin(yaw),y*cos(pitch)-(z*cos(yaw)-x*sin(yaw))*sin(pitch)];
    const bounds=[0,1].map(i=>{
      const vals=all.map(p=>screen(p)[i]);
      return [min(...vals),max(...vals)];
    });
    const margin=length*2.65;
    const scale=min(...bounds.map(([a,b],i)=>((i?height-top-4:width-12)/(b-a+margin))));
    const [cx,cy]=bounds.map(([a,b])=>(a+b)/2);
    const project=p=>{
      const [u,v]=screen(p);
      return [width/2+(u-cx)*scale, (height+top)/2+(v-cy)*scale];
    };
    function line(points,stroke,weight=1,dash=[],fill='') {
      ctx.beginPath();
      points.forEach((p,i)=>i?ctx.lineTo(...project(p)):ctx.moveTo(...project(p)));
      if(fill){ctx.fillStyle=fill;ctx.fill()}
      ctx.setLineDash(dash);ctx.lineWidth=weight;ctx.strokeStyle=stroke;ctx.stroke();
    }
    function dot(p,r,c) {
      ctx.fillStyle=c;ctx.beginPath();ctx.arc(...project(p),r,0,Math.PI*2);ctx.fill();
    }
    ctx.clearRect(0,0,width,height);
    ctx.save();
    ctx.beginPath();ctx.rect(0,top,width,height);ctx.clip();
    const step=gta?extent/9:.06, floor=gta?max(...all.map(p=>p[1]))+length*.28:.078;
    for(let i=-18;i<=18;i++){
      const k=i*step,d=step*18;
      line([[k,floor,-d],[k,floor,d]],'#dae3e6',.8);
      line([[-d,floor,k],[d,floor,k]],'#dae3e6',.8);
    }
    function camera(m,key){
      const color=colors[key];
      const p=position(m), f=length, focal=gta ? data[key+'_fx'][n] : 492.073;
      const a=f*(gta?960:416)/focal, b=f*(gta?540:240)/focal;
      const face=[[-a,-b],[a,-b],[a,b],[-a,b]].map(([x,y])=>point(m,x,y,f));
      line([p,[p[0],floor,p[2]]],color+'88',1,[3,3]);
      for(const v of face)line([p,v],color,1.3);
      if(!gta || (gta && video.readyState>=2)){
        const [o,u,,v]=face.map(project);
        ctx.save();
        ctx.transform(u[0]-o[0],u[1]-o[1],v[0]-o[0],v[1]-o[1],...o);
        ctx.globalAlpha=.92;
        if(gta){
          const w=video.videoWidth/3;
          ctx.drawImage(video,views.indexOf(key)*w,0,w,video.videoHeight,0,0,1,1);
        }else ctx.drawImage($(key),0,0,1,1);
        ctx.restore();
      }
      line([...face,face[0]],color,1.6,[],color+'35');
      line([point(m,-a*.3,-b,f),point(m,0,-b*1.45,f),point(m,a*.3,-b,f)],color,1,[],color);
      dot(p,5,'white');dot(p,3.6,color);
      if(!gta)line([point(m,0,0,f),point(m,0,0,.306)],color+'aa',1,[3,4]);
    }
    if(!gta)camera(identity,'source');
    tracks.forEach((key,i)=>{
      const c=colors[key],seq=data[key],pts=points[key];
      line(pts,c+'90',1.8,[4,4]);
      line(pts.slice(0,n+1),c,2.6);
      for(let j=0;j<=80;j+=20)dot(pts[j],2.5,c);
      camera(seq[n],key);
    });
    ctx.restore();
  }
  const resize=new ResizeObserver(()=>{
    width=canvas.clientWidth;height=canvas.clientHeight;
    const ratio=min(2,window.devicePixelRatio||1);
    canvas.width=width*ratio;canvas.height=height*ratio;
    ctx.scale(ratio,ratio);ctx.lineJoin='round';ctx.lineCap='round';
    draw(frame);
  });
  resize.observe(canvas);
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    down=[e.clientX,e.clientY,yaw,pitch];
  };
  canvas.onlostpointercapture=()=>down=null;
  canvas.onpointermove=e=>{
    if(!down)return;
    yaw=down[2]+(e.clientX-down[0])*.012;
    pitch=min(1.49,max(-1.49,down[3]+(e.clientY-down[1])*.012));
    draw(frame);
  };
  canvas.parentNode.querySelector(".reset").onclick=reset;
  reset();
  return {draw,select(key){path=key;reset()}};
}


const master=$('master');
const scenes=['motor-crane-sweep','race-car-retakes','blue-race-retakes','snow-retakes','marathon-retakes'];
const paths=[...$('arcs').querySelectorAll('button')];
let current=0;
const tiles=['source',...arcs].map((key,i)=>{
  const tile=document.createElement('figure');
  const canvas=document.createElement('canvas');
  canvas.width=832;canvas.height=480;canvas.id=key;
  const caption=document.createElement('figcaption');
  tile.style.setProperty('--color',colors[key]);
  caption.textContent=i?'Retake '+i:'Source';
  canvas.setAttribute('aria-label',caption.textContent);
  tile.append(canvas,caption);
  $('frames').append(tile);
  return canvas.getContext('2d');
});
const orbit=diagram($('orbit'),'all');
function configure(keys){
  arcs=keys;
  keys.forEach((key,i)=>{
    colors[key]=originalColors[i];
    const canvas=tiles[i+1].canvas;
    canvas.id=key;
    const button=paths[i+1];
    button.textContent=canvas.nextElementSibling.textContent;
    button.setAttribute('aria-label','Show trajectory for '+button.textContent);
    button.dataset.id=key;
    button.style.setProperty('--color',colors[key]);
  });
  paths.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===0)));
  orbit.select('all');
}
paths.forEach(b=>b.onclick=()=>{
  paths.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  orbit.select(b.dataset.id);
});
configure(sceneTracks[scenes[current]]);

function render(t) {
  if(master.readyState<2)return;
  // Each 2x2 frame contains the source and three synchronized retakes.
  tiles.forEach((ctx,i)=>ctx.drawImage(master,(i%2)*832,i<2?0:480,832,480,0,0,832,480));

  orbit.draw(min(80,Math.floor(t*30+.001)));
}
function watch(video,show) {
  video.onloadeddata=video.onseeked=()=>show(video.currentTime);
  if(video.requestVideoFrameCallback){
    const tick=(_,meta)=>{show(meta.mediaTime);video.requestVideoFrameCallback(tick)};
    video.requestVideoFrameCallback(tick);
  }else video.ontimeupdate=()=>show(video.currentTime);
}
watch(master,render);
const observer=new IntersectionObserver(entries=>{
  for(const {target:row,isIntersecting} of entries){
    const video=row.querySelector('video');
    if(!isIntersecting){video.pause();continue}
    if(!video.src)video.src=video.dataset.url;
    video.play().catch(()=>{});
  }
});
observer.observe($('explore'));
master.onerror=()=>$('status').textContent='Video unavailable';
const dots=scenes.map((_,i)=>{
  const button=document.createElement('button');
  button.setAttribute('aria-label',`Show example ${i+1} of ${scenes.length}`);
  button.setAttribute('aria-current',String(i===current));
  button.onclick=()=>change(i-current);
  $('dots').append(button);
  return button;
});
function change(delta){
  if(!delta)return;
  current=(current+delta+scenes.length)%scenes.length;
  dots.forEach((button,i)=>button.setAttribute('aria-current',String(i===current)));
  $('status').textContent='';
  configure(sceneTracks[scenes[current]] || original);
  master.src='media/hd/'+scenes[current]+'.mp4';
  master.play().catch(()=>{});
}
$('prev').onclick=()=>change(-1);
$('next').onclick=()=>change(1);
const scene=new URLSearchParams(location.search).get('scene');
const previousScenes={race_car_2:'blue-race-retakes',test_video_2:'snow-retakes',jogging_man_1:'marathon-retakes'};
const requested=scenes.indexOf(previousScenes[scene]||scene);
if(requested>0)change(requested);
else render(master.currentTime);

for(const key of Object.keys(captures)){
  const row=document.createElement('div');
  row.className='sample';
  const strip=document.createElement('div');
  strip.className='sample-view';
  const v=document.createElement('video');
  v.muted=true;v.loop=true;v.playsInline=true;
  v.dataset.url='media/sync/'+key+'.mp4';
  v.poster='media/sync/'+key+'.jpg';
  v.setAttribute('aria-label','Three synchronized views');
  strip.append(v);
  views.forEach((view,i)=>{
    const tag=document.createElement('span');
    tag.className='tag';tag.textContent='View '+(i+1);
    tag.style.setProperty('--color',colors[view]);
    strip.append(tag);
  });
  row.append(strip);
  const diagrams=['Global','Relative to View 1'].map((label,i)=>{
    const box=document.createElement('div');
    box.className='box';
    box.innerHTML=`<canvas aria-label="${label} camera paths"></canvas><span>${label}</span>
      <button class="reset" title="Reset orientation" aria-label="Reset orientation (${label})">↺</button>`;
    row.append(box);
    return diagram(box.firstChild,key,v,i===1);
  });
  $(key.split('_')[0]).append(row);
  watch(v,t=>{
    const frame=min(80,Math.floor(t*15+.001));
    diagrams.forEach(d=>d.draw(frame));
  });
  observer.observe(row);
}
