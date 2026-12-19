// AppDesk menu for apps opened full page in the installed phone app: a thin side tab that opens Home / Switch app / Refresh.
(function(){
  var st=navigator.standalone||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches);
  if(!st||window.top!==window||window.__adNav)return;
  window.__adNav=1;
  var src=(document.currentScript&&document.currentScript.src)||'';
  var home=new URL('./',src||location.href).href;
  var base='position:fixed;z-index:2147483647;font-family:-apple-system,system-ui,sans-serif;';
  var top0=Math.round(innerHeight*0.3)+'px';
  try{var sv=localStorage.getItem('appdesk-navy');if(sv&&parseInt(sv)>20&&parseInt(sv)<innerHeight-80)top0=sv}catch(e){}
  var tab=document.createElement('button');tab.type='button';tab.setAttribute('aria-label','AppDesk menu');tab.textContent='⋮';
  tab.setAttribute('style',base+'right:0;top:'+top0+';width:16px;height:64px;padding:0;border:0;border-radius:12px 0 0 12px;background:rgba(20,30,60,.6);color:#fff;font-size:12px;line-height:64px;touch-action:none');
  var menu=document.createElement('div');
  menu.setAttribute('style',base+'right:24px;display:none;flex-direction:column;gap:6px;padding:8px;border-radius:16px;background:rgba(20,30,60,.94);box-shadow:0 6px 24px rgba(0,0,0,.45)');
  var sheet=null;
  function closeAll(){menu.style.display='none';if(sheet){sheet.remove();sheet=null}}
  function mk(t,fn){
    var b=document.createElement('button');b.type='button';b.textContent=t;
    b.setAttribute('style','border:0;border-radius:12px;background:rgba(255,255,255,.14);color:#fff;font:inherit;font-size:15px;padding:11px 16px;text-align:left;min-width:150px');
    b.addEventListener('click',fn);return b;
  }
  function apps(){
    fetch(home+'apps.json?v='+Date.now()).then(function(r){return r.json()}).then(function(list){
      sheet=document.createElement('div');
      sheet.setAttribute('style',base+'left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));max-height:55vh;overflow:auto;background:rgba(20,30,60,.97);color:#fff;border-radius:18px;padding:8px;box-shadow:0 8px 30px rgba(0,0,0,.5);font-size:16px');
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
  menu.appendChild(mk('⌂   AppDesk home',function(){location.href=home}));
  menu.appendChild(mk('▦   Switch app',function(){menu.style.display='none';apps()}));
  menu.appendChild(mk('⟳   Refresh',function(){location.reload()}));
  function place(){var r=tab.getBoundingClientRect();menu.style.top=Math.max(8,Math.min(innerHeight-190,r.top-40))+'px'}
  var down=false,moved=false,sy=0,t0=0;
  tab.addEventListener('pointerdown',function(e){down=true;moved=false;sy=e.clientY;t0=tab.getBoundingClientRect().top;try{tab.setPointerCapture(e.pointerId)}catch(x){}});
  tab.addEventListener('pointermove',function(e){
    if(!down)return;var dy=e.clientY-sy;if(!moved&&Math.abs(dy)<8)return;moved=true;
    tab.style.top=Math.max(40,Math.min(innerHeight-90,t0+dy))+'px';
  });
  tab.addEventListener('pointerup',function(){
    if(!down)return;down=false;
    if(moved){try{localStorage.setItem('appdesk-navy',tab.style.top)}catch(e){}closeAll();return}
    if(menu.style.display==='none'){closeAll();place();menu.style.display='flex'}else closeAll();
  });
  tab.addEventListener('pointercancel',function(){down=false});
  document.addEventListener('pointerdown',function(e){
    if(menu.contains(e.target)||e.target===tab||(sheet&&sheet.contains(e.target)))return;
    closeAll();
  },true);
  var root=document.body||document.documentElement;
  root.appendChild(menu);root.appendChild(tab);
})();
