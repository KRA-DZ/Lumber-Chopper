import {HERO_APPEARANCES,normalizeAppearance} from '../game/appearances.js';
import {HERO_PALETTES,HERO_MATERIALS,normalizeHeroColors,heroColorKey} from '../game/hero-colors.js';
import {heroPreviewFrame} from './hero-color-art.js';

export function createHeroCustomizer(scene,form){
  const root=form.querySelector('[data-hero-customizer]'),pack=scene.registry.get('peoplePack');
  root.replaceChildren();let secondTouched=false,request=0,last=-Infinity;
  const panels=[0,1].map(i=>{
    const field=document.createElement('fieldset');field.dataset.heroPlayer=String(i);
    field.setAttribute("aria-label", `Цвета игрока ${i+1}`);
    const legend=document.createElement('legend');legend.textContent='Игрок '+(i+1);field.append(legend);
    const settings=document.createElement("div");settings.className="hero-color-settings";
    const appearance=document.createElement('select');
    appearance.name=i?'appearance2':'appearance';
    appearance.setAttribute('aria-label','Персонаж игрока '+(i+1));
    for(const [id,data] of Object.entries(HERO_APPEARANCES))appearance.add(new Option(data.name,id));
    appearance.value=i?'woodcutter':'traveler';
    const portrait=document.createElement('div');portrait.className='portrait-picker';
    function arrow(step,title){
      const button=document.createElement('button');button.type='button';
      button.textContent=step<0?'◀':'▶';button.setAttribute('aria-label',title);
      button.onclick=()=>{
        appearance.selectedIndex=(appearance.selectedIndex+step+appearance.length)%appearance.length;
        appearance.dispatchEvent(new Event('change',{bubbles:true}));
      };
      return button;
    }
    const canvas=document.createElement('canvas');canvas.width=192;canvas.height=208;canvas.className='hero-live-preview';canvas.dataset.heroPreview=String(i);canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`Предпросмотр героя игрока ${i+1}`);portrait.append(arrow(-1,'Предыдущий герой'),canvas,arrow(1,'Следующий герой'),appearance);field.append(portrait);
    const painting=document.createElement('canvas');painting.className='painted-hero';
    painting.width=146;painting.height=294;portrait.append(painting);
    const controls=document.createElement('div');controls.className='hero-preview-controls';
    const turn=document.createElement('button');turn.type='button';turn.dataset.heroTurn=String(i);turn.textContent='Повернуть';
    const motion=document.createElement('select');motion.dataset.heroMotion=String(i);motion.setAttribute('aria-label','Действие в предпросмотре');
    for(const [id,name] of [['idle','Покой'],['walk','Ходьба'],['carry','Переноска'],['strike','Рубка']])motion.add(new Option(name,id));
    motion.value=matchMedia('(prefers-reduced-motion: reduce)').matches?'idle':'walk';controls.append(turn,motion);
    const presets=document.createElement('div');presets.className='hero-presets';
    for(const [id,palette] of Object.entries(HERO_PALETTES)){const b=document.createElement('button');b.type='button';b.dataset.heroPreset=id;b.dataset.heroOwner=String(i);b.textContent=palette.name;presets.append(b);}
    const selects={};
    for(const [k,name] of [['hair','Волосы'],['jacket','Куртка'],['pants','Брюки']]){
      const label=document.createElement('label');label.textContent=name+' ';const select=document.createElement('select');select.name=`${k}${i}`;select.dataset.heroMaterial=k;
      for(const [id,p] of Object.entries(HERO_PALETTES))select.add(new Option(p.name,id));
      const row=document.createElement('div');row.className='swatch-row';
      label.append(select);select.hidden=true;
      for(const [id,palette] of Object.entries(HERO_PALETTES)){
        const button=document.createElement('button');button.type='button';
        button.title=name+' · '+palette.name;button.setAttribute('aria-label',button.title);
        button.style.setProperty('--dye',palette[k]||({hair:'#75452b',jacket:'#387487',pants:'#735942'})[k]);
        button.dataset.dye=id;button.onclick=()=>{select.value=id;update();};row.append(button);
      }
      settings.append(label,row);selects[k]=select;
    }
    const more=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent='Предпросмотр и наборы';more.append(summary,controls,presets);
    field.append(settings,more);
    root.append(field);return {field,appearance,painting,canvas,motion,selects,direction:0,cache:new Map(),signature:''};
  });
  function choices(){return panels.map((p,i)=>({appearance:normalizeAppearance(i?p.appearance.value:new FormData(form).get('appearance')),colors:normalizeHeroColors(Object.fromEntries(HERO_MATERIALS.map(k=>[k,p.selects[k].value])))}));}
  const paintings=new Map();
  let braidMask;
  const stencil=new Image();
  stencil.onload=()=>{
    const layer=document.createElement('canvas');
    layer.width=stencil.width;layer.height=stencil.height;
    const ctx=layer.getContext('2d');
    ctx.drawImage(stencil,0,0);
    braidMask=ctx.getImageData(0,0,layer.width,layer.height).data;
    panels.filter(p=>p.appearance.value==='woodcutter').forEach(paint);
  };
  stencil.src='./src/assets/menu/woodcutter-hair.png';
  function paint(panel){
    const id=panel.appearance.value;
    if(!paintings.has(id)){
      const image=new Image();paintings.set(id,image);
      image.onload=()=>panels.filter(p=>p.appearance.value===id).forEach(paint);
      image.src='./src/assets/menu/'+id+'.png';
    }
    const image=paintings.get(id);
    if(!image.naturalWidth)return;
    const canvas=panel.painting,ctx=canvas.getContext('2d',{willReadFrequently:true});
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label',HERO_APPEARANCES[id].name);
    const frame=ctx.getImageData(0,0,canvas.width,canvas.height),pixels=frame.data;
    for(let i=0;i<pixels.length;i+=4){
      if(!pixels[i+3])continue;
      const y=Math.floor(i/4/canvas.width),x=(i/4)%canvas.width;
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
      let part;
      if(id==='woodcutter' ? braidMask?.[i]>0 : y<45 && x>39 && x<111 && r>g*1.12 && g>b*1.12 && r<172)part='hair';
      else if(y>62 && y<151 && (id==='traveler'?g>=r*.86 && g>b*1.12:b>g*1.12))part='jacket';
      else if(y>156 && y<248 && x>23 && x<119)part='pants';
      if(!part)continue;
      const dye=HERO_PALETTES[panel.selects[part].value][part];
      if(!dye)continue;
      const shade=(r*.21+g*.72+b*.07)/75;
      for(let c=0;c<3;c++)pixels[i+c]=parseInt(dye.slice(1+c*2,3+c*2),16)*shade;
    }
    ctx.putImageData(frame,0,0);
  }
  const update=event=>{
    if(event?.target.name==='appearance2')secondTouched=true;
    if(event?.target.name==='appearance'&&!secondTouched)panels[1].appearance.value=new FormData(form).get('appearance')==='woodcutter'?'traveler':'woodcutter';
    const coop=new FormData(form).get("players")==="2";
    for(const panel of panels)for(const select of Object.values(panel.selects)){
      const row=select.parentElement.nextElementSibling;
      for(const button of row.children)button.setAttribute('aria-pressed',String(button.dataset.dye===select.value));
    }
    panels[1].field.hidden=!coop;
    panels.forEach(paint);
    last=-Infinity;
  };
  const click=event=>{
    const preset=event.target.closest('[data-hero-preset]'),turn=event.target.closest('[data-hero-turn]');
    if(preset){for(const select of Object.values(panels[+preset.dataset.heroOwner].selects))select.value=preset.dataset.heroPreset;update();}
    if(turn){panels[+turn.dataset.heroTurn].direction=(panels[+turn.dataset.heroTurn].direction+1)%4;last=-Infinity;}
  };
  function draw(time){
    if(time-last>=125&&!document.hidden){last=time;const profiles=choices();
      panels.forEach((p,i)=>{
        if(p.field.hidden)return;
        const profile=profiles[i],role=HERO_APPEARANCES[profile.appearance].role,dir=['down','side','up','side'][p.direction],action=p.motion.value;
        const signature=role+heroColorKey(profile.colors);if(signature!==p.signature){p.cache.clear();p.signature=signature;}
        const frame=action==='idle'?3:Math.floor(time/125)%(action==='strike'?3:4);
        const id=action==='strike'?`${role}-strike-${dir}-${frame}-tier0`:`${role}-${action==='carry'?'carry':'walk'}-${dir}-${frame}`;
        if(!p.cache.has(id)){p.cache.set(id,heroPreviewFrame(pack,id,profile.colors));if(p.cache.size>48)p.cache.delete(p.cache.keys().next().value);}
        const canvas=p.canvas,ctx=canvas.getContext('2d'),f=pack.manifest.frames[id];ctx.clearRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=false;
        ctx.save();ctx.translate(canvas.width/2,canvas.height-12);ctx.scale(p.direction===3?-3:3,3);ctx.drawImage(p.cache.get(id),-f.anchor[0],-f.anchor[1]);ctx.restore();
        canvas.dataset.frame=id;canvas.dataset.colors=heroColorKey(profile.colors);canvas.dataset.direction=['down','right','up','left'][p.direction];
      });
    }
    request=requestAnimationFrame(draw);
  }
  form.addEventListener('change',update);root.addEventListener('click',click);update();request=requestAnimationFrame(draw);
  return {choices,dispose(){cancelAnimationFrame(request);form.removeEventListener('change',update);root.removeEventListener('click',click);for(const p of panels)p.cache.clear();}};
}
