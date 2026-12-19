// /cover-check/: free game cover checker. Runs entirely in the visitor's browser (canvas), nothing is uploaded.
// Rules come from the portals' own docs (checked 19.12.2026):
//  Poki  https://sdk.poki.com/game-thumbnail  square, at least 628x628, full bleed, no text, no borders, avoid #83FFE7
//  CrazyGames https://docs.crazygames.com/requirements/game-covers/  1920x1080 + 800x1200 + 800x800, title is the only text, no borders, no logos
export function coverCheckBody({ esc, ur, price, neighbours }) {
  const nb = JSON.stringify(neighbours).replace(/</g, '\\u003c');
  return `
<form class="gc-form cc-drop" id="cc-form" autocomplete="off">
<label for="cc-file">Your cover image</label>
<div class="cc-zone" id="cc-zone"><input id="cc-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"><span class="cc-zt"><b>Drop your cover here</b> or <u>choose a file</u></span><small>PNG, JPG or WebP. It never leaves your browser: the check runs on your device and nothing is uploaded.</small></div>
</form>
<div class="gc-out" id="cc-out" hidden></div>
<h2>What the check looks at</h2>
<div class="dev-hub">
<div class="dev-tile" data-ico="\u{1F4CA}"><b>Size and shape for each portal</b><span>Poki wants a square of at least 628 px. CrazyGames wants three: 1920x1080, 800x1200 and 800x800. We tell you which ones your file covers and which are still missing.</span></div>
<div class="dev-tile" data-ico="\u{1F50E}"><b>Does it still read when small?</b><span>On a portal your cover is often 150 px wide, and on a phone even less. We shrink it and measure contrast and detail, then show it at real sizes.</span></div>
<div class="dev-tile" data-ico="\u{1F5BC}"><b>Borders and empty space</b><span>Both Poki and CrazyGames ask for no borders, padding or letterboxing. We look for flat bands on the edges.</span></div>
<div class="dev-tile" data-ico="\u{1F3C5}"><b>Colour and clutter</b><span>Too grey, too dark, too busy, or the same colour as the portal behind it. These are the covers people scroll past.</span></div>
</div>
<aside class="sg-feature gc-teaser"><div><p class="sg-feature-k">Played by our team</p><p class="sg-feature-t">The check measures your image. A <strong>review</strong> is our team playing your game for 30+ minutes, and it includes a cover verdict with a concept for a stronger one. <strong>${esc(price)}</strong>.</p></div><a class="btn big" href="${ur('/game-review/')}">Get a review</a></aside>
<h2>FAQ</h2>
<div class="faq-list">
<details class="faq-item"><summary>Is my image uploaded anywhere?</summary><p>No. The file is read by your own browser and the numbers are computed on your device. Close the page and it is gone.</p></details>
<details class="faq-item"><summary>Should the cover have the game's name on it?</summary><p>It depends on the portal. Poki asks for no text at all on the thumbnail. CrazyGames recommends the game's name and nothing else (no "New", "Play now" or logos). If you send to both, make a version of each.</p></details>
<details class="faq-item"><summary>Can a tool judge whether a cover is good?</summary><p>Only part of it. It measures what can be measured: size, borders, contrast, colour and clutter, and it shows the cover next to other games so you can judge it yourself. Whether it makes people want to play is a human call, which is what our review is for.</p></details>
</div>
<div class="dev-end"><p>Got a cover you like? Send your game to us. It's free and non-exclusive.</p><a class="btn" href="${ur('/submit-game/')}">Submit your game</a></div>
<script>
(function(){
  var NB=${nb};
  var zone=document.getElementById('cc-zone'), input=document.getElementById('cc-file'), out=document.getElementById('cc-out');
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  ['dragenter','dragover'].forEach(function(t){zone.addEventListener(t,function(e){e.preventDefault();zone.classList.add('on');});});
  ['dragleave','drop'].forEach(function(t){zone.addEventListener(t,function(e){e.preventDefault();zone.classList.remove('on');});});
  zone.addEventListener('drop',function(e){var f=e.dataTransfer&&e.dataTransfer.files[0]; if(f) run(f);});
  input.addEventListener('change',function(){ if(input.files[0]) run(input.files[0]); });
  function lum(r,g,b){return .2126*r+.7152*g+.0722*b;}
  function sample(img,maxSide){var s=Math.min(1,maxSide/Math.max(img.width,img.height)),w=Math.max(1,Math.round(img.width*s)),h=Math.max(1,Math.round(img.height*s)),c=document.createElement('canvas');c.width=w;c.height=h;var x=c.getContext('2d');x.drawImage(img,0,0,w,h);return {w:w,h:h,d:x.getImageData(0,0,w,h).data};}
  function stats(px){ // contrast, edge density, colourfulness, brightness
    var w=px.w,h=px.h,d=px.d,n=w*h,L=new Float32Array(n),sum=0,rg=[],yb=[];
    for(var i=0;i<n;i++){var r=d[i*4],g=d[i*4+1],b=d[i*4+2];L[i]=lum(r,g,b);sum+=L[i];rg.push(r-g);yb.push(.5*(r+g)-b);}
    var mean=sum/n,v=0;for(i=0;i<n;i++)v+=(L[i]-mean)*(L[i]-mean);var contrast=Math.sqrt(v/n);
    var e=0;for(var y=1;y<h-1;y++)for(var x=1;x<w-1;x++){var k=y*w+x,gx=L[k+1]-L[k-1],gy=L[k+w]-L[k-w];e+=Math.sqrt(gx*gx+gy*gy);}
    var edge=e/((w-2)*(h-2));
    function ms(a){var m=0;for(var j=0;j<a.length;j++)m+=a[j];m/=a.length;var s=0;for(j=0;j<a.length;j++)s+=(a[j]-m)*(a[j]-m);return [m,Math.sqrt(s/a.length)];}
    var a=ms(rg),c=ms(yb),colour=Math.sqrt(a[1]*a[1]+c[1]*c[1])+.3*Math.sqrt(a[0]*a[0]+c[0]*c[0]);
    return {mean:mean,contrast:contrast,edge:edge,colour:colour};
  }
  function border(px){ // flat band on any edge (letterbox / frame)
    var w=px.w,h=px.h,d=px.d,res=[];
    function band(get,len,depth){var m=0,s=0,c=0;for(var t=0;t<depth;t++)for(var u=0;u<len;u++){var p=get(t,u),l=lum(d[p],d[p+1],d[p+2]);m+=l;s+=l*l;c++;}m/=c;return Math.sqrt(Math.max(0,s/c-m*m));}
    var dh=Math.max(2,Math.round(h*.04)),dw=Math.max(2,Math.round(w*.04));
    if(band(function(t,u){return (t*w+u)*4;},w,dh)<4)res.push('top');
    if(band(function(t,u){return ((h-1-t)*w+u)*4;},w,dh)<4)res.push('bottom');
    if(band(function(t,u){return (u*w+t)*4;},h,dw)<4)res.push('left');
    if(band(function(t,u){return (u*w+(w-1-t))*4;},h,dw)<4)res.push('right');
    return res;
  }
  function pokiClash(px){var d=px.d,n=px.w*px.h,c=0;for(var i=0;i<n;i++){var dr=d[i*4]-131,dg=d[i*4+1]-255,db=d[i*4+2]-231;if(dr*dr+dg*dg+db*db<45*45)c++;}return c/n;}
  function run(file){
    if(!/^image\\//.test(file.type)){out.hidden=false;out.innerHTML='<p class="gc-err">That is not an image file. Use PNG, JPG or WebP.</p>';return;}
    var url=URL.createObjectURL(file),img=new Image();
    img.onload=function(){report(file,img,url);};
    img.onerror=function(){out.hidden=false;out.innerHTML='<p class="gc-err">Your browser could not open that image.</p>';};
    img.src=url;
  }
  function report(file,img,url){
    var W=img.naturalWidth,H=img.naturalHeight,ar=W/H,checks=[],score=100;
    function add(st,label,detail,pen){checks.push({status:st,label:label,detail:detail});score-=pen||0;}
    var shape=Math.abs(ar-1)<.04?'square':Math.abs(ar-16/9)<.04?'16:9':Math.abs(ar-2/3)<.04?'2:3':Math.abs(ar-4/3)<.04?'4:3':ar>1?'wide':'tall';
    var fits=[],miss=[];
    if(shape==='square'){ if(W>=628)fits.push('Poki thumbnail (628x628 or more)');else miss.push('Poki needs at least 628x628');
      if(W>=800)fits.push('CrazyGames square (800x800)');else miss.push('CrazyGames square is 800x800'); }
    if(shape==='16:9'){ if(W>=1920)fits.push('CrazyGames landscape (1920x1080)');else miss.push('CrazyGames landscape is 1920x1080, yours is '+W+'x'+H); }
    if(shape==='2:3'){ if(W>=800)fits.push('CrazyGames portrait (800x1200)');else miss.push('CrazyGames portrait is 800x1200, yours is '+W+'x'+H); }
    if(shape==='4:3'){ fits.push(W>=800?'I Love Web Games and most portal grids (4:3, 800x600)':'4:3 grids, but 800x600 or more looks sharper'); }
    var all=[['square','a square of at least 800x800 (Poki, CrazyGames)'],['16:9','1920x1080 landscape (CrazyGames)'],['2:3','800x1200 portrait (CrazyGames)']];
    var rest=all.filter(function(a){return a[0]!==shape||miss.length;}).map(function(a){return a[1];});
    if(fits.length&&!miss.length) add('pass','Size: '+W+'x'+H+' ('+shape+')','Fits '+fits.join(' and ')+'. To cover both big portals you also need '+rest.join(', ')+'.');
    else if(fits.length) add('warn','Size: '+W+'x'+H+' ('+shape+')','Fits '+fits.join(', ')+'. But: '+miss.join('; ')+'.',8);
    else add(miss.length?'fail':'warn','Size: '+W+'x'+H+' ('+shape+')',(miss.length?miss.join('; ')+'. ':'This shape is not one the big portals ask for. ')+'Portals ask for '+all.map(function(a){return a[1];}).join(', ')+'.',miss.length?18:12);
    var kb=Math.round(file.size/1024);
    if(kb>1500) add('warn','File size: '+kb+' KB','Heavy for a thumbnail. Export as JPG or WebP at about 80% quality; it will look the same and load faster on phones.',4);
    else add('pass','File size: '+kb+' KB','Light enough for fast loading.');
    var big=sample(img,256),small=sample(img,96),b=border(big);
    if(b.length) add('fail','Border or flat band ('+b.join(', ')+')','The edge is one flat colour. Poki and CrazyGames both ask for no borders, padding or letterboxing. Let the art run to the edges.',15);
    else add('pass','No border','The art runs to the edges, as both portals ask.');
    var s=stats(small);
    if(s.contrast<32) add('fail','Contrast when small: low ('+Math.round(s.contrast)+')','Shrunk to tile size, the cover turns into one soft blob. Make the main object lighter or darker than the background, and give it an outline.',15);
    else if(s.contrast<46) add('warn','Contrast when small: medium ('+Math.round(s.contrast)+')','It reads, but it will not pop next to other games. More light against dark around the main object helps.',6);
    else add('pass','Contrast when small: good ('+Math.round(s.contrast)+')','The main shapes stay clear at tile size.');
    if(s.edge>34) add('warn','Busy: a lot of small detail','At tile size small details become noise. Poki advises one clear foreground object and a simple background.',8);
    else if(s.edge<7) add('warn','Very plain','There is not much to look at. Show the main character or the key moment of the game, big.',6);
    else add('pass','Detail level: balanced','Enough to look at, not so much that it turns to noise when small.');
    if(s.colour<28) add('warn','Colour: dull ('+Math.round(s.colour)+')','Grey or washed-out covers get scrolled past. Stronger, saturated colours stand out in a grid.',8);
    else add('pass','Colour: lively ('+Math.round(s.colour)+')','Strong enough colour to stand out in a grid.');
    if(s.mean<45) add('warn','Very dark overall','Dark covers disappear on dark portal themes. Lift the main object or add a light rim.',5);
    else if(s.mean>215) add('warn','Very bright overall','Very light covers lose their edges on white pages.',5);
    var pc=pokiClash(small);
    if(pc>.18) add('warn','Close to Poki\\'s background colour','About '+Math.round(pc*100)+'% of the cover is near #83FFE7, the colour behind thumbnails on Poki, so it may blend in there.',4);
    score=Math.max(0,Math.min(100,Math.round(score)));
    var cls=score>=85?'ok':score>=65?'mid':'bad',verdict=score>=85?'Ready for portals':score>=65?'Good, a few things to fix':'Needs work before portals';
    var rows=checks.map(function(c){var ic=c.status==='pass'?'\\u2705':c.status==='warn'?'\\u26A0\\uFE0F':'\\u274C';return '<li class="gc-'+c.status+'"><span class="gc-ic">'+ic+'</span><div><b>'+esc(c.label)+'</b><span>'+esc(c.detail)+'</span></div></li>';}).join('');
    function tile(src,mine,w){return '<figure class="cc-t'+(mine?' me':'')+'" style="width:clamp('+Math.round(w*.42)+'px,'+(w>150?30:21)+'%,'+w+'px);aspect-ratio:'+W+'/'+H+'"><img src="'+src+'" alt=""></figure>';}
    function grid(w,bg){var t=NB.slice(0,5).map(function(s){return tile(s,false,w);});t.splice(2,0,tile(url,true,w));return '<div class="cc-grid" style="background:'+bg+'">'+t.join('')+'</div>';}
    out.hidden=false;
    out.innerHTML='<div class="gc-score gc-'+cls+'"><b>'+score+'</b><div><strong>'+verdict+'</strong><span>'+esc(file.name)+'</span></div></div><ul class="gc-checks">'+rows+'</ul>'
      +'<h3 class="cc-h">Next to other games</h3><p class="muted small">Yours is the one with the outline. Real tile sizes: portal grid on a computer, then on a phone.</p>'
      +grid(170,'#11141f')+grid(170,'#f3f4f8')+grid(104,'#11141f')
      +'<p class="muted small">On Poki the page behind the tiles is mint green:</p>'+grid(130,'#83FFE7')
      +'<p class="gc-next">'+(score>=85?'Looks good. <a href="${ur('/submit-game/')}">Submit your game to us</a>, free.':'Want a human verdict and a concept for a stronger cover? <a href="${ur('/game-review/')}">Get a review from our team</a>.')+'</p>';
    try{ window.gtag && gtag('event','cover_check',{score:score}); }catch(e){}
    out.scrollIntoView({behavior:'smooth',block:'start'});
  }
})();
</script>`;
}
