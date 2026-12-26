(function reader(){
  if(globalThis.qingDu)return;
  const synth=window.speechSynthesis;
  const host=document.createElement('div');
  host.style.cssText='all:initial!important;position:fixed!important;right:14px!important;bottom:18px!important;z-index:2147483647!important;display:block!important';
  const root=host.attachShadow({mode:'closed'});
  root.innerHTML=`<style>
  section{font:14px/1.55 system-ui,'Microsoft YaHei',sans-serif;color:#182f34;background:#fcfdf9;border:1px solid #d3e4df;border-radius:18px;width:min(318px,calc(100vw - 62px));padding:15px;box-shadow:0 12px 50px #122d3833;max-height:80vh;overflow:auto;color-scheme:light}
  header,footer,label,nav{display:flex;align-items:center;gap:8px}header{font-size:17px;color:#006858}small{flex:1;color:#516867;font-size:12px}button,select{font:inherit;border:none;background:#ebf1ee;color:inherit;border-radius:9px;padding:7px 10px;cursor:pointer}button:hover{filter:brightness(.94)}button:disabled{opacity:.55;cursor:default}header button{padding:2px 8px;font-size:18px;background:transparent}nav button{flex:1}#play{background:#006858;color:white}p{margin:10px 0;padding:10px;background:#eff6f2;border-radius:9px;overflow-wrap:anywhere;max-height:95px;overflow:auto}progress,input{width:100%;accent-color:#007460}progress{height:6px;display:block;margin:0 0 12px}select{width:100%;min-width:0}label{margin-top:10px;white-space:nowrap}output{min-width:45px;text-align:right;font-variant-numeric:tabular-nums}footer{margin-top:12px}footer button{flex:1}details{margin-top:12px}summary{cursor:pointer;color:#45625e;font-size:13px}
  [hidden]{display:none!important}#mini{font:14px system-ui;background:#006858;color:white;border-radius:24px;box-shadow:0 3px 12px #122d3833;padding:10px 14px}
  </style><button hidden id="mini" title="展开轻读" aria-label="展开轻读">轻读</button><section lang="zh-CN" role="region" aria-label="轻读朗读控制">
  <header><b>轻读</b><small role="status"></small><button id="hide" title="收起面板，继续播放" aria-label="收起面板">−</button><button id="close" title="停止并关闭" aria-label="停止并关闭">×</button></header>
  <p></p><input id="seek" type="range" min="0" max="1" value="0" step="1" aria-label="朗读进度，按句跳转" title="拖动预览，松开跳转" style="display:block;margin:0 0 12px;cursor:pointer">
  <nav><button id="prev">上一段</button><button id="play">播放</button><button id="next">下一段</button><button id="stop">停止</button></nav>
  <footer><button id="here" style="background:#006858;color:white" title="点击后再点正文中的字 · Alt+Shift+R">从这里读</button><button id="all">朗读正文</button><button id="part">朗读选区</button></footer>
  <details><summary>语音设置</summary><label>声音<select></select></label>
  <small id="using"></small>
  <label>语速<input id="rate" type="range" min="0.5" max="2" step="0.05"><output></output></label>
  <label><input type="checkbox" style="width:auto" id="clear">清晰模式 · 保留句间停顿</label>
  <footer><button id="preset">清晰 1.35×</button></footer>
  <label>音量<input id="volume" type="range" min="0" max="1" step="0.05"><output></output></label>
  <small>在线声音可能将文字发送给语音服务商。如需离线朗读，请选择本地声音。</small></details></section>`;
  const $=selector=>root.querySelector(selector);
  const clearRate=1.35;
  const settings={voice:'',rate:clearRate,volume:1,clear:true};
  const words=new Intl.Segmenter('zh-CN',{granularity:'word'});
  function spokenText(text){
    if(!settings.clear)return text;
    return text.replace(/(?<![\d.,])([0-9]+(?:\.\d+)?)[%％]/g,'百分之$1')
      .replace(/(\d)\.(\d+)(?=倍|元|万|亿|公里|千米|公斤|小时|秒)/g,'$1点$2')
      .replace(/(百分之\d+)\.(\d+)/g,'$1点$2');
  }
  let parts=[],index=0,state='待播放',current=null,seq=0,voices=[],selection='',timer;
  function chunks(text){
    const result=[];
    for(const line of text.split(/\n+/)){
      let rest=line.trim();
      while(rest){
        let end=Math.min(64,rest.length);
        const sample=rest.slice(0,end);
        const sentence=sample.match(/[。！？!?]+[”’」』）】]*/);
        if(sentence)end=sentence.index+sentence[0].length;
        else if(end<rest.length){
          const last=[...sample.matchAll(/[；，、;：]|,(?!\d)|\s/g)].at(-1);
          if(last&&last.index>=15)end=last.index+1;
          else {
            for(const word of words.segment(rest.slice(0,96))){
              if(word.index>56)break;
              if(word.index>=32)end=word.index;
            }
          }
          if(/[\ud800-\udbff]/.test(rest[end-1]))end--;
        }
        const part=rest.slice(0,end);
        if(part.trim())result.push(part);rest=rest.slice(end);
      }
    }
    return result;
  }
  function article(){
    const content=Array.from(document.querySelectorAll('article,main,[role="main"]')).map(el=>el.innerText?.trim()||'').sort((a,b)=>b.length-a.length);
    return content[0]||document.body?.innerText||'';
  }
  let seeking=false;
  const seek=$('#seek');
  function render(message){
    if(seeking)return;
    $('#mini').textContent=state==='朗读中'?'♫ 轻读':state==='已暂停'?'Ⅱ 轻读':'轻读';
    $('small').textContent=state+(parts.length?' · '+(index+1)+' / '+parts.length:'');
    $('p').textContent=message||parts[index]||'请选中文字或打开文章页面。';
    seek.max=Math.max(1,parts.length-1);seek.disabled=parts.length<2||picking;
    seek.value=index;seek.setAttribute('aria-valuetext',(index+1)+' / '+parts.length);
    $('#play').textContent=state==='朗读中'?'暂停':state==='已暂停'?'继续':state==='完成'?'重播':'播放';
    $('#prev').disabled=!index;$('#next').disabled=index+1>=parts.length;
  }
  function list(){
    voices=synth.getVoices().filter(v=>/^(zh|cmn|yue)([-_]|$)/i.test(v.lang));
    const score=v=>(mandarin(v)?16:0)+(/neural|natural|自然|晓晓|云希/i.test(v.name)?8:0)+(/[-_]cn$/i.test(v.lang)?4:0)+(v.localService?2:0)+(v.default?1:0);
    voices.sort((a,b)=>score(b)-score(a));
    $('select').replaceChildren(new Option('自动 · 普通话',''),...voices.map(v=>new Option((v.localService?'本地 · ':'在线 · ')+v.name,v.voiceURI)));
    $('select').value=voices.some(v=>v.voiceURI===settings.voice)?settings.voice:'';
    $('#using').textContent='当前声音 · '+(selectedVoice()?.name||'请求浏览器提供普通话');
  }
  function mandarin(v){
    return /^(cmn|zh(?:[-_]hans)?(?:[-_](cn|sg))?$)/i.test(v.lang)&&!/粤|粵|方言|四川|东北|河南|陕西|Cantonese|dialect|liaoning|shaanxi|guangxi|sichuan|henan/i.test(v.name);
  }
  function selectedVoice(){
    return voices.find(v=>v.voiceURI===settings.voice)||voices.find(mandarin);
  }
  function cancel(){
    seq++;clearTimeout(timer);
    if(current){current=null;synth.cancel();if(synth.paused)synth.resume()}
  }
  function speak(){
    endPick();
    cancel();if(!parts.length)return;
    const text=parts[index];
    state='朗读中';render();
    const id=seq;
    const u=current=new SpeechSynthesisUtterance(spokenText(text));
    const voice=selectedVoice();
    if(voice)u.voice=voice;
    u.lang=voice?.lang.replaceAll('_','-')||'zh-CN';u.rate=settings.rate;u.volume=settings.volume;
    u.onend=()=>{
      if(id!==seq)return;
      current=null;
      if(index+1<parts.length){
        index++;render();
        const fast=settings.rate>=1.4;
        const gap=settings.clear&&settings.rate>=clearRate?(/[。！？!?][”’」』）】]*$/.test(text)?(fast?145:100): /[，；：、,;]$/.test(text)?(fast?65:45):0):0;
        if(state==='朗读中'){
          if(gap)timer=setTimeout(()=>{if(id===seq&&state==='朗读中')speak()},gap);
          else speak();
        }
      }
      else{state='完成';render()}
    };
    u.onerror=e=>{
      if(id!==seq)return;
      current=null;state='无法朗读';$('details').open=true;
      render('请切换中文声音，或安装系统中文语音包后重启浏览器。错误代码 '+e.error);
    };
    if(synth.paused)synth.resume();synth.speak(u);
  }
  let picking=false;
  function collapse(hidden){
    $('section').hidden=hidden;
    $('#mini').hidden=!hidden;
  }
  $('#hide').onclick=()=>collapse(true);
  $('#mini').onclick=()=>collapse(false);
  function endPick(){
    if(!picking)return;
    picking=false;
    window.removeEventListener('click',pickPoint,true);
    window.removeEventListener('keydown',escapePick,true);
    $('#here').textContent='从这里读';
    state=parts.length?'已暂停':'待播放';render();
  }
  function escapePick(event){
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();endPick()}
  }
  function beginPick(){
    collapse(false);
    if(picking)return endPick();
    cancel();picking=true;state='选择起点';
    $('#here').textContent='取消选点';
    render('请点击正文里想开始听的那个字。按 Esc 取消。');
    window.addEventListener('click',pickPoint,true);
    window.addEventListener('keydown',escapePick,true);
  }
  function textFrom(node,offset){
    const area=node.parentElement.closest('article,main,[role="main"]')||document.body;
    if(!area?.contains(node))return '';
    const walker=document.createTreeWalker(area,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
    walker.currentNode=node;
    const output=[];
    let block;
    for(let item=node;item;item=walker.nextNode()){
      if(item.nodeType===1){if(item.tagName==='BR')output.push('\n');continue}
      const parent=item.parentElement;
      if(parent.closest('script,style,noscript,textarea,select,button,[hidden],[aria-hidden="true"]'))continue;
      if(!parent.getClientRects().length||getComputedStyle(parent).visibility!=='visible')continue;
      const group=parent.closest('p,li,div,section,h1,h2,h3,h4,h5,h6,blockquote,td,pre');
      if(block!==group)output.push('\n');
      block=group;
      output.push(item===node?item.data.slice(offset):item.data);
    }
    return output.join('').trim();
  }
  function pickPoint(event){
    if(event.composedPath().includes(host)||event.button!==0)return;
    event.preventDefault();event.stopImmediatePropagation();
    const {clientX:x,clientY:y}=event;
    const caret=document.caretPositionFromPoint?.(x,y)||document.caretRangeFromPoint?.(x,y);
    const node=caret?.offsetNode||caret?.startContainer;
    const offset=caret?.offset??caret?.startOffset;
    if(node?.nodeType===3&&node.parentElement){
      // A click in the right half of a glyph places the caret after it.
      const range=document.createRange();
      for(let i of [offset,offset-1]){
        if(i<0||i>=node.length)continue;
        if(i>0&&/[\udc00-\udfff]/.test(node.data[i]))i--;
        range.setStart(node,i);range.setEnd(node,i+(node.data.codePointAt(i)>65535?2:1));
        if(!Array.from(range.getClientRects()).some(r=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom))continue;
        const text=textFrom(node,i);
        if(text)return start(text);
      }
    }
    render('没有点到文字，请直接点击正文中的一个字，或按 Esc 取消。');
  }
  $('#here').onclick=beginPick;
  function start(text){
    endPick();
    cancel();parts=chunks(text);index=0;
    if(!parts.length){state='无文字';render();return}
    list();if(voices.length)return speak();
    state='加载声音';render();timer=setTimeout(()=>{list();speak()},700);
  }
  seek.oninput=()=>{
    if(!seeking){
      seeking=true;
      const playing=state==='朗读中'||state==='加载声音';
      cancel();state=playing?'朗读中':'已暂停';
    }
    const target=Number(seek.value);
    $('small').textContent='跳转 · '+(target+1)+' / '+parts.length;
    $('p').textContent=parts[target];
    seek.setAttribute('aria-valuetext',(target+1)+' / '+parts.length);
  };
  function commitSeek(){
    if(!seeking)return;
    seeking=false;index=Number(seek.value);
    if(state==='朗读中')speak();else render();
  }
  seek.onchange=seek.onpointerup=seek.onpointercancel=seek.onblur=commitSeek;
  function stop(){seeking=false;endPick();cancel();index=0;state='已停止';render()}
  function toggle(){
    if(picking)return endPick();
    if(state==='朗读中'){if(current)synth.pause();else cancel();state='已暂停';render()}
    else if(state==='已暂停'&&current){synth.resume();state='朗读中';render()}
    else if(!parts.length)start(article());
    else{if(state==='完成')index=0;speak()}
  }
  function remember(){
    if(document.activeElement===host)return;
    selection=window.getSelection()?.toString().trim()||'';
  }
  function update(){
    $('#clear').checked=settings.clear;
    for(const key of ['rate','volume']){
      const input=$('#'+key);input.value=settings[key];
      input.nextElementSibling.textContent=key==='rate'?settings.rate+'×':Math.round(settings.volume*100)+'%';
    }
  }
  function save(){
    chrome.storage.local.set({settings});update();list();
    if(state==='朗读中')speak();else if(state==='已暂停')cancel();
  }
  $('select').onchange=e=>{settings.voice=e.target.value;save()};
  $('#clear').onchange=e=>{settings.clear=e.target.checked;save()};
  $('#preset').onclick=()=>{settings.rate=clearRate;settings.clear=true;save()};
  for(const key of ['rate','volume']){
    $('#'+key).oninput=e=>{settings[key]=Number(e.target.value);update()};
    $('#'+key).onchange=save;
  }
  $('#play').onclick=toggle;$('#stop').onclick=stop;
  $('#prev').onclick=()=>{index--;speak()};$('#next').onclick=()=>{index++;speak()};
  $('#all').onclick=()=>start(article());$('#part').onclick=()=>start(selection);
  $('#close').onclick=()=>{stop();host.remove();document.removeEventListener('selectionchange',remember);synth.removeEventListener('voiceschanged',list);parts=[];selection=''};
  globalThis.qingDu=async command=>{
    if(command==='stop'){if(host.isConnected)stop();return}
    if(command==='toggle'&&host.isConnected)return toggle();
    remember();
    if(!host.isConnected){
      collapse(false);
      document.documentElement.append(host);document.addEventListener('selectionchange',remember);synth.addEventListener('voiceschanged',list);
      const stored=await chrome.storage.local.get('settings');
      Object.assign(settings,stored.settings);
      if(settings.clearPresetApplied!==clearRate){
        settings.rate=clearRate;
        settings.clear=true;
        settings.clearPresetApplied=clearRate;
        await chrome.storage.local.set({settings});
      }
      update();
    }
    if(host.isConnected){if(command==='pick')beginPick();else start(selection||article())}
  };
})();
