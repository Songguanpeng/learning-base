/* =========================================================
   小书灵 · 养成系统  nurture.js
   挂在原有闯关页之上：不改动任何原有玩法，只在关键节点挂钩
   —— 背诵关通过 / 听写打分 / 描红过关 → 掉墨滴、涨成长
   数据独立存 localStorage('ywsx3a_nurture_v1')，不污染原进度
   ========================================================= */
(function(){
'use strict';

/* ---------------- 常量 ---------------- */
var KEY='ywsx3a_nurture_v1';
var DAILY_CAP=60;              // 每天最多能挣多少墨滴（防止一次刷完）
var FEED_COST=8;               // 喂一次书灵消耗
var MOOD_DECAY=20;             // 每天自然掉的心情

var STAGES=[
  {n:'墨团',  xp:0,   say:'咕噜……咕噜……'},
  {n:'墨宝',  xp:40,  say:'我会跟着你念诗啦！'},
  {n:'小书童',xp:120, say:'“霜”和“箱”，我今天终于分清了。'},
  {n:'书生',  xp:260, say:'你出题吧，我接着。'},
  {n:'大儒',  xp:480, say:'一册书读完了，还有下一册。'}
];

/* 书房陈设：id / 名字 / 价格 / 一句话 */
var DECOR=[
  {id:'bi',   name:'竹笔架',   cost:30,  note:'三支笔搁着，像三根小竹子'},
  {id:'yan',  name:'青瓷水盂', cost:40,  note:'洗笔用的，水总是浅青色'},
  {id:'lu',   name:'小灯笼',   cost:50,  note:'晚上写字不伤眼睛'},
  {id:'lan',  name:'一盆兰草', cost:60,  note:'叶子细，风一吹就点头'},
  {id:'xiang',name:'铜香炉',   cost:80,  note:'一缕烟，书房就安静了'},
  {id:'pu',   name:'旧蒲团',   cost:70,  note:'书灵就坐在上面读书'},
  {id:'shu',  name:'木格书架', cost:120, note:'格子不多，够放一册书'},
  {id:'mao',  name:'窗边小猫', cost:150, note:'它只听书灵的话'}
];

/* 每日一谜（答对得奇物） */
var RIDDLES=[
  {q:'千条线，万条线，掉到水里看不见。', o:['雨','柳枝','头发','面条'], a:0},
  {q:'身穿绿衣裳，肚里水汪汪，生的孩子多，个个黑脸膛。', o:['西瓜','冬瓜','南瓜','黄瓜'], a:0},
  {q:'一棵树，五个杈，不长叶，不开花。', o:['手','脚','头发','耳朵'], a:0},
  {q:'上边毛，下边毛，中间一颗黑葡萄。', o:['眼睛','嘴巴','鼻子','耳朵'], a:0},
  {q:'有面没有口，有脚没有手，虽有四只脚，自己不会走。', o:['桌子','椅子','床','柜子'], a:0},
  {q:'池塘里有一群小逗号，游来游去真热闹。', o:['蝌蚪','小鱼','水草','泡泡'], a:0},
  {q:'小时绷着脸，老来笑开颜，越老越好看，粒粒金灿灿。', o:['稻穗','苹果','花苞','竹笋'], a:0},
  {q:'有风不动无风动，不动无风动有风。', o:['扇子','旗子','风车','风筝'], a:0},
  {q:'一个娃娃小不点，一件红衫身上穿，把它放进火里烧，噼啪一声笑开颜。', o:['爆竹','蜡烛','灯笼','炉子'], a:0},
  {q:'白白身子细又长，泥里生来泥里长。', o:['藕','萝卜','山药','甘蔗'], a:0}
];

/* 奇物（彩蛋奖励） */
var RELICS=[
  {id:'yin',  g:'印', name:'小印章', note:'第一枚属于自己的章'},
  {id:'juan', g:'签', name:'旧书签', note:'夹在《古诗三首》里的一片银杏'},
  {id:'ling', g:'铃', name:'铜铃铛', note:'风一吹就响，书灵最喜欢'}
];

/* ---------------- 状态 ---------------- */
function today(){
  var d=new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function dayDiff(a,b){                       // b - a 的天数
  if(!a)return 999;
  var pa=a.split('-').map(Number),pb=b.split('-').map(Number);
  var ta=Date.UTC(pa[0],pa[1]-1,pa[2]),tb=Date.UTC(pb[0],pb[1]-1,pb[2]);
  return Math.round((tb-ta)/86400000);
}
function blank(){
  return {ink:0, xp:0, mood:100, inkToday:0, day:'', lastDay:'', moodDay:'',
          streak:0, days:0, chars:{}, decor:[], relics:[], fedToday:0,
          tasks:{q:0,w:0,d:0}, taskDone:{}, eggDay:'', eggOk:0, born:today()};
}
var ps=(function(){
  try{
    var raw=localStorage.getItem(KEY);
    if(raw){
      var o=JSON.parse(raw);
      if(o&&typeof o==='object'){
        var b=blank();
        for(var k in b) if(o[k]===undefined) o[k]=b[k];
        return o;
      }
    }
  }catch(e){}
  return blank();
})();
function saveP(){ try{ localStorage.setItem(KEY,JSON.stringify(ps)); }catch(e){} }

/* 跨天处理：心情衰减、任务清零、连续天数 */
function rollDay(){
  var t=today();
  if(ps.day===t)return false;
  if(!ps.moodDay){ ps.moodDay=t; }
  else if(ps.moodDay!==t){
    var gap=dayDiff(ps.moodDay,t);
    if(gap>0) ps.mood=Math.max(0, ps.mood - MOOD_DECAY*Math.min(gap,5));
    ps.moodDay=t;
  }
  if(ps.lastDay&&dayDiff(ps.lastDay,t)>1) ps.streak=0;
  ps.day=t; ps.inkToday=0; ps.fedToday=0;
  ps.tasks={q:0,w:0,d:0}; ps.taskDone={};
  saveP();
  return true;
}

/* ---------------- 小工具 ---------------- */
function isNewDay(){ return ps.day!==today() || ps.lastDay!==today(); }
function stageIdx(){
  var i=0;
  for(var k=0;k<STAGES.length;k++) if(ps.xp>=STAGES[k].xp) i=k;
  return i;
}
function nextStage(){ var i=stageIdx(); return i<STAGES.length-1?STAGES[i+1]:null; }
function stagePct(){
  var i=stageIdx(), nx=nextStage();
  if(!nx)return 100;
  var lo=STAGES[i].xp, hi=nx.xp;
  return Math.max(0,Math.min(100,Math.round((ps.xp-lo)/(hi-lo)*100)));
}
function inkLeft(){ return Math.max(0, DAILY_CAP-ps.inkToday); }

function nurToast(msg){
  var box=document.getElementById('nurToasts');
  if(!box){box=document.createElement('div');box.id='nurToasts';box.className='nur-toasts';document.body.appendChild(box);}
  var el=document.createElement('div');
  el.className='nur-toast';el.textContent=msg;box.appendChild(el);
  setTimeout(function(){el.remove();},2200);
}

/* ---------------- 奖励入口 ---------------- */
/* ink 受每日上限约束；xp 不受限 */
function gain(ink,xp,label){
  var got=0;
  if(ink>0){
    got=Math.min(ink,inkLeft());
    if(got>0){ps.ink+=got;ps.inkToday+=got;}
  }
  if(xp>0)ps.xp+=xp;
  saveP();
  if(got>0&&label)nurToast('墨滴 +'+got+'　'+label);
  else if(got===0&&ink>0&&label)nurToast('今天的墨滴满啦，明天再来～');
  return got;
}

/* 背诵关结束时调用 */
function afterQuiz(st,newly){
  rollDay();
  ps.tasks.q=Math.min(1,(ps.tasks.q||0)+1);
  var ink = st===3?12 : st===2?9 : st>0?6 : 0;
  var xp  = st===3?10 : st===2?7 : st>0?5 : 2;
  if(!newly && ink>0){ ink=Math.ceil(ink/2); xp=Math.ceil(xp/2); }   // 重复刷同一关减半，鼓励往前走
  var got=gain(ink,xp,st>0?'（背诵关 '+st+' 星）':'（认真闯了一关）');
  checkTasks();
  saveP();
  lastGain=got;
  return got;
}
var lastGain=0;
/* 听写打分调用：words=词语数组，score=分数 */
function onWords(words,score){
  rollDay();
  if(!words||!words.length)return;
  var ink = score>=85?3 : score>=60?2 : 0;
  var xp  = score>=85?3 : score>=60?2 : 1;
  var unlocked=[];
  if(score>=60){
    words.forEach(function(w){
      String(w).split('').forEach(function(ch){
        if(TABLES.charPinyin&&TABLES.charPinyin[ch]&&!ps.chars[ch]){ ps.chars[ch]=Date.now(); unlocked.push(ch); }
      });
    });
    ps.tasks.d=(ps.tasks.d||0)+words.length;
  }
  gain(ink,xp,'（听写 '+score+' 分）');
  if(unlocked.length)nurToast('字灵点亮：'+unlocked.slice(0,3).join(' ')+(unlocked.length>3?'…':''));
  checkTasks();
  saveP();
}
/* 描红过关调用 */
function onChar(ch){
  rollDay();
  var fresh=!ps.chars[ch];
  if(fresh)ps.chars[ch]=Date.now();
  ps.tasks.w=(ps.tasks.w||0)+1;
  gain(fresh?3:1,fresh?4:1,fresh?('（「'+ch+'」字灵点亮）'):'（又练了一遍「'+ch+'」）');
  checkTasks();
  saveP();
  if(!fresh)nurToast('「'+ch+'」已经点亮过啦，温习也加分');
}

/* 每日任务 */
var TASKS=[
  {k:'q',name:'背一关',     need:1, txt:'任意一关，答对一半以上'},
  {k:'w',name:'描三个字',   need:3, txt:'写字台里描对 3 个生字'},
  {k:'d',name:'听写五个词', need:5, txt:'听写本或听写闯关，写对 5 个词'}
];
function checkTasks(){
  TASKS.forEach(function(t){
    if(ps.taskDone[t.k])return;
    if((ps.tasks[t.k]||0)>=t.need){
      ps.taskDone[t.k]=1;
      ps.ink+=5; ps.xp+=3; saveP();
      nurToast('今日任务「'+t.name+'」完成　墨滴 +5');
    }
  });
  var all=TASKS.every(function(t){return ps.taskDone[t.k];});
  if(all&&!ps.taskDone.__all){
    ps.taskDone.__all=1; ps.ink+=10; ps.xp+=5; saveP();
    nurToast('今天三件事全做完啦，额外墨滴 +10');
  }
}

/* ---------------- 书灵形象 ---------------- */
var _uid=0;
function spiritSvg(stage,mood,scale){
  var id='sg'+(_uid++);
  var happy = mood>=60, sad = mood<30;
  var eyes = happy
    ? '<path d="M39 63q8-8 16 0" stroke="#fff" stroke-width="4.2" fill="none" stroke-linecap="round"/>'+
      '<path d="M65 63q8-8 16 0" stroke="#fff" stroke-width="4.2" fill="none" stroke-linecap="round"/>'
    : sad
    ? '<ellipse cx="47" cy="65" rx="7.4" ry="5.6" fill="#fff"/><ellipse cx="73" cy="65" rx="7.4" ry="5.6" fill="#fff"/>'+
      '<circle cx="47" cy="67" r="3.4" fill="#2b2f36"/><circle cx="73" cy="67" r="3.4" fill="#2b2f36"/>'
    : '<ellipse cx="47" cy="63" rx="7.6" ry="8" fill="#fff"/><ellipse cx="73" cy="63" rx="7.6" ry="8" fill="#fff"/>'+
      '<circle cx="48" cy="64" r="4" fill="#2b2f36"/><circle cx="74" cy="64" r="4" fill="#2b2f36"/>'+
      '<circle cx="49.6" cy="62" r="1.5" fill="#fff"/><circle cx="75.6" cy="62" r="1.5" fill="#fff"/>';
  var mouth = happy ? '<path d="M55 79q5 5 10 0" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
            : sad  ? '<path d="M56 82q4-4 8 0" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
                   : '<path d="M57 80h6" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>';

  var BODY='M60 16c22 0 37 24 37 51 0 28-16 47-37 47S23 95 23 67C23 40 38 16 60 16z';
  var frontClip='', frontFree='', top='';
  if(stage>=1){ // 抱一本书
    frontFree+='<g transform="translate(44,90) rotate(-6)">'+
      '<rect x="0" y="0" width="32" height="22" rx="3" fill="#f3e7cb" stroke="#c9a24d" stroke-width="1.6"/>'+
      '<line x1="16" y1="0" x2="16" y2="22" stroke="#c9a24d" stroke-width="1.4"/></g>';
  }
  if(stage>=2){ // 红发带（沿头顶剪裁，不会从两侧穿出来）
    frontClip+='<path d="M22 32q38-14 76 0l-1 10q-37-11-74 0z" fill="#d9553b"/>';
  }
  if(stage>=3){ // 方巾小帽
    top+='<path d="M42 30h36l-5-12H47z" fill="#4b5261"/>'+
      '<rect x="40" y="28" width="40" height="5" rx="2.5" fill="#5a6271"/>'+
      '<circle cx="60" cy="16" r="2.6" fill="#c9a24d"/>';
  }
  if(stage>=4){ // 扇子
    frontFree+='<g transform="translate(96,72) rotate(16)"><path d="M0 0a20 20 0 0 1 26 -10z" fill="#f0e3c2" stroke="#c9a24d" stroke-width="1.5"/>'+
      '<line x1="0" y1="0" x2="20" y2="2" stroke="#c9a24d" stroke-width="1.2"/></g>';
  }

  return '<svg viewBox="0 0 120 132" width="120" height="132" class="nur-spirit">'+
    '<defs><radialGradient id="'+id+'" cx="38%" cy="30%" r="75%">'+
      '<stop offset="0%" stop-color="#5b6270"/><stop offset="100%" stop-color="#2f3540"/></radialGradient>'+
      '<clipPath id="cp'+id+'"><path d="'+BODY+'"/></clipPath></defs>'+
    '<ellipse cx="60" cy="124" rx="32" ry="6" fill="#3a3f4a" opacity=".14"/>'+
    '<path d="'+BODY+'" fill="url(#'+id+')"/>'+
    '<g clip-path="url(#cp'+id+')">'+frontClip+'</g>'+
    '<path d="M60 20c-6-6-8-12-3-17 4 4 9 9 10 16z" fill="#2b303a"/>'+
    '<ellipse cx="60" cy="98" rx="26" ry="15" fill="#fff" opacity=".1"/>'+
    '<g class="nur-eyes">'+eyes+'</g>'+
    '<circle cx="33" cy="76" r="5.4" fill="#e8877a" opacity=".5"/>'+
    '<circle cx="87" cy="76" r="5.4" fill="#e8877a" opacity=".5"/>'+
    mouth+
    '<ellipse cx="20" cy="84" rx="7" ry="6" fill="#454c59"/>'+
    '<ellipse cx="100" cy="84" rx="7" ry="6" fill="#454c59"/>'+
    frontFree+
    top+
    '</svg>';
}

/* ---------------- 书房场景 ---------------- */
function decorSvg(id){
  var m={
    bi:'<g transform="translate(30,112)"><rect x="0" y="0" width="46" height="7" rx="3" fill="#b9986a"/>'+
       '<path d="M8 0v-16M22 0v-21M36 0v-13" stroke="#8a6d3b" stroke-width="4" stroke-linecap="round"/></g>',
    yan:'<g transform="translate(80,132)"><path d="M0 6q11 14 24 0l-2 10H2z" fill="#bcd6d0" stroke="#8fb3ab" stroke-width="1.4"/>'+
       '<ellipse cx="12" cy="6" rx="12" ry="4.4" fill="#dcf0eb" stroke="#8fb3ab" stroke-width="1.4"/></g>',
    lu:'<g transform="translate(126,4)"><line x1="0" y1="0" x2="0" y2="10" stroke="#c9a24d" stroke-width="1.6"/>'+
       '<rect x="-9" y="9" width="18" height="4" rx="2" fill="#c9a24d"/>'+
       '<ellipse cx="0" cy="25" rx="13" ry="13" fill="#e0603f"/>'+
       '<rect x="-9" y="37" width="18" height="4" rx="2" fill="#c9a24d"/>'+
       '<line x1="0" y1="41" x2="0" y2="50" stroke="#e0603f" stroke-width="1.6"/></g>',
    lan:'<g transform="translate(14,120)"><path d="M14 30C8 16 8 6 14 0" stroke="#5c8a63" stroke-width="3" fill="none" stroke-linecap="round"/>'+
       '<path d="M14 30C20 18 24 10 30 6" stroke="#6c9c72" stroke-width="3" fill="none" stroke-linecap="round"/>'+
       '<path d="M14 30C6 24 0 20 -2 12" stroke="#4f7c56" stroke-width="3" fill="none" stroke-linecap="round"/>'+
       '<path d="M2 30h24l-4 8H6z" fill="#c08a5a"/></g>',
    xiang:'<g transform="translate(104,130)"><path d="M0 8q11 11 24 0l-2 10H2z" fill="#b0a48f"/>'+
       '<ellipse cx="12" cy="8" rx="12" ry="4.2" fill="#cbbfa6"/>'+
       '<path d="M12 2c-5-7 3-10 0-16" stroke="#cbbfa6" stroke-width="2" fill="none" stroke-linecap="round"/></g>',
    pu:'<ellipse cx="160" cy="152" rx="36" ry="8" fill="#dcc59c" stroke="#bda275" stroke-width="1.5"/>',
    shu:'<g transform="translate(8,50)"><rect width="52" height="72" rx="3" fill="#c9a878" stroke="#a88558" stroke-width="1.6"/>'+
       '<line x1="0" y1="24" x2="52" y2="24" stroke="#a88558" stroke-width="1.4"/>'+
       '<line x1="0" y1="48" x2="52" y2="48" stroke="#a88558" stroke-width="1.4"/>'+
       '<rect x="4" y="6" width="6" height="17" fill="#e0603f"/><rect x="12" y="4" width="6" height="19" fill="#5c8a63"/>'+
       '<rect x="20" y="7" width="6" height="16" fill="#4a7ea8"/><rect x="5" y="28" width="6" height="18" fill="#c9a24d"/>'+
       '<rect x="13" y="30" width="6" height="16" fill="#8a6d3b"/></g>',
    mao:'<g transform="translate(258,124)"><ellipse cx="15" cy="20" rx="15" ry="10" fill="#8a8175"/>'+
       '<circle cx="10" cy="8" r="8" fill="#9a9184"/>'+
       '<path d="M4 1l1-8 6 5M16 1l-1-8-6 5" fill="#9a9184"/>'+
       '<path d="M24 22c9 0 9-11 2-11" stroke="#8a8175" stroke-width="3" fill="none" stroke-linecap="round"/>'+
       '<circle cx="7" cy="7" r="1.2" fill="#3a3f4a"/><circle cx="13" cy="7" r="1.2" fill="#3a3f4a"/></g>'
  };
  return m[id]||'';
}
/* 每件陈设在场景里的取景框，用于商店小图标 */
var IB={bi:'26 86 54 40', yan:'74 126 36 30', lu:'109 0 34 58', lan:'6 116 44 46',
        xiang:'100 104 32 48', pu:'120 142 80 22', shu:'2 44 62 82', mao:'244 110 46 50'};
function decorIcon(id){
  return '<svg viewBox="'+(IB[id]||'0 0 60 60')+'">'+decorSvg(id)+'</svg>';
}
function sceneSvg(){
  var items=DECOR.filter(function(d){return ps.decor.indexOf(d.id)>=0;})
                 .map(function(d){return decorSvg(d.id);}).join('');
  return '<svg viewBox="0 0 320 200">'+
    '<rect width="320" height="200" fill="#fbf6ec"/>'+
    '<rect y="160" width="320" height="40" fill="#f1e7d4"/>'+
    '<rect x="210" y="10" width="98" height="78" rx="4" fill="#eaf3f7" stroke="#cbbfa6" stroke-width="3"/>'+
    '<line x1="259" y1="10" x2="259" y2="88" stroke="#cbbfa6" stroke-width="2"/>'+
    '<line x1="210" y1="49" x2="308" y2="49" stroke="#cbbfa6" stroke-width="2"/>'+
    '<rect y="146" width="320" height="9" fill="#c9a878"/>'+
    '<rect y="155" width="320" height="6" fill="#b9986a"/>'+
    items+
    '<g transform="translate(160,152) scale(0.78) translate(-60,-120)">'+spiritSvg(stageIdx(),ps.mood)+'</g>'+
    '</svg>';
}

/* ---------------- 首页卡片 ---------------- */
function inkPill(){
  return '<span class="pill ink-pill" title="墨滴：可以用来喂书灵、添置书房陈设">'+
    '<svg viewBox="0 0 24 24"><path d="M12 2.6c3.6 4.6 6 7.9 6 11.2a6 6 0 1 1-12 0c0-3.3 2.4-6.6 6-11.2z" fill="#fff"/></svg>'+
    ps.ink+'</span>';
}
function homeCard(){
  rollDay();
  var st=stageIdx(), nx=nextStage();
  var left=TASKS.filter(function(t){return !ps.taskDone[t.k];}).length;
  var say;
  if(ps.lastDay!==today()) say='你回来啦！今天第一件事是先签到，我等着呢。';
  else if(left>0) say='今天还有 '+left+' 件小事没做完，做完我就有墨滴吃饭了。';
  else say='今天的功课都做完了，剩下的时间我陪你写字。';
  return '<div class="chapter study-card">'+
    '<h2><span class="tag" style="background:#c9a24d">小书房</span>我的小书灵</h2>'+
    '<div class="row">'+
      '<div class="ava">'+spiritSvg(st,nx?70:95)+'</div>'+
      '<div class="info">'+
        '<div class="nm">'+STAGES[st].n+'<em>'+(nx?'距离'+nx.n+' '+stagePct()+'%':'已满级')+'</em></div>'+
        '<div class="say">'+say+'</div>'+
        '<div class="mini-bar"><i style="width:'+stagePct()+'%"></i></div>'+
        '<div class="tips">字灵图鉴 '+Object.keys(ps.chars).length+'/250 · 今日墨滴 '+ps.inkToday+'/'+DAILY_CAP+' · 累计来 '+ps.days+' 天</div>'+
      '</div>'+
    '</div>'+
    '<div class="act" style="margin-top:12px">'+
      '<button class="btn" data-act="study" style="flex:1">进入小书房</button>'+
    '</div>'+
  '</div>';
}

/* ---------------- 书房页面 ---------------- */
function viewStudy(){
  rollDay();
  var st=stageIdx(), nx=nextStage();
  var signed = ps.lastDay===today();
  var left=TASKS.filter(function(t){return !ps.taskDone[t.k];});

  var html='<div class="qbar">'+
    '<button class="back" data-act="home">'+SVG.back+'</button>'+
    '<span class="tt">小书房</span>'+
    '<span class="cnt">'+STAGES[st].n+'</span>'+
  '</div>';

  /* 场景 */
  html+='<div class="nur-scene">'+sceneSvg()+
    '<div class="nur-bubble">'+STAGES[st].say+'</div></div>';

  /* 状态卡 */
  html+='<div class="nur-cardm">'+
    '<h3 class="nur-h"><span class="tag">书灵</span>'+STAGES[st].n+
      '<span class="r">距离'+(nx?nx.n:'——')+'</span></h3>'+
    '<div class="nur-lv"><b>'+ps.xp+'</b> 点成长值 · 心情 '+ps.mood+'/100</div>'+
    '<div class="nur-bar"><i style="width:'+stagePct()+'%"></i></div>'+
    '<div class="nur-line"><span>成长</span><span>'+(nx?ps.xp+' / '+nx.xp:'满级')+'</span></div>'+
    '<div class="nur-bar mood"><i style="width:'+ps.mood+'%"></i></div>'+
    '<div class="nur-line"><span>心情（饿了会掉，喂一顿就回来）</span><span>'+ps.mood+'%</span></div>'+
    '<div class="nur-btns">'+
      '<button class="btn warm" data-act="feed" '+(ps.ink<FEED_COST?'disabled':'')+'>🍚 喂一顿 · '+FEED_COST+' 墨滴</button>'+
      '<button class="btn ghost" data-act="pet" style="flex:0 0 40%">摸头</button>'+
    '</div>'+
    '<div class="nur-line" style="margin-top:10px;justify-content:space-between">'+
      '<span>墨滴 '+ps.ink+'（今日已挣 '+ps.inkToday+'/'+DAILY_CAP+'）</span>'+
      '<span>'+(ps.ink<FEED_COST?'再去做几道题就有墨滴了':'')+'</span>'+
    '</div>'+
  '</div>';

  /* 今日 */
  html+='<div class="nur-cardm">'+
    '<h3 class="nur-h"><span class="tag">今日</span>签到与三件小事'+
      '<span class="r">连来 '+ps.streak+' 天</span></h3>';
  if(!signed){
    html+='<div class="nur-sign"><span class="flow">🖌️</span><div class="tx">'+
      '<b>晨读签到</b>来了就先领 10 滴墨，今天的墨滴今天用完最划算。</div>'+
      '<button class="btn" data-act="sign" style="flex:0 0 auto">签到</button></div>';
  }else{
    html+='<div class="nur-sign"><span class="flow">✅</span><div class="tx">'+
      '<b>今天已经签到</b>连来 '+ps.streak+' 天（断一天不清零，累计天数照算）。</div></div>';
  }
  TASKS.forEach(function(t){
    var done=ps.taskDone[t.k];
    var cur=Math.min(t.need,ps.tasks[t.k]||0);
    html+='<div class="nur-task '+(done?'done':'')+'">'+
      '<span class="ck">'+(done?'✓':'')+'</span>'+
      '<span class="t"><b>'+t.name+'</b><div class="p">'+t.txt+' · '+cur+'/'+t.need+'</div></span>'+
      '<span style="font-size:11.5px;color:#a08f7a">+5 墨滴</span></div>';
  });
  if(!left.length)html+='<div class="nur-footnote">三件都做完了，额外 +10 墨滴已经到账。</div>';
  /* 彩蛋 */
  var rid=RIDDLES[riddleIdx()];
  if(ps.eggDay!==today()){
    html+='<div class="act" style="margin-top:10px"><button class="btn ghost" data-act="egg" style="flex:1">🎁 今日一谜（有奇物）</button></div>';
  }else{
    html+='<div class="nur-footnote">今日一谜已经猜过了'+(ps.eggOk?'，答对了':'，明天再来')+'。</div>';
  }
  html+='</div>';

  /* 图鉴（内容最长，放到陈设之后，别把商店压到页脚） */
  var atlasHtml='';
  var all=[]; ((window.TABLES&&TABLES.write)||[]).forEach(function(g){
    g.chars.forEach(function(c){ all.push({c:c.c,p:c.p,lesson:g.lesson}); });
  });
  var got=all.filter(function(x){return ps.chars[x.c];}).length;
  atlasHtml+='<div class="nur-cardm"><h3 class="nur-h"><span class="tag">图鉴</span>字灵图鉴'+
    '<span class="r">'+got+' / '+all.length+'</span></h3>'+
    '<div class="nur-footnote" style="text-align:left;margin:0 0 6px">写字台里描对一个字，或者听写时写对一个词，里面的字就会点亮一只字灵。</div>';
  ((window.TABLES&&TABLES.write)||[]).forEach(function(g){
    var gname=/^语文园地/.test(g.lesson)?g.lesson:'第 '+g.lesson+' 组';
    var dn=g.chars.filter(function(c){return ps.chars[c.c];}).length;
    atlasHtml+='<div class="nur-unit"><div class="nur-unit-h"><span>'+gname+'</span><span>'+dn+'/'+g.chars.length+'</span></div>'+
      '<div class="nur-atlas">';
    g.chars.forEach(function(c){
      var on=!!ps.chars[c.c];
      atlasHtml+='<button class="nur-ch '+(on?'on':'lock')+'" data-act="card" data-c="'+c.c+'">'+
        '<span class="c">'+(on?c.c:'？')+'</span><span class="p">'+(on?c.p:'·')+'</span></button>';
    });
    atlasHtml+='</div></div>';
  });
  atlasHtml+='</div>';

  /* 陈设 */
  html+='<div class="nur-cardm"><h3 class="nur-h"><span class="tag">陈设</span>添置书房'+
    '<span class="r">已有 '+ps.decor.length+'/'+DECOR.length+'</span></h3>'+
    '<div class="nur-shop">';
  DECOR.forEach(function(d){
    var own=ps.decor.indexOf(d.id)>=0;
    html+='<div class="nur-item '+(own?'own':'')+'">'+
      '<span class="ic">'+decorIcon(d.id)+'</span>'+
      '<span class="tx"><b>'+d.name+'</b><span>'+(own?d.note:d.cost+' 墨滴')+'</span></span>'+
      (own?'<span class="buy">已有</span>':
        '<button class="buy" data-act="buydecor" data-id="'+d.id+'">'+(ps.ink>=d.cost?'买':'不够')+'</button>')+
      '</div>';
  });
  html+='</div></div>';

  /* 奇物 */
  if(ps.relics.length){
    html+='<div class="nur-cardm"><h3 class="nur-h"><span class="tag">奇物</span>书灵的小收藏</h3><div class="nur-atlas" style="grid-template-columns:repeat(auto-fill,minmax(70px,1fr))">';
    RELICS.forEach(function(r){
      if(ps.relics.indexOf(r.id)<0)return;
      html+='<div style="display:flex;flex-direction:column;align-items:center;gap:4px">'+
        '<div style="width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#c9a24d,#e8c986);'+
        'color:#fff;font-size:20px;display:flex;align-items:center;justify-content:center;font-family:KaiTi,serif">'+r.g+'</div>'+
        '<div style="font-size:11px;color:#8a7a63">'+r.name+'</div></div>';
    });
    html+='</div></div>';
  }

  html+=atlasHtml;

  /* 存档 */
  html+='<div class="nur-cardm"><h3 class="nur-h"><span class="tag">存档</span>换设备接着养</h3>'+
    '<div class="nur-footnote" style="text-align:left">进度存在这台设备的浏览器里。换平板或换电脑，导出一串存档码，粘到新设备上就能接着养。</div>'+
    '<div class="act"><button class="btn ghost" data-act="export" style="flex:1">导出存档码</button>'+
    '<button class="btn ghost" data-act="import" style="flex:1">导入存档码</button></div></div>';

  html+='<div class="foot">书灵不会因为你不来而消失，也不会因为你答错而扣东西。</div>';
  render(html);
}

/* ---------------- 交互 ---------------- */
function feed(){
  if(ps.ink<FEED_COST){nurToast('墨滴不够，去闯一关或者听写几个词吧');return;}
  ps.ink-=FEED_COST; ps.fedToday++;
  ps.mood=Math.min(100,ps.mood+35);
  ps.xp+=3; saveP(); beep('ok');
  nurToast('书灵吃饱了，心情 '+ps.mood+'%');
  viewStudy();
}
var petLines=['（书灵把头往你手心顶了顶）','嗯……今天也要一起读书。','摸头可以，墨滴不能少哦。',
  '我刚把「庭」和「霜」又写了一遍。','你手心里有粉笔灰的味道。'];
function pet(){
  beep('ok');
  nurToast(petLines[Math.floor(Math.random()*petLines.length)]);
}
function sign(){
  if(ps.lastDay===today()){nurToast('今天已经签过啦');return;}
  var gap=dayDiff(ps.lastDay||today(),today());
  ps.streak = gap===1 ? (ps.streak||0)+1 : 1;
  ps.lastDay=today(); ps.days=(ps.days||0)+1;
  ps.ink+=10; ps.xp+=2; ps.mood=Math.min(100,ps.mood+5);
  saveP(); beep('win'); confetti();
  var msg='签到成功，墨滴 +10';
  if(ps.days===3)msg='连来 3 天：书灵记住你了。';
  if(ps.days===7)msg='连来 7 天：书灵把蒲团挪近了半寸。';
  if(ps.days===15)msg='连来 15 天：它开始能背下整首《山行》了。';
  if(ps.days===30)msg='连来 30 天：一册书，读成了习惯。';
  nurToast(msg);
  viewStudy();
}
function buyDecor(id){
  var d=DECOR.filter(function(x){return x.id===id;})[0];
  if(!d)return;
  if(ps.decor.indexOf(id)>=0)return;
  if(ps.ink<d.cost){nurToast('墨滴还差 '+(d.cost-ps.ink)+' 滴');return;}
  ps.ink-=d.cost; ps.decor.push(id); saveP(); beep('win');
  nurToast('添置了「'+d.name+'」');
  viewStudy();
}

/* 每日一谜 */
function riddleIdx(){
  var d=new Date();
  var seed=d.getFullYear()*372+(d.getMonth()+1)*31+d.getDate();
  return seed%RIDDLES.length;
}
function showEgg(){
  var r=RIDDLES[riddleIdx()];
  var opts=r.o.map(function(o,i){return '<button class="opt" data-act="eggAns" data-k="'+i+'">'+o+'</button>';}).join('');
  modal('<h3>今日一谜</h3><p style="font-family:KaiTi,STKaiti,serif;font-size:17px;color:#3a3f4a;line-height:1.9">'+r.q+'</p>'+
    '<div class="opts">'+opts+'</div><div class="close" data-act="closeModal">先不猜</div>');
}
function eggAnswer(k){
  var r=RIDDLES[riddleIdx()];
  var ok=+k===r.a;
  ps.eggDay=today();
  if(ok){
    ps.eggOk=1;
    var pool=RELICS.filter(function(x){return ps.relics.indexOf(x.id)<0;});
    if(pool.length){
      var got=pool[0];
      ps.relics.push(got.id);
      ps.ink+=10; ps.xp+=5;
      saveP(); beep('win'); confetti();
      modal('<h3>猜对了</h3><p>答案是「'+r.o[r.a]+'」。</p>'+
        '<div style="width:64px;height:64px;margin:12px auto;border-radius:50%;background:linear-gradient(135deg,#c9a24d,#e8c986);'+
        'color:#fff;font-size:30px;display:flex;align-items:center;justify-content:center;font-family:KaiTi,serif">'+got.g+'</div>'+
        '<p><b>'+got.name+'</b><br>'+got.note+'</p><p style="color:#a08f7a">墨滴 +10</p>'+
        '<div class="act"><button class="btn" data-act="closeModal" style="flex:1">收下</button></div>');
    }else{
      saveP(); beep('ok');
      modal('<h3>又猜对了</h3><p>答案是「'+r.o[r.a]+'」。奇物已经集齐了，墨滴 +10。</p>'+
        '<div class="act"><button class="btn" data-act="closeModal" style="flex:1">好</button></div>');
    }
  }else{
    saveP(); beep('no');
    modal('<h3>差一点</h3><p>正确答案是「'+r.o[r.a]+'」。<br>明天还有一题，不用急。</p>'+
      '<div class="act"><button class="btn ghost" data-act="closeModal" style="flex:1">知道了</button></div>');
  }
  var box=document.getElementById('app');
  if(box&&document.querySelector('.nur-scene'))viewStudy();
}

/* 字灵卡 */
function charCard(ch){
  if(!ps.chars[ch]){
    nurToast('这只字灵还没有点亮，去写字台描一遍「'+ch+'」');
    return;
  }
  var py=(TABLES.charPinyin&&TABLES.charPinyin[ch])||'';
  var ws=[];
  ((TABLES.words)||[]).forEach(function(g){
    g.words.forEach(function(w){ if(w.w.indexOf(ch)>=0&&ws.length<3)ws.push(w.w); });
  });
  modal('<h3 style="font-family:KaiTi,serif;font-size:40px;margin:4px 0">'+ch+'</h3>'+
    '<p style="color:#c08552;font-family:Times New Roman,serif;font-size:16px">'+py+'</p>'+
    (ws.length?'<p>它在这些词里出现过：<br><b>'+ws.join('　')+'</b></p>':'')+
    '<p style="color:#a08f7a;font-size:12.5px">点亮于 '+new Date(ps.chars[ch]).toLocaleDateString('zh-CN')+'</p>'+
    '<div class="act"><button class="btn ghost" data-act="closeModal" style="flex:1">合上</button>'+
    '<button class="btn" data-act="goChar" data-c="'+ch+'" style="flex:1">去写这个字</button></div>');
}

/* 弹层 */
function modal(html){
  var m=document.getElementById('nurModal');
  if(!m){m=document.createElement('div');m.id='nurModal';m.className='nur-modal';document.body.appendChild(m);}
  m.innerHTML='<div class="nur-modal-box">'+html+'</div>';
  m.classList.add('on');
}
function closeModal(){
  var m=document.getElementById('nurModal');
  if(m)m.classList.remove('on');
}

/* 存档 */
function exportCode(){
  var code='';
  try{ code=btoa(unescape(encodeURIComponent(JSON.stringify(ps)))); }catch(e){ code=''; }
  modal('<h3>存档码</h3><p>复制这一串，粘到新设备上就能接着养。</p>'+
    '<textarea readonly>'+code+'</textarea>'+
    '<div class="act"><button class="btn ghost" data-act="closeModal" style="flex:1">关闭</button></div>');
}
function importBox(){
  modal('<h3>导入存档</h3><p>把之前导出的存档码粘进来，会覆盖这台设备上的养成进度（闯关星星不受影响）。</p>'+
    '<textarea id="nurImportBox" placeholder="粘贴存档码"></textarea>'+
    '<div class="act"><button class="btn ghost" data-act="closeModal" style="flex:1">取消</button>'+
    '<button class="btn" data-act="doImport" style="flex:1">导入</button></div>');
}
function doImport(){
  var box=document.getElementById('nurImportBox');
  if(!box)return;
  try{
    var o=JSON.parse(decodeURIComponent(escape(atob(box.value.trim()))));
    if(!o||typeof o!=='object')throw 0;
    var b=blank();
    for(var k in b) if(o[k]===undefined)o[k]=b[k];
    ps=o; saveP(); closeModal(); beep('win');
    nurToast('存档导入成功');
    viewStudy();
  }catch(e){ nurToast('这串存档码看不懂，检查一下有没有粘全'); }
}

/* ---------------- 事件 ---------------- */
var MYACTS={study:1,feed:1,pet:1,sign:1,buydecor:1,egg:1,eggAns:1,card:1,export:1,import:1,doImport:1,closeModal:1,goChar:1};
document.addEventListener('click',function(e){
  var el=e.target.closest('[data-act]');
  if(el){
    var act=el.dataset.act;
    if(MYACTS[act]){
      e.stopPropagation();
      if(act==='study')viewStudy();
      else if(act==='feed')feed();
      else if(act==='pet')pet();
      else if(act==='sign')sign();
      else if(act==='buydecor')buyDecor(el.dataset.id);
      else if(act==='egg')showEgg();
      else if(act==='eggAns')eggAnswer(el.dataset.k);
      else if(act==='card')charCard(el.dataset.c);
      else if(act==='export')exportCode();
      else if(act==='import')importBox();
      else if(act==='doImport')doImport();
      else if(act==='closeModal')closeModal();
      else if(act==='goChar'){ closeModal(); location.hash='#char='+encodeURIComponent(el.dataset.c); if(typeof routeHash==='function')routeHash(); }
      return;
    }
  }
  if(e.target.id==='nurModal')closeModal();
},true);

/* ---------------- 对外接口 ---------------- */
window.CULTURE={
  inkPill:inkPill,
  homeCard:homeCard,
  afterQuiz:afterQuiz,
  onWords:onWords,
  onChar:onChar,
  openStudy:viewStudy,
  get lastGain(){return lastGain;},
  get ps(){return ps;}
};

/* ---------------- 启动 ---------------- */
rollDay();
if(ps.lastDay!==today()){
  setTimeout(function(){nurToast('小书房开张了：今天签到能领 10 滴墨');},900);
}
/* 首屏是在本文件加载前渲染的，这里补一次，保证首页卡片和墨滴数出现在第一屏 */
(function(){
  var h=location.hash.replace('#','');
  if(h==='study'){ viewStudy(); return; }
  if(h===''||h==='home'){ if(typeof viewHome==='function')viewHome(); }
})();
})();