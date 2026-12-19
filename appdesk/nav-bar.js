// AppDesk buttons (Home / Switch app / Refresh) for apps opened full page in the installed phone app.
// One small group in the top-right corner. Drag it if it covers something.
(function(){
  var st=navigator.standalone||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches);
  if(!st||window.top!==window||window.__adNav)return;
  window.__adNav=1;
  var src=(document.currentScript&&document.currentScript.src)||'';
  var home=new URL('./',src||location.href).href;
  var Z=2147483647,F='font-family:-apple-system,system-ui,sans-serif;';
  var box=document.createElement('div');
  box.setAttribute('style','position:fixed;z-index:'+Z+';right:8px;top:calc(env(safe-area-inset-top,0px) + 8px);display:flex;gap:2px;padding:3px;border-radius:22px;background:rgba(20,30,60,.74);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:0 2px 10px rgba(0,0,0,.35);opacity:.8;touch-action:none;-webkit-user-select:none;user-select:none;'+F);
  try{var p=JSON.parse(localStorage.getItem('appdesk-navpos2')||'null');
    if(p&&p.x>=0&&p.y>=0&&p.x<innerWidth-60&&p.y<innerHeight-40){box.style.left=p.x+'px';box.style.top=p.y+'px';box.style.right='auto'}}catch(e){}
  var sheet=null;
  function closeSheet(){if(sheet){sheet.remove();sheet=null}}
  function apps(){
    if(sheet){closeSheet();return}
    fetch(home+'apps.json?v='+Date.now()).then(function(r){return r.json()}).then(function(list){
      sheet=document.createElement('div');
      sheet.setAttribute('style','position:fixed;z-index:'+Z+';left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));max-height:55vh;overflow:auto;background:rgba(20,30,60,.97);color:#fff;border-radius:18px;padding:8px;box-shadow:0 8px 30px rgba(0,0,0,.5);font-size:16px;'+F);
      list.forEach(function(m){
        if(!m.path)return;
        var b=document.createElement('button');b.type='button';
        b.textContent=(m.icon||'📦')+'   '+m.name;
        var cur=location.pathname.indexOf(m.path)>-1;
        b.setAttribute('style','display:block;width:100%;text-align:left;border:0;background:'+(cur?'rgba(255,255,255,.18)':'transparent')+';color:#fff;padding:12px;border-radius:12px;font:inherit');
        b.addEventListener('click',function(){location.href=home+m.path});
        sheet.appendChild(b);
      });
      document.documentElement.appendChild(sheet);
    }).catch(function(){location.href=home});
  }
  function mk(t,title,fn){
    var b=document.createElement('button');b.type='button';b.textContent=t;b.title=title;b.setAttribute('aria-label',title);
    b.setAttribute('style','width:34px;height:34px;border-radius:50%;border:0;background:transparent;color:#fff;font-size:19px;line-height:1;padding:0;'+F);
    b.addEventListener('click',function(){if(box._m){box._m=false;return}fn()});
    return b;
  }
  box.appendChild(mk('⌂','AppDesk home',function(){location.href=home}));
  box.appendChild(mk('▦','Switch app',apps));
  box.appendChild(mk('⟳','Refresh',function(){location.reload()}));
  var down=false,sx=0,sy=0,ox=0,oy=0;
  box.addEventListener('pointerdown',function(e){down=true;box._m=false;sx=e.clientX;sy=e.clientY;var r=box.getBoundingClientRect();ox=r.left;oy=r.top});
  addEventListener('pointermove',function(e){
    if(!down)return;var dx=e.clientX-sx,dy=e.clientY-sy;
    if(!box._m&&Math.abs(dx)+Math.abs(dy)<10)return;
    box._m=true;
    box.style.left=Math.max(0,Math.min(innerWidth-box.offsetWidth,ox+dx))+'px';
    box.style.top=Math.max(0,Math.min(innerHeight-box.offsetHeight,oy+dy))+'px';box.style.right='auto';
  });
  addEventListener('pointerup',function(){
    if(down&&box._m){try{var r=box.getBoundingClientRect();localStorage.setItem('appdesk-navpos2',JSON.stringify({x:r.left,y:r.top}))}catch(e){}}
    down=false;setTimeout(function(){box._m=false},60);
  });
  document.addEventListener('pointerdown',function(e){if(sheet&&!sheet.contains(e.target)&&!box.contains(e.target))closeSheet()},true);
  (document.body||document.documentElement).appendChild(box);
})();
