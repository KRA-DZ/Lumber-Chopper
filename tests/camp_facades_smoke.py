"""Run after npm run build. Check camp upgrades, damage, repairs and lighting in Phaser."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from shutil import which
from playwright.sync_api import sync_playwright
from helpers.browser_start import choose_hero

ROOT = Path(__file__).resolve().parents[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, coop):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if "missing frame" in msg.text.lower()
            or "texture key not found" in msg.text.lower() or "has no frame" in msg.text.lower() else None)
    if coop:
        page.locator('input[name=players][value="2"]').check()
    choose_hero(page)
    page.evaluate("""async () => {
        window.g=lumberPhaser;
        window.w=g.scene;
        w.manual=true;
        const c=g.core;
        window.owner=c.actors?.[0] || c;
        window.buyer=c.actors?.[1] || c;
        window.buy=(await import('./economy.js')).buyUpgrade;
        buyer.state.coins=50000;
        const s=owner.state;
        s.campBuildings={house:true};
        s.campLevel=1;
        Object.assign(s.campIndustry.materials,{boards:100,blocks:100,coal:20});
        Object.assign(owner.player,{x:1600,y:1700,path:[]});
        g.step(0);
        window.buildings=[w.hut,w.campServicesView.store,w.campHubView.workshop,w.stall];
        window.geometry=()=>buildings.map(o=>[o.x,o.y,o.displayWidth,o.displayHeight,o.originX,o.originY]);
    }""")
    assert page.evaluate("""()=>{
        for(const name of ["stations","crawler","ambient"]){
            const texture=w.textures.get(name);
            const spec=w.cache.json.get(name+".manifest");
            if(!Object.keys(spec.frames).every(key=>texture.has(key)))return false;
        }
        // Compare visible pixels, ignoring transparent padding and different cell sizes.
        const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
        function height(atlas,key){
            const f=atlas.get(key),width=f.cutWidth,height=f.cutHeight;
            ctx.clearRect(0,0,width,height);
            ctx.drawImage(atlas.getSourceImage(),f.cutX,f.cutY,width,height,0,0,width,height);
            const pixels=ctx.getImageData(0,0,width,height).data;
            let top=height,bottom=-1;
            for(let i=3;i<pixels.length;i+=4)if(pixels[i]>=128){
                const y=Math.floor(i/(4*width));
                top=Math.min(y,top);bottom=Math.max(y,bottom);
            }
            return bottom-top+1;
        }
        const worker=2*height(w.textures.get("forest"),"person.villager.Tavern_A.Idle.0");
        if(worker<56)return false;
        const heads=Object.keys(w.cache.json.get("crawler.heads"));
        for(const name of ["forest","crawler","stations","crawler.hero",...(g.core.coop?["coop2.crawler.hero"]:[])]){
            const atlas=w.textures.get(name),image=atlas.getSourceImage();
            if(Math.max(image.width,image.height)>2048)return false;
            if(name.endsWith(".hero")){
                if(!heads.every(key=>atlas.has(key)))return false;
                for(const dir of ["down","up","side"])
                    if(Math.abs(1.5*height(atlas,"Idle."+dir+".0")-worker)>6)return false;
            }
        }
        return w.camera.zoom===1 && w.player.scaleX===1.5 && w.camera.roundPixels &&
            [...w.assets.meta.keys()].every(key=>w.textures.get("forest").has(key));
    }""")
    geometry = page.evaluate("geometry()")
    assert page.evaluate("buildings.every(o=>o.texture.key==='forest')")
    page.evaluate("""async () => {
        const {CAMP_SERVICE, ROOM}=await import('./game/camp-services.js');
        window.enterRoom=kind=>{
            const door=kind==='house'?CAMP_SERVICE.door:CAMP_SERVICE.shopDoor;
            Object.assign(owner.player,door,{portalCooldown:0,path:[]});
            if(!owner.camp.enter(kind))return false;
            g.step(0);
            return w.houseView.entries[0].root.visible;
        };
        window.leaveRoom=()=>{
            Object.assign(owner.player.room,ROOM.exit);
            const ok=owner.camp.exit();
            g.step(0);
            return ok;
        };
        window.checkRoom=(kind,level)=>{
            const e=w.houseView.entries[0];
            const matches=(image,name)=>level
                ? image.texture.key==='room.'+name && image.frame.name===level-1
                : image.texture.key==='forest' && image.frame.name==='interior.'+name;
            return e.shell.displayWidth===ROOM.width && e.shell.displayHeight===ROOM.height
                && matches(e.shell,kind) && (kind!=='shop'||matches(e.counter,level?'counters':'counter'));
        };
    }""")
    assert page.evaluate("enterRoom('house') && checkRoom('house',0) && leaveRoom()")
    assert page.evaluate("enterRoom('shop') && checkRoom('shop',0)")
    for level in range(1, 6):
        assert page.evaluate("""level=>{
            const s=owner.state;
            if(level<=2) {
                s.campBuildings[level===1?'workbench':'kiln']=true;
                s.campLevel++;
                if(!owner.industry.upgrade('house')) return false;
            }
            if(!buy(buyer.state,'axe')) return false;
            g.step(0);
            return buildings.every((o,i)=>o.texture.key==='camp.'+['house','warehouse','workshop','shop'][i]
                && o.frame.name===(i===3?level:Math.min(level,2))-1);
        }""", level)
        assert page.evaluate("geometry()") == geometry
        assert page.evaluate("level=>checkRoom('shop',level)", level)
        if level<=2:
            assert page.evaluate("level=>leaveRoom() && enterRoom('house') && checkRoom('house',level) && leaveRoom() && enterRoom('shop')",level)
            assert page.evaluate("""level=>{
                const s=owner.state;
                s.campHealth=100;g.step(0);
                if(w.hut.frame.name!==level+1) return false;
                s.campHealth=s.maxCampHealth;g.step(0);
                return w.hut.frame.name===level-1 && w.hut.input.enabled && w.stall.input.enabled;
            }""", level)
    assert page.evaluate("leaveRoom()")
    page.evaluate("Object.assign(owner.player,{x:1600,y:1700,path:[]});g.step(0)")
    page.evaluate("""() => {
        const s=owner.state;
        Object.assign(s.campBuildings,{fire:true,fence:true,'tower-west':true,'tower-east':true});
        s.campLevel=Object.keys(s.campBuildings).length;
        s.campFuel=200;
        Object.assign(s.campIndustry.materials,{boards:180,blocks:180,coal:100});
        window.tower=id=>w.industryView.objects.get('tower-'+id).images[0].frame.name;
        g.step(0);
    }""")
    for level in range(3):
        assert page.evaluate("""level=>{
            if(level && !['fire','fence','towers'].every(id=>owner.industry.upgrade(id)))return false;
            g.step(0);
            return w.fire.anims.isPlaying && w.fire.anims.currentAnim.key==='fire.loop.'+level
                && w.fences.some(o=>o.frame.name==='camp.post.'+level+'.ready')
                && ['west','east'].every(id=>tower(id)==='camp.tower.'+level+'.ready');
        }""",level)
        assert page.evaluate("""level=>{
            owner.state.campFuel=0;g.step(0);
            return !w.fire.anims.isPlaying && w.fire.frame.name===(level?'camp.hearth.'+level+'.cold':'unlitFire');
        }""",level)
        assert page.evaluate("""level=>{
            const d=owner.defenses, rail=d.all().find(o=>o.kind==='fence');
            const has=state=>w.fences.some(o=>o.frame.name==='camp.rail.'+rail.a.id+'.'+state+(level?'.'+level:''));
            owner.state.campFuel=200;
            d.toggleGate('gate-0',false);g.step(0);
            const count=w.fences.length;
            d.toggleGate('gate-0',true);g.step(0);
            if(w.fences.length!==count-1)return false;
            d.toggleGate('gate-0',false);
            for(const state of ['damaged','broken','ready']){
                for(const id of [rail.id,'tower-west']){
                    if(state==='ready')d.restore(id,999);
                    else d.damage(id,state==='broken'?999:1);
                }
                g.step(0);
                if(!has(state)||tower('west')!=='camp.tower.'+level+'.'+state
                    ||tower('east')!=='camp.tower.'+level+'.ready')return false;
            }
            return w.fire.anims.isPlaying;
        }""",level)
    assert page.evaluate("""[0,1,2].every(i=>w.textures.get("forest").get("camp.preview.rail."+i+".ready").cutWidth===44)""")
    assert not errors, errors


with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(ROOT))) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            for coop in (False,True):
                args=["--use-angle=swiftshader","--enable-unsafe-swiftshader"] if coop else ["--disable-webgl"]
                browser=pw.chromium.launch(executable_path=which("chromium"),args=args)
                page=browser.new_page(viewport={"width":1360 if coop else 390,"height":900},is_mobile=not coop,has_touch=not coop)
                page.goto(f"http://127.0.0.1:{server.server_port}/"+("index.html" if coop else "dist/"))
                check(page,coop)
                print("PASS", "coop" if coop else "mobile",flush=True)
                browser.close()
    finally:
        server.shutdown()
