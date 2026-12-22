
(function(){
"use strict";
/* =========================================================
   MOMO MERGE — cute physics drop-merge
   Matter.js 0.20 (MIT) · art 100% canvas-drawn · offline
   Features: sweep/undo/freeze powers (1 free + rewarded ad),
   bomb & golden fruits, watermelon rain, daily challenge,
   combo meter, achievements, lucky box,
   desi fruit theme, fruit personalities
   ========================================================= */

/* ---------- 0. storage ---------- */
var KEY="fruitmerge.v2";
var store={best:0,melons:0,games:0,merges:0,theme:"classic",ach:{},powersUsed:{s:0,u:0,f:0,p:0},
           dailyBest:null,lastLucky:"",lastDaily:"",streak:0,streakLast:"",
           /* lifetime + per-period counters for the challenge engine. A per-run
              `totalDrops` variable already exists, so the lifetime one lives on
              store under the same name deliberately -- reading store.totalDrops
              in a challenge must not reset every round. */
           totalDrops:0,bestCombo:0,periodBest:0,periodCombo:0,weekBest:0};
try{ var r=localStorage.getItem(KEY); if(r) store=Object.assign(store,JSON.parse(r)); }catch(e){}
function save(){ try{ localStorage.setItem(KEY,JSON.stringify(store)); }catch(e){} }
function todayKey(){ var d=new Date(); return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate(); }
function keyOfDate(d){ return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate(); }
/* Daily login streak: spinning the Lucky Box on consecutive days grows a
   streak; each streak day pays a bigger gem bonus (day 7+ pays the max). */
var STREAK_BONUS=[0,5,10,15,20,30,40,60];
function streakBonus(n){ return STREAK_BONUS[Math.min(Math.max(n|0,0),7)]; }
function bumpStreak(){ var t=todayKey(); if(store.streakLast===t) return store.streak;
  var y=new Date(); y.setDate(y.getDate()-1);
  store.streak=(store.streakLast===keyOfDate(y))? (store.streak|0)+1 : 1;
  store.streakLast=t; save(); return store.streak; }

/* ---------- 0. i18n — one table, every user-facing string ---------- */
/* The game ships in English. Adding a language means adding one object here:
   any key a language omits falls back to English, so a half-translated locale
   degrades instead of showing raw keys or blank labels. */
var STRINGS={
en:{
  score:"SCORE", best:"BEST", bestShort:"BEST", next:"NEXT", play:"▶ PLAY",
  tagline:"Merge the fruits · grow a watermelon!",
  paused:"Paused", pausedSub:"The game is on hold", resume:"▶ Keep playing",
  homeScreen:"🏠 Home screen",
  gameOver:"Game Over!", newRecord:"🎉 NEW RECORD!",
  thisRound:"THIS ROUND", bestScore:"👑 BEST SCORE",
  again:"↺ Play again", continueAd:"📺 Watch ad — continue with your score",
  continueFree:"▶ Continue with your score",
  rewardAd:"Reward Ad", adSub:"Watch the ad to unlock this feature.",
  volume:"Volume", test:"🎵 Test", mute:"🔇 Mute", unmute:"🔈 Unmute",
  done:"✔ Done", close:"Close",
  achTitle:"Achievements", achUnlocked:"{0} / 9 unlocked",
  lucky:"🎁 Lucky Box", luckyDone:"🎁 Back tomorrow!",
  luckyUsed:"🎁 Today's box is open — come back tomorrow!",
  luckyWin:"🎉 You got {0} (applies next game!)",
  bSweep:"🧹 +1 Sweep", bUndo:"↩ +1 Undo", bFreeze:"❄ +1 Freeze",
  bGolden:"🌟 Next game: 15s double score",
  confirmRestart:"Your current score will reset.",
  confirmHome:"This game will end.",
  popExit:"🍉 Pop all & go home",
  emptyBox:"The box is empty!",
  sweepDone:"🧹 Swept! Every small fruit cleared",
  sweepNone:"No small fruits to sweep",
  undoNo:"Nothing to undo", undoDone:"↩ Undone!",
  frozenAlready:"Already frozen!",
  freezeHint:"❄ Pick fruits up and rearrange them! (drag)",
  freezeOn:"❄ Frozen! 6 seconds",
  adFail:"The ad didn't play — please try again",
  freezeUp:"❄ Time's up!", oops:"💨 oops!",
  rain:"🍉 WATERMELON RAIN!", fusion:"👑 MELON FUSION!", boom:"💣 BOOM! +",
  newBestFloat:"🏆 New record!",
  newAch:"🏅 New achievements: ", soFar:"So far ",
  melonsMade:" watermelons made! Nice 🍉",
  tip:"Tip: keep big fruits at the bottom, small ones on top 🍒",
  finaleBonus:"💥 Finale bonus: +",
  a1:"First Merge", a2:"1,000 Club", a3:"5,000 Legend", a4:"First Watermelon",
  a5:"Watermelon King (5)", a6:"Combo x4!", a7:"100 Merges", a8:"Power Player",
  a9:"3-Day Streak",
  dailyCh:"Daily challenges", weeklyCh:"Weekly challenges",
  claimFree:"Claim 10 💎", claimed:"Claimed",
  watchAdFor:"📺 +{0} 💎  ({1} left)",
  changeName:"Change name", renameIn:"Name free in {0}d",
  tooShort:"Name needs at least 2 letters", tooLong:"Max {0} characters",
  bombReady:"Bomb loaded!", bombNone:"No bombs — buy one in the shop",
  bombAlready:"Already holding a bomb",
  popPick:"Tap a fruit to POP it! 🎈", popNone:"No Pops left — tap again for one! 🎈",
  popCancel:"Pop cancelled", popBombNo:"Can't pop a bomb! 💣",
  siTitle:"Save your progress",
  siBody:"Sign in with Google to keep your diamonds, challenges and best score on any device.",
  siCta:"🔑 Sign in", siLater:"Not now",
  namePrompt:"Your name (2-16 letters)",
  cloudSave:"Cloud save", localSave:"Local save",
  loading:"Loading…", noScores:"No scores yet — play a game!",
  lbShowing:"Showing {0} of {1}", owned:"Owned: {0}",
  bonus:"bonus", demoBuy:"Demo", demoOnly:"Demo only — no real purchase",
  welcome:"Welcome!", tabEarn:"Earn", tabShop:"Shop", tabRanks:"Ranks",
  allTime:"All time", weekly:"Weekly", daily:"Daily",
  savedNote:"Progress saved", resumeHint:"Score {0} · {1} fruits waiting",
  confirmOverwrite:"Starting a new game clears the saved board — continue?"
}
};
/* English only. T() survives as the single copy source so strings stay in one
   table, but there is no locale to switch to and no switcher to break. */
function T(k){
  var v=STRINGS.en[k];
  if(v===undefined) return k;
  /* Two call styles coexist: positional T("owned",4) and keyed T("x",{0:n}).
     Only understanding positional args once rendered "[object Object]" in the
     ad button, the rename button, the shop badge and the leaderboard footer. */
  var a=arguments[1];
  if(a&&typeof a==="object"){
    for(var key in a) v=v.split("{"+key+"}").join(a[key]);
  }else{
    for(var i=1;i<arguments.length;i++) v=v.split("{"+(i-1)+"}").join(arguments[i]);
  }
  return v;
}
document.documentElement.lang="en";

/* ---------- 1. fruit themes ---------- */
var THEMES={
 classic:[
  {n:"Cherry",c:"#e8506a",c2:"#c23a54",face:"smile"},
  {n:"Strawberry",c:"#f2697c",c2:"#d44e62",face:"happy",cap:1,seeds:1},
  {n:"Grape",c:"#a06cd5",c2:"#7f4fb5",face:"wink"},
  {n:"Lemon",c:"#f8d34e",c2:"#dcb32c",face:"cat"},
  {n:"Orange",c:"#f89b3c",c2:"#dd7d1d",face:"smile"},
  {n:"Apple",c:"#e8434c",c2:"#c22c35",face:"happy",leaf:1},
  {n:"Peach",c:"#f8b19b",c2:"#ea8f76",face:"blush"},
  {n:"Pear",c:"#b7d76a",c2:"#93b648",face:"wink",leaf:1},
  {n:"Pineapple",c:"#f2c14e",c2:"#d09f2c",face:"cat",crown:1,cross:1},
  {n:"Melon",c:"#95d38e",c2:"#6caf66",face:"happy",stripes:1},
  {n:"Watermelon",c:"#43a55c",c2:"#2c7f42",face:"big",stripes:2}]
};
function curF(){ return THEMES.classic; }
var VALUES=[1,3,6,10,15,21,28,36,45,55,66];
var RAD_F=[0.042,0.055,0.070,0.088,0.110,0.136,0.167,0.204,0.248,0.300,0.360];

/* ---------- 2. audio ---------- */
var AC=null, muted=false;
var volMaster=(store.vol==null?90:store.vol)/100;

/* Layered WebAudio engine (Phase 1 sound overhaul).
   Only oscillator+gain+biquad nodes are used, so the headless test
   stub in tests/harness.js keeps working unchanged.
   Everything routes through a shared master gain; the volume popup,
   the mute button and ad-muted states all keep working exactly as before. */
var _auM=null;
function auMaster(c){ if(!_auM){ _auM=c.createGain(); _auM.gain.value=1; _auM.connect(c.destination); } return _auM; }
function ac(){ if(adMuted) return null; if(!AC){ var C=window.AudioContext||window.webkitAudioContext; if(!C) return null; AC=new C(); }
  if(AC.state==="suspended") AC.resume();
  auEnsureMusic();
  return AC; }

/* helpers: one-shot pitch-slide pop, envelope, and a cute creature squeak */
function auEnv(c,v,t,a,d){ var g=c.createGain(); g.gain.value=0;
  g.gain.linearRampToValueAtTime(v,t+Math.max(0.002,a));
  g.gain.exponentialRampToValueAtTime(0.0001,t+d); return g; }
function auOsc(c,type,f){ var o=c.createOscillator(); o.type=type; o.frequency.value=f; return o; }
function auPop(c,t,f1,f2,d,v,type){
  var o=auOsc(c,type||"sine",f1);
  if(f2) o.frequency.exponentialRampToValueAtTime(Math.max(30,f2),t+d);
  var g=auEnv(c,v,t,0.008,d);
  o.connect(g); g.connect(auMaster(c)); o.start(t); o.stop(t+d+0.05); }
function auSqueak(c,t,st,v){
  /* two short formant blips through a bandpass "mouth" -- randomized so it
     never repeats exactly and always reads as a tiny creature, not a robot */
  try{
    var f0=430+st*42+Math.random()*230;
    var fl=c.createBiquadFilter(); fl.type="bandpass"; fl.frequency.value=f0*1.6; fl.Q.value=2;
    var o=auOsc(c,"sawtooth",f0*0.72);
    o.frequency.exponentialRampToValueAtTime(f0*1.55,t+0.075);
    o.frequency.exponentialRampToValueAtTime(f0*0.88,t+0.16);
    var g=auEnv(c,v,t,0.01,0.2);
    o.connect(fl); fl.connect(g); g.connect(auMaster(c)); o.start(t); o.stop(t+0.25);
    var fl2=c.createBiquadFilter(); fl2.type="bandpass"; fl2.frequency.value=f0*2.1; fl2.Q.value=2.2;
    var o2=auOsc(c,"sawtooth",f0*1.02);
    o2.frequency.exponentialRampToValueAtTime(f0*1.72,t+0.2);
    var g2=auEnv(c,v*0.7,t+0.13,0.008,0.16);
    o2.connect(fl2); fl2.connect(g2); g2.connect(auMaster(c)); o2.start(t+0.13); o2.stop(t+0.34);
  }catch(e){}
}
/* compat: keep the old primitive for anything that still calls it */
function tone(f,d,type,v,slide){
  var c=ac(); if(!c||muted) return;
  var o=c.createOscillator(), g=c.createGain();
  o.type=type||"sine"; o.frequency.value=f;
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(40,f+slide), c.currentTime+d);
  g.gain.value=0; o.connect(g); g.connect(auMaster(c));
  var t=c.currentTime;
  g.gain.linearRampToValueAtTime((v||0.12)*volMaster,t+0.012);
  g.gain.exponentialRampToValueAtTime(0.0001,t+d);
  o.start(t); o.stop(t+d+0.05);
}

/* --- big event sounds, now layered instead of single beeps --- */
function sfxDrop(){
  var c=ac(); if(!c||muted) return; var t=c.currentTime;
  auPop(c,t,250,120,0.13,0.10,"sine");          /* soft basket bloop */
  auPop(c,t,85,58,0.06,0.05,"triangle");        /* tiny sub thump */
  if(Math.random()<0.65) auSqueak(c,t+0.02,0,0.028);  /* occasional happy chirp */
}
function sfxMerge(st){
  var c=ac(); if(!c||muted) return; var t=c.currentTime;
  var f=290+st*68;
  auPop(c,t,f,f*1.32,0.14,0.15,"sine");         /* juicy rising pop */
  auPop(c,t,f*1.5,null,0.09,0.05,"triangle");   /* harmonic ghost */
  auPop(c,t,1700+st*90,null,0.035,0.035,"square"); /* click transient */
  auSqueak(c,t,Math.min(st,10),0.05);           /* the merged fruit "sings" */
}
function sfxMelon(){
  var c=ac(); if(!c||muted) return;
  [523,659,784,1046].forEach(function(f,i){
    setTimeout(function(){
      try{
        var t2=c.currentTime;
        auPop(c,t2,f,null,0.32,0.11,"sine");
        auPop(c,t2,f*1.5,null,0.18,0.04,"sine");   /* bell partial */
      }catch(e){}
    },i*90);
  });
  setTimeout(function(){ try{ auPop(c,c.currentTime,2093,1568,0.3,0.035,"sine"); }catch(e){} },420); /* sparkle tail */
}
function sfxOver(){
  var c=ac(); if(!c||muted) return; var t=c.currentTime;
  auPop(c,t,220,82,0.75,0.11,"sine");           /* long sad slide */
  auPop(c,t,310,140,0.5,0.06,"sawtooth");       /* wobbly mid layer */
}
function sfxSweep(){
  var c=ac(); if(!c||muted) return; var t=c.currentTime;
  auPop(c,t,760,120,0.3,0.10,"sine");           /* main whoosh */
  auPop(c,t,1440,180,0.26,0.04,"triangle");     /* airy layer */
  auPop(c,t,300,55,0.36,0.07,"sine");           /* low body */
}
function sfxUndo(){
  var c=ac(); if(!c||muted) return; var t=c.currentTime;
  auPop(c,t,300,520,0.1,0.09,"sine");           /* reverse-chirp up */
  auPop(c,t,420,660,0.14,0.06,"triangle");
}
function sfxCoin(){
  var c=ac(); if(!c||muted) return; var t=c.currentTime;
  auPop(c,t,987,null,0.08,0.06,"square");
  auPop(c,t,1318,null,0.2,0.05,"square");
  auPop(c,t,2637,null,0.15,0.025,"sine");       /* shimmer ping */
}
function sfxBoom(){
  var c=ac(); if(!c||muted) return; var t=c.currentTime;
  auPop(c,t,120,45,0.5,0.18,"sine");            /* deep boom body */
  auPop(c,t,55,30,0.55,0.08,"square");          /* sub rumble */
  auPop(c,t,350,90,0.18,0.07,"triangle");       /* mid slap */
  auPop(c,t,1200,300,0.12,0.04,"sawtooth");     /* debris */
}
function sfxFreeze(){
  var c=ac(); if(!c||muted) return; var t=c.currentTime;
  [1200,1536,1880].forEach(function(f,i){
    var o=auOsc(c,"sine",f*(1+Math.random()*0.02));
    o.frequency.exponentialRampToValueAtTime(f*0.62,t+0.4);
    var g=auEnv(c,0.045,t+i*0.03,0.01,0.4);
    o.connect(g); g.connect(auMaster(c)); o.start(t+i*0.03); o.stop(t+i*0.03+0.45);
  });
  auPop(c,t+0.05,2200,null,0.04,0.03,"square"); /* ice tick */
}
function sfxShatter(){
  var c=ac(); if(!c||muted) return; var t=c.currentTime;
  auPop(c,t,900,500,0.12,0.06,"square");
  auPop(c,t,1400,800,0.1,0.04,"sine");
  auPop(c,t,2600,null,0.05,0.03,"triangle");
}
function sfxUnlock(){
  var c=ac(); if(!c||muted) return;
  [660,880,1100].forEach(function(f,i){
    setTimeout(function(){
      try{
        var t2=c.currentTime;
        auPop(c,t2,f,null,0.22,0.09,"sine");
        auPop(c,t2,f*1.5,null,0.12,0.03,"sine");
      }catch(e){}
    },i*80);
  });
}
function buzz(p){ try{ if(navigator.vibrate) navigator.vibrate(p); }catch(e){} }

/* --- soft cute background music loop (music-box style) ---
   Schedule-ahead pattern: an interval ticks every 500ms and queues
   notes ~1s ahead on the audio clock. Pentatonic, C major, 84 BPM.
   Respects mute + ad-muted + the master volume slider every tick. */
var musTimer=null, musGain=null, musNext=0, musStep=0;
var MUS_SCALE=[523.25,587.33,659.25,783.99,880,1046.5];
var MUS_BASS=[130.81,110,87.31,98];
var MUS_MEL=[5,-1,4,-1,2,-1,4,-1,0,-1,2,-1,4,-1,2,-1,
             5,-1,4,-1,2,-1,0,-1,1,-1,2,-1,4,-1,2,-1];
function auPluck(c,t,f,v){
  var o1=auOsc(c,"triangle",f), g1=auEnv(c,v,t,0.012,0.55);
  o1.connect(g1); g1.connect(musGain); o1.start(t); o1.stop(t+0.6);
  var o2=auOsc(c,"sine",f*2), g2=auEnv(c,v*0.28,t,0.01,0.3);
  o2.connect(g2); g2.connect(musGain); o2.start(t); o2.stop(t+0.35);
}
function auBass(c,t,f){
  var o=auOsc(c,"sine",f), g=auEnv(c,0.03,t,0.02,0.8);
  o.connect(g); g.connect(musGain); o.start(t); o.stop(t+0.9);
}
function auMusicTick(){
  if(!AC||muted||adMuted||document.hidden||!musGain) return;
  try{
    musGain.gain.setValueAtTime(0.55*volMaster,AC.currentTime);
    var ct=AC.currentTime, sd=0.357;
    if(musNext<ct-0.2) musNext=ct+0.15;
    while(musNext<ct+0.9){
      var s=MUS_MEL[musStep%MUS_MEL.length];
      if(s>=0) auPluck(AC,musNext,MUS_SCALE[s],0.045);
      if(musStep%4===0) auBass(AC,musNext,MUS_BASS[Math.floor(musStep/4)%4]);
      musStep++; musNext+=sd;
    }
  }catch(e){}
}
/* pause/resume all audio with the app/tab lifecycle:
   background (minimized browser / home-screened app) -> suspend the whole
   AudioContext, resume on return. Ends the leak where music kept playing
   while the app was not visible. visibilitychange covers web browsers;
   on the Android WebView the Capacitor app-state plugin is the reliable signal. */
document.addEventListener("visibilitychange",function(){
  try{
    if(!AC) return;
    if(document.hidden){ if(AC.state==="running") AC.suspend(); }
    else if(AC.state==="suspended") AC.resume();
  }catch(e){}
});
try{
  var _auCapApp=window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()
    &&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
  if(_auCapApp&&typeof _auCapApp.addListener==="function"){
    _auCapApp.addListener("appStateChange",function(s){
      try{
        if(!AC) return;
        if(!s.isActive&&AC.state==="running") AC.suspend();
        else if(s.isActive&&AC.state==="suspended") AC.resume();
      }catch(e){}
    });
  }
}catch(e){}
function auEnsureMusic(){
  try{
    if(musTimer||!AC) return;
    if(navigator.userAgent==="node-harness") return; /* headless tests: no real clock */
    if(AC.createGain){ musGain=AC.createGain(); musGain.connect(auMaster(AC)); musGain.gain.value=0.5; }
    musNext=AC.currentTime+0.6;
    musTimer=setInterval(auMusicTick,500);
  }catch(e){}
}

/* ---------- 3. canvas / geometry ---------- */
var cv=document.getElementById("gameCanvas"), cx=cv.getContext("2d");
var W=0,H=0,DPR=1;
var geo={boxX:0,boxY:0,boxW:0,boxH:0,wall:14,lineY:0,aimY:0,_oldBoxX:0,_oldBoxY:0,
  basketX:0,basketY:0,basketScale:1,stripY:0};
/* U-shaped PHYSICS (L/R/B only), with the uploaded photo intact.
   The original braided top rim remains visually in the background,
   rather than being chopped with a visible rectangle. The waiting
   fruit is rendered in front, so it is never occluded by that rim.
   x94..644 and floor y865 match the user's expanded play-area marks. */
var BASKET_MEASURE={w:736,h:931,innerL:94,innerR:644,innerT:136,innerB:865};

/* ---------- 4. matter ---------- */
var Engine=Matter.Engine, Bodies=Matter.Bodies, Body=Matter.Body,
    Composite=Matter.Composite, Events=Matter.Events;
var engine, world, walls={L:null,R:null,B:null};
var fruits=[], mergeQueue=[], rainQueue=[];
var state="menu";
var score=0, cur={st:0,sp:0}, nxt={st:0,sp:0}, q2={st:0,sp:0}, q3={st:0,sp:0}, aimX=0, canDrop=true;
var overLineSince=0, overGraceUntil=0, shake=0, flashT=0;
var effects={rings:[],parts:[],floats:[],ghosts:[],confetti:[],banner:null};
var usedContinue=false, overLocked=false, overLockGen=0;
var powers={sweep:1,undo:1,freeze:1}, pendingBoost=[], lastDrop=null, physAcc=0, physAlpha=0;
var popArmed=false, popJustFired=false;
var frozenUntil=0, held=null, freezeHintShown=false;
var goldenUntil=0, comboCount=0, lastMergeT=0;
var totalDrops=0;
var sessionAch=[];
var floaters=[], mascotSquash=0, mascotPos=null;
var sideCritters=[], critterMood={kind:"idle",text:"",emoji:"",until:0,stamp:0,priority:0};
var buddyPressed=false, lastIdleBuddy=0, lastCheerMilestone=0;
var finaleQueue=[], finaleBonus=0, finaleIdx=0, finaleNext=0;

function radius(st){ return geo.boxW * RAD_F[st]; }
function frozen(){ return Date.now()<frozenUntil; }
function goldenActive(){ return Date.now()<goldenUntil; }
function comboMult(){ return comboCount>=9?4: comboCount>=6?3: comboCount>=3?2:1; }
function scoreMult(){ return comboMult()*(goldenActive()?2:1); }

function makeWalls(){
  if(walls.L) Composite.remove(world,[walls.L,walls.R,walls.B]);
  var g=geo, T=60;   // moti physics walls = tunneling fix
  /* Walls keep more grip than the fruit (otherwise the whole pile slides into
     one corner), but 0.4 was still enough to pin a fruit against the side. */
  walls.L=Bodies.rectangle(g.boxX-T/2, g.boxY+g.boxH/2, T, g.boxH+T*2, {isStatic:true,friction:0.25,restitution:0.18});
  walls.R=Bodies.rectangle(g.boxX+g.boxW+T/2, g.boxY+g.boxH/2, T, g.boxH+T*2, {isStatic:true,friction:0.25,restitution:0.18});
  walls.B=Bodies.rectangle(g.boxX+g.boxW/2, g.boxY+g.boxH+T/2, g.boxW+T*2, T, {isStatic:true,friction:0.35,restitution:0.08});
  Composite.add(world,[walls.L,walls.R,walls.B]);
}
function layout(){
  var oldW=geo.boxW, oldH=geo.boxH;
  W=cv.clientWidth; H=cv.clientHeight;
  DPR=Math.min(window.devicePixelRatio||1,1.5);
  cv.width=W*DPR; cv.height=H*DPR; cx.setTransform(DPR,0,0,DPR,0,0);
  _menuStatic=false;
  _pauseDrawn=false;
  /* FULL-BASKET CONTAIN: never crop petals, handles or any corner.
     A single uniform scale keeps the original photograph undistorted.
     Reserve room below for the 56px fruit evolution strip. */
  var bm=BASKET_MEASURE;
  var bs=Math.max(0.05,Math.min((W-12)/bm.w,(H-94)/bm.h));
  var artH=bm.h*bs;
  geo.basketScale=bs;
  geo.basketX=(W-bm.w*bs)/2;
  geo.basketY=Math.max(4,(H-artH-82)*0.45+6);
  geo.boxX=geo.basketX+bm.innerL*bs;
  geo.boxW=(bm.innerR-bm.innerL)*bs;
  geo.boxY=geo.basketY+bm.innerT*bs;
  geo.boxH=(bm.innerB-bm.innerT)*bs;
  geo.stripY=geo.basketY+artH+38;
  geo.lineY=geo.boxY+Math.min(34,geo.boxH*0.10);
  geo.aimY=geo.boxY-8;
  if(world){
    makeWalls();
    /* Uniform remap on ANY geometry change (window resize / rotation / zoom).
       The old code rescaled x around the box but left y in raw pixels, so a
       frame-height change left the pile floating outside the rebuilt floor --
       fruits "fell out of the basket" and the score froze mid-update. Now
       positions AND velocities map onto the new box on both axes, every fruit
       is clamped inside it, and no body can ever start a frame stranded
       beyond a wall (tunnelling-safe, per audit rule 1: the fixed step and
       all physics constants stay untouched -- only geometry adapts). */
    if(oldW>0&&(Math.abs(geo.boxW-oldW)>0.5||Math.abs(geo.boxH-oldH)>0.5)){
      var s=Math.max(0.05,geo.boxW/oldW);
      fruits.forEach(function(b){
        var nx=geo.boxX+(b.position.x-geo._oldBoxX)*s;
        var ny=geo.boxY+(b.position.y-geo._oldBoxY)*s;
        if(Math.abs(s-1)>0.001) Body.scale(b,s,s);
        var r0=b.circleRadius||0;
        nx=Math.max(geo.boxX+r0+2,Math.min(geo.boxX+geo.boxW-r0-2,nx));
        ny=Math.max(geo.boxY+r0+2,Math.min(geo.boxY+geo.boxH-r0-2,ny));
        Body.setPosition(b,{x:nx,y:ny});
        Body.setVelocity(b,{x:(b.velocity.x||0)*s,y:(b.velocity.y||0)*s});
      });
      aimX=clampAim(aimX);
    }
  }
  geo._oldBoxX=geo.boxX; geo._oldBoxY=geo.boxY;
  buildBasket();
  rebuildCritters();
  if(aimX===0) aimX=W/2;
  aimX=clampAim(aimX);
}
function clampAim(x){
  var r0=cur.sp===1? radius(2): radius(cur.st);
  return Math.max(geo.boxX+r0+4, Math.min(geo.boxX+geo.boxW-r0-4, x));
}

function initWorld(){
  engine=Engine.create();
  engine.gravity.y=1;
  engine.positionIterations=10;
  engine.velocityIterations=8;
  world=engine.world;
  layout();
  makeWalls();
  Events.on(engine,"collisionStart",function(ev){
    ev.pairs.forEach(function(p){
      var a=p.bodyA,b=p.bodyB;
      /* Idea 2 (15 Nov): rain melons are ephemeral gifts, never board fruit.
         Their FIRST contact with ANYTHING -- fruit, bomb or plain wall -- is
         the pop trigger. Only a flag is raised here: the world is never
         mutated inside a physics event (same reason merges go through a
         queue), the pop itself runs in the game loop. */
      if(a.plugin&&a.plugin.rainy&&!a.plugin.dead) a.plugin.popReq=Date.now();
      if(b.plugin&&b.plugin.rainy&&!b.plugin.dead) b.plugin.popReq=Date.now();
      if((a.plugin&&a.plugin.rainy)||(b.plugin&&b.plugin.rainy)) return;
      if(!a.plugin||!b.plugin) return;
      if(a.plugin.sp===1||b.plugin.sp===1){          // bomb contact → fuse
        var bm=a.plugin.sp===1?a:b;
        if(!bm.plugin.fuse) bm.plugin.fuse=Date.now()+380;
        return;
      }
      if(a.plugin.stage===b.plugin.stage&&!a.plugin.dead&&!b.plugin.dead){
        mergeQueue.push([a,b]);
      } else if(!a.plugin.dead&&!b.plugin.dead){
        /* Phase 2 juice: landing squash + dust poof (visual only -- physics is
           never touched, plugin fields are render-only data). */
        var va=a.velocity||{}, vb=b.velocity||{};
        var ia=Math.abs(va.y||0), ib=Math.abs(vb.y||0), tgt=null;
        if(ib>5.2){ b.plugin.landT=Date.now(); b.plugin.landP=Math.min(1,ib/13); tgt=b; }
        if(ia>5.2){ a.plugin.landT=Date.now(); a.plugin.landP=Math.min(1,ia/13); tgt=a; }
        if(tgt){
          var cxp=(a.position.x+b.position.x)*0.5, cyp=(a.position.y+b.position.y)*0.5;
          var cn=Math.min(4,2+Math.round(((tgt===a?ia:ib)-5.2)));
          for(var di=0;di<cn;di++)
            effects.parts.push({x:cxp+(Math.random()-0.5)*12,y:cyp,
              vx:(Math.random()-0.5)*1.2,vy:-0.3-Math.random()*0.5,
              c:"rgba(255,248,235,.9)",t:Date.now(),r:1.4+Math.random()*1.8});
        }
      }
    });
  });
}

/* ---------- 5. fruits ---------- */
function spawnFruit(st,x,y,opt){
  opt=opt||{};
  var r=radius(st)*(opt.rScale||1);
  /* friction 0.55 / frictionStatic 0.9 turned the box into glue: a fruit
     landing on the pile locked in place instead of shoving its neighbours
     aside, which read as "the physics does not push". Real fruit is slick and
     round, so tangential friction drops hard, static friction drops hardest,
     and a little restitution puts the life back. Density is untouched, so the
     big-fruit-shoves-small-fruit weighting still behaves. */
  var b=Bodies.circle(x,y,r,{restitution:0.2,friction:0.05,frictionStatic:0.12,frictionAir:0.004,density:0.0012});
  b.plugin={stage:st,sp:opt.sp||0,gold:opt.sp===2,born:Date.now(),spawnT:Date.now(),dead:false,
            blink:Math.random()*7,rScale:opt.rScale||1,popT:0};
  Composite.add(world,b); fruits.push(b);
  return b;
}
function removeFruit(b){
  b.plugin.dead=true;
  Composite.remove(world,b);
  var i=fruits.indexOf(b); if(i>=0) fruits.splice(i,1);
}

/* ---------- 6. merges / bomb / rain ---------- */
function processMerges(){
  if(!mergeQueue.length) return;
  var q=mergeQueue; mergeQueue=[];
  q.forEach(function(pair){
    var a=pair[0],b=pair[1];
    if(a.plugin.dead||b.plugin.dead||fruits.indexOf(a)<0||fruits.indexOf(b)<0) return;
    if(a.plugin.sp===1||b.plugin.sp===1) return;
    /* Idea 2 guard: without this a falling rain melon could enter a merge
       pair with the player's earned watermelon and make it VANISH (the
       "my melon got eaten" bug). A rain melon is never merge fodder. */
    if(a.plugin.rainy||b.plugin.rainy) return;
    var st=a.plugin.stage;
    var mx=(a.position.x+b.position.x)/2, my=(a.position.y+b.position.y)/2;
    var wasGold=a.plugin.gold||b.plugin.gold;
    removeFruit(a); removeFruit(b);
    if(lastDrop&&(lastDrop.body===a||lastDrop.body===b)) lastDrop=null;
    store.merges++;
    // combo
    var now=Date.now();
    comboCount = (now-lastMergeT<2500)? comboCount+1 : 1;
    lastMergeT=now;
    if(comboCount>=3){ addFloat(W/2,geo.boxY+108,"🔥 COMBO x"+comboCount,{c:"#e8506a",big:true}); reactCritters("combo","Combo x"+comboCount+"!","🔥",1850); }
    else reactCritters("merge","Cute merge!","💖",1100);
    if(wasGold && !goldenActive()) goldenUntil=now+20000;
    else if(wasGold) goldenUntil=now+20000;
    if(wasGold) reactCritters("gold","Shiny!","✨",1500);
    if(st===curF().length-1){
      /* Idea 4 (15 Nov): melon+melon used to delete BOTH watermelons for a
         measly +132 -- the player's hardest-earned fruit vanished for almost
         nothing. There is still no stage above watermelon, so the pair keeps
         combining into nothing, but the reward now matches the work:
         400x score and a 10-diamond jackpot, with a crown-tier party. */
      var gain=MELON_FUSION_SCORE*scoreMult();
      score+=gain;
      addRing(mx,my,radius(st),"#43a55c");
      addParts(mx,my,"#43a55c",18); addParts(mx,my,"#7ee3f2",26);
      addFloat(mx,my,"+"+gain+" 💥",{c:"#2f9e57",big:true});
      addDiamonds(MELON_FUSION_DIA,"Melon fusion 👑");
      celebrateMelon(mx,my,true); sfxMelon(); buzz([50,40,50,40,80]); shake=12;
      reactCritters("melon","Mega melon!","🍉",2200);
      store.melons++;
    } else {
      var nb=spawnFruit(st+1,mx,my);
      nb.plugin.spawnT=now; nb.plugin.popT=now;
      var g2=VALUES[st+1]*scoreMult();
      score+=g2;
      addRing(mx,my,radius(st+1),curF()[st+1].c);
      addParts(mx,my,curF()[st+1].c,8+st);
      addFloat(mx,my-radius(st+1),"+"+g2+(scoreMult()>1?" ✨":""),{big:st+1>=6,c:st+1>=6?"#e07b12":null});
      sfxMerge(st+1); buzz(18+st*4);
      if(st+1===curF().length-1){ sfxMelon(); buzz([60,50,90]); shake=8;
        celebrateMelon(mx,my,false); reactCritters("melon","Watermelon time!","🍉",2200); store.melons++; triggerRain(); }
    }
    updateHud(); checkAch();
  });
  updatePowerUI();
}
function explodeBomb(bm){
  var R=108, now=Date.now(), removed=0;
  flashT=now; shake=15;
  addRing(bm.position.x,bm.position.y,40,"#f2b53c");
  addRing(bm.position.x,bm.position.y,70,"#e8506a");
  addParts(bm.position.x,bm.position.y,"#f2b53c",26);
  addParts(bm.position.x,bm.position.y,"#555",14);
  fruits.slice().forEach(function(f2){
    var d=Math.hypot(f2.position.x-bm.position.x, f2.position.y-bm.position.y);
    if(d<R){
      if(f2!==bm){
        var g3=Math.floor(VALUES[f2.plugin.stage]/2)*scoreMult();
        score+=g3; removed++;
        effects.ghosts.push({x:f2.position.x,y:f2.position.y,r:f2.circleRadius,stage:f2.plugin.stage,sp:0,t:now});
      }
      if(lastDrop&&lastDrop.body===f2) lastDrop=null;
      removeFruit(f2);
    }
  });
  if(fruits.indexOf(bm)>=0) removeFruit(bm);
  addFloat(bm.position.x,bm.position.y-R*0.4,T("boom")+removed);
  reactCritters("bomb","Boom?!","💥",1800);
  sfxBoom(); buzz([60,40,90]);
  updateHud(); updatePowerUI();
}
function triggerRain(){
  var now=Date.now();
  if(critterMood.kind!=="melon"||critterMood.until<Date.now()) reactCritters("rain","Melon rain!","🌈",1800);
  addFloat(W/2,geo.boxY+56,T("rain"));
  for(var i=0;i<3;i++) rainQueue.push({at:now+500+i*700});
}
function processRain(){
  if(!rainQueue.length) return;
  var now=Date.now();
  rainQueue=rainQueue.filter(function(rq){
    if(now<rq.at) return true;
    if(state==="play"){
      var st=curF().length-1;
      var x=geo.boxX+radius(st)*0.5+40+Math.random()*(geo.boxW-80-radius(st)*0.5);
      var rb=spawnFruit(st,x,geo.aimY,{rScale:0.5,sp:0});
      /* Idea 2: flagged at birth, so the collision handler can pop it on
         first contact instead of letting it land in the pile (where it used
         to merge with -- and destroy -- the player's earned watermelon). */
      rb.plugin.rainy=true;
      addFloat(x,geo.boxY+40,"🍉");
      tone(700,0.12,"sine",0.08,200);
    }
    return false;
  });
}

/* Idea 2 reward numbers live here so balance tweaks touch one place. */
var RAIN_POP_DIA=2, MELON_FUSION_DIA=10, MELON_FUSION_SCORE=400;
/* Pop = remove + sparkle + "+2 💎" + real diamonds + a little chime. */
function popRainMelon(b){
  if(b.plugin.dead) return;
  var x=b.position.x, y=b.position.y, r=b.circleRadius;
  removeFruit(b);
  addRing(x,y,r,"#7ee3f2");
  addParts(x,y,"#7ee3f2",12); addParts(x,y,"#fff",6);
  addFloat(x,y-10,"+"+RAIN_POP_DIA+" 💎",{c:"#7ee3f2",big:true});
  addDiamonds(RAIN_POP_DIA,"Melon rain 🍉");
  tone(880,0.1,"sine",0.07,160); buzz(8);
}
/* Deferred pops: the collision handler only raises popReq; this drains it in
   the loop, keeping world edits out of the physics event. */
function processRainPops(){
  if(!fruits.length) return;
  fruits.slice().forEach(function(b){
    if(b.plugin.rainy&&b.plugin.popReq&&!b.plugin.dead) popRainMelon(b);
  });
}

/* ---------- 7. effects ---------- */
function addRing(x,y,r,c){ effects.rings.push({x:x,y:y,r:r*0.6,max:r*2.1,c:c,t:Date.now()}); }
function addParts(x,y,c,n){
  for(var i=0;i<n;i++){ var a=Math.random()*Math.PI*2, sp=1.5+Math.random()*3;
    effects.parts.push({x:x,y:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-1.5,c:c,t:Date.now(),r:2+Math.random()*3}); }
}
function addFloat(x,y,txt,opt){ opt=opt||{};
  var now=Date.now(), stack=0;
  /* One identical message at a time: a habit-tapped button used to pile
     duplicate texts on the exact same canvas spot and read as one smear. A
     same-text float younger than 1.2s refreshes in place. Two DIFFERENT
     texts inside 300ms (combo + score, hint + failure) all deserve to be
     seen -- so instead of stacking them at identical y, fresh ones stagger
     upward by a line height. Never blank the older message, never smother. */
  for(var i=effects.floats.length-1;i>=0;i--){
    var f=effects.floats[i];
    if(now-f.t<1200&&f.txt===txt){ f.t=now; f.x=x; f.y=y; return; }
    if(now-f.t<300) stack++;
  }
  effects.floats.push({x:x,y:y-stack*26,txt:txt,t:now,c:opt.c||null,big:!!opt.big});
}
function easeOutBack(u){ var c=1.70158; u=u-1; return 1+(c+1)*u*u*u+c*u*u; }
/* Squash-pop for a newborn merged fruit: squashed flat on arrival, elastic
   rebound tall, one small wobble, settled -- 400ms, all inside drawFruit's
   scale, so physics (a perfect circle) never feels it. */
function popScale(b,now){
  if(!b.plugin.popT) return null;
  var p=(now-b.plugin.popT)/400;
  if(p>=1){ b.plugin.popT=0; return null; }
  var K=[[0,1.32,0.68],[0.28,0.86,1.24],[0.55,1.07,0.94],[0.78,0.97,1.03],[1,1,1]];
  for(var i=1;i<K.length;i++){
    if(p<=K[i][0]){ var a=K[i-1],d=K[i],u=(p-a[0])/(d[0]-a[0]); u=u*u*(3-2*u);
      var g=0.72+0.28*Math.min(1,p/0.28);
      return {x:(a[1]+(d[1]-a[1])*u)*g, y:(a[2]+(d[2]-a[2])*u)*g}; }
  }
  return {x:1,y:1};
}
var CONFETTI_C=["#e8506a","#f2b53c","#43a55c","#4aa8d8","#f28bb4","#ff8c42"];
function mkConfetti(x,y,burst){
  var a=Math.random()*Math.PI*2, sp=burst? 1+Math.random()*3.4 : Math.random()*1.2;
  return {x:x,y:y,vx:Math.cos(a)*sp,vy:burst? Math.sin(a)*sp-2.4 : Math.random()*0.8,
    rot:Math.random()*6.28,vr:(Math.random()-0.5)*0.3,
    w:5+Math.random()*4,h:3.5+Math.random()*3,
    c:CONFETTI_C[Math.floor(Math.random()*CONFETTI_C.length)],
    t:Date.now(),ph:Math.random()*6.28};
}
function addConfetti(x,y,n){ for(var i=0;i<n;i++) effects.confetti.push(mkConfetti(x,y,true)); }
function celebrateMelon(x,y,fusion){
  /* fusion (Idea 4) = the melon+melon trade-up: crown banner, bigger bursts.
     The old "DOUBLE Watermelon!" text is gone -- melon+melon IS the fusion
     now, and it deserves its own name. */
  effects.banner={txt:fusion?T("fusion"):"🍉 Watermelon! 🍉",t:Date.now()};
  addConfetti(x,y,fusion?130:64);
  for(var i=0;i<(fusion?64:36);i++) effects.confetti.push(mkConfetti(geo.boxX+Math.random()*geo.boxW,geo.boxY-8,false));
  if(effects.confetti.length>360) effects.confetti.splice(0,effects.confetti.length-360);
}
function notify(msg){ addFloat(W/2,geo.boxY+70,msg); }
function drawEffects(){
  var now=Date.now();
  if(effects.rings.length) effects.rings=effects.rings.filter(function(g){
    var p=(now-g.t)/380; if(p>1) return false;
    cx.beginPath(); cx.arc(g.x,g.y,g.r+(g.max-g.r)*p,0,Math.PI*2);
    cx.strokeStyle=g.c; cx.globalAlpha=(1-p)*0.7; cx.lineWidth=4*(1-p)+1; cx.stroke(); cx.globalAlpha=1;
    return true;
  });
  if(effects.parts.length) effects.parts=effects.parts.filter(function(p){
    var age=(now-p.t)/600; if(age>1) return false;
    p.x+=p.vx; p.y+=p.vy; p.vy+=0.18;
    cx.beginPath(); cx.arc(p.x,p.y,p.r*(1-age),0,Math.PI*2);
    cx.fillStyle=p.c; cx.globalAlpha=1-age; cx.fill(); cx.globalAlpha=1;
    return true;
  });
  if(effects.floats.length) effects.floats=effects.floats.filter(function(f){
    var age=(now-f.t)/900; if(age>1) return false;
    var pop=easeOutBack(Math.min(1,age/0.2)); if(pop<0.3) pop=0.3;
    if(pop>1.12) pop=1.12;   /* cap the springy overshoot for small floats */
    var fs=(f.big?27:17)*pop*(1-age*0.18);
    cx.font="800 "+fs.toFixed(1)+"px \"Baloo 2\",system-ui,sans-serif";
    cx.textAlign="center"; cx.globalAlpha=Math.min(1,(1-age)*1.6);
    cx.save(); cx.translate(f.x,f.y-age*40); cx.rotate(Math.sin(age*9+f.x)*0.05);
    if(f.big){ cx.lineWidth=4; cx.strokeStyle="rgba(255,251,240,.9)";
      cx.strokeText(f.txt,0,0); }
    cx.fillStyle=f.c||"#5b3a2e";
    cx.fillText(f.txt,0,0); cx.restore(); cx.globalAlpha=1;
    return true;
  });
  if(effects.ghosts.length) effects.ghosts=effects.ghosts.filter(function(gh){
    var p=(now-gh.t)/480; if(p>1) return false;
    cx.save(); cx.globalAlpha=1-p;
    cx.translate(gh.x,gh.y-p*46); cx.rotate(p*2.6);
    if(gh.sp===1) drawBomb(0,0,Math.max(2,gh.r*(1-p*0.85)),now);
    else drawFruit(0,0,Math.max(2,gh.r*(1-p*0.85)),gh.stage,0,1,null,gh.gold);
    cx.restore(); cx.globalAlpha=1;
    return true;
  });
  if(effects.confetti.length) effects.confetti=effects.confetti.filter(function(p){
    var age=(now-p.t)/1750; if(age>1) return false;
    p.vy=Math.min(p.vy+0.045,2.3); p.x+=p.vx+Math.sin((now-p.t)/90+p.ph)*0.7;
    p.y+=p.vy; p.rot+=p.vr;
    cx.save(); cx.translate(p.x,p.y); cx.rotate(p.rot);
    cx.globalAlpha=1-age; cx.fillStyle=p.c;
    cx.fillRect(-p.w/2,-p.h/2,p.w,p.h*(0.4+0.6*Math.abs(Math.sin((now-p.t)/130+p.ph))));
    cx.restore(); cx.globalAlpha=1;
    return true;
  });
  if(effects.banner){
    var bp=(now-effects.banner.t)/1900;
    if(bp>1) effects.banner=null;
    else {
      var bs=easeOutBack(Math.min(1,bp/0.16)); if(bs<0.2) bs=0.2;
      cx.save(); cx.globalAlpha=bp>0.75? 1-(bp-0.75)/0.25 : 1;
      cx.translate(W/2,geo.boxY+geo.boxH*0.34); cx.scale(bs,bs);
      cx.font="32px \"Cherry Bomb One\",\"Baloo 2\",system-ui,sans-serif";
      var tw=cx.measureText(effects.banner.txt).width;
      cx.fillStyle="rgba(255,248,234,.95)"; roundRect(-tw/2-22,-27,tw+44,54,27);
      cx.strokeStyle="rgba(122,82,48,.6)"; cx.lineWidth=2.5;
      cx.beginPath();
      if(cx.roundRect) cx.roundRect(-tw/2-22,-27,tw+44,54,27); else cx.rect(-tw/2-22,-27,tw+44,54);
      cx.stroke();
      cx.fillStyle="#7a5230"; cx.textAlign="center";
      cx.fillText(effects.banner.txt,0,10);
      cx.restore(); cx.globalAlpha=1;
    }
  }
}

/* ---------- 8. cute drawing ---------- */
function lighten(hex,amt){
  var n=parseInt(hex.slice(1),16), r2=(n>>16)+amt, g2=((n>>8)&255)+amt, b2=(n&255)+amt;
  return "rgb("+Math.min(255,r2)+","+Math.min(255,g2)+","+Math.min(255,b2)+")";
}
/* Fluffy plush sprites, cut from the approved character sheet
   (www/assets/fruits/f0..f10.png). RENDERING ONLY: physics, scoring,
   saves and every backend path stay exactly as they were. Until a
   sprite arrives (first frames) -- or where Image does not exist
   (the test harness) -- drawFruit falls back to the canvas fruit. */
var FRUIT_IMG=[];
/* Render exactly the basket uploaded by the user, not stitched patches.
   Basket loading is separate from fruit loading; both remain offline assets.
   Keep this declaration outside the Image feature check (boot scope fix). */
var BASKET_IMG=null, BASKET_OK=false;
if(typeof Image!=="undefined"){
  for(var _fi=0;_fi<11;_fi++){
    var _im=new Image(); _im.src="assets/fruits/f"+_fi+".png?v=4"; FRUIT_IMG[_fi]=_im;
  }
  BASKET_IMG=new Image();
  BASKET_IMG.onload=function(){ BASKET_OK=!!BASKET_IMG.naturalWidth; };
  BASKET_IMG.onerror=function(){ BASKET_OK=false; };
  BASKET_IMG.src="assets/basket-original.png?v=1";
  window.PLAY_BG_L=new Image(); PLAY_BG_L.src="assets/bg-landscape.jpg?v=8";
  window.PLAY_BG_P=new Image(); PLAY_BG_P.src="assets/bg-portrait.jpg?v=8";
}
function buildBasket(){ /* Rendering reuses the same original user photograph. */ }
/* No destructive crop or polygon masking of the uploaded basket artwork.
   The photographed basket is drawn WHOLE as the playfield background.
   The ONLY three physical walls are left, right and bottom. The
   fruit sprites (including waiting fruit) draw OVER the photo's top rim.
   A separate foreground pass overlays only the side/bottom wicker. */
function fruitSprite(st){
  var im=FRUIT_IMG[st];
  return (im&&im.complete&&im.naturalWidth>0)?im:null;
}
/* Per-fruit sprite fit, measured from the sprite pixels (2026-10-29):
   [drawWidth / ballDiameter, ballCenterX / imageWidth, ballCenterY /
   imageHeight]. The sprites are tight crops, so the plush BALL inside
   each image is what must land exactly on the physics circle (diameter
   2r) -- stems, leaves and crowns then stick out ABOVE the ball only,
   like the old canvas fruits. The first cut drew every sprite at
   1.24x the circle, so fur overlapped neighbours, clipped at the
   walls and crowded the evolution strip; this table is the fix. */
var SPRITE_FIT=[[1.087,0.481,0.624],[1.046,0.493,0.565],[1.047,0.493,0.604],
  [1.015,0.487,0.572],[1.041,0.500,0.483],[1.042,0.496,0.567],[1.025,0.499,0.565],
  [1.025,0.497,0.585],[1.016,0.499,0.638],[1.025,0.495,0.571],[1.025,0.497,0.544]];
function drawFruit(x,y,r,st,rot,sc,body,goldForce){
  var F=curF()[st]; if(!F) return;
  var gold=goldForce||(body&&body.plugin.gold);
  var sx2=sc, sy2=sc;
  if(sc&&typeof sc==="object"){ sx2=sc.x; sy2=sc.y; }
  cx.save(); cx.translate(x,y); cx.rotate(rot||0); cx.scale(sx2||1,sy2||1);
  var _sp=fruitSprite(st);
  if(_sp){
    /* the plush BALL sits exactly on the physics circle (see SPRITE_FIT);
       only the stem/leaf/crown may rise above it, never the fur */
    var _ft=SPRITE_FIT[st]||[1,0.5,0.5];
    var _w=r*2*0.99*_ft[0], _h=_w*_sp.naturalHeight/_sp.naturalWidth;
    if(gold){
      /* Golden = the SAME fruit, shining -- never a gold colour wash.
         The old wash (gold gradient over the whole sprite) turned every
         golden fruit into the same yellow blob: a golden Cherry stopped
         looking like a Cherry. Now the shine lives AROUND and ON the
         surface lightly: a soft halo behind the plush... */
      var _hg=cx.createRadialGradient(0,0,r*0.55,0,0,r*1.30);
      _hg.addColorStop(0,"rgba(255,205,64,.50)"); _hg.addColorStop(0.72,"rgba(255,182,44,.20)");
      _hg.addColorStop(1,"rgba(255,182,44,0)");
      cx.fillStyle=_hg; cx.beginPath(); cx.arc(0,0,r*1.30,0,Math.PI*2); cx.fill();
    }
    cx.drawImage(_sp,-_ft[1]*_w,-_ft[2]*_h,_w,_h);
    if(gold){
      /* ...a whisper of warm sheen over the fur (fruit colours stay)... */
      cx.save(); cx.beginPath(); cx.arc(0,0,r*0.99,0,Math.PI*2); cx.clip();
      var _sg=cx.createLinearGradient(0,-r,0,r);
      _sg.addColorStop(0,"rgba(255,242,190,.32)"); _sg.addColorStop(0.45,"rgba(255,216,96,.08)");
      _sg.addColorStop(1,"rgba(255,182,44,.14)");
      cx.fillStyle=_sg; cx.fillRect(-r,-r,r*2,r*2); cx.restore();
      /* ...a golden rim so it reads "special" even at strip size... */
      cx.beginPath(); cx.arc(0,0,r*0.985,0,Math.PI*2);
      cx.strokeStyle="rgba(255,196,48,.95)"; cx.lineWidth=Math.max(1.5,r*0.055); cx.stroke();
      /* ...and slow twinkling sparkles on the fur. */
      cx.fillStyle="rgba(255,246,196,.95)";
      for(var _s3=0;_s3<3;_s3++){
        var _sa=Date.now()/340+_s3*2.1;
        var _sx=Math.cos(_sa)*r*0.58, _sy=Math.sin(_sa)*r*0.44-r*0.12;
        var _ss=r*0.115*(0.72+0.28*Math.sin(_sa*3.1));
        cx.save(); cx.translate(_sx,_sy); cx.rotate(_sa);
        cx.fillRect(-_ss,-_ss*0.22,_ss*2,_ss*0.44); cx.fillRect(-_ss*0.22,-_ss,_ss*0.44,_ss*2);
        cx.restore();
      }
    }
    cx.restore(); return;
  }
  var g=cx.createRadialGradient(-r*0.35,-r*0.4,r*0.15,0,0,r*1.05);
  if(gold){ g.addColorStop(0,"#fff6c8"); g.addColorStop(0.55,"#f6c445"); g.addColorStop(1,"#d99a1b"); }
  else { g.addColorStop(0,lighten(F.c,38)); g.addColorStop(0.55,F.c); g.addColorStop(1,F.c2); }
  cx.beginPath(); cx.arc(0,0,r,0,Math.PI*2); cx.fillStyle=g; cx.fill();
  cx.strokeStyle=gold?"rgba(160,110,20,.4)":"rgba(90,50,30,.18)"; cx.lineWidth=Math.max(1,r*0.045); cx.stroke();
  if(gold){ // sparkle
    cx.fillStyle="rgba(255,255,255,.9)";
    for(var s2=0;s2<3;s2++){ var sa=Date.now()/300+s2*2.1;
      cx.save(); cx.translate(Math.cos(sa)*r*0.55,Math.sin(sa)*r*0.5,0); cx.rotate(sa);
      cx.fillRect(-r*0.06,-r*0.02,r*0.12,r*0.04); cx.fillRect(-r*0.02,-r*0.06,r*0.04,r*0.12); cx.restore(); }
  }
  if(F.stripes){
    cx.save(); cx.beginPath(); cx.arc(0,0,r*0.98,0,Math.PI*2); cx.clip();
    cx.strokeStyle=F.stripes===2?"rgba(20,80,40,.5)":"rgba(60,120,60,.4)"; cx.lineWidth=r*0.11;
    for(var i=-2;i<=2;i++){ cx.beginPath();
      cx.moveTo(i*r*0.42-r*0.2,-r); cx.quadraticCurveTo(i*r*0.42+r*0.16,0,i*r*0.42-r*0.2,r); cx.stroke(); }
    cx.restore();
  }
  if(F.cross){
    cx.save(); cx.beginPath(); cx.arc(0,0,r*0.96,0,Math.PI*2); cx.clip();
    cx.strokeStyle="rgba(120,110,40,.3)"; cx.lineWidth=r*0.05;
    for(var k=-3;k<=3;k++){ cx.beginPath(); cx.moveTo(-r,k*r*0.33); cx.lineTo(r,k*r*0.33-r*0.5); cx.stroke();
      cx.beginPath(); cx.moveTo(-r,k*r*0.33); cx.lineTo(r,k*r*0.33+r*0.5); cx.stroke(); }
    cx.restore();
  }
  if(F.seeds){
    cx.fillStyle="rgba(255,240,200,.85)";
    [[-0.35,-0.15],[0.3,-0.3],[0.05,0.35],[-0.15,0.1],[0.4,0.15]].forEach(function(sd){
      cx.beginPath(); cx.ellipse(sd[0]*r,sd[1]*r,r*0.05,r*0.08,0.5,0,Math.PI*2); cx.fill(); });
  }
  if(F.cap){
    cx.fillStyle="#5da344";
    for(var c2=0;c2<5;c2++){ var a2=-Math.PI/2+(c2-2)*0.42;
      cx.beginPath(); cx.ellipse(Math.cos(a2)*r*0.55,Math.sin(a2)*r*0.62,r*0.28,r*0.13,a2+Math.PI/2,0,Math.PI*2); cx.fill(); }
    cx.strokeStyle="#4a8534"; cx.lineWidth=r*0.09; cx.beginPath(); cx.moveTo(0,-r*0.75); cx.lineTo(0,-r*1.0); cx.stroke();
  }
  if(F.leaf){
    cx.fillStyle="#5da344"; cx.beginPath();
    cx.ellipse(r*0.28,-r*0.92,r*0.3,r*0.14,-0.5,0,Math.PI*2); cx.fill();
    cx.strokeStyle="#7a5230"; cx.lineWidth=r*0.09; cx.beginPath(); cx.moveTo(0,-r*0.85); cx.quadraticCurveTo(r*0.06,-r*1.05,r*0.16,-r*1.08); cx.stroke();
  }
  if(F.crown){
    cx.fillStyle="#5da344";
    for(var cc=-2;cc<=2;cc++){ cx.beginPath();
      cx.moveTo(cc*r*0.22-r*0.09,-r*0.86); cx.lineTo(cc*r*0.22,-r*1.18); cx.lineTo(cc*r*0.22+r*0.09,-r*0.86); cx.closePath(); cx.fill(); }
  }
  if(!F.cap&&!F.crown){
    cx.strokeStyle="#7a5230"; cx.lineWidth=r*0.08; cx.lineCap="round";
    cx.beginPath(); cx.moveTo(0,-r*0.9); cx.quadraticCurveTo(r*0.05,-r*1.06,r*0.14,-r*1.1); cx.stroke();
  }
  /* ---- face with personality: blink + eyes follow aim ---- */
  if(r>9){
    var ex=r*0.34, ey=-r*0.08, er=r*0.10;
    var lookX=0, lookY=0;
    if(body){
      var dx=aimX-body.position.x, dy=geo.aimY-body.position.y;
      var dl=Math.hypot(dx,dy)||1;
      lookX=dx/dl*r*0.06; lookY=dy/dl*r*0.06;
    }
    var seed=body?body.plugin.blink:st*1.7;
    var blinking=((Date.now()/1000+seed)%3.9)<0.13;
    cx.fillStyle="#4a2c20";
    function eye(dx2,wink){
      if(wink||blinking){ cx.strokeStyle="#4a2c20"; cx.lineWidth=r*0.07; cx.lineCap="round";
        cx.beginPath(); cx.moveTo(dx2-er,ey); cx.lineTo(dx2+er,ey); cx.stroke(); }
      else { cx.beginPath(); cx.arc(dx2+lookX,ey+lookY,er,0,Math.PI*2); cx.fill();
        cx.fillStyle="rgba(255,255,255,.9)"; cx.beginPath(); cx.arc(dx2+lookX-er*0.3,ey+lookY-er*0.35,er*0.32,0,Math.PI*2); cx.fill();
        cx.fillStyle="#4a2c20"; }
    }
    if(F.face==="happy"||F.face==="big"){
      cx.strokeStyle="#4a2c20"; cx.lineWidth=r*0.07; cx.lineCap="round";
      [-ex,ex].forEach(function(dx3){ cx.beginPath(); cx.arc(dx3,ey+er*0.5,er*1.15,Math.PI*1.08,Math.PI*1.92); cx.stroke(); });
    } else { eye(-ex,false); eye(ex,F.face==="wink"); }
    cx.strokeStyle="#4a2c20"; cx.lineWidth=r*0.07; cx.lineCap="round";
    if(F.face==="cat"){
      cx.beginPath(); cx.arc(-r*0.11,r*0.22,r*0.12,Math.PI*0.05,Math.PI*0.95); cx.stroke();
      cx.beginPath(); cx.arc(r*0.11,r*0.22,r*0.12,Math.PI*0.05,Math.PI*0.95); cx.stroke();
    } else if(F.face==="big"){
      cx.beginPath(); cx.arc(0,r*0.2,r*0.24,0,Math.PI); cx.fillStyle="#4a2c20"; cx.fill();
      cx.beginPath(); cx.arc(0,r*0.32,r*0.13,0,Math.PI); cx.fillStyle="#e8506a"; cx.fill();
    } else {
      cx.beginPath(); cx.arc(0,r*0.18,r*0.2,Math.PI*0.12,Math.PI*0.88); cx.stroke();
    }
    if(F.face==="blush"||F.face==="happy"){
      cx.fillStyle="rgba(240,110,120,.4)";
      cx.beginPath(); cx.ellipse(-r*0.52,r*0.14,r*0.13,r*0.09,0,0,Math.PI*2); cx.fill();
      cx.beginPath(); cx.ellipse(r*0.52,r*0.14,r*0.13,r*0.09,0,0,Math.PI*2); cx.fill();
    }
  }
  cx.restore();
}
function drawBomb(x,y,r,now){
  cx.save(); cx.translate(x,y);
  var g=cx.createRadialGradient(-r*0.3,-r*0.35,r*0.1,0,0,r);
  g.addColorStop(0,"#6a6a72"); g.addColorStop(0.6,"#3a3a42"); g.addColorStop(1,"#23232a");
  cx.beginPath(); cx.arc(0,0,r,0,Math.PI*2); cx.fillStyle=g; cx.fill();
  cx.strokeStyle="rgba(0,0,0,.4)"; cx.lineWidth=r*0.06; cx.stroke();
  cx.fillStyle="#8a8a94"; cx.fillRect(-r*0.16,-r*1.02,r*0.32,r*0.22);
  cx.strokeStyle="#7a5230"; cx.lineWidth=r*0.09; cx.lineCap="round";
  cx.beginPath(); cx.moveTo(0,-r*1.0); cx.quadraticCurveTo(r*0.3,-r*1.3,r*0.5,-r*1.18); cx.stroke();
  var sp2=(now/90)%10;
  cx.fillStyle=sp2<5?"#f2b53c":"#e8506a";
  cx.beginPath(); cx.arc(r*0.5,-r*1.18,r*0.14+(sp2<5?r*0.05:0),0,Math.PI*2); cx.fill();
  if(r>10){ // angry cute face
    cx.strokeStyle="#fff"; cx.lineWidth=r*0.08; cx.lineCap="round";
    cx.beginPath(); cx.moveTo(-r*0.42,-r*0.3); cx.lineTo(-r*0.14,-r*0.16); cx.stroke();
    cx.beginPath(); cx.moveTo(r*0.42,-r*0.3); cx.lineTo(r*0.14,-r*0.16); cx.stroke();
    cx.fillStyle="#fff";
    cx.beginPath(); cx.arc(-r*0.28,-r*0.02,r*0.1,0,Math.PI*2); cx.fill();
    cx.beginPath(); cx.arc(r*0.28,-r*0.02,r*0.1,0,Math.PI*2); cx.fill();
    cx.strokeStyle="#fff"; cx.lineWidth=r*0.07;
    cx.beginPath(); cx.arc(0,r*0.34,r*0.16,Math.PI*1.1,Math.PI*1.9); cx.stroke();
  }
  cx.restore();
}

/* ---------- 9. scene ---------- */
function roundRect(x,y,w,h,r){
  cx.beginPath();
  cx.moveTo(x+r,y); cx.arcTo(x+w,y,x+w,y+h,r); cx.arcTo(x+w,y+h,x,y+h,r);
  cx.arcTo(x,y+h,x,y,r); cx.arcTo(x,y,x+w,y,r); cx.closePath(); cx.fill();
}
function playBg(){
  var im=(H>W)?window.PLAY_BG_P:window.PLAY_BG_L;
  return (im&&im.complete&&im.naturalWidth>0)?im:null;
}
function drawCover(img){
  var sw=img.naturalWidth||img.width, sh=img.naturalHeight||img.height;
  if(!sw||!sh) return;
  var sc=Math.max(W/sw,H/sh), dw=sw*sc, dh=sh*sc;
  cx.drawImage(img,(W-dw)/2,(H-dh)/2,dw,dh);
}
function critterPriority(kind){
  return {idle:0,pet:1,start:1,merge:2,combo:3,gold:3,rain:3,sweep:3,undo:3,freeze:3,pop:3,score:3,achievement:4,warning:4,bomb:5,melon:6,record:7,sad:1}[kind]||1;
}
function reactCritters(kind,text,emoji,dur){
  var now=Date.now(), pri=critterPriority(kind);
  if(critterMood.until>now && pri<critterMood.priority) return;
  if(kind==="idle" && critterMood.until>now) return;
  if(kind==="merge" && critterMood.kind==="merge" && critterMood.until>now) return;
  critterMood={kind:kind,text:text||"",emoji:emoji||"",until:now+(dur||1700),stamp:now,priority:pri};
}
function rebuildCritters(){
  /* Interactive spectator fruits. Full-size only where large desktop margins
     actually exist; phone portrait gets two small floating companions, not
     a duplicate HUD or a tappable obstruction over the fruit drop area. */
  var narrow=(W<750||H>W), leftRoom=geo.basketX;
  var rightRoom=W-(geo.basketX+BASKET_MEASURE.w*geo.basketScale);
  var topY=Math.max(115,geo.boxY+54), bottomY=Math.min(H-75,geo.stripY-14);
  sideCritters=[];
  if(H<420 && W>=750){
    var rr=Math.max(26,Math.min(44,H*.14));
    var cy=Math.max(100,Math.min(H-rr-12,geo.boxY+geo.boxH*.50));
    sideCritters.push({st:2,x:Math.max(rr+10,leftRoom*.50),y:cy,r:rr,phase:.1,flip:1,bubble:1});
    sideCritters.push({st:3,x:Math.min(W-rr-10,W-rightRoom*.50),y:cy,r:rr,phase:1.4,flip:-1,bubble:1});
  } else if(narrow){
    var px=Math.max(22,Math.min(33,geo.boxX-20));
    sideCritters.push({st:2,x:px,y:topY+Math.min(95,geo.boxH*.24),r:Math.min(20,Math.max(13,W*.04)),phase:.1,flip:1,bubble:1});
    sideCritters.push({st:3,x:W-px,y:Math.min(H-135,topY+Math.min(240,geo.boxH*.47)),r:Math.min(19,Math.max(12,W*.035)),phase:1.4,flip:-1,bubble:0});
  } else {
    var room=Math.max(65,Math.min(leftRoom,rightRoom));
    var big=Math.max(30,Math.min(70,room*.15)), med=big*.85;
    var xl=Math.max(big+12,leftRoom*.52), xr=Math.min(W-big-12,W-rightRoom*.52);
    sideCritters.push({st:2,x:xl,y:topY+25,r:big,phase:.1,flip:1,bubble:1});
    sideCritters.push({st:5,x:xl-14,y:Math.min(H-115,geo.boxY+geo.boxH*.69),r:med,phase:1.5,flip:1,bubble:0});
    sideCritters.push({st:3,x:xr,y:topY+32,r:big,phase:.8,flip:-1,bubble:1});
    sideCritters.push({st:4,x:xr+14,y:Math.min(H-115,geo.boxY+geo.boxH*.69),r:med,phase:2.2,flip:-1,bubble:0});
    sideCritters.push({st:0,x:xl+big*.9,y:bottomY,r:Math.max(19,big*.43),phase:2.9,flip:1,bubble:0});
    sideCritters.push({st:1,x:xr-big*.9,y:bottomY,r:Math.max(19,big*.43),phase:3.8,flip:-1,bubble:0});
  }
}
function buddySize(c){ return c.r; }
function tapFruitBuddy(x,y){
  if(state!=="play") return false;
  var now=Date.now();
  for(var i=0;i<sideCritters.length;i++){
    var c=sideCritters[i], bx=c.x+Math.cos(now/1100+c.phase)*4,
      by=c.y+Math.sin(now/480+c.phase)*4;
    var reach=Math.max(23,buddySize(c)*1.18);
    if(Math.hypot(x-bx,y-by)<=reach){
      var lines=["Boop!", "Hi, cutie!", "Hee-hee!", "More fruit!", "You got this!", "Besties!"];
      reactCritters("pet",lines[Math.floor(Math.random()*lines.length)],"💕",1700);
      addParts(bx,by,"#ff99bd",6); buzz(8);
      return true;
    }
  }
  return false;
}
function idleBuddyReaction(now){
  if(state!=="play"||document.hidden||now-lastIdleBuddy<15500||critterMood.until>now) return;
  lastIdleBuddy=now;
  var opts=[["Keep going!","💖"],["Sweet drop!","🍓"],["Yum yum!","🍑"],["Hi there!","👋"],["You can do it!","⭐"]];
  var item=opts[Math.floor(Math.random()*opts.length)];
  reactCritters("idle",item[0],item[1],1500);
}

function critterBubbleFor(idx){
  var now=Date.now();
  if(critterMood.until<=now) return null;
  var compact=(W<750||H>W);
  if(compact && idx>0) return null;
  if(!compact && idx>1 && !sideCritters[idx].bubble) return null;
  var msg=critterMood.text||"Yay!";
  var emo=critterMood.emoji||"✨";
  if(sideCritters[idx].bubble) return emo+" "+msg;
  return emo;
}
function drawCritterBubble(x,y,txt,compact){
  cx.save();
  cx.font=(compact?"900 12px ":"900 14px ")+"\"Baloo 2\",system-ui,sans-serif";
  var padX=compact?10:12, padY=compact?7:8, tw=cx.measureText(txt).width;
  var bw=Math.min(W-16,tw+padX*2), bh=compact?26:30;
  var bx=Math.max(8,Math.min(W-bw-8,x-bw/2)), by=Math.max(52,y-bh-16);
  cx.fillStyle="rgba(255,252,246,.97)"; roundRect(bx,by,bw,bh,16);
  cx.strokeStyle="rgba(138,90,43,.45)"; cx.lineWidth=2; cx.stroke();
  cx.beginPath(); cx.moveTo(x-7,by+bh-1); cx.lineTo(x,by+bh+9); cx.lineTo(x+7,by+bh-1); cx.closePath();
  cx.fill(); cx.stroke();
  cx.fillStyle="#8a5a2b"; cx.textAlign="center"; cx.fillText(txt,bx+bw/2,by+bh/2+5);
  cx.restore();
}
function drawCritters(now){
  if(state==="menu"||!sideCritters.length) return;
  var compact=(W<750||H>W), active=(critterMood.until>now);
  idleBuddyReaction(now);
  for(var i=0;i<sideCritters.length;i++){
    var c=sideCritters[i], bob=Math.sin(now/480+c.phase)*4*(compact?0.8:1.1), drift=Math.cos(now/1100+c.phase)*4;
    var rx=c.x+drift, ry=c.y+bob;
    var amp=active?(compact?0.10:0.14):0;
    if(critterMood.kind==="sad") amp*=0.35;
    var pulse=1+Math.abs(Math.sin((now-critterMood.stamp)/145+i*0.45))*amp;
    var sx=pulse*(c.flip<0?-1:1), sy=1+(active?Math.sin((now-critterMood.stamp)/145+i*0.45)*amp*.32:0);
    if(critterMood.kind==="sad"){ sy*=0.94; }
    var rr=buddySize(c);
    var hop=active?Math.abs(Math.sin((now-critterMood.stamp)/180+i*.35))*rr*(compact?.16:.24):0;
    ry-=hop;
    cx.save();
    cx.fillStyle="rgba(116,92,48,.12)";
    cx.beginPath(); cx.ellipse(rx,ry+rr*0.86,rr*0.82,rr*0.32,0,0,Math.PI*2); cx.fill();
    cx.restore();
    var wobble=active?Math.sin((now-critterMood.stamp)/115+i*.8)*.12:Math.sin(now/1400+c.phase)*.055;
    drawFruit(rx,ry,rr,c.st,wobble,{x:sx,y:sy},null,false);
    if(active){
      var txt=critterBubbleFor(i);
      if(txt) drawCritterBubble(rx,ry-rr*1.06,txt,compact);
      else if(i<4){
        cx.save();
        cx.font=(compact?"18px":"22px")+" system-ui,sans-serif";
        cx.textAlign="center"; cx.fillText(critterMood.emoji||"✨",rx,ry-rr*1.12);
        cx.restore();
      }
    } else if(i<2 && Math.floor(now/1600+i)%3===0){
      cx.save(); cx.font=(compact?"14px":"18px")+" system-ui,sans-serif"; cx.textAlign="center";
      cx.globalAlpha=0.42; cx.fillText(i%2?"✨":"💖",rx,ry-rr*1.08); cx.restore();
    }
  }
}

/* Cached 64x64 soft contact-shadow sprite (radial gradient + squashed
   ellipse baked once) so each fruit's shadow is a plain drawImage instead of
   a per-fruit, per-frame createRadialGradient + ellipse fill. Falls back to
   the gradient path when an offscreen 2D context is unavailable. */
var _shCv=null,_shTried=false;
function contactShadow(){
  if(_shTried) return _shCv;
  _shTried=true;
  try{
    var c0=document.createElement("canvas");
    if(!c0||typeof c0.getContext!=="function") return null;
    c0.width=64; c0.height=64;
    var c2=c0.getContext("2d");
    if(!c2||typeof c2.createRadialGradient!=="function") return null;
    var g2=c2.createRadialGradient(32,32,32*0.22,32,32,32);
    g2.addColorStop(0,"rgba(70,42,22,.42)"); g2.addColorStop(1,"rgba(70,42,22,0)");
    c2.fillStyle=g2; c2.beginPath();
    if(typeof c2.ellipse==="function") c2.ellipse(32,32,32,32*0.52,0,0,Math.PI*2);
    else { c2.save(); c2.translate(32,32); c2.scale(1,0.52); c2.arc(0,0,32,0,Math.PI*2); c2.restore(); }
    c2.fill();
    _shCv=c0;
  }catch(e){ _shCv=null; }
  return _shCv;
}

function draw(){
  var now=Date.now();
  /* Low-end phones: the menu canvas is a static transparent layer (the painted
     backdrop is CSS). When nothing moves -- no effects, banner, flash or
     shake -- one clean frame is enough; skip the per-frame clear, vignette
     fill and filter passes until something changes. layout() resets the
     canvas bitmap and clears _menuStatic so a resize repaints. */
  if(state==="menu"&&!shake&&!(flashT&&now-flashT<140)&&
     !effects.rings.length&&!effects.parts.length&&!effects.floats.length&&
     !effects.ghosts.length&&!effects.confetti.length&&!effects.banner){
    if(_menuStatic) return;
    _menuStatic=true;
  } else {
    _menuStatic=false;
  }
  cx.clearRect(0,0,W,H);
  cx.save();
  if(shake>0){ cx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake); shake*=0.86; if(shake<0.4)shake=0; }
  var g=geo;
  /* Global play background now lives in #playBg so it fills the whole app
     (header + toolbar + gameplay) on desktop and mobile. Keep canvas mostly
     transparent so the artwork shows edge-to-edge. */
  cx.save();
  if(_topVigH!==H||!_topVig){
    _topVigH=H; _topVig=cx.createLinearGradient(0,0,0,H);
    _topVig.addColorStop(0,"rgba(70,44,18,.04)");
    _topVig.addColorStop(.48,"rgba(0,0,0,0)");
    _topVig.addColorStop(1,"rgba(70,44,18,.08)");
  }
  cx.fillStyle=_topVig; cx.fillRect(0,0,W,H);
  cx.restore();
  if(flashT && now-flashT<140){ cx.fillStyle="rgba(255,240,200,"+(0.5-(now-flashT)/280)+")"; cx.fillRect(0,0,W,H); }
  if(state==="menu"){ drawMenu(); cx.restore(); return; }
  /* Exact user's photo, uniformly scaled to fit inside the visible canvas.
     Rectangle collision walls are measured to the INSIDE of its rim. */
  if(BASKET_OK&&BASKET_IMG){
    /* Always paint the intact, unmodified image. No cut-outs of any kind. */
    cx.drawImage(BASKET_IMG,g.basketX,g.basketY,
      BASKET_MEASURE.w*g.basketScale,BASKET_MEASURE.h*g.basketScale);
  } else {
  cx.fillStyle="#e6bb84"; cx.fillRect(g.boxX,g.boxY,g.boxW,g.boxH);
  cx.save(); cx.beginPath(); cx.rect(g.boxX,g.boxY,g.boxW,g.boxH); cx.clip();
  cx.strokeStyle="rgba(150,96,48,.16)"; cx.lineWidth=3;      // vertical plank grain
  var pw=g.boxW/5;
  for(var pk=1;pk<5;pk++){ cx.beginPath(); cx.moveTo(g.boxX+pk*pw,g.boxY); cx.lineTo(g.boxX+pk*pw,g.boxY+g.boxH); cx.stroke(); }
  cx.fillStyle="rgba(120,70,30,.10)"; cx.fillRect(g.boxX,g.boxY+g.boxH-g.boxH*0.22,g.boxW,g.boxH*0.22); // soft floor shade
  cx.restore();
  cx.fillStyle="#b98352";
  roundRect(g.boxX-g.wall,g.boxY-6,g.wall,g.boxH+g.wall+6,6);
  roundRect(g.boxX+g.boxW,g.boxY-6,g.wall,g.boxH+g.wall+6,6);
  roundRect(g.boxX-g.wall,g.boxY+g.boxH,g.boxW+g.wall*2,g.wall,6);
  cx.strokeStyle="rgba(84,52,26,.85)"; cx.lineWidth=3;        // the ink outline
  cx.strokeRect(g.boxX-g.wall+1,g.boxY-5,g.boxW+g.wall*2-2,g.boxH+g.wall+5);
  cx.fillStyle="rgba(255,240,210,.3)";
  roundRect(g.boxX-g.wall+2,g.boxY-4,3,g.boxH,3);
  roundRect(g.boxX+g.boxW+2,g.boxY-4,3,g.boxH,3);
  }
  var danger=overLineSince>0;
  cx.strokeStyle=danger?"#e8506a":"rgba(226,110,90,.65)";
  cx.lineWidth=danger?3.5:2.5; cx.setLineDash([10,8]);
  cx.beginPath(); cx.moveTo(g.boxX+4,g.lineY); cx.lineTo(g.boxX+g.boxW-4,g.lineY); cx.stroke();
  cx.setLineDash([]);
  // aim + guide
  if(state==="play"&&!frozen()){
    var r0=cur.sp===1?radius(2):radius(cur.st);
    var ax=clampAim(aimX);
    cx.strokeStyle="rgba(226,110,90,.5)"; cx.lineWidth=2; cx.setLineDash([4,7]);
    cx.beginPath(); cx.moveTo(ax,g.aimY+r0+4); cx.lineTo(ax,g.boxY+g.boxH-4); cx.stroke();
    cx.setLineDash([]);
    cx.globalAlpha=canDrop?1:0.45;
    if(cur.sp===1) drawBomb(ax,g.aimY,r0,Date.now());
    else drawFruit(ax,g.aimY,r0,cur.st,0,canDrop?1:0.85,null,cur.sp===2);
    cx.globalAlpha=1;
  }
  // soft contact shadows first, so sprites render on top (Phase 3 depth pass)
  var shCv=contactShadow();
  fruits.forEach(function(b){
    if(b.plugin.sp===1) return;
    var shx=b.position.x, shy=b.position.y+b.circleRadius*0.9, sr=b.circleRadius*0.95;
    if(shCv){ cx.drawImage(shCv,shx-sr,shy-sr,sr*2,sr*2); return; }
    var sg=cx.createRadialGradient(shx,shy,sr*0.22,shx,shy,sr);
    sg.addColorStop(0,"rgba(70,42,22,.42)"); sg.addColorStop(1,"rgba(70,42,22,0)");
    cx.fillStyle=sg; cx.beginPath(); cx.ellipse(shx,shy,sr,sr*0.52,0,0,Math.PI*2); cx.fill();
  });
  // fruits
  fruits.forEach(function(b){
    var age=Date.now()-b.plugin.spawnT;
    var sc2=age<180?0.6+0.4*(age/180):1;
    if(b.plugin.sp===1){
      var blinkP=b.plugin.fuse? (Math.floor(Date.now()/90)%2===0?1.12:0.94) : 1;
      drawBomb(b.position.x,b.position.y,b.circleRadius*blinkP,Date.now());
    } else {
      /* Extrapolate by the leftover sub-step. A quarter-step at most, so it can
         never pull a fruit out of the box, but enough to remove the stutter. */
      var ix=b.position.x+b.velocity.x*physAlpha, iy=b.position.y+b.velocity.y*physAlpha;
      var _bb=popScale(b,Date.now());
      var base=(_bb&&typeof _bb==="object")?_bb:{x:Math.min(sc2,1.15),y:Math.min(sc2,1.15)};
      /* velocity stretch: a fast-falling fruit stretches along the motion,
         volume preserved -- classic Disney-style juice, draw-only. */
      var spd=Math.abs(b.velocity.y)*0.85+Math.abs(b.velocity.x)*0.35;
      var vs=(spd>6)? Math.min(0.12,(spd-6)*0.016) : 0;
      var scS={x:base.x*(1-vs), y:base.y*(1+vs)};
      /* landing squash: flatten right after impact, spring back within ~260ms */
      if(b.plugin.landT){
        var _lk=(Date.now()-b.plugin.landT)/260;
        if(_lk>=1) b.plugin.landT=0;
        else { var _lp2=b.plugin.landP*(1-_lk);
          scS.x*=1+0.20*_lp2; scS.y*=1-0.26*_lp2; }
      }
      drawFruit(ix,iy,b.circleRadius,b.plugin.stage,b.angle,scS,b);
    }
    if(held===b){ cx.strokeStyle="#4aa8d8"; cx.lineWidth=3; cx.setLineDash([6,5]);
      cx.beginPath(); cx.arc(b.position.x,b.position.y,b.circleRadius+5,0,Math.PI*2); cx.stroke(); cx.setLineDash([]); }
  });
  if(BASKET_OK&&BASKET_IMG){
    /* Only LEFT / RIGHT / BOTTOM wicker can cover fruit overhang.
       Do not re-draw the top rail over the waiting fruit, even if the
       fruit touches the original painted rail or the corner flowers.
       Critically, there is NO cut in the basket art itself. */
    cx.save(); cx.beginPath();
    var br=g.boxX+g.boxW, bb=g.boxY+g.boxH;
    cx.rect(g.basketX,g.boxY,Math.max(0,g.boxX-g.basketX),
      Math.max(0,bb-g.boxY));
    cx.rect(br,g.boxY,Math.max(0,g.basketX+BASKET_MEASURE.w*g.basketScale-br),
      Math.max(0,bb-g.boxY));
    cx.rect(g.basketX,bb,BASKET_MEASURE.w*g.basketScale,
      Math.max(0,g.basketY+BASKET_MEASURE.h*g.basketScale-bb));
    cx.clip();
    cx.drawImage(BASKET_IMG,g.basketX,g.basketY,
      BASKET_MEASURE.w*g.basketScale,BASKET_MEASURE.h*g.basketScale);
    cx.restore();
  }
  drawCritters(now);
  drawEffects();
  // freeze overlay
  if(frozen()){
    cx.fillStyle="rgba(140,200,255,.16)"; cx.fillRect(g.boxX,g.boxY,g.boxW,g.boxH);
    if(Math.random()<0.4) effects.parts.push({x:g.boxX+Math.random()*g.boxW,y:g.boxY,vx:(Math.random()-0.5)*0.6,vy:1+Math.random(),c:"#bfe6ff",t:Date.now(),r:1.5+Math.random()*2});
    cx.strokeStyle="rgba(74,168,216,.7)"; cx.lineWidth=3; cx.strokeRect(g.boxX,g.boxY,g.boxW,g.boxH);
  }
  drawPills();
  drawStrip();
  cx.restore();
  /* warm cohesive vignette (Phase 3): ties the canvas art into the CSS cream
     palette, screen-space so screen-shake never moves it, cached by size. */
  if(_vigW!==W||!_vigG){
    _vigW=W; _vigG=cx.createRadialGradient(W/2,H*0.46,Math.min(W,H)*0.4,W/2,H*0.54,Math.max(W,H)*0.8);
    _vigG.addColorStop(0,"rgba(255,236,204,0)"); _vigG.addColorStop(0.72,"rgba(104,60,26,0)");
    _vigG.addColorStop(1,"rgba(86,42,16,0.15)");
  }
  cx.fillStyle=_vigG; cx.fillRect(0,0,W,H);
}
var _vigW=-1,_vigG=null,_topVigH=-1,_topVig=null,_menuStatic=false,_pauseDrawn=false;
function drawPills(){
  if(state!=="play") return;
  var y=geo.boxY+16;
  var now=Date.now();
  cx.textAlign="center";
  var items=[];
  if(comboMult()>1 && now-lastMergeT<2500) items.push({t:"🔥 x"+comboMult(),bg:"rgba(232,80,106,.92)",fg:"#fff"});
  if(goldenActive()) items.push({t:"🌟 x2 · "+Math.ceil((goldenUntil-now)/1000)+"s",bg:"rgba(242,181,60,.95)",fg:"#fff"});
  if(frozen()) items.push({t:"❄ "+((frozenUntil-now)/1000).toFixed(1)+"s · drag!",bg:"rgba(74,168,216,.92)",fg:"#fff"});
  var totalW=0;
  cx.font="800 12px \"Baloo 2\",system-ui,sans-serif";
  items.forEach(function(it){ it.w=cx.measureText(it.t).width+16; totalW+=it.w+8; });
  var sx=W/2-totalW/2;
  items.forEach(function(it){
    cx.fillStyle=it.bg; roundRect(sx,y-11,it.w,22,11);
    cx.fillStyle=it.fg; cx.textAlign="center"; cx.fillText(it.t,sx+it.w/2,y+4);
    sx+=it.w+8;
  });
}
function drawMenu(){
  var now=Date.now();
  /* The old canvas-drawn watermelon is gone: the painted orchard backdrop now
     carries the centerpiece, and two watermelons on one screen read as a bug. */
  mascotPos=null;
  drawEffects();
}
function drawStrip(){
  /* Evolution ladder under the crate. The first fruit used to be a 5px dot
     nobody could see; the row is a taller pill now, the smallest fruit is a
     readable 7.5px, and layout() leaves real space below the crate so the
     row never hugs the screen edge. */
  var g=geo, n=curF().length;
  var y=g.stripY || g.boxY+g.boxH+g.wall+32;
  var bw=Math.min(W*0.96,g.boxW+g.wall*2+56);
  var bx=(W-bw)/2;
  cx.fillStyle="rgba(255,248,234,.92)"; roundRect(bx,y-28,bw,56,28);
  cx.strokeStyle="rgba(122,82,48,.5)"; cx.lineWidth=2; cx.stroke();
  var step=bw/n;
  for(var i=0;i<n;i++){
    var x=bx+step*(i+0.5);
    /* ball diameter is 2*rr (SPRITE_FIT), so rr must stay under half the
       slot or neighbours touch: 0.42*step leaves a clean gap, and the
       taller pill gives stems/crowns room inside the row */
    var rr=Math.max(7.5,Math.min(step*0.42,7.5+i*1.05));
    if(i===cur.st&&cur.sp!==1&&state==="play"){
      cx.strokeStyle="#e8506a"; cx.lineWidth=2.5;
      cx.beginPath(); cx.arc(x,y,rr+3.5,0,Math.PI*2); cx.stroke();
    }
    drawFruit(x,y,rr,i,0,1,null);
  }
}

/* ---------- 10. flow ---------- */
function updateHud(){
  if(state==="play" && score>0){
    var milestone=Math.floor(score/250);
    if(milestone>lastCheerMilestone){
      lastCheerMilestone=milestone;
      reactCritters("score",score>=1000?"Super score!":"So good!","⭐",1550);
    }
  }
  document.getElementById("score").textContent=score;
  document.getElementById("best").textContent=store.best;
  document.getElementById("scoreBox").classList.toggle("goldRush",goldenActive());
}
function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0;
  var t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t;
  return ((t^t>>>14)>>>0)/4294967296; }; }
function pickObj(){
  var r2=Math.random();
  /* Bombs are PURCHASE-ONLY now: the random queue never produced one, so the
     only bomb on the board is the one the player bought and loaded by hand.
     The old bomb line took r2 in [0,0.035); deleting it would have widened
     golden from its real 4.5% ([0.035,0.08)) to 8%, quietly doubling golden
     spawns. Golden keeps the exact rate it always had. */
  if(totalDrops>6&&r2<0.045) return {st:Math.floor(Math.random()*5),sp:2}; // golden
  return {st:Math.floor(Math.random()*5),sp:0};
}
function newRound(){
  /* A fresh game supersedes whatever board was saved for Continue. */
  clearSnapshot();
  resetAdFlowState();
  portalGameplayStart();
  fruits.slice().forEach(removeFruit);
  mergeQueue=[]; rainQueue=[];
  effects={rings:[],parts:[],floats:[],ghosts:[],confetti:[],banner:null};
  score=0; overLineSince=0; usedContinue=false;
  powers={sweep:1,undo:1,freeze:1}; popArmed=false; lastDrop=null; physAcc=0; overGraceUntil=0;
  frozenUntil=0; held=null; goldenUntil=0; comboCount=0; lastMergeT=0; totalDrops=0;
  finaleQueue=[]; finaleBonus=0; finaleIdx=0;
  pendingBoost.forEach(function(k){ if(k==="golden") goldenUntil=Date.now()+15000; else powers[k]++; });
  pendingBoost=[];
  document.body.classList.remove("inmenu");
  cur=pickObj(); nxt=pickObj(); q2=pickObj(); q3=pickObj();
  canDrop=true; state="play";
  syncBanner();
  lastIdleBuddy=Date.now(); lastCheerMilestone=0;
  reactCritters("start","Let's play!","🧺",1400);
  updateHud(); updatePowerUI(); drawNext();
  /* The old snapshot is gone -- the home screen must not keep selling it. */
  refreshContinue();
}

/* ---------- 10b. mid-game save + Continue ---------- */
/* A round is a session, not a commitment: players get called away, get bored
   or get stuck, and losing a 40-minute board to that is the #1 demotivator
   for a score-driven audience. Any live board is snapshotted when its owner
   leaves it (Home, or the app being backgrounded/killed), and the home screen
   grows a CONTINUE button that rebuilds it. Deliberately LOCAL ONLY: the
   board is a welcome-back nudge, not an account -- diamonds, best score and
   identity already sync through the cloud (store). Rebuilding the physics
   board cross-device from stale sheet positions would open a can of bugs
   (box geometry differs per device) for very little extra value.

   What is deliberately NOT saved:
     lastDrop            -- a snapshot predates the "drop in flight" moment; an
                            undo that rewound a stale drop would fight audit
                            rule 4 (the lastDrop invariant). Undo simply says
                            "nothing to undo" until the next real drop.
     frozenUntil/goldenUntil/comboCount -- timer-based on Date.now(), so they
                            cannot survive a wall-clock gap. The board resets
                            to calm instead of handing out unearned gold.
     fuse timers         -- restored bombs re-arm on first contact, fresh. */
var MID_KEY="fruitmerge.midgame";
function snapshotBoard(){
  try{
    if(state!=="play"&&state!=="pause") return false;
    var finfo=[];
    fruits.forEach(function(b){
      if(!b.plugin||b.plugin.dead) return;
      if(b.plugin.sp<0||b.plugin.sp>2) return;
      /* Positions stored relative to the box: if the frame that restores the
         save is a different size (rotation, another window), the mapping
         still lands the pile inside the basket instead of in the void. */
      finfo.push({ st:b.plugin.stage, sp:b.plugin.sp,
                   g:b.plugin.gold?1:0, rs:b.plugin.rScale||1,
                   rn:b.plugin.rainy?1:0,
                   x:(b.position.x-geo.boxX)/geo.boxW,
                   y:(b.position.y-geo.boxY)/geo.boxH });
    });
    if(!finfo.length) return false;
    var snap={ v:1, t:Date.now(), score:Math.floor(score)||0, drops:totalDrops||0,
               uc:usedContinue?1:0, pw:Object.assign({},powers),
               pb:(pendingBoost||[]).slice(),
               q:[{st:cur.st,sp:cur.sp},{st:nxt.st,sp:nxt.sp},
                  {st:q2.st,sp:q2.sp},{st:q3.st,sp:q3.sp}],
               f:finfo };
    try{ localStorage.setItem(MID_KEY,JSON.stringify(snap)); }catch(e){}
    return true;
  }catch(e){ return false; }
}
function clearSnapshot(){
  try{ localStorage.removeItem(MID_KEY); }catch(e){}
}
function readSnapshot(){
  try{
    var s=JSON.parse(localStorage.getItem(MID_KEY)||"");
    if(!s||s.v!==1) return null;
    /* Stale or tampered saves reset gracefully, never crash the home screen. */
    if(!Array.isArray(s.q)||s.q.length!==4) return null;
    if(!Array.isArray(s.f)||!s.f.length||s.f.length>250) return null;
    var F=curF().length;
    for(var i=0;i<s.f.length;i++){
      var o=s.f[i];
      if(!o||!(o.st>=0&&o.st<F)) return null;
      if(!(o.sp>=0&&o.sp<=2)) return null;
      if(!(o.rs>0&&o.rs<=2)||!isFinite(o.x)||!isFinite(o.y)) return null;
      if(o.rn!=null&&o.rn!==0&&o.rn!==1) return null;
    }
    if(!isFinite(s.score)||s.score<0||s.score>5e7) return null;
    return s;
  }catch(e){ return null; }
}
function continueGame(){
  var s=readSnapshot();
  if(!s){ refreshContinue(); return; }
  /* The save is consumed the moment it is restored. Leaving it on disk let
     a mid-continue app kill resurrect the OLD (pre-continue) board on the
     next launch -- CONTINUE would reappear offering a board the player had
     already moved past from. goHome()/pagehide write a fresh snapshot for
     the live board, so nothing is lost by clearing here. */
  clearSnapshot();
  resetAdFlowState();
  portalGameplayStart();
  fruits.slice().forEach(removeFruit);
  mergeQueue=[]; rainQueue=[];
  effects={rings:[],parts:[],floats:[],ghosts:[],confetti:[],banner:null};
  sessionAch=[];
  score=s.score||0; usedContinue=!!s.uc; totalDrops=s.drops||0;
  powers=Object.assign({sweep:0,undo:0,freeze:0},s.pw&&typeof s.pw==="object"?s.pw:{});
  /* pendingBoost rides along WITHOUT its newRound() replay: these are "next
     game" gifts from the Lucky Box, so they must stay pending, not fire now. */
  pendingBoost=(s.pb&&Array.isArray(s.pb))? s.pb.slice() : [];
  popArmed=false; popJustFired=false; lastDrop=null; physAcc=0; physAlpha=0;
  frozenUntil=0; held=null; goldenUntil=0; comboCount=0; lastMergeT=0;
  cur=s.q[0]||pickObj(); nxt=s.q[1]||pickObj(); q2=s.q[2]||pickObj(); q3=s.q[3]||pickObj();
  s.f.forEach(function(o){
    var r0=radius(o.st)*(o.rs||1);
    /* Clamp the relative position back inside the CURRENT box. */
    var x=Math.max(geo.boxX+r0+3,Math.min(geo.boxX+geo.boxW-r0-3, geo.boxX+o.x*geo.boxW));
    var y=Math.max(geo.boxY+r0+3,Math.min(geo.boxY+geo.boxH-r0-3, geo.boxY+o.y*geo.boxH));
    var b=spawnFruit(o.st,x,y,{sp:o.sp,rScale:o.rs||1});
    if(o.g) b.plugin.gold=true;
    if(o.rn) b.plugin.rainy=true;   /* a mid-fall rain melon resumes popping */
  });
  document.body.classList.remove("inmenu");
  canDrop=true; overLineSince=0; overGraceUntil=Date.now()+1000;
  state="play";
  syncBanner();
  lastIdleBuddy=Date.now(); lastCheerMilestone=0;
  updateHud(); updatePowerUI(); drawNext(); refreshStartChips();
  requestWake();
  reactCritters("start","Welcome back!","🧺",1600);
}
function refreshContinue(){
  var btn=document.getElementById("contBtn");
  var hint=document.getElementById("contHint");
  if(!btn) return;
  var s=(state==="menu")? readSnapshot() : null;
  btn.classList.toggle("hide",!s);
  if(hint){
    hint.classList.toggle("hide",!s);
    if(s) hint.textContent=T("resumeHint",{0:s.score,1:s.f.length});
  }
}
function drop(){
  if(state!=="play"||!canDrop||frozen()||popArmed) return;
  var r0=cur.sp===1?radius(2):radius(cur.st);
  var ax=clampAim(aimX);
  var b=spawnFruit(cur.sp===1?2:cur.st,ax,geo.aimY,{sp:cur.sp});
  lastDrop={body:b,aimBefore:cur,nextBefore:nxt,q2Before:q2,q3Before:q3};
  totalDrops++; store.totalDrops++;
  sfxDrop(); buzz(10);
  cur=nxt; nxt=q2; q2=q3; q3=pickObj(); drawNext(); updatePowerUI();
  canDrop=false;
  setTimeout(function(){ canDrop=true; },520);
}
function checkGameOver(){
  if(frozen()||Date.now()<overGraceUntil) return;
  var above=fruits.some(function(b){
    return (Date.now()-b.plugin.born)>1100 && b.position.y<geo.lineY && b.speed<0.25;
  });
  if(above){
    if(!overLineSince){ overLineSince=Date.now(); reactCritters("warning","Careful!","😯",1300); }
    else if(Date.now()-overLineSince>1600) startFinale();
  } else overLineSince=0;
}
function startFinale(){
  state="finale"; held=null; syncBanner(); updatePowerUI();
  reactCritters("warning","Oopsie!","🥺",1600);
  sfxOver();
  finaleQueue=fruits.slice().sort(function(a,b){ return a.position.y-b.position.y; });
  finaleIdx=0; finaleBonus=0;
  finaleNext=Date.now()+380;
}
function finishGame(){
  portalGameplayStop();
  /* The round just ended: its saved board (if any) has no future. */
  clearSnapshot();
  state="over"; buzz([80,50,80]); syncBanner(); updatePowerUI();
  rollPeriod();
  if(!store.dailyBest||store.dailyBest.d!==dayKey()||score>store.dailyBest.s){ store.dailyBest={d:dayKey(),s:score}; }
  store.games++;
  var nb=score>store.best;
  if(nb){ store.best=score; }
  if(score>store.periodBest) store.periodBest=score;
  if(score>(store.weekBest||0)) store.weekBest=score;
  Net.pushScore();
  save(); updateHud(); checkAch(true);
  if(nb){ addParts(W/2,H*0.3,"#f2b53c",40); addParts(W/2,H*0.3,"#e8506a",24); reactCritters("record","New best!","🏆",2200); sfxUnlock(); }
  else reactCritters("sad","Aww, again!","🥺",1500);
  document.getElementById("newBestBadge").style.display=nb?"inline-block":"none";
  document.getElementById("endTitle").textContent = nb? T("newBestFloat") : T("gameOver");
  document.getElementById("finalScore").textContent=score;
  document.getElementById("finalBest").textContent=store.best;
  document.getElementById("endBonus").textContent = finaleBonus>0 ? T("finaleBonus")+finaleBonus : "";
  var ex="";
  document.getElementById("extraMsg").textContent=ex;
  document.getElementById("melonMsg").textContent =
    sessionAch.length? T("newAch")+sessionAch.join(", ") :
    (store.melons>0? T("soFar")+store.melons+T("melonsMade") :
     T("tip"));
  document.getElementById("continueBtn").style.display=usedContinue?"none":"block";
  if(!document.getElementById("rankOv").classList.contains("hide")) buildLeaderboard();
  var overEl=document.getElementById("overOv");
  overEl.classList.remove("hide");
  /* gameplay interstitial: after the first game, then every 3rd game.
     vc16/1.5.8: lock the result card until the interstitial settles, so a
     slow ad can never land on top of an already-started next round. */
  if(interstitialDue()){
    overLocked=true;
    overEl.classList.add("overWait");
    var lockGen=++overLockGen;
    showInterstitial(function(){
      if(overLockGen!==lockGen) return;
      overLocked=false;
      overEl.classList.remove("overWait");
    });
  } else {
    overLockGen++;
    overLocked=false;
    overEl.classList.remove("overWait");
  }
  /* vc15/1.5.7: no background rewarded load starts on the game-over card.
     The card already requests the banner and (when due) the interstitial;
     a rewarded load started alongside them could keep GMA media work alive
     after the player leaves the card. Rewarded prepare runs only on an
     explicit reward tap. */
  refreshStartChips();
}
function doContinue(){
  resetAdFlowState();
  usedContinue=true;
  var above=fruits.filter(function(b){ return b.position.y<geo.lineY; })
                  .sort(function(a,b){ return a.position.y-b.position.y; }).slice(0,8);
  if(!above.length) above=fruits.slice().sort(function(a,b){ return a.position.y-b.position.y; }).slice(0,3);
  above.forEach(function(b){
    addRing(b.position.x,b.position.y,b.circleRadius,"#f2b53c");
    addParts(b.position.x,b.position.y,"#f2b53c",6);
    removeFruit(b);
  });
  overLineSince=0; overGraceUntil=Date.now()+1000; state="play"; canDrop=true; syncBanner(); updatePowerUI();
  document.getElementById("overOv").classList.add("hide");
  buzz(30);
}

/* ---------- 11. powers ---------- */
var nextCv=document.getElementById("nextCv");
/* Three upcoming fruits, biggest first. The canvas footprint is fixed by CSS,
   so showing more of the queue cannot reflow the toolbar. */
function drawNext(){
  if(!nextCv) return;
  var W2=104, H2=38;
  if(nextCv.width!==Math.round(W2*DPR)||nextCv.height!==Math.round(H2*DPR)){
    nextCv.width=Math.round(W2*DPR); nextCv.height=Math.round(H2*DPR);
  }
  var c2=nextCv.getContext("2d");
  c2.setTransform(DPR,0,0,DPR,0,0); c2.clearRect(0,0,W2,H2);
  var old=cx; cx=c2;
  var q=[nxt,q2,q3], mid=H2/2;
  for(var i=0;i<3;i++){
    var o=q[i]; if(!o) continue;
    var x=17+i*35, r=13-i*2.5, cy=mid+(i*0.5);
    c2.globalAlpha = i===0?1:(i===1?0.72:0.48);
    if(o.sp===1) drawBomb(x,cy+1,r-2,Date.now());
    else drawFruit(x,cy,r,o.st,0,1,null,o.sp===2);
  }
  c2.globalAlpha=1; cx=old;
}
/* All three shown fruits are the real queue, not a preview: a preview drawn
   from a second RNG stream would show the player something they never get. */
function updatePowerUI(){
  /* The three utility powers show the free per-round count, but the bomb has no
     free allotment -- its badge is the persistent stock the player paid for.
     Showing "0" with a live shop price is what makes the purchase legible. */
  /* A badge must show what the player can ACTUALLY use right now: the free
     per-round allotment PLUS anything they bought. It used to print a literal
     "1" whenever the free one was available, so buying 20 bombs in the shop
     still showed "1" and the purchase looked like it had done nothing.
     0 means "you have none left" -> show ∞ while ads are off (free tap) or
     the ad icon when ads are enabled. */
  function stock(k){ return (powers[k]||0) + ((store.inv&&store.inv[k])||0); }
  function badge(id,k){
    var el=document.getElementById(id);
    if(el) el.textContent = stock(k)>0 ? String(stock(k)) : (adsSkipped() ? "∞" : "📺");
  }
  badge("bombB","bomb"); badge("sweepB","sweep");
  badge("undoB","undo"); badge("freezeB","freeze"); badge("popB","pop");
  var undoOk = state==="play" && lastDrop && fruits.indexOf(lastDrop.body)>=0;
  var sweepOk = state==="play" && fruits.length>0;
  var freezeOk = state==="play" && !frozen();
  document.getElementById("undoBtn").style.opacity = undoOk?"1":"0.5";
  document.getElementById("sweepBtn").style.opacity = sweepOk?"1":"0.5";
  document.getElementById("freezeBtn").style.opacity = freezeOk?"1":"0.5";
  var popEl=document.getElementById("popBtn");
  if(popEl){ popEl.style.opacity = state==="play"?"1":"0.5"; popEl.classList.toggle("armed",!!popArmed); }
}
function doSweep(){
  if(fruits.length===0){ notify(T("emptyBox")); return; }
  /* Sweep clears EVERY fruit of the first three kinds on the evolution
     ladder (stages 0, 1, 2 -- Cherry / Strawberry / Grape), wherever they
     sit in the crate. Specials (bomb / golden) are never swept. */
  var targets=fruits.filter(function(b2){ return b2.plugin.sp===0 && b2.plugin.stage<=2; });
  if(!targets.length){ notify(T("sweepNone")); return; }
  targets.forEach(function(b2){
    effects.ghosts.push({x:b2.position.x,y:b2.position.y,r:b2.circleRadius,stage:b2.plugin.stage,sp:b2.plugin.sp,gold:b2.plugin.gold,t:Date.now()});
    addRing(b2.position.x,b2.position.y,b2.circleRadius,"#f2b53c");
    if(lastDrop&&lastDrop.body===b2) lastDrop=null;
    removeFruit(b2);
  });
  store.powersUsed.s++;
  sfxSweep(); buzz([25,20,25]);
  reactCritters("sweep","Swoosh!","🧹",1450);
  notify(T("sweepDone"));
  updatePowerUI(); checkAch();
}
function doUndo(){
  if(!lastDrop||fruits.indexOf(lastDrop.body)<0){ notify(T("undoNo")); return; }
  var b2=lastDrop.body;
  effects.ghosts.push({x:b2.position.x,y:b2.position.y,r:b2.circleRadius,stage:b2.plugin.stage,sp:b2.plugin.sp,gold:b2.plugin.gold,t:Date.now()});
  addRing(b2.position.x,b2.position.y,b2.circleRadius,"#a06cd5");
  removeFruit(b2);
  cur=lastDrop.aimBefore; nxt=lastDrop.nextBefore;
  q2=lastDrop.q2Before||q2; q3=lastDrop.q3Before||q3;
  lastDrop=null; canDrop=true; totalDrops=Math.max(0,totalDrops-1);
  store.powersUsed.u++;
  drawNext(); sfxUndo(); buzz(15);
  reactCritters("undo","Rewind!","↩️",1450);
  notify(T("undoDone"));
  updatePowerUI(); checkAch();
}
function doFreeze(){
  if(frozen()){ notify("Already frozen!"); return; }
  frozenUntil=Date.now()+6000;
  held=null;
  store.powersUsed.f++;
  sfxFreeze(); buzz([20,20,20]);
  reactCritters("freeze","Brrr!","❄️",1450);
  if(!freezeHintShown){ notify(T("freezeHint")); freezeHintShown=true; }
  else notify(T("freezeOn"));
  updatePowerUI(); checkAch();
}
/* ---------- 13b. ads — one codebase, every surface ---------- */
/* The same index.html ships to the web, to the Play Store via Capacitor, and
   to portals. Only the ad provider differs, so it is the ONLY thing that
   branches. Detection order matters: an explicit override wins (tests), then
   whichever SDK is actually present, then the native plugin, then the demo. */
function detectHost(){
  try{
    if(window.FM_HOST) return window.FM_HOST;
    var CG=window.CrazyGames&&window.CrazyGames.SDK;
    if(CG&&CG.ad&&CG.ad.requestAd) return "crazygames";
    if(window.gdsdk&&window.gdsdk.showAd) return "gamedistribution";
    if(window.Capacitor&&window.Capacitor.isNativePlatform&&
       window.Capacitor.isNativePlatform()&&window.AdMob) return "admob";
  }catch(e){}
  return "demo";
}
var HOST=detectHost();
/* ============ ADS-DISABLED BUILD (vc17/1.5.9) ============================
   The real MASTER SWITCH is declared in <head> BEFORE admob-bridge.js:
     var ADS_ENABLED=false;
     window.FM_TESTERS_SKIP_ADS=!ADS_ENABLED;
   Running it there makes www/admob-bridge.js bow out before it exposes
   window.AdMob, reserves the 64px banner strip, or initialises UMP/AdMob.
   The extracted test bundle (tests/fm_game.js) has no <head>, so mirror the
   shipped ads-off default when the flag has not been set yet. Flip
   ADS_ENABLED in <head> to true to restore every ad surface with no other
   edits; the existing adsSkipped() reward-skip semantics stay unchanged. */
if(typeof window.FM_TESTERS_SKIP_ADS==="undefined") window.FM_TESTERS_SKIP_ADS=true;
function adsSkipped(){ return !!window.FM_TESTERS_SKIP_ADS; }

/* Snapshot the state we came from. The game can legitimately be paused before
   an ad starts -- hidden tab (visibilitychange), or the volume popup -- and if
   adResume blindly forced state="play" the game would resume behind an overlay
   that is still on screen. So restore exactly what we paused from, and only
   force "play" if something else moved the state out from under us. */
var adPrevState=null;
function adPause(){
  if(state==="play"){ adPrevState="play"; state="pause"; }
  else if(adPrevState===null){ adPrevState=state; }
}
function adResume(){
  var back=adPrevState===null?"play":adPrevState; adPrevState=null;
  if(state==="menu"||state==="over") return;
  /* If the tab went away while the ad was up, the visibilitychange handler
     already paused the game underneath it. Restoring "play" here would leave a
     hidden tab burning frames, physics and battery with nobody watching. */
  if(document.hidden||volOpen) back="pause";
  state=back; updatePowerUI();
}
var adMuted=false;
function adMute(on){ adMuted=on; }

function resetAdOv(){
  try{
    var ov=document.getElementById("adOv"); if(ov) ov.classList.add("hide");
    var cnt=document.getElementById("adCount"); if(cnt) cnt.style.display="";
    var ti=document.getElementById("adTitle"); if(ti) ti.textContent="Reward Ad";
    var su=document.getElementById("adSub"); if(su) su.textContent="Watch the ad to unlock this feature.";
  }catch(e){}
}
function resetAdFlowState(){
  /* vc15/1.5.7: every fresh/resumed/continued round begins with clean
     ad-flow flags and no stale ad overlay. Game-over ad work must never
     leak pause/mute/busy/finale-exit state into active play. */
  adPrevState=null; adMuted=false; adBusy=false; finaleExit=false;
  overLocked=false; overLockGen++;
  var ovE=document.getElementById("overOv"); if(ovE) ovE.classList.remove("overWait");
  resetAdOv();
}
function adLoading(on){
  try{
    var ov=document.getElementById("adOv"); if(!ov) return;
    if(!on){ resetAdOv(); return; }
    var ti=document.getElementById("adTitle"); if(ti) ti.textContent="Loading ad…";
    var cnt=document.getElementById("adCount"); if(cnt) cnt.style.display="none";
    var su=document.getElementById("adSub"); if(su) su.textContent="Please wait…";
    ov.classList.remove("hide");
  }catch(e){}
}
function rewardFailed(){
  adBusy=false;
  adMute(false); resetAdOv();
  adResume();
  notify(T("adFail"));
}
function rewardGranted(cb){
  adBusy=false;
  adMute(false); resetAdOv();
  adResume(); sfxCoin(); buzz(20); cb();
}

/* CrazyGames v3: reward ONLY on adFinished. adError must never reward, and the
   game must survive adsDisabledBasicLaunch / unfilled / adblock / adCooldown. */
function adCrazyGames(cb){
  var CG=window.CrazyGames.SDK, done=false;
  CG.ad.requestAd("rewarded",{
    adStarted:function(){ adPause(); adMute(true); },
    adFinished:function(){ if(done) return; done=true; adMute(false); rewardGranted(cb); },
    adError:function(){ if(done) return; done=true; adMute(false); rewardFailed(); }
  });
}

/* GameDistribution: grant once, only on SDK_REWARDED_WATCH_COMPLETE. Deadlines
   so a lost event can never leave the game stuck paused. */
function adGameDistribution(cb){
  var granted=false, finished=false;
  var opt=window.GD_OPTIONS;
  var prev=opt&&opt.onEvent;
  var tFail=0, tDone=0;
  var settle=function(ok){
    if(finished) return; finished=true;
    if(opt) opt.onEvent=prev;
    clearTimeout(tFail); clearTimeout(tDone);
    /* `ok` is settle(granted) from the promise/95s path, so by the time we get
       here ok===true already means the watch-complete event was seen. The old
       guard was `ok&&!granted` -- but the event handler sets granted=true
       first, so that condition was ALWAYS false on the success path and every
       completed GameDistribution ad paid the player nothing. The `finished`
       latch above is what prevents a double grant, not this check. */
    if(ok){ granted=true; rewardGranted(cb); } else rewardFailed();
  };
  if(opt) opt.onEvent=function(ev){
    var n=ev&&ev.name;
    if(n==="SDK_GAME_PAUSE") adPause();
    else if(n==="SDK_GAME_START") adResume();
    else if(n==="SDK_REWARDED_WATCH_COMPLETE") granted=true;
    if(prev) prev(ev);
  };
  tFail=setTimeout(function(){ settle(false); },20000);    // ad never started
  tDone=setTimeout(function(){ settle(granted); },95000);  // never handed back
  try{
    window.gdsdk.showAd("rewarded")
      .then(function(){ settle(granted); })
      .catch(function(){ settle(false); });
  }catch(e){ settle(false); }
}

var adBusy=false;
/* Rewarded prepare/show runs only when a reward button is tapped. No
   background rewarded preload is scheduled after completion/failure or from
   the game-over card: the old post-ad timer could start GMA ad loading and
   media work right as the player left the ad (vc15/1.5.7). */
function adAdMob(cb){
  var id=window.FM_ADMOB_REWARDED||"";
  if(!id){ rewardFailed(); return; }
  adBusy=true;
  adPause(); adMute(true); adLoading(true);
  try{
    window.AdMob.prepareRewardVideoAd({adId:id})
      .then(function(){ return window.AdMob.showRewardVideoAd(); })
      .then(function(){ adBusy=false; rewardGranted(cb); })
      .catch(function(){ adBusy=false; rewardFailed(); });
  }catch(e){ adBusy=false; rewardFailed(); }
}

/* Browser / desktop fallback: the demo countdown. Also what a portal shows
   during Basic Launch, when its SDK deliberately serves no ads. */
function adDemo(cb){
  var ov=document.getElementById("adOv"), cnt=document.getElementById("adCount");
  ov.classList.remove("hide");
  var n=3; cnt.textContent=n;
  var iv=setInterval(function(){
    n--;
    if(n<=0){ clearInterval(iv); rewardGranted(cb); }
    else cnt.textContent=n;
  },800);
}

/* ---------- 13c. interstitials (game over) + banner (always on) ----------
   Interstitial schedule: after the FIRST game over, then every 3rd game
   (store.games 1, 4, 7, ...). The banner only exists on native AdMob --
   web portals forbid persistent banners, so everywhere else this no-ops. */
var interstitialShown=0, bannerShown=false;
function interstitialDue(){ var g=store.games||0; return g>0 && ((g-1)%3===0); }
function showInterstitial(done){
  done=done||function(){};
  /* Testers phase: game-over interstitials never fire. The schedule keeps
     counting (interstitialDue unharmed) so nothing drifts when ads return. */
  if(adsSkipped()){ done(); return; }
  var finished=false;
  var settle=function(){ if(finished) return; finished=true; interstitialShown++; done(); };
  var host=detectHost();
  try{
    if(host==="crazygames" && window.CrazyGames&&window.CrazyGames.SDK&&window.CrazyGames.SDK.ad){
      var cgTo=setTimeout(settle,30000);
      var cgEnd=function(){ clearTimeout(cgTo); adMute(false); settle(); };
      window.CrazyGames.SDK.ad.requestAd("midgame",{
        adStarted:function(){ adPause(); adMute(true); },
        adFinished:cgEnd, adError:cgEnd
      });
      return;
    }
    if(host==="gamedistribution" && window.gdsdk&&window.gdsdk.showAd){
      var gdTo=setTimeout(settle,20000);
      var gdEnd=function(){ clearTimeout(gdTo); settle(); };
      Promise.resolve(window.gdsdk.showAd("interstitial")).then(gdEnd).catch(gdEnd);
      return;
    }
    if(host==="admob" && window.AdMob && typeof window.AdMob.prepareInterstitial==="function"
       && typeof window.AdMob.showInterstitial==="function" && window.FM_ADMOB_INTERSTITIAL){
      var amTo=setTimeout(settle,30000);
      window.AdMob.prepareInterstitial({adId:window.FM_ADMOB_INTERSTITIAL})
        .then(function(){ return window.AdMob.showInterstitial(); })
        .then(function(){ clearTimeout(amTo); settle(); })
        .catch(function(){ clearTimeout(amTo); settle(); });
      return;
    }
  }catch(e){ settle(); return; }
  interstitialDemo(settle);
}
function interstitialDemo(done){
  /* Demo advert (no real SDK): a short countdown card, NO reward -- it uses
     the same top-most overlay as rewarded ads so it always sits in front. */
  var ov=document.getElementById("adOv"), cnt=document.getElementById("adCount"),
      ti=document.getElementById("adTitle"), su=document.getElementById("adSub");
  if(!ov||!cnt){ done(); return; }
  if(ti) ti.textContent="Advertisement";
  if(su) su.textContent="Your game will continue in a moment.";
  ov.classList.remove("hide");
  var n=2; cnt.textContent=n;
  var iv=setInterval(function(){
    n--;
    if(n<=0){
      clearInterval(iv);
      ov.classList.add("hide");
      if(ti) ti.textContent="Reward Ad";
      if(su) su.textContent="Watch the ad to unlock this feature.";
      done();
    } else cnt.textContent=n;
  },800);
}
/* Banner visibility follows the game screen. vc13/1.5.5 (fallback after the
   vc12 device test): the banner is requested/shown ONLY on the game-over
   result card (state "over"). It is never started on the home/menu screen
   before a PLAY -- on-device evidence showed banner/ad load on HOME before
   PLAY caused severe WebView lag even when the banner was hidden during the
   round (vc12). Leaving the result card (PLAY again / Continue / Home) hides
   it. The bridge reserves the native 64px strip independently of visibility,
   so this never changes the canvas box or triggers a mid-game layout/resize. */
/* BANNER_ALWAYS (Dec 2026): true = banner on menu, gameplay, pause and game over.
   false = old vc13 behaviour, banner ONLY on the game-over card. Flip to false
   first if the lag from before returns (see FIX_NOTES.md). */
var BANNER_ALWAYS=true;
var bannerActive=false;
function syncBanner(){
  if(adsSkipped()) return;
  try{
    if(detectHost()!=="admob") return;
    if(!window.AdMob) return;
    if(!(BANNER_ALWAYS||state==="over")){
      if(!bannerActive) return;
      bannerActive=false;
      if(typeof window.AdMob.hideBanner!=="function") return;
      var _hideP=window.AdMob.hideBanner();
      if(_hideP&&typeof _hideP.catch==="function") _hideP.catch(function(){});
      return;
    }
    if(bannerActive) return;
    if(typeof window.AdMob.showBanner!=="function") return;
    bannerActive=true; bannerShown=true;
    var _bannerP=window.AdMob.showBanner({adId:window.FM_ADMOB_BANNER||""});
    if(_bannerP&&typeof _bannerP.catch==="function") _bannerP.catch(function(){});
  }catch(e){}
}
function initBanner(){ syncBanner(); }
function bootAds(){
  /* vc14/1.5.6: no UMP request, no AdMob SDK initialize and no background
     rewarded preload at launch. vc15/1.5.7: still none on the game-over card
     or after an ad -- rewarded prepare runs only when the player taps a reward
     button. First ad work is the game-over banner/interstitial; the bridge
     consent gate is unchanged (UMP before initialize before any ad request). */
  initBanner();
}

function requestReward(cb){
  /* Testers phase: the reward is granted straight away -- no overlay, no
     SDK, no extra toast. Exactly one code path pays out, as always. */
  if(adsSkipped()){ cb(); return; }
  if(adBusy) return;
  initBanner();
  HOST=detectHost();
  adBusy=true;
  if(HOST==="crazygames")       return adCrazyGames(cb);
  if(HOST==="gamedistribution") return adGameDistribution(cb);
  if(HOST==="admob")            return adAdMob(cb);
  return adDemo(cb);
}

/* Portal lifecycle: CrazyGames measures the initial download on the first
   gameplayStart, so omitting it is not harmless. Both are guarded so the
   self-contained offline build keeps working with no SDK present. */
function portalGameplayStart(){
  try{
    if(window.CrazyGames&&window.CrazyGames.SDK&&window.CrazyGames.SDK.game&&
       window.CrazyGames.SDK.game.gameplayStart) window.CrazyGames.SDK.game.gameplayStart();
  }catch(e){}
}
function portalGameplayStop(){
  try{
    if(window.CrazyGames&&window.CrazyGames.SDK&&window.CrazyGames.SDK.game&&
       window.CrazyGames.SDK.game.gameplayStop) window.CrazyGames.SDK.game.gameplayStop();
  }catch(e){}
}
/* Spending order matters: the free per-round allotment first, then the
   persistent stock the player actually PAID diamonds for, then an ad. Skipping
   the middle step would make a purchase worthless -- which is exactly the bug
   this replaces (bought powers used to vanish on the next newRound). */
function spendPower(k,fn){
  if(powers[k]>0){ powers[k]--; fn(); return; }
  if(store.inv&&store.inv[k]>0){ store.inv[k]--; save(); updatePowerUI(); refreshEcon(); fn(); return; }
  requestReward(fn);
}
/* A purchased bomb was previously a dead purchase: store.inv.bomb incremented
   and the shop showed "Owned: N", but nothing in the game ever consumed it.
   This turns the fruit currently held in the aim slot into a bomb, which is the
   same {st:2,sp:1} shape the random queue already produces -- so the existing
   fuse/explode path handles it with no special-casing. */
document.getElementById("bombBtn").addEventListener("click",function(){
  if(state!=="play") return;
  if(cur.sp===1){ notify(T("bombAlready")); return; }
  if(!(store.inv&&store.inv.bomb>0)){ notify(T("bombNone")); requestReward(function(){
    if(store.inv) { store.inv.bomb++; save(); updatePowerUI(); refreshEcon(); }
  }); return; }
  store.inv.bomb--; save();
  cur={st:2,sp:1};
  drawNext(); updatePowerUI(); refreshEcon();
  sfxUnlock(); buzz([20,20]);
  notify(T("bombReady"));
});
document.getElementById("sweepBtn").addEventListener("click",function(){
  if(state!=="play") return;
  if(fruits.length===0){ notify(T("emptyBox")); return; }
  if(!fruits.some(function(b){ return b.plugin.sp===0 && b.plugin.stage<=2; })){ notify(T("sweepNone")); return; }
  spendPower("sweep",doSweep);
});
document.getElementById("undoBtn").addEventListener("click",function(){
  if(state!=="play") return;
  if(!lastDrop||fruits.indexOf(lastDrop.body)<0){ notify(T("undoNo")); return; }
  spendPower("undo",doUndo);
});
document.getElementById("freezeBtn").addEventListener("click",function(){
  if(state!=="play") return;
  if(frozen()){ notify("Already frozen!"); return; }
  spendPower("freeze",doFreeze);
});

/* ---------- 11b. pop power (phase 3) ----------
   Pop is stocked like the bomb (shop / lucky wheel / ad), never a free
   per-round allotment: removing ANY single fruit -- even a watermelon-sized
   blocker -- is the strongest delete in the game. Arming is free; the
   stock is spent only when a fruit actually pops, and drop() refuses to
   fire while armed so a tap can never cost a fruit AND a Pop. */
function doPop(b){
  var x=b.position.x, y=b.position.y, st=b.plugin.stage;
  var gain=Math.floor(VALUES[st]/2)*scoreMult();
  effects.ghosts.push({x:x,y:y,r:b.circleRadius,stage:st,sp:0,gold:b.plugin.gold,t:Date.now()});
  addRing(x,y,b.circleRadius,"#e8506a");
  addParts(x,y,curF()[st]?curF()[st].c:"#e8506a",12+st);
  if(gain>0){ score+=gain; addFloat(x,y-b.circleRadius,"+"+gain,{c:"#e8506a",big:st>=6}); }
  if(lastDrop&&lastDrop.body===b) lastDrop=null;
  if(held===b) held=null;
  removeFruit(b);
  store.powersUsed.p=(store.powersUsed.p||0)+1;
  tone(480,0.1,"square",0.12,90); buzz(22);
  reactCritters("pop","Pop!","🫧",1450);
  updateHud(); updatePowerUI(); checkAch();
}
function tryPopAt(x,y){
  var b=fruitAt(x,y);
  if(!b) return false;                                   // empty space: stay armed, spend nothing
  if(b.plugin.sp===1){ notify(T("popBombNo")); return false; }
  if(!(store.inv&&store.inv.pop>0)){ popArmed=false; updatePowerUI(); return false; }
  store.inv.pop--; save(); refreshEcon();
  popArmed=false;
  doPop(b);
  return true;
}
document.getElementById("popBtn").addEventListener("click",function(){
  if(state!=="play") return;
  if(popArmed){ popArmed=false; notify(T("popCancel")); updatePowerUI(); return; }
  if(!(store.inv&&store.inv.pop>0)){ notify(T("popNone")); requestReward(function(){
    if(store.inv){ store.inv.pop=(store.inv.pop||0)+1; save(); updatePowerUI(); refreshEcon(); }
  }); return; }
  popArmed=true; notify(T("popPick")); tone(660,0.07,"sine",0.1,990); buzz(15);
  updatePowerUI();
});

/* ---------- 12. achievements ---------- */
/* Names live in the i18n table (T(key)); only the condition and the icon stay
   here, so adding a language never means editing this object. */
var ACH={
  a1:{i:"🧩",r:10,c:function(){return store.merges>=1;}},
  a2:{i:"💯",r:20,c:function(){return score>=1000||store.best>=1000;}},
  a3:{i:"🔥",r:40,c:function(){return score>=5000||store.best>=5000;}},
  a4:{i:"🍉",r:15,c:function(){return store.melons>=1;}},
  a5:{i:"👑",r:40,c:function(){return store.melons>=5;}},
  a6:{i:"⚡",r:25,c:function(){return comboCount>=9;}},
  a7:{i:"💥",r:30,c:function(){return store.merges>=100;}},
  a8:{i:"🎮",r:20,c:function(){var p=store.powersUsed;return p.s>0&&p.u>0&&p.f>0;}},
  a9:{i:"🔥",r:15,c:function(){return (store.streak|0)>=3;}}
};
function achName(k){ return T(k); }
function achCount(){ var n=0; for(var k in ACH) if(store.ach[k]) n++; return n; }
function checkAch(force){
  for(var k in ACH){
    if(!store.ach[k]&&ACH[k].c()){
      store.ach[k]=true; sessionAch.push(achName(k));
      notify("🏅 "+achName(k)+"! Collect your 💎"); sfxUnlock(); buzz([30,30,30]);
      save(); refreshStartChips(); buildAchGrid();
      /* Payout now happens in the achievements popup via a Collect button, so
         the player actively claims each reward. store.ach guards the unlock. */
    }
  }
}
/* The home message line has a fixed CSS height, so writing to it can never
   move the PLAY button -- that was the "breathing" bottom bar. */
function setHomeMsg(t){
  var el=document.getElementById("homeMsg"); if(el) el.textContent=t||"";
}
/* Every dynamic label goes through here, so a language switch repaints the
   whole UI in one call instead of leaving half the screen in the old language. */
function refreshStartChips(){ refreshLabels(); refreshContinue(); }
function refreshLabels(){
  var ac=document.getElementById("achCount"); if(ac) ac.textContent=achCount()+"/9";
  var hb=document.getElementById("homeBest"); if(hb) hb.textContent=store.best;
  var hm=document.getElementById("homeMelons"); if(hm) hm.textContent=store.melons;
  var lb=document.getElementById("luckyBtn");
  if(lb){
    var ldone=store.lastLucky===todayKey();
    var limg=(lb&&typeof lb.querySelector==="function")?lb.querySelector(".cimg"):null;
    if(limg){ /* icon button: state lives on a badge, never in textContent */
      lb.classList.toggle("done",ldone);
      var lbb=lb.querySelector(".lbb");
      if(lbb) lbb.textContent = ldone? "✓" : (store.streak>1? "🔥"+store.streak : "");
    } else {
      lb.textContent = (ldone? T("luckyDone") : T("lucky")) + (store.streak>1? " 🔥"+store.streak : "");
    }
  }
  var ag=document.getElementById("againBtn"); if(ag) ag.textContent=T("again");
  var h3=document.getElementById("homeBtn3"); if(h3) h3.textContent=T("homeScreen");
  var h2=document.getElementById("homeBtn2"); if(h2) h2.textContent=T("homeScreen");
  var rs=document.getElementById("resumeBtn"); if(rs) rs.textContent=T("resume");
  var cb=document.getElementById("continueBtn"); if(cb) cb.textContent=T(adsSkipped()?"continueFree":"continueAd");
  var vm=document.getElementById("volMute"); if(vm) vm.textContent = muted? T("unmute") : T("mute");
  var et=document.getElementById("endTitle"); if(et&&state==="over") et.textContent=T("gameOver");
  buildAchGrid();
}

/* ---------- 13. lucky box ---------- */
/* The Lucky Box is a real prize wheel: every segment is a live prize, the
   pointer at the top lands on whichever one the spin chooses, and that exact
   prize is granted. One spin per day. */
var LUCKY_PRIZES=[
  {id:"sweep",   e:"🧹", t:"+1 Sweep",   c:"#ffd9a1", g:function(){ store.inv.sweep++; }},
  {id:"undo",    e:"↩️", t:"+1 Undo",    c:"#c9f0ff", g:function(){ store.inv.undo++; }},
  {id:"freeze",  e:"❄️", t:"+1 Freeze",  c:"#d8e9ff", g:function(){ store.inv.freeze++; }},
  {id:"bomb",    e:"💣", t:"+1 Bomb",    c:"#ffd0d0", g:function(){ store.inv.bomb++; }},
  {id:"dia",     e:"💎", t:"+25 Gems",   c:"#e3d0ff", g:function(){ addDiamonds(25,"Lucky Box"); }},
  {id:"golden",  e:"⭐", t:"Golden Drop",c:"#fff3b0", g:function(){ pendingBoost.push("golden"); }}
];
var luckySpin=0, luckySpinning=false;
function drawLuckyWheel(rot){
  var cv=document.getElementById("luckyWheel"); if(!cv||!cv.getContext) return;
  var x=cv.getContext("2d"), N=LUCKY_PRIZES.length, seg=Math.PI*2/N;
  var cx=140, cy=140, R=132;
  x.clearRect(0,0,280,280);
  for(var i=0;i<N;i++){
    var a0=rot+i*seg, a1=a0+seg;
    x.beginPath(); x.moveTo(cx,cy); x.arc(cx,cy,R,a0,a1); x.closePath();
    x.fillStyle=LUCKY_PRIZES[i].c; x.fill();
    x.lineWidth=3; x.strokeStyle="#fff"; x.stroke();
    var mid=a0+seg/2;
    x.save(); x.translate(cx,cy); x.rotate(mid);
    /* a pale disc + dark glyph colour, or the text-presentation prizes
       (undo/freeze) render in the last slice colour and vanish */
    x.beginPath(); x.arc(R-30,0,16,0,Math.PI*2); x.fillStyle="rgba(255,255,255,.8)"; x.fill();
    x.textAlign="center"; x.font="22px system-ui"; x.fillStyle="#54371f";
    x.fillText(LUCKY_PRIZES[i].e, R-30, 8);
    x.restore();
  }
  x.beginPath(); x.arc(cx,cy,26,0,Math.PI*2); x.fillStyle="#fff"; x.fill();
  x.lineWidth=4; x.strokeStyle="#ffd93d"; x.stroke();
  x.textAlign="center"; x.font="20px system-ui"; x.fillText("🎁", cx, cy+7);
}
function grantLucky(pr){
  pr.g(); save(); updatePowerUI(); refreshEcon(); refreshStartChips();
  var el=document.getElementById("luckyResult");
  if(el) el.textContent="You won "+pr.e+" "+pr.t+"!";
  sfxUnlock(); buzz([30,30,30]);
}
function spinLucky(){
  if(luckySpinning) return;
  if(store.lastLucky===todayKey()) return;
  luckySpinning=true;
  var btn=document.getElementById("spinBtn"); if(btn) btn.disabled=true;
  var N=LUCKY_PRIZES.length, seg=Math.PI*2/N;
  var win=Math.floor(Math.random()*N);
  var turns=4+Math.floor(Math.random()*3);
  // pointer at top = -PI/2; land the winner's centre exactly under it
  var target=-Math.PI/2 - (win*seg+seg/2) + Math.PI*2*turns;
  var start=luckySpin, t0=performance.now(), dur=3400;
  function frame(t){
    var q=Math.min(1,(t-t0)/dur), e=1-Math.pow(1-q,3);
    luckySpin=start+(target-start)*e;
    drawLuckyWheel(luckySpin);
    if(q<1){ requestAnimationFrame(frame); }
    else{
      luckySpinning=false;
      store.lastLucky=todayKey(); save(); refreshStartChips();
      grantLucky(LUCKY_PRIZES[win]);
      var stN=bumpStreak(), stB=streakBonus(stN);
      if(stB>0){ addDiamonds(stB,"Daily streak"); refreshEcon();
        var resEl=document.getElementById("luckyResult");
        if(resEl) resEl.textContent+=" 🔥 "+stN+"-day streak bonus: +"+stB+" 💎"; }
      refreshStartChips();
      if(btn) btn.textContent="Come back tomorrow";
    }
  }
  requestAnimationFrame(frame);
}
document.getElementById("luckyBtn").addEventListener("click",function(){
  openPanel("luckyOv");
  drawLuckyWheel(luckySpin);
  var used=store.lastLucky===todayKey();
  var btn=document.getElementById("spinBtn");
  if(btn){ btn.disabled=used; btn.textContent= used? "Come back tomorrow":"🎡 SPIN"; }
  var res=document.getElementById("luckyResult");
  if(res) res.textContent= used? "Already spun today." : "Spin to win a prize!";
});
document.getElementById("spinBtn").addEventListener("click",spinLucky);
document.getElementById("luckyClose").addEventListener("click",function(){
  document.getElementById("luckyOv").classList.add("hide");
});
/* The old version dumped all nine achievements into a single-line <p> on the
   home screen, which grew to six lines and shoved the PLAY button around.
   They live in their own panel now. */
function buildAchGrid(){
  var g=document.getElementById("achGrid"); if(!g) return;
  var got=store.achGot||{};
  var html="", n=0;
  for(var k in ACH){
    var on=!!store.ach[k]; if(on) n++;
    var foot;
    if(on&&got[k]) foot='<div class="achGot">✔ +'+ACH[k].r+' 💎</div>';
    else if(on)    foot='<button class="achClaim" data-ach="'+k+'">+'+ACH[k].r+' 💎</button>';
    else           foot='<div class="achRew">+'+ACH[k].r+' 💎</div>';
    html+='<div class="achTile'+(on?" on":"")+'"><div class="achIco">'+ACH[k].i+
          '</div><div class="achName">'+achName(k)+'</div>'+foot+'</div>';
  }
  g.innerHTML=html;
  var f=document.getElementById("achFill"); if(f) f.style.width=Math.round(n/Object.keys(ACH).length*100)+"%";
  var sub=document.getElementById("achSub"); if(sub) sub.textContent=T("achUnlocked",n);
  var cnt=document.getElementById("achCount"); if(cnt) cnt.textContent=n+"/"+Object.keys(ACH).length;
}
document.getElementById("achBtn").addEventListener("click",function(){
  buildAchGrid();
  document.getElementById("achOv").classList.remove("hide");
  ac();
});
/* Claiming an achievement's diamonds. Delegation because the tiles are rebuilt
   from innerHTML each render. Once claimed, the button becomes a static "✔". */
function collectAch(k){
  if(!k||!store.ach[k]) return false;
  if(!store.achGot) store.achGot={};
  if(store.achGot[k]) return false;
  store.achGot[k]=true;
  addDiamonds(ACH[k].r,achName(k));
  sfxUnlock(); buzz(20);
  buildAchGrid();
  return true;
}
document.getElementById("achGrid").addEventListener("click",function(e){
  var t=e.target&&e.target.closest? e.target.closest(".achClaim") : null;
  if(t) collectAch(t.getAttribute("data-ach"));
});
document.getElementById("achClose").addEventListener("click",function(){
  document.getElementById("achOv").classList.add("hide");
});
document.getElementById("achOv").addEventListener("click",function(e){
  if(e.target===this) this.classList.add("hide");
});

/* ---------- 14. input ---------- */
function ptr(ev){ var r2=cv.getBoundingClientRect(); var p=ev.touches?ev.touches[0]:ev;
  return {x:p.clientX-r2.left, y:p.clientY-r2.top}; }
function fruitAt(x,y){
  for(var i=fruits.length-1;i>=0;i--){
    var b=fruits[i];
    if(Math.hypot(b.position.x-x,b.position.y-y)<=b.circleRadius+8) return b;
  }
  return null;
}
function tryMoveHeld(x,y){
  if(!held) return;
  var r2=held.circleRadius;
  x=Math.max(geo.boxX+r2+2,Math.min(geo.boxX+geo.boxW-r2-2,x));
  y=Math.max(geo.lineY+6,Math.min(geo.boxY+geo.boxH-r2-2,y));
  for(var i=0;i<fruits.length;i++){
    var o=fruits[i]; if(o===held) continue;
    if(Math.hypot(o.position.x-x,o.position.y-y)<o.circleRadius+r2-1) return; // overlap = reject
  }
  Body.setPosition(held,{x:x,y:y});
  Body.setVelocity(held,{x:0,y:0});
}
cv.addEventListener("pointerdown",function(ev){
  ev.preventDefault(); ac();
  var p=ptr(ev); aimX=p.x;
  if(state==="menu"){
    if(mascotPos&&Math.hypot(p.x-mascotPos.x,p.y-mascotPos.y)<mascotPos.r+8){
      mascotSquash=Date.now(); sfxMerge(6); buzz(15);
      addParts(mascotPos.x,mascotPos.y-mascotPos.r*0.7,"#f2b53c",9);
      return;
    }
    return;
  }
  popJustFired=false;
  buddyPressed=tapFruitBuddy(p.x,p.y);
  if(buddyPressed) return;
  if(popArmed&&state==="play"){ popJustFired=tryPopAt(p.x,p.y); return; }
  if(frozen()&&state==="play"){ held=fruitAt(p.x,p.y); if(held){ buzz(10); tryMoveHeld(p.x,p.y); } }
},{passive:false});
cv.addEventListener("pointermove",function(ev){
  ev.preventDefault();
  var p=ptr(ev);
  if(held) tryMoveHeld(p.x,p.y); else aimX=p.x;
},{passive:false});
cv.addEventListener("pointerup",function(ev){
  ev.preventDefault();
  var p=ptr(ev);
  if(held){ held=null; buzz(8); return; }
  if(popJustFired){ popJustFired=false; return; }  // the pop tap must not also drop
  if(buddyPressed){ buddyPressed=false; return; } // pet a friend without dropping fruit
  aimX=p.x; drop();
},{passive:false});
cv.addEventListener("pointercancel",function(){ buddyPressed=false; });
cv.addEventListener("touchstart",function(ev){ ev.preventDefault(); },{passive:false});
cv.addEventListener("touchmove",function(ev){ ev.preventDefault(); },{passive:false});
cv.addEventListener("contextmenu",function(ev){ ev.preventDefault(); });
window.addEventListener("keydown",function(e){
  if(state!=="play") return;
  if(e.key==="ArrowLeft") aimX-=14;
  if(e.key==="ArrowRight") aimX+=14;
  if(e.key===" "||e.key==="Enter") drop();
});

/* ---------- 14b. in-game dialogs (no browser confirm/prompt) ---------- */
var confirmCb=null, confirmCashCb=null, confirmPaused=false;
function askConfirm(ico,title,msg,yesText,cb,cashText,cashCb){
  var ov=document.getElementById("confirmOv");
  if(!ov){ if(cb) cb(); return; }
  confirmCb=cb||null; confirmCashCb=cashCb||null;
  var ic=document.getElementById("confirmIco"); if(ic) ic.textContent=ico||"🍉";
  var ti=document.getElementById("confirmTitle"); if(ti) ti.textContent=title||"Are you sure?";
  var ms=document.getElementById("confirmMsg"); if(ms) ms.textContent=msg||"";
  var ys=document.getElementById("confirmYes"); if(ys) ys.textContent=yesText||"Yes";
  /* The third button is opt-in per dialog: only the Go-home confirm passes a
     label, so every other confirm keeps its original two-button layout. */
  var ca=document.getElementById("confirmCash");
  if(ca){ ca.textContent=cashText||""; ca.style.display=cashText?"":"none"; }
  ov.classList.remove("hide");
  if(state==="play"){ state="pause"; confirmPaused=true; }
}
function closeConfirm(){
  var ov=document.getElementById("confirmOv"); if(ov) ov.classList.add("hide");
  confirmCashCb=null;
  if(confirmPaused){ confirmPaused=false; if(state==="pause") state="play"; }
}
(function(){
  var ys=document.getElementById("confirmYes");
  if(ys) ys.addEventListener("click",function(){
    var cb=confirmCb; confirmCb=null; closeConfirm(); if(cb) cb();
  });
  var ca=document.getElementById("confirmCash");
  if(ca) ca.addEventListener("click",function(){
    var cb=confirmCashCb; confirmCashCb=null; confirmCb=null; closeConfirm(); if(cb) cb();
  });
  var no=document.getElementById("confirmNo");
  if(no) no.addEventListener("click",function(){ confirmCb=null; closeConfirm(); });
  var ov=document.getElementById("confirmOv");
  if(ov) ov.addEventListener("click",function(e){ if(e.target===this){ confirmCb=null; closeConfirm(); } });
})();
function openNameDialog(){
  var ov=document.getElementById("nameOv"); if(!ov) return;
  var inp=document.getElementById("nameInput");
  if(inp){ inp.value=profileName(); }
  ov.classList.remove("hide");
  if(inp){ try{ inp.focus(); if(inp.select) inp.select(); }catch(e){} }
}
function closeNameDialog(){
  var ov=document.getElementById("nameOv"); if(ov) ov.classList.add("hide");
}
function saveNameFromDialog(){
  var inp=document.getElementById("nameInput");
  var r=setName(inp?inp.value:"");
  if(r.ok){ closeNameDialog(); diaToast("👤 "+r.name,T("welcome")); }
  else if(r.why==="cooldown") diaToast("⏳",T("renameIn",{0:r.days}));
  else if(r.why==="tooLong") diaToast("✂",T("tooLong",{0:r.max}));
  else if(r.why==="login") diaToast("🔒","Login to change your name");
  else diaToast("⚠",T("tooShort"));
  refreshEcon();
}

/* ---------- 15. buttons ---------- */
document.getElementById("playBtn").addEventListener("click",function(){
  ac(); document.getElementById("startOv").classList.add("hide"); sessionAch=[]; newRound();
  requestWake();
});
/* CONTINUE: rebuild the saved board raw (no ad, no reset) -- the round keeps
   its original score and usedContinue state. Overwritten only by a new game. */
document.getElementById("contBtn").addEventListener("click",function(){
  ac();
  if(!readSnapshot()) return;
  document.getElementById("startOv").classList.add("hide");
  continueGame();
});
document.getElementById("againBtn").addEventListener("click",function(){
  if(overLocked) return;
  document.getElementById("overOv").classList.add("hide"); sessionAch=[]; newRound();
});
document.getElementById("continueBtn").addEventListener("click",function(){
  ac();
  if(state!=="over"||overLocked||usedContinue) return;
  /* vc16/1.5.8: continue is rewarded-gated; only a completed ad revives.
     fail/early close -> no cb, card stays visible. */
  requestReward(function(){
    if(state!=="over") return;
    doContinue();
  });
});
document.getElementById("restartBtn").addEventListener("click",function(){
  if(overLocked) return;
  if(state==="play"&&score>0){
    askConfirm("↺","Start a new game?",T("confirmRestart"),"New game",function(){
      document.getElementById("overOv").classList.add("hide");
      sessionAch=[]; newRound();
    });
    return;
  }
  document.getElementById("overOv").classList.add("hide");
  sessionAch=[]; newRound();
});
/* VOLUNTARY EXIT -- the third choice in the Go-home dialog. The player leaves
   a live round but keeps what they built: the SAME cascade the over-line
   finale runs pops every fruit for its value (score climbs), then the existing
   finale terminal banks it (finishGame: best/dailyBest/leaderboard/achievements)
   and finaleExit reroutes the landing from the Game Over card to the home
   screen. The pop loop itself is untouched -- only the terminal step moves. */
var finaleExit=false;
function popAndExit(){
  if(state!=="play") return;
  finaleExit=true;
  startFinale();
}
function goHome(){
  portalGameplayStop();
  releaseWake();
  /* Leaving a live round snapshots it first: this is the "user closed the app
     for a break" moment, and the board must be waiting when they come back. */
  if((state==="play"||state==="pause")&&(score>0||fruits.length)){
    if(snapshotBoard()) diaToast("💾",T("savedNote"));
  }
  /* A finale round is already lost: like finishGame(), its saved board (if
     any) has no future. Without this, a board snapshotted while the round
     was alive (backgrounding) got resurrected by CONTINUE as a pre-finale
     board after the player quit out of the death animation. */
  if(state==="finale"){ clearSnapshot(); }
  state="menu"; held=null; frozenUntil=0; volOpen=false; pausedByVol=false;
  resetAdFlowState();
  syncBanner();
  document.body.classList.add("inmenu");
  mergeQueue=[]; rainQueue=[];
  document.getElementById("pauseOv").classList.add("hide");
  document.getElementById("overOv").classList.add("hide");
  document.getElementById("startOv").classList.remove("hide");
  refreshStartChips(); updatePowerUI();
}
document.getElementById("homeBtn").addEventListener("click",function(){
  if(overLocked) return;
  if(state==="play"&&score>0){
    askConfirm("🏠","Go home?",T("confirmHome"),"Go home",function(){ goHome(); },
      T("popExit"),function(){ popAndExit(); });
    return;
  }
  goHome();
});
document.getElementById("homeBtn2").addEventListener("click",goHome);
document.getElementById("homeBtn3").addEventListener("click",function(){
  if(overLocked) return;
  goHome();
});
var pausedByVol=false, volOpen=false;
function updateVolIcon(){
  var ic=muted?"🔇":(volMaster>0.6?"🔊":volMaster>0.25?"🔉":"");
  /* The toolbar sound button carries custom icon ART now -- rewriting its
     textContent (the old emoji swap) deleted the <img> on first call.
     The art stays; muted/off just greys it out. */
  var _mb=document.getElementById("muteBtn");
  var _mi=(_mb&&typeof _mb.querySelector==="function")?_mb.querySelector(".uico"):null;
  if(_mi){ _mi.style.filter=(muted||volMaster<=0.02)?"grayscale(1) opacity(.45)":""; }
  else if(_mb){ _mb.textContent=ic; }
  document.getElementById("volBtnHome").textContent=ic;
  document.getElementById("volIcon").textContent=ic;
}
function openVol(){
  /* Track the popup separately from pausedByVol. When the popup opens on top
     of an ad the state is already "pause", so the guard below would skip and
     pausedByVol would stay false -- and closeVol would then have no way to
     know it owes the player a resume. */
  volOpen=true;
  if(state==="play"){ state="pause"; pausedByVol=true; }
  document.getElementById("volRange").value=Math.round(volMaster*100);
  document.getElementById("volOv").classList.remove("hide");
  updateVolIcon();
}
function closeVol(){
  volOpen=false;
  document.getElementById("volOv").classList.add("hide");
  if(pausedByVol||state==="pause"&&document.hidden===false&&!adPrevState){ pausedByVol=false; state="play"; updatePowerUI(); }
}
document.getElementById("muteBtn").addEventListener("click",openVol);
document.getElementById("volBtnHome").addEventListener("click",openVol);
document.getElementById("volClose").addEventListener("click",closeVol);
document.getElementById("volTest").addEventListener("click",function(){ sfxMerge(5); buzz(15); });
document.getElementById("volMute").addEventListener("click",function(){
  muted=!muted; this.textContent=muted?T("unmute"):T("mute"); updateVolIcon();
});
document.getElementById("volRange").addEventListener("input",function(){
  volMaster=this.value/100; store.vol=this.value; save();
  if(volMaster>0) muted=false;
  updateVolIcon();
});
document.addEventListener("visibilitychange",function(){
  if(document.hidden&&state==="play"){ state="pause"; document.getElementById("pauseOv").classList.remove("hide"); }
});
document.getElementById("resumeBtn").addEventListener("click",function(){
  document.getElementById("pauseOv").classList.add("hide");
  /* Don't fight another pause owner: an ad snapshot or the volume popup can
     still be holding the game. adResume()/closeVol() resume it when their
     turn comes; forcing "play" here would run it behind their overlay. */
  if(adPrevState||volOpen) return;
  state="play"; updatePowerUI();
});
/* PERF FIX (Dec 2026): "resize" and the ResizeObserver below both used to call
   layout() immediately and unconditionally. layout() reallocates the canvas
   bitmap (cv.width=...), rebuilds walls and critters, and remaps every fruit.
   When an ad view appears the WebView can fire several resizes in a row, so
   that ran several times per frame. Now: at most ONE layout per animation
   frame, and none at all if the canvas box and DPR did not really change. */
var _layoutRaf=0;
function scheduleLayout(){
  if(_layoutRaf) return;
  _layoutRaf=requestAnimationFrame(function(){
    _layoutRaf=0;
    var dpr=Math.min(window.devicePixelRatio||1,1.5);
    if(cv.clientWidth!==W||cv.clientHeight!==H||dpr!==DPR) layout();
    applyHomeBg(); applyPlayBg();
  });
}
window.addEventListener("resize",scheduleLayout);
/* A window resize is NOT the only thing that reflows the canvas. The header
   and toolbar drop out of the flex column in the menu and return in play,
   web fonts settle late, and on a phone's FIRST launch the safe-area insets
   and WebView viewport land after the first layout() ran. None of that fires
   a resize event, so the canvas kept its old bitmap and rendered STRETCHED
   into the new box (user report: squashed first launch, fine only after a
   full app restart). Watching the box itself fixes every one of those paths:
   any size change re-runs layout() before the next paint. The guard stops a
   feedback loop (layout() writes the bitmap size, which is NOT the CSS box,
   so the observer cannot see it) and keeps this a no-op on steady frames. */
if(window.ResizeObserver){
  var _cvBoxW=0,_cvBoxH=0;
  new ResizeObserver(function(){
    var bw=cv.clientWidth,bh=cv.clientHeight;
    if(bw===_cvBoxW&&bh===_cvBoxH) return;
    _cvBoxW=bw; _cvBoxH=bh;
    scheduleLayout();
  }).observe(cv);
}
/* Auto-save checkpoint for the "closed the app" case. pagehide/visibilitychange
   cover Android WebView both: backgrounding fires visibilitychange first, a
   real kill then fires pagehide. goHome() is the explicit variant (it toasts);
   these two are silent, so an OS-driven leave never greets the player with
   feedback they did not ask for. */
document.addEventListener("visibilitychange",function(){
  if(document.hidden&&(state==="play"||state==="pause")) snapshotBoard();
});
window.addEventListener("pagehide",function(){
  if(state==="play"||state==="pause") snapshotBoard();
});

/* ---------- 13c. economy — diamonds, challenges, shop, profile ---------- */
/* One currency (diamonds) feeds one shop, and both are earned by the same
   challenge/achievement engine, so the loop closes:

      play -> merges/score -> achievements + daily/weekly challenges
           -> diamonds -> shop (bomb / sweep / freeze) -> easier play

   Everything here runs fully offline against localStorage. `Net` is the only
   seam that talks to a server, so plugging in Supabase later changes the
   transport and nothing else. */

/* ============================================================ Net seam === */
/* Leave NET_CONFIG empty and the game is a self-contained offline build with
   a local profile and a local leaderboard. Fill it in (Supabase URL + anon
   key) and the very same calls hit the server: real Google login, real
   cross-player leaderboard. No game code branches on which one is live. */
var NET_CONFIG={ url:"", key:"" };
/* Google Sign-In (web build): paste your free OAuth Web Client ID here and
   the Google buttons go live -- no other code change. Get it in Google Cloud
   Console -> APIs & Services -> Credentials (see DEPLOY-GUIDE). The Android
   app instead uses the Firebase Authentication plugin when a build ships it
   (googleSignIn below picks whichever path the current surface offers). */
var GOOGLE_DEFAULT_ID = "317257394408-f666ebtcq6pjjm73sbgkagu6gi03p8lj.apps.googleusercontent.com";
var GOOGLE_CLIENT_ID = window.FM_GOOGLE_CLIENT_ID || GOOGLE_DEFAULT_ID;
function netOn(){ return !!(NET_CONFIG&&NET_CONFIG.url&&NET_CONFIG.key); }

/* ------------------------------------------------------------ auth session --
   NET_CONFIG.key is the ANON key: it identifies the project, not the player.
   Sending it as the Bearer would put every request in the `anon` role, so RLS
   could never tell two players apart and anyone could overwrite anyone else's
   score. The player's own access token must be the Bearer; the anon key only
   ever goes in `apikey`. */
var AUTH_TOK_KEY="fruitmerge.auth";
var REFRESH_KEY="fruitmerge.refresh";
var authTok="";
function signedIn(){ return !!authTok; }
function netHeaders(){
  return { "apikey":NET_CONFIG.key,
           "Authorization":"Bearer "+(authTok||NET_CONFIG.key),
           "Content-Type":"application/json", "Prefer":"return=minimal" };
}
/* Supabase's implicit OAuth flow redirects back with the token in the hash:
     #access_token=...&expires_in=3600&refresh_token=...&type=signup
   Read it once at boot, persist it, then strip the hash so a reload or a
   shared URL never carries a live credential. */
/* A token fragment looks the same wherever it arrives: in location.hash (web
   flow) or at the end of an appUrlOpen URL (Android app). Parse once, apply
   once -- no flow branches on where it came from. */
function parseAuthFragment(frag){
  try{
    frag=String(frag||"");
    if(frag.indexOf("access_token=")===-1) return null;
    var q={}, parts=frag.replace(/^#/,"").split("&");
    for(var i=0;i<parts.length;i++){
      var kv=parts[i].split("=");
      if(kv[0]) q[kv[0]]=decodeURIComponent(kv[1]||"");
    }
    if(!q.access_token) return null;
    return q;
  }catch(e){ return null; }
}
function applyAuthParams(q){
  authTok=q.access_token;
  try{ localStorage.setItem(AUTH_TOK_KEY,authTok); }catch(e){}
  /* Supabase access tokens live one hour (expires_in=3600). Without keeping
     the refresh token, every player who came back the next day silently
     degraded into a guest and lost cloud save + leaderboard. Store it next to
     the access token; tryRefreshAuth() rotates both at boot. */
  if(q.refresh_token){
    try{ localStorage.setItem(REFRESH_KEY,q.refresh_token); }catch(e){}
  }
  store.profile.guest=false;
  if(!store.profile.id) store.profile.id=q.user_id||"";
  save();
  /* This mutates state the UI depends on (signedIn, profile.guest), so it has
     to repaint. Boot happens to call refreshEcon() afterwards, but relying on
     that ordering would leave the invitation on screen for anyone signed in
     through a path that does not go through boot. */
  refreshSignIn(); refreshEcon();
  return true;
}
function captureAuthHash(){
  try{
    var h=(window.location&&window.location.hash)||"";
    var q=parseAuthFragment(h);
    if(!q) return false;
    applyAuthParams(q);
    if(window.history&&window.history.replaceState)
      window.history.replaceState(null,"",window.location.pathname+window.location.search);
    return true;
  }catch(e){ return false; }
}
function loadAuthTok(){
  if(authTok) return;
  try{ authTok=localStorage.getItem(AUTH_TOK_KEY)||""; }catch(e){}
  if(authTok&&store.profile) store.profile.guest=false;
}
function clearAuthTok(){
  authTok="";
  try{ localStorage.removeItem(AUTH_TOK_KEY); }catch(e){}
  try{ localStorage.removeItem(REFRESH_KEY); }catch(e){}
}
/* Expired tokens can't be detected offline: expires_in is known but the issue
   time is not, so just ask Supabase for a fresh pair on boot, whenever a
   refresh token exists. On success both tokens are rotated (Supabase keeps
   rotating the refresh token, so the NEW one must be stored). On failure the
   current token is kept -- it may still be perfectly valid, and a hiccup
   should never log the player out. */
function tryRefreshAuth(){
  if(!netOn()||!authTok) return;
  var rt="";
  try{ rt=localStorage.getItem(REFRESH_KEY)||""; }catch(e){}
  if(!rt) return;
  netFetch("/auth/v1/token?grant_type=refresh_token",{ method:"POST",
    body:JSON.stringify({ refresh_token:rt }) }).then(function(r){
    if(!r||!r.access_token) return;
    authTok=r.access_token;
    try{ localStorage.setItem(AUTH_TOK_KEY,authTok); }catch(e){}
    if(r.refresh_token){
      try{ localStorage.setItem(REFRESH_KEY,r.refresh_token); }catch(e){}
    }
    store.profile.guest=false;
    save();
    refreshSignIn(); refreshEcon();
  }).catch(function(){ /* keep the current token */ });
}

/* ------------------------------------------------------------ app callback --
   On Android the whole OAuth dance happens in the SYSTEM browser (WebView
   never navigates away from the game, so no reload and no lost state). When
   Supabase finishes, it bounces the browser to

       com.isstudios.momomerge://callback#access_token=...

   The manifest's VIEW intent-filter catches that scheme, Android brings the
   app back to the foreground and @capacitor/app reports it here as
   appUrlOpen. The callback's "#..." fragment has the exact same shape the web
   flow leaves in location.hash, so the token goes through parseAuthFragment +
   applyAuthParams -- one code path, two transport modes. */
var OAUTH_CALLBACK="com.isstudios.momomerge://callback";
function handleAuthCallback(url){
  try{
    var u=String(url||"");
    if(u.slice(0,OAUTH_CALLBACK.length)!==OAUTH_CALLBACK) return false;
    var hi=u.indexOf("#");
    if(hi===-1) return false;
    var q=parseAuthFragment(u.slice(hi+1));
    if(!q) return false;
    applyAuthParams(q);
    /* Best-effort only: on the web preview the callback CAN land on this live
       page, and a live credential must never sit in a shareable address bar --
       same reason captureAuthHash strips its hash. */
    if(window.history&&window.history.replaceState)
      window.history.replaceState(null,"",window.location.pathname+window.location.search);
    diaToast("👤 "+profileName(),T("welcome"));
    return true;
  }catch(e){ return false; }
}
function initOAuthRedirect(){
  try{
    var C=window.Capacitor;
    if(!(C&&C.isNativePlatform&&C.isNativePlatform()&&C.Plugins&&C.Plugins.App)) return;
    C.Plugins.App.addListener("appUrlOpen",function(ev){
      handleAuthCallback(ev&&ev.url);
    });
    /* Cold start: if Android killed the game while the player sat in the
       browser, the callback arrives with the LAUNCH intent, not a newIntent.
       getLaunchUrl hands us that URL once the listener above exists. */
    var A=C.Plugins.App;
    if(typeof A.getLaunchUrl==="function")
      A.getLaunchUrl().then(function(r){ handleAuthCallback(r&&r.url); }).catch(function(){});
  }catch(e){}
}
function netFetch(path,opt){
  opt=opt||{};
  opt.headers=Object.assign(netHeaders(),opt.headers||{});
  return fetch(NET_CONFIG.url+path,opt).then(function(r){
    if(!r.ok) throw new Error("net "+r.status);
    return r.json();
  });
}

/* ============================================================ store ======= */
/* Additive: an old save simply arrives without these keys and defaults fill
   in, so nobody who already has a best score loses it. */
function econDefaults(){
  return {
    diamonds:0, earned:0, spent:0,
    inv:{ bomb:0, sweep:0, undo:0, freeze:0, pop:0 },
    ch:{ daily:null, weekly:null },
    claimed:{},                 // challengeId -> day/week stamp
    dailyFree:"",               // date the free 10 were taken on
    dailyAds:0, dailyAdDate:"", // ads watched today (capped)
    profile:{ name:"", guest:true, id:"", nameChangedAt:0 },
    lbCache:{ at:0, rows:[] }
  };
}
function econInit(){
  loadAuthTok();
  captureAuthHash();
  /* A one-hour-old token looks identical to a fresh one, so the refresh is
     asked for on every boot -- one POST, and a signed-in player stays
     signed-in instead of silently rotting back into a guest. */
  tryRefreshAuth();
  var d=econDefaults();
  for(var k in d){
    if(store[k]===undefined) store[k]=d[k];
    else if(d[k]&&typeof d[k]==="object"&&!Array.isArray(d[k]))
      store[k]=Object.assign({},d[k],store[k]);
  }
  if(!store.inv) store.inv={bomb:0,sweep:0,undo:0,freeze:0,pop:0};
  for(var p in d.inv) if(store.inv[p]===undefined) store.inv[p]=0;
  if(!store.profile) store.profile=d.profile;
  /* A guest who has never been named gets one now, at boot, so the home chip,
     the profile popup and any leaderboard row never show a blank. */
  if(!store.profile.name){ store.profile.name=randomGuestName(); save(); }
}

/* ============================================================ dates ======= */
function dayKey(t){
  var d=t?new Date(t):new Date();
  return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();
}
/* ISO-ish week key: the weekly challenges must roll over for everybody on the
   same boundary, not on each player's own seven-day anniversary. */
function weekKey(t){
  var d=t?new Date(t):new Date();
  var one=new Date(d.getFullYear(),0,1);
  var wk=Math.ceil((((d-one)/86400000)+one.getDay()+1)/7);
  return d.getFullYear()+"-W"+wk;
}
function daysSince(ts){ return ts? Math.floor((Date.now()-ts)/86400000) : 999; }

/* ============================================================ period roll == */
/* The "best score / best combo" challenges measure a peak INSIDE the current
   week, so those peaks have to be zeroed when the week turns over -- otherwise
   a player carries last week's 9,000 straight into this week's challenge and
   claims it without playing. Called at boot and after any date-sensitive read. */
function rollPeriod(){
  var wk=weekKey();
  if(store.periodKey!==wk){
    store.periodKey=wk; store.periodBest=0; store.periodCombo=0; store.weekBest=0;
    save();
  }
}

/* ============================================================ diamonds ==== */
function addDiamonds(n,why){
  if(!n) return;
  store.diamonds=Math.max(0,store.diamonds+n);
  if(n>0) store.earned+=n; else store.spent+=(-n);
  save(); refreshEcon();
  if(n>0) diaToast("+"+n+" 💎",why);
}
function spendDiamonds(n){
  if(store.diamonds<n) return false;
  store.diamonds-=n; store.spent+=n; save(); refreshEcon(); return true;
}

/* ============================================================ challenges == */
/* Daily and weekly challenges are derived from a seed, not stored as a list of
   random picks: the same day gives every player the same three challenges, and
   re-rolling on every load would let a player fish for an easy one. */
var CH_POOL=[
  {id:"merges",  n:"Merge {0} fruits",       d:20, w:140, r:5,  m:function(){return store.merges;}},
  {id:"melons",  n:"Make {0} watermelons",   d:1,  w:6,   r:10, m:function(){return store.melons;}},
  {id:"score",   n:"Score {0} in one game",  d:1500,w:9000,r:8,  m:function(){return store.best;}},
  {id:"games",   n:"Play {0} games",         d:3,  w:15,  r:6,  m:function(){return store.games;}},
  {id:"combo",   n:"Reach a x{0} combo",     d:3,  w:6,   r:8,  m:function(){return store.bestCombo||0;}},
  {id:"powers",  n:"Use {0} powers",         d:3,  w:18,  r:5,  m:function(){var p=store.powersUsed;return p.s+p.u+p.f+(p.p||0);}},
  {id:"drops",   n:"Drop {0} fruits",        d:25, w:180, r:5,  m:function(){return store.totalDrops||0;}}
];
/* Which counters the pool reads, so a challenge can be measured as "since the
   period started" rather than "since the account was created". */
function chBaselineSnapshot(){
  return { merges:store.merges, melons:store.melons, games:store.games,
           powers:(store.powersUsed.s+store.powersUsed.u+store.powersUsed.f),
           drops:store.totalDrops||0, best:0, combo:0 };
}
function pickChallenges(kind){
  var key = kind==="daily"? dayKey() : weekKey();
  var have = store.ch[kind];
  if(have&&have.key===key) return have;
  /* Deterministic pick: seed from the key so the whole world agrees, and so a
     reload cannot re-roll the list. */
  var seed=0; for(var i=0;i<key.length;i++) seed=(seed*31+key.charCodeAt(i))>>>0;
  var rnd=mulberry32(seed);
  var n = kind==="daily"? 3 : 6;
  var pool=CH_POOL.slice();
  for(var j=pool.length-1;j>0;j--){ var k=Math.floor(rnd()*(j+1)); var t=pool[j]; pool[j]=pool[k]; pool[k]=t; }
  var list=[];
  for(var q=0;q<n&&q<pool.length;q++){
    var c=pool[q];
    list.push({ id:c.id, target: kind==="daily"? c.d : c.w, reward: kind==="daily"? c.r : Math.round(c.r*2.5),
                text: c.n.replace("{0}", kind==="daily"? c.d : c.w) });
  }
  store.ch[kind]={ key:key, list:list, base:chBaselineSnapshot() };
  save();
  return store.ch[kind];
}
function chProgress(kind,c){
  var ch=store.ch[kind]; if(!ch) return 0;
  var def=null; for(var i=0;i<CH_POOL.length;i++) if(CH_POOL[i].id===c.id) def=CH_POOL[i];
  if(!def) return 0;
  var base=ch.base||{};
  /* score and combo are "best inside the period", so they read the live peak
     rather than a delta; the rest are counters that must be differenced or a
     player would start the day already finished. */
  if(c.id==="score") return Math.max(0,(store.periodBest||0));
  if(c.id==="combo") return Math.max(0,(store.periodCombo||0));
  var now=def.m();
  return Math.max(0, now-(base[def.id]||0));
}
function chClaimed(kind,c){
  var ch=store.ch[kind]; if(!ch) return false;
  return store.claimed[c.id+"@"+ch.key]===true;
}
function claimChallenge(kind,c){
  if(chClaimed(kind,c)) return false;
  if(chProgress(kind,c)<c.target) return false;
  store.claimed[c.id+"@"+store.ch[kind].key]=true;
  save();
  addDiamonds(c.reward, c.text);
  sfxUnlock(); buzz([20,20,20]);
  return true;
}

/* ============================================================ daily free == */
var DAILY_FREE=10, AD_DIAMONDS=50, AD_DAILY_CAP=5;
function dailyFreeAvailable(){ return store.dailyFree!==dayKey(); }
function takeDailyFree(){
  if(!dailyFreeAvailable()) return false;
  store.dailyFree=dayKey(); save();
  addDiamonds(DAILY_FREE,"Daily bonus");
  return true;
}
function adsLeftToday(){
  if(store.dailyAdDate!==dayKey()){ store.dailyAds=0; store.dailyAdDate=dayKey(); save(); }
  return Math.max(0,AD_DAILY_CAP-store.dailyAds);
}
function grantAdDiamonds(){
  if(adsLeftToday()<=0) return false;
  store.dailyAds++; save();
  addDiamonds(AD_DIAMONDS,"Ad reward");
  return true;
}

/* ============================================================ shop ======== */
var SHOP=[
  {id:"bomb",   n:"Bomb fruit",  ico:"💣", price:60,  desc:"Blasts its neighbours on contact"},
  {id:"sweep",  n:"Sweep",       ico:"🧹", price:40,  desc:"Clears every Cherry, Strawberry & Grape in the box"},
  {id:"undo",   n:"Undo",        ico:"↩",  price:30,  desc:"Take back your last drop"},
  {id:"freeze", n:"Freeze",      ico:"❄",  price:45,  desc:"Hold everything still for 6s"},
  {id:"pop",    n:"Clear",       ico:"🎈", price:50,  desc:"Tap any fruit to pop it away"}
];
/* Demo price list for the "buy diamonds" screen. Deliberately inert: it shows
   what a real IAP tier would look like without wiring up billing. */
var DIAMOND_PACKS=[
  {id:"p1", amt:100,  price:"$0.99",  bonus:0},
  {id:"p2", amt:550,  price:"$4.99",  bonus:10},
  {id:"p3", amt:1200, price:"$9.99",  bonus:20},
  {id:"p4", amt:6500, price:"$49.99", bonus:30}
];
function buyItem(id){
  var it=null; for(var i=0;i<SHOP.length;i++) if(SHOP[i].id===id) it=SHOP[i];
  if(!it) return false;
  if(!spendDiamonds(it.price)) return false;
  /* ALL purchases go to store.inv, which is persistent. An earlier version
     wrote sweep/undo/freeze straight into `powers`, but newRound() resets that
     object every round -- so a player paid 40 diamonds, pressed PLAY, and the
     purchase silently vanished. store.inv survives rounds; `powers` is only
     the free per-round allotment. */
  if(!store.inv[id]) store.inv[id]=0;
  store.inv[id]++;
  save(); updatePowerUI(); refreshEcon();
  sfxUnlock(); buzz([15,15]);
  diaToast(it.ico+" "+it.n,"Purchased");
  return true;
}

/* ============================================================ profile ===== */
var NAME_MIN=2, NAME_MAX=16, NAME_COOLDOWN_DAYS=7;
/* Guests get a fun name at first boot instead of a bare "Player", so the home
   chip and the leaderboard always show something with a little character.
   The name is still changeable -- but only once the player signs in. */
var GUEST_NAMES=["Mango Master","Berry Boss","Melon King","Peach Pro","Cherry Champ",
  "Guava Guru","Apple Ace","Lemon Legend","Jam Jet","Fruit Fox","Sweet Tooth","Orchard Owl"];
function randomGuestName(){
  return GUEST_NAMES[Math.floor(Math.random()*GUEST_NAMES.length)]
    +" "+Math.floor(10+Math.random()*90);
}
/* Fruit faces for the avatar picker. Pure emoji so it works offline and for
   guests and signed-in players alike. */
var AVATARS=["🍉","🥭","🍓","🍊","🍑","🍇","🍍","🥝","🍒","🍋","🍎","🍐","🍌","🫐","🍈"];
function profileAvatar(){ return store.profile.avatar || "🍉"; }
function profileName(){
  return store.profile.name || (store.profile.guest? "Player" : "Player");
}
function canRename(){ return daysSince(store.profile.nameChangedAt)>=NAME_COOLDOWN_DAYS; }
function renameDaysLeft(){ return Math.max(0,NAME_COOLDOWN_DAYS-daysSince(store.profile.nameChangedAt)); }
function setName(raw){
  /* Reject rather than truncate: silently cutting "ThisNameIsFarTooLongForThe
     Field" down to 16 characters hands the player a name they never chose and
     gives them no way to tell it happened. Cooldown is checked LAST so a player
     fixing a typo today is told about the typo, not the calendar. */
  var n=(raw||"").replace(/[<>&"']/g,"").trim();
  /* Changing the name is a signed-in privilege: guests keep the name they were
     dealt until they sign in, which is exactly what the home nudge promises. */
  if(!signedIn()) return {ok:false,why:"login"};
  if(n.length<NAME_MIN) return {ok:false,why:"tooShort"};
  if(n.length>NAME_MAX) return {ok:false,why:"tooLong",max:NAME_MAX};
  if(!canRename()) return {ok:false,why:"cooldown",days:renameDaysLeft()};
  store.profile.name=n;
  store.profile.nameChangedAt=Date.now();
  save(); refreshEcon(); Net.pushProfile();
  return {ok:true,name:n};
}
/* Guest login: no server, no account, still a real profile so the diamond
   balance and challenges persist. A real Google sign-in replaces this via Net. */
function guestLogin(name){
  store.profile.guest=true;
  store.profile.id="guest-"+(store.profile.id||Math.random().toString(36).slice(2,10));
  if(name){ var r=setName(name); if(!r.ok&&r.why==="cooldown") store.profile.name=name, save(); }
  else if(!store.profile.name){
    store.profile.name="Player "+Math.floor(1000+Math.random()*9000);
    save();
  }
  refreshEcon();
  return store.profile;
}
function logout(){
  /* Logging out ends the session; it does not erase the person. The old code
     wiped the name back to a blank default, which is exactly the "name reset"
     the user flagged as a bug -- so the identity (name + face) now survives. */
  clearAuthTok();
  store.profile.guest=true;
  store.profile.google=false; store.profile.email="";
  save(); refreshEcon();
}

/* ============================================================ leaderboard = */
/* Three boards, one shape. `rows` is always {name,score,me} so the UI never
   needs to know whether it came from the server or from local play. */
var LB_PAGE=20, LB_MAX=500;
function lbKey(which){ return which; }
function lbRivals(){
  /* Persistent simulated rivals, so the board always feels alive: their
     scores creep up while you play (and while you're away). HONEST SCOPE:
     true global realtime ranks need the backend in server/supabase.sql --
     NET_CONFIG is empty, so until that exists these are local rivals. */
  var now=Date.now(), i, r;
  if(!store.rivals||store.rivalsV!==2){
    /* A full fake leaderboard: lots of profile-style names (the kind real
       people actually use -- real names, nicknames, gamer tags) with dummy
       scores, so every tab reads like a living global board. Deterministic
       pseudo-random spread: the same cast with the same scores on every
       boot, then their scores creep up over time (see below). */
    var names=[
      "Ahmed Raza","Emma Wilson","ShadowFox99","Fatima Noor","Liam Carter","PixelPanda_07","Ayesha Khan","Noah Brooks","TurboTiger","Sophia Reed",
      "Ali Hamza","Olivia Grant","SilentStormX","Zainab Tariq","Mason Cole","Ava Mitchell","DragonSlayer_21","Lucas Meyer","Mia Fischer","Bilal Ahmed",
      "Ethan Wright","QueenBee_07","Isabella Rossi","Usman Ghani","James Carter","CookieQueen","Amelia Ford","Mahnoor Fatima","Benjamin Cole","NightHawk_99",
      "Harper Lane","Hassan Javed","Henry Walsh","LunaWolf","Evelyn Brooks","Iqra Aslam","Jack Thompson","BlazeRunner","Scarlett Moore","Shahzaib Malik",
      "Chloe Adams","EpicGamer42","Daniel Kim","Priya Sharma","StarGazer_12","Ryan Mitchell","Ananya Verma","Leo Fischer","RocketRaccoon","Grace Hall",
      "Arjun Mehta","Hannah Lee","NinjaNoodle","Kenji Tanaka","Sofia Petrova","VortexViper","Yuki Nakamura","Carlos Mendes","SunnySideUp","Layla Haddad",
      "Omar Farouk","Isabella Costa","BubbleTrouble","Mateo Rossi","Freya Nielsen","MangoMan_05","Elif Yilmaz","Ivan Petrov","PeachPrincess","Noor Alami",
      "Diego Fuentes","Anya Sharma","MelonLord_99","Zara Sheikh","Felix Wagner","KiwiKrusher","Lena Hoffmann","Ravi Patel","TangoTiger","Nadia Rahman",
      "Sam Walker","CherryBomb_07","Victor Chen","Mina Park","GrapeApe_88","Tom Becker","Sana Iqbal","PlumCrazy_3","Alex Rivera","BerryBlitz",
      "Momo Fan","WatermelonWiz","CitrusSam","FigNewton_2","PapayaPete","GuavaGuru","LycheeLou","MelonMia","FruityLoopz","DropMaster_1"
    ];
    var avs=["🍉","🥭","🍓","🍊","🍑","🍇","🍍","🥝","🍒","🍋","🍎","🍐","🍌","🫐","🍈"];
    store.rivals=names.map(function(nm,k){
      var all=900+((k*104729)%46000);
      var dy=((k*1543)%950);
      return {n:nm, a:avs[k%avs.length], all:all, wk:dy+((k*389)%2600), dy:dy, rate:1.5+((k*37)%80)/10};
    });
    store.rivalsV=2;
    store.rivalsT=now; store.rivalsDay=dayKey(); store.rivalsWeek=weekKey(); save();
  }
  if(store.rivalsDay!==dayKey()){ for(i=0;i<store.rivals.length;i++) store.rivals[i].dy=0; store.rivalsDay=dayKey(); }
  if(store.rivalsWeek!==weekKey()){ for(i=0;i<store.rivals.length;i++) store.rivals[i].wk=0; store.rivalsWeek=weekKey(); }
  var mins=(now-(store.rivalsT||now))/60000;
  if(mins>=0.25){
    for(i=0;i<store.rivals.length;i++){ r=store.rivals[i]; var g=Math.round(r.rate*mins); r.dy+=g; r.wk+=g; r.all+=g; }
    store.rivalsT=now; save();
  }
  return store.rivals;
}
function localRows(which){
  rollPeriod();
  var mine = which==="daily" ? ((store.dailyBest&&store.dailyBest.d===dayKey())?store.dailyBest.s:0)
           : which==="weekly" ? (store.weekBest||0) : (store.best||0);
  var rows=lbRivals().map(function(r){
    return {name:r.n, a:r.a, score: which==="daily"? r.dy : which==="weekly"? r.wk : r.all, me:false};
  });
  rows.push({name:profileName(), score:mine, me:true, a:(store.profile&&store.profile.avatar)||"🍑"});
  rows.sort(function(a,b){ return b.score-a.score; });
  return rows.filter(function(r){ return r.score>0 || r.me; });
}
function lbFetch(which,cb){
  if(!netOn()){ cb(localRows(which)); return; }
  var col = which==="daily"? "score_day" : (which==="weekly"? "score_week" : "score_all");
  /* The daily/weekly boards must only show the CURRENT period. The counters are
     never zeroed on the server (a cron job would be another thing to fail
     silently), so each row carries the period it was set in and we filter on
     it. Without this, last Tuesday's score sits on today's board forever. */
  var filt = which==="daily"?  "&day_key=eq."+encodeURIComponent(dayKey())
           : which==="weekly"? "&week_key=eq."+encodeURIComponent(weekKey())
           : "";
  if(filt) filt += "&"+col+"=gt.0";
  netFetch("/rest/v1/scores?select=name,"+col+"&order="+col+".desc&limit="+LB_MAX+filt)
    .then(function(rows){
      cb(rows.map(function(r){
        return { name:r.name, score:r[col]||0, me:(r.name===profileName()) };
      }));
    })
    .catch(function(){ cb(localRows(which)); });
}
function lbSubmit(){
  /* No token means auth.uid() is null on the server, so the row could never
     satisfy the "own row only" RLS policy. Skip the doomed request instead of
     firing it on every game over. */
  if(!netOn()||!signedIn()) return;
  var body={ name:profileName(), score_all:store.best,
             score_day:(store.dailyBest&&store.dailyBest.d===dayKey())?store.dailyBest.s:0,
             score_week:store.weekBest||0,
             day_key:dayKey(), week_key:weekKey() };
  netFetch("/rest/v1/scores",{ method:"POST",
    headers:{"Prefer":"resolution=merge-duplicates"}, body:JSON.stringify(body) }).catch(function(){});
}

/* ============================================================ Net facade == */
/* Every server touch goes through here. Offline they are no-ops, so the game
   never has to ask "am I online?" at a call site. */
var Net={
  login:function(provider,cb){
    if(!netOn()){ cb(guestLogin()); return; }
    /* Supabase hosted OAuth: redirects back with a token in the hash.
       Web build -> back to this page's own URL.
       Android app -> the flow finishes in the system browser, so it comes
       back through the app's own scheme; Supabase must have that callback in
       its Dashboard > Auth > URL Configuration > Redirect URLs allow-list. */
    if(provider==="google"){
      var C=window.Capacitor;
      var back=(C&&C.isNativePlatform&&C.isNativePlatform())? OAUTH_CALLBACK
              : window.location.href.split("#")[0];
      window.location.href=NET_CONFIG.url+"/auth/v1/authorize?provider=google"+
        "&redirect_to="+encodeURIComponent(back);
      return;
    }
    cb(guestLogin());
  },
  pushScore:function(){ lbSubmit(); },
  /* The name lives on the score row, so pushing the profile is the same
     upsert -- otherwise a rename would not reach the leaderboard until the
     player happened to finish another game. */
  pushProfile:function(){ lbSubmit(); }
};

/* ============================================================ sign-in ===== */
function signInWanted(){
  /* Only invite a Google sign-in when a real auth server is configured.
     With NET_CONFIG empty there is no Google login to perform -- offering the
     button anyway would be a lie, and worse, guestLogin() leaves the profile
     flagged as a guest, so the invitation would reappear on every refreshEcon()
     and nag the player forever. Offline, #netBadge already says "Local save",
     which is the honest message. */
  return !signedIn() && !store.siDismissed;
}
function refreshSignIn(){
  var el=document.getElementById("signIn"); if(!el) return;
  el.classList.toggle("hide",!signInWanted());
}
function hideSignIn(){
  var el=document.getElementById("signIn"); if(el) el.classList.add("hide");
}

/* ------------------------------------------------------------ Google login --
   One entry point, three surfaces, picked automatically:
     1. Android/iOS app with the Firebase Authentication plugin -> native sheet
     2. a configured backend (NET_CONFIG) -> its hosted Google OAuth redirect
     3. the plain web build -> Google Identity Services, once GOOGLE_CLIENT_ID
        above is filled in
   With none of those live yet, the button still works as a guest login and
   honestly explains the one missing piece instead of spinning forever. */
function googleSignIn(cb){
  cb=cb||function(){};
  try{
    var C=window.Capacitor;
    if(C&&C.isNativePlatform&&C.isNativePlatform()&&C.Plugins&&C.Plugins.FirebaseAuthentication
       &&typeof C.Plugins.FirebaseAuthentication.signInWithGoogle==="function"){
      C.Plugins.FirebaseAuthentication.signInWithGoogle().then(function(r){
        var u=(r&&r.user)||{};
        applyGoogleProfile({name:u.displayName||"",email:u.email||"",sub:u.uid||""},
                           (r&&r.credential&&r.credential.idToken)||"native-google");
        diaToast("👤 "+profileName(),T("welcome"));
        cb(store.profile);
      }).catch(function(){ googleHelp(); });
      return;
    }
  }catch(e){}
  if(netOn()){ Net.login("google",cb); return; }
  if(GOOGLE_CLIENT_ID){ gisSignIn(cb); return; }
  var gp=guestLogin();
  cb(gp);
  googleHelp();
}
function googleHelp(){
  askConfirm("🔑","Google Sign-In",
    "Google login is built into the game — it switches on with a free Google Client ID (2-minute setup, see the Deploy Guide). Until then you are playing as a guest, and everything still saves on this device.",
    "OK",function(){});
}
var gisCb=null;
function gisSignIn(cb){
  gisCb=cb||function(){};
  var start=function(){
    try{
      window.google.accounts.id.initialize({
        client_id:GOOGLE_CLIENT_ID,
        callback:function(resp){
          var p=decodeJwt(resp&&resp.credential);
          if(!p){ googleHelp(); return; }
          applyGoogleProfile(p,resp.credential);
          diaToast("👤 "+profileName(),T("welcome"));
          gisCb(store.profile);
        }
      });
      window.google.accounts.id["prompt"]();
    }catch(e){ googleHelp(); }
  };
  if(window.google&&window.google.accounts&&window.google.accounts.id){ start(); return; }
  var sc=document.createElement("script");
  sc.src="https://accounts.google.com/gsi/client";
  sc.async=true; sc.defer=true;
  sc.onload=start;
  sc.onerror=function(){ googleHelp(); };
  document.head.appendChild(sc);
}
function decodeJwt(tok){
  try{
    var part=String(tok).split(".")[1].replace(/-/g,"+").replace(/_/g,"/");
    var json=decodeURIComponent(atob(part).split("").map(function(c){
      return "%"+("00"+c.charCodeAt(0).toString(16)).slice(-2);
    }).join(""));
    var pl=JSON.parse(json);
    return { name:pl.name||"", email:pl.email||"", sub:pl.sub||"" };
  }catch(e){ return null; }
}
function applyGoogleProfile(p, tok){
  if(!p) return store.profile;
  if(tok){ authTok=tok; try{ localStorage.setItem(AUTH_TOK_KEY,tok); }catch(e){} }
  store.profile.guest=false;
  store.profile.google=true;
  store.profile.email=p.email||"";
  if(p.sub) store.profile.id="google-"+p.sub;
  if(p.name) store.profile.name=String(p.name).slice(0,NAME_MAX);
  save(); hideSignIn(); refreshEcon();
  return store.profile;
}

/* ============================================================ toasts ====== */
function diaToast(big,small){
  var t=document.getElementById("diaToast"); if(!t) return;
  document.getElementById("diaToastBig").textContent=big;
  document.getElementById("diaToastSmall").textContent=small||"";
  t.classList.remove("hide");
  clearTimeout(diaToast._t);
  diaToast._t=setTimeout(function(){ t.classList.add("hide"); },1800);
}

/* ============================================================ rendering == */
function refreshEcon(){
  /* The balance appears on three screens now: the home pill, the Earn panel
     header and the Shop header. They must be DISTINCT ids -- two elements
     sharing one id made getElementById reach only the first, so the panel
     header silently kept showing a stale number. All three are painted. */
  ["diaCount","diaBalCount","shopBal"].forEach(function(id){
    var el=document.getElementById(id);
    if(el) el.textContent=store.diamonds;
  });
  var free=document.getElementById("freeBtn");
  if(free){
    var avail=dailyFreeAvailable();
    free.textContent = avail? T("claimFree") : T("claimed");
    free.classList.toggle("on",avail);
    free.disabled=!avail;
  }
  var ad=document.getElementById("adDiaBtn");
  if(ad){
    var left=adsLeftToday();
    ad.textContent=T("watchAdFor",{0:AD_DIAMONDS,1:left});
    ad.disabled=left<=0;
    ad.style.display=adsSkipped()?"none":"";
  }
  var nb=document.getElementById("netBadge");
  if(nb) nb.textContent = netOn()? T("cloudSave") : T("localSave");
  var nb2=document.getElementById("netBadge2");
  if(nb2) nb2.textContent = netOn()? T("cloudSave") : T("localSave");
  refreshSignIn();
  /* The name + face appear in two places: the home chip and the profile popup.
     Paint both from the same source so they can never disagree. */
  ["profName","homeProfName"].forEach(function(id){
    var el=document.getElementById(id); if(el) el.textContent=profileName();
  });
  ["profAvBtn","homeProfAv"].forEach(function(id){
    var el=document.getElementById(id); if(el) el.textContent=profileAvatar();
  });
  /* The bouncing nudge is for guests only; once signed in it has nothing left
     to say. */
  var gl=document.getElementById("loginBtn");
  if(gl) gl.style.display=signedIn()?"none":"";
  var lo2=document.getElementById("signOutBtn");
  if(lo2) lo2.style.display=signedIn()?"":"none";
  var pe=document.getElementById("profEmail");
  if(pe) pe.textContent=signedIn()?(store.profile.email||"Signed in with Google"):"";
  var ph=document.getElementById("profHint");
  if(ph) ph.textContent=signedIn()?"Signed in — your progress is linked to your Google account.":"Sign in to keep your progress on any device.";
  if(nb) nb.textContent = netOn()? T("cloudSave") : (signedIn()? "☁ Google" : T("localSave"));
  if(nb2) nb2.textContent = netOn()? T("cloudSave") : (signedIn()? "☁ Google" : T("localSave"));
  var ng=document.getElementById("loginNudge");
  if(ng) ng.classList.toggle("hide", signedIn());
  var rn=document.getElementById("renameBtn");
  if(rn){
    if(!signedIn()){ rn.disabled=true; rn.textContent="🔒 Login to change name"; }
    else{ rn.disabled=!canRename();
      rn.textContent = canRename()? T("changeName") : T("renameIn",{0:renameDaysLeft()}); }
  }
  buildChallenges(); buildShop();
}
function buildChallenges(){
  var box=document.getElementById("chList"); if(!box) return;
  var html="";
  ["daily","weekly"].forEach(function(kind){
    var ch=pickChallenges(kind);
    html+='<div class="chHead">'+(kind==="daily"?T("dailyCh"):T("weeklyCh"))+
          '<span class="chKey">'+ch.key+'</span></div>';
    ch.list.forEach(function(c){
      var p=Math.min(c.target,chProgress(kind,c));
      var done=p>=c.target, got=chClaimed(kind,c);
      var pct=Math.round(p/c.target*100);
      html+='<div class="chRow'+(got?" got":"")+'">'+
        '<div class="chIco">'+(got?"✅":(done?"🎁":"🎯"))+'</div>'+
        '<div class="chBody"><div class="chText">'+c.text+'</div>'+
        '<div class="chBar"><i style="width:'+pct+'%"></i></div>'+
        '<div class="chMeta">'+p+' / '+c.target+'</div></div>'+
        '<button class="chClaim'+(done&&!got?" ready":"")+'" data-ch="'+kind+'|'+c.id+'"'+
          (got||!done?" disabled":"")+'>'+(got?T("claimed"):"+"+c.reward+" 💎")+'</button></div>';
    });
  });
  box.innerHTML=html;
  var cs=box.querySelectorAll? box.querySelectorAll("[data-ch]") : [];
  for(var i=0;i<cs.length;i++){
    cs[i].addEventListener("click",function(){
      var parts=this.getAttribute("data-ch").split("|");
      var ch=store.ch[parts[0]]; if(!ch) return;
      var c=null; for(var j=0;j<ch.list.length;j++) if(ch.list[j].id===parts[1]) c=ch.list[j];
      if(c) claimChallenge(parts[0],c);
    });
  }
}
function buildAvGrid(){
  var g=document.getElementById("avGrid"); if(!g) return;
  var html="";
  AVATARS.forEach(function(a){
    html+='<button class="avTile'+(a===profileAvatar()?" sel":"")+'" data-av="'+a+'">'+a+'</button>';
  });
  g.innerHTML=html;
}
function buildShop(){
  var box=document.getElementById("shopGrid"); if(!box) return;
  var html="";
  SHOP.forEach(function(it){
    var afford=store.diamonds>=it.price;
    html+='<div class="shopCard'+(afford?"":" poor")+'">'+
      '<div class="shopIco">'+it.ico+'</div>'+
      '<div class="shopName">'+it.n+'</div>'+
      '<div class="shopDesc">'+it.desc+'</div>'+
      '<button class="shopBuy" data-buy="'+it.id+'"'+(afford?"":" disabled")+'>'+it.price+' 💎</button>'+
      (it.id==="bomb"&&store.inv.bomb>0?'<div class="shopHave">'+T("owned",{0:store.inv.bomb})+'</div>':"")+
      '</div>';
  });
  box.innerHTML=html;
  var bs=box.querySelectorAll? box.querySelectorAll("[data-buy]") : [];
  for(var i=0;i<bs.length;i++){
    bs[i].addEventListener("click",function(){ buyItem(this.getAttribute("data-buy")); });
  }
  var packs=document.getElementById("packGrid");
  if(packs){
    var ph="";
    DIAMOND_PACKS.forEach(function(p){
      ph+='<div class="packCard"><div class="packAmt">💎 '+p.amt+'</div>'+
          (p.bonus?'<div class="packBonus">+'+p.bonus+'% '+T("bonus")+'</div>':"")+
          '<div class="packPrice">'+p.price+'</div>'+
          '<button class="packBuy" data-pack="'+p.id+'">'+T("demoBuy")+'</button></div>';
    });
    packs.innerHTML=ph;
    var pb=packs.querySelectorAll? packs.querySelectorAll("[data-pack]") : [];
    for(var j=0;j<pb.length;j++){
      pb[j].addEventListener("click",function(){ diaToast("💎 "+T("demoOnly"),""); });
    }
  }
}
function buildLeaderboard(){
  var box=document.getElementById("lbList"); if(!box) return;
  var which=document.getElementById("lbTabs").getAttribute("data-which")||"all";
  box.innerHTML='<div class="lbLoad">'+T("loading")+'</div>';
  lbFetch(which,function(rows){
    lbState.rows=rows.slice(0,LB_MAX);
    lbState.page=0;
    /* land on the page that contains YOU, so your own name + rank are the
       first thing you see on every tab */
    for(var i=0;i<lbState.rows.length;i++){
      if(lbState.rows[i].me){ lbState.page=Math.floor(i/LB_PAGE); break; }
    }
    renderLbPage();
  });
}
var lbState={rows:[],page:0};
/* Escape untrusted strings before they go inside any innerHTML build. The
   leaderboard `name` column comes straight from the server and the DB only
   bounds its LENGTH (2..16), not its charset — a hostile client with its own
   valid OAuth token could store markup like "<svg onload=..." and it would
   otherwise execute in EVERY other visitor's session (stored XSS, and the
   session tokens live in localStorage). Server data never ships unescaped. */
function esc(v,fb){
  var s=String(v==null?(fb||""):v);
  return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
          .replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
function renderLbPage(){
  var box=document.getElementById("lbList"); if(!box) return;
  var start=lbState.page*LB_PAGE;
  var slice=lbState.rows.slice(start,start+LB_PAGE);
  if(!slice.length){ box.innerHTML='<div class="lbLoad">'+T("noScores")+'</div>'; }
  else{
    var html="";
    slice.forEach(function(r,i){
      var rank=start+i+1;
      var medal = rank===1?"🥇": rank===2?"🥈": rank===3?"🥉": rank;
      html+='<div class="lbRow'+(r.me?" me":"")+'">'+
        '<div class="lbRank">'+medal+'</div>'+
        '<div class="lbAva">'+esc(r.a,"🍑")+'</div>'+
        '<div class="lbName">'+esc(r.name)+'</div>'+
        '<div class="lbScore">'+r.score+'</div></div>';
    });
    box.innerHTML=html;
  }
  var up=document.getElementById("lbUp"), dn=document.getElementById("lbDown");
  if(up) up.disabled = lbState.page<=0;
  if(dn) dn.disabled = (lbState.page+1)*LB_PAGE >= lbState.rows.length;
  var info=document.getElementById("lbInfo");
  if(info) info.textContent=T("lbShowing",{0:Math.min(lbState.rows.length,(lbState.page+1)*LB_PAGE),1:lbState.rows.length});
}
function lbMove(dir){
  var maxPage=Math.max(0,Math.ceil(Math.min(lbState.rows.length,LB_MAX)/LB_PAGE)-1);
  lbState.page=Math.max(0,Math.min(maxPage,lbState.page+dir));
  renderLbPage();
}

/* ============================================================ wiring ====== */
/* Every economy screen is a peer now -- diamonds/Earn, shop, ranks,
   achievements. Opening one must close all the others, or two cards stack and
   the backdrop click lands on the wrong one. */
var PANELS=["diaOv","shopOv","rankOv","achOv","profOv","avatarOv","luckyOv"];
function openPanel(id){
  PANELS.forEach(function(p){
    if(p===id) return;
    var el=document.getElementById(p); if(el) el.classList.add("hide");
  });
  var t=document.getElementById(id); if(t) t.classList.remove("hide");
  refreshEcon();
  if(id==="diaOv") buildChallenges();
  if(id==="shopOv") buildShop();
  if(id==="rankOv"){
    if(document.getElementById("lbTabs")) document.getElementById("lbTabs").setAttribute("data-which","all");
    lbState.page=0; buildLeaderboard();
  }
  ac();
}
function wireEcon(){
  /* One screen per overlay, opened from home. Each gets the same three ways
     out: its ✕, a click on the dark backdrop, and opening another screen. */
  var diaPill=document.getElementById("diaPill");
  if(diaPill) diaPill.addEventListener("click",function(){ openPanel("diaOv"); });
  var sb=document.getElementById("shopBtnHome");
  if(sb) sb.addEventListener("click",function(){ openPanel("shopOv"); });
  var rb=document.getElementById("rankBtnHome");
  if(rb) rb.addEventListener("click",function(){ openPanel("rankOv"); });

  /* Every popup gets the same three ways out: its ✕, a backdrop tap, and
     opening another screen. profOv/avatarOv were missing from this list, which
     is exactly why their close buttons looked dead. */
  [["diaClose","diaOv"],["shopClose","shopOv"],["rankClose","rankOv"],
   ["profClose","profOv"],["avatarClose","avatarOv"]].forEach(function(pr){
    var x=document.getElementById(pr[0]);
    if(x) x.addEventListener("click",function(){
      var el=document.getElementById(pr[1]); if(el) el.classList.add("hide");
    });
    var ov=document.getElementById(pr[1]);
    if(ov) ov.addEventListener("click",function(e){ if(e.target===this) this.classList.add("hide"); });
  });

  var fb=document.getElementById("freeBtn");
  if(fb) fb.addEventListener("click",function(){ takeDailyFree(); });
  var ab=document.getElementById("adDiaBtn");
  if(ab) ab.addEventListener("click",function(){ requestReward(grantAdDiamonds); });

  var tabs=document.getElementById("lbTabs");
  if(tabs){
    ["all","weekly","daily"].forEach(function(w){
      var b=document.getElementById("lbTab_"+w);
      if(b) b.addEventListener("click",function(){
        ["all","weekly","daily"].forEach(function(x){
          var o=document.getElementById("lbTab_"+x); if(o) o.classList.toggle("on",x===w);
        });
        tabs.setAttribute("data-which",w);
        buildLeaderboard();
      });
    });
  }
  var lu=document.getElementById("lbUp"); if(lu) lu.addEventListener("click",function(){ lbMove(-1); });
  var ld=document.getElementById("lbDown"); if(ld) ld.addEventListener("click",function(){ lbMove(1); });

  var rn=document.getElementById("renameBtn");
  if(rn) rn.addEventListener("click",function(){
    if(!signedIn()){ diaToast("🔒","Login to change your name"); return; }
    openNameDialog();
  });
  var ns=document.getElementById("nameSave");
  if(ns) ns.addEventListener("click",saveNameFromDialog);
  var nc=document.getElementById("nameCancel");
  if(nc) nc.addEventListener("click",closeNameDialog);
  var nov=document.getElementById("nameOv");
  if(nov) nov.addEventListener("click",function(e){ if(e.target===this) closeNameDialog(); });
  var nin=document.getElementById("nameInput");
  if(nin) nin.addEventListener("keydown",function(e){ if(e.key==="Enter") saveNameFromDialog(); });
  /* Home profile chip opens the profile popup; the face inside it opens the
     avatar picker. Both work for guests. */
  var pc=document.getElementById("profChip");
  if(pc) pc.addEventListener("click",function(){ openPanel("profOv"); });
  var pa=document.getElementById("profAvBtn");
  if(pa) pa.addEventListener("click",function(){ buildAvGrid(); openPanel("avatarOv"); });
  var ag=document.getElementById("avGrid");
  if(ag) ag.addEventListener("click",function(e){
    var t=e.target&&e.target.closest? e.target.closest(".avTile") : null;
    if(!t||!t.getAttribute("data-av")) return;
    store.profile.avatar=t.getAttribute("data-av"); save(); refreshEcon();
    buildAvGrid();
  });
  /* Sign-in invitation. Shown to guests only, once: dismissing it writes a
     flag so it never nags again, and signing in hides it for good. */
  var si=document.getElementById("signIn");
  if(si){
    var sg=document.getElementById("siGoogle");
    if(sg) sg.addEventListener("click",function(){
      googleSignIn(function(p){
        hideSignIn();
        diaToast("👤 "+profileName(),T("welcome"));
        openPanel("diaOv");
      });
    });
    var sl=document.getElementById("siLater");
    if(sl) sl.addEventListener("click",function(){
      store.siDismissed=true; save(); hideSignIn();
    });
    var sx=document.getElementById("siX");
    if(sx) sx.addEventListener("click",function(){
      store.siDismissed=true; save(); hideSignIn();
    });
  }
  var lo=document.getElementById("loginBtn");
  if(lo) lo.addEventListener("click",function(){
    googleSignIn(function(p){ diaToast("👤 "+profileName(),T("welcome")); openPanel("profOv"); });
  });
  var so=document.getElementById("signOutBtn");
  if(so) so.addEventListener("click",function(){
    logout();
    diaToast("👋 Signed out","You are playing as a guest again.");
  });
  /* The old reset button (which silently reverted the name to a default) was
     removed at the user's request -- nothing wires it now. */
}

/* ---------- 15e. home backdrop ---------- */
/* Painted orchard backdrops (portrait for handhelds, landscape for wide
   webviews), embedded as data URIs so the single-file build stays offline.
   Lives INSIDE the economy block so re-injecting economy.js never loses it. */
var BG_P="data:image/jpeg;base64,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";
var BG_L="data:image/jpeg;base64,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";
/* PERF FIX (Dec 2026): these run on every resize / layout. Re-assigning
   style.backgroundImage with the 68 KB / 197 KB data: URI made the browser
   re-parse that huge CSS string and re-resolve the image each time, even when
   the value was identical. A banner/interstitial showing or closing makes the
   WebView resize, so the cost landed exactly when ads appeared. Now the DOM is
   touched only when the portrait/landscape art actually changes. */
var _homeBgKey="", _playBgKey="";
function applyHomeBg(){
  var el=document.getElementById("homeBg"); if(!el) return;
  var portrait=(innerHeight>innerWidth), key=portrait?"p":"l";
  if(key===_homeBgKey) return;
  _homeBgKey=key;
  el.style.backgroundImage = portrait? "url(\""+BG_P+"\")" : "url(\""+BG_L+"\")";
}
function applyPlayBg(){
  var el=document.getElementById("playBg"); if(!el) return;
  var portrait=(innerHeight>innerWidth), key=portrait?"p":"l";
  if(key===_playBgKey) return;
  _playBgKey=key;
  var art=portrait? "url(\"assets/bg-portrait.jpg\")" : "url(\"assets/bg-landscape.jpg\")";
  el.style.backgroundImage = "linear-gradient(rgba(52,30,12,.20),rgba(52,30,12,.20)),"+art;
}

/* ---------- 16. loop ---------- */
initWorld();
document.body.classList.add("inmenu");
econInit();
initOAuthRedirect();
rollPeriod();
wireEcon(); bootAds();

/* Preloader gate: the bunny screen stays until the game has REALLY
   loaded -- every fruit sprite settled (in, or failed with fallback)
   -- showing honest progress meanwhile. It can never hang forever:
   a 2.5s stall or 6s cap lets the game through regardless, and it
   never flashes past (min 900ms). */
var _plT0=Date.now(), _plTries=0, _plLastPct=-1, _plLastMove=Date.now();
function _plTick(){
  var pl=document.getElementById("preloader");
  if(!pl) return;
  /* Count SETTLED sprites: loaded OR failed both count. A missing or
     blocked image can never hold the whole game hostage -- a failed
     fruit simply paints in its fallback colours. */
  var pct=0;
  try{
    var tot=FRUIT_IMG.length||11, done=0;
    for(var i=0;i<FRUIT_IMG.length;i++){ var im=FRUIT_IMG[i]; if(im&&im.complete) done++; }
    pct=Math.round(done/tot*100);
  }catch(e){}
  if(pct!==_plLastPct){ _plLastPct=pct; _plLastMove=Date.now(); }
  if(typeof pl.querySelector==="function"){
    var f=pl.querySelector(".plFill"); if(f) f.style.width=pct+"%";
    var t=pl.querySelector(".plPct"); if(t) t.textContent=pct+"%";
  }
  var waited=Date.now()-_plT0; _plTries++;
  var stalled = waited>2500 && (Date.now()-_plLastMove)>2500;
  var ready = pct>=100 || stalled || waited>6000 || _plTries>50;
  if(ready && waited>=900){
    pl.classList.add("done");
    setTimeout(function(){ if(pl.parentNode&&pl.parentNode.removeChild) pl.parentNode.removeChild(pl); },700);
  } else setTimeout(_plTick,150);
}
setTimeout(_plTick,150);
applyHomeBg(); applyPlayBg(); updateHud(); updatePowerUI(); drawNext(); refreshStartChips(); updateVolIcon(); refreshEcon();
/* DIAGNOSTIC: logs frames slower than 60 ms (max 60 lines per run) so jank can be
   lined up against the [FMAdMob] ad events in logcat. Costs nothing on normal
   frames. Set window.FM_PERF_LOG=false to silence it. */
var _perfN=0;
function perfJank(ms){
  if(window.FM_PERF_LOG===false||_perfN>=60||document.hidden||ms>2000) return;
  _perfN++;
  try{ console.log("[FMPerf] long frame "+Math.round(ms)+"ms state="+state+" at="+Math.round(performance.now())); }catch(e){}
}
var last=performance.now();
function loop(t){
  if(t-last>60) perfJank(t-last);
  var dt=Math.min(t-last,32); last=t;
  var now=Date.now();
  /* The rising background fruit were removed: the home screen now sits on a
     painted backdrop, and animated fruit drifting behind the title fought the
     artwork for attention. `floaters` stays declared because the pop-on-tap
     handler and drawMenu still guard on it. */
  if(state==="menu"){
    floaters.length=0;
  }
  else if(state==="finale"){
    while(finaleIdx<finaleQueue.length&&now>=finaleNext){
      var fb2=finaleQueue[finaleIdx];
      if(fruits.indexOf(fb2)>=0){
        var bon=fb2.plugin.sp===1?5:VALUES[fb2.plugin.stage];
        score+=bon; finaleBonus+=bon;
        effects.ghosts.push({x:fb2.position.x,y:fb2.position.y,r:fb2.circleRadius,stage:fb2.plugin.stage,sp:fb2.plugin.sp,gold:fb2.plugin.gold,t:now});
        addRing(fb2.position.x,fb2.position.y,fb2.circleRadius,fb2.plugin.sp===1?"#888":curF()[fb2.plugin.stage].c);
        addParts(fb2.position.x,fb2.position.y,fb2.plugin.sp===1?"#f2b53c":curF()[fb2.plugin.stage].c,10+fb2.plugin.stage);
        addFloat(fb2.position.x,fb2.position.y-fb2.circleRadius,"+"+bon);
        tone(300+finaleIdx*28,0.14,"sine",0.11,90);
        buzz(9);
        if(finaleIdx%4===3) shake=4;
        removeFruit(fb2);
        updateHud();
      }
      finaleIdx++; finaleNext+=110;
    }
    if(finaleIdx>=finaleQueue.length&&now>=finaleNext+650){
      /* Voluntary exit: bank the round exactly like a real game over
         (finishGame clears the snapshot -- a finished round has no future),
         then goHome() swaps the Game Over card for the home screen in the
         same tick, so the card never paints. goHome cannot re-snapshot here:
         state is already "over", and the snapshot is already gone. */
      if(finaleExit){ finaleExit=false; finishGame(); goHome(); }
      else finishGame();
    }
  }
  if(state==="play"){
    /* Thaw must be checked OUTSIDE frozen(): frozen() is
       Date.now()<frozenUntil, so the old inner now>=frozenUntil test was
       unreachable dead code -- a fruit picked up during the freeze stayed
       grabbable (and placeable anywhere) forever after the ice melted.
       The instant the timer ends, whatever is held is released right where
       it sits and the whole board drops from rest. */
    if(frozenUntil&&now>=frozenUntil){
      frozenUntil=0; held=null;
      fruits.forEach(function(b){ Body.setVelocity(b,{x:0,y:0}); Body.setAngularVelocity(b,0); });
      sfxShatter(); reactCritters("freeze","Thawed!","🌸",1350); notify(T("freezeUp"));
      updatePowerUI();
    }
    if(!frozen()){
      physAcc+=dt; var steps=0;
      while(physAcc>=16.666&&steps<3){ Engine.update(engine,16.666); physAcc-=16.666; steps++; }
      if(physAcc>60) physAcc=0;
      /* How far into the next step we already are. The renderer uses this to
         extrapolate, so motion stays smooth on 90/120 Hz panels and on frames
         that land between physics ticks instead of snapping to the last one. */
      physAlpha=Math.min(1,Math.max(0,physAcc/16.666));
      /* The clamp exists because matter.js has no continuous collision
         detection, so a body faster than the wall is thick can pass straight
         through. 15 was tight enough to also rob every impact of its shove --
         a falling fruit arrived at the pile already slowed down. The walls are
         60 px thick and the smallest fruit is well over that in diameter, so
         there is room to let impacts land. */
      fruits.forEach(function(fb){ var sp=fb.speed;
        if(sp>24){ var k=24/sp; Body.setVelocity(fb,{x:fb.velocity.x*k,y:fb.velocity.y*k}); } });
    }
    // bomb fuses
    fruits.slice().forEach(function(fb){
      if(fb.plugin.fuse&&now>=fb.plugin.fuse&&!fb.plugin.dead){ fb.plugin.fuse=0; explodeBomb(fb); }
    });
    processMerges();
    processRain();
    processRainPops();
    checkGameOver();
    // combo decay
    if(comboCount>0&&now-lastMergeT>2500) comboCount=0;
  /* Peaks feed the "best inside the period" challenges. Combo and score cannot
     be differenced against a baseline the way merges can, so they are tracked
     as running maxima instead. */
  if(comboCount>store.bestCombo) store.bestCombo=comboCount;
  if(comboCount>store.periodCombo) store.periodCombo=comboCount;
    // safety net
    fruits.slice().forEach(function(fb){
      if(fb.position.y>H+150||fb.position.x<-150||fb.position.x>W+150){
        var px=Math.max(24,Math.min(W-24,fb.position.x));
        addParts(px,Math.min(fb.position.y,H-40),curF()[fb.plugin.stage]?curF()[fb.plugin.stage].c:"#888",6);
        addFloat(px,H-70,T("oops"));
        removeFruit(fb);
        if(lastDrop&&lastDrop.body===fb) lastDrop=null;
        updatePowerUI();
      }
    });
  }
  if(state==="pause"){
    /* vc16/1.5.8 perf: a paused board is frozen -- repaint it once (the ad or
       volume popup dims it, physics is off) and skip the 60fps canvas redraw
       until something moves again. layout() resets the latch on resize. */
    if(!_pauseDrawn){ _pauseDrawn=true; draw(); }
  } else {
    _pauseDrawn=false;
    draw();
  }
  requestAnimationFrame(loop);
}
initScreen();
requestAnimationFrame(loop);

/* ---------- 16b. wake lock (orientation is intentionally UNLOCKED) ---------- */
/* The game must remain playable on portrait and landscape phones, tablets,
   desktop browsers, and short/wide windows. Do not lock screen orientation or
   show a rotate-to-portrait gate. Wake lock is best-effort and never affects
   game state when unsupported. */
var wkSentinel=null, wkGen=0;
function requestWake(){
  try{
    if(!(navigator.wakeLock&&navigator.wakeLock.request)) return;
    // Release synchronously before asking again. Replay (againBtn) restarts the
    // game without going through goHome, so without this a second requestWake
    // would overwrite wkSentinel and strand the first lock for the whole
    // session -- the screen never sleeps, the battery drains.
    if(wkSentinel){ var old=wkSentinel; wkSentinel=null; try{ old.release(); }catch(e){} }
    var gen=++wkGen;
    navigator.wakeLock.request("screen").then(function(s){
      // a newer request superseded this one while it was in flight
      if(gen!==wkGen||wkSentinel){ try{ s.release(); }catch(e){} return; }
      wkSentinel=s;
      s.addEventListener("release",function(){ if(wkSentinel===s) wkSentinel=null; });
    }).catch(function(){});
  }catch(e){}
}
function releaseWake(){
  try{ if(wkSentinel){ wkSentinel.release(); } }catch(e){}
  wkSentinel=null;
}
function initScreen(){
  document.addEventListener("visibilitychange",function(){
    if(document.hidden) releaseWake(); else if(state==="play") requestWake();
  });
}

/* ---------- 17. debug ---------- */
window.FM_DEBUG={
  /* Voluntary-exit smoke test: runs the same cascade popAndExit runs. Only
     fires from "play" -- call it after seeding the board. */
  popExit:function(){ popAndExit(); return state; },
  /* Purely observational hooks for visual regression: spectator buddies never
     change collision bodies, player inventory or scoring. */
  spectators:function(){return {background:!!playBg(),basket:BASKET_OK,
    canvas:{w:W,h:H},buddies:sideCritters.map(function(c){return {x:c.x,y:c.y,r:c.r};}),
    mood:critterMood.kind,text:critterMood.text,until:critterMood.until};},
  petSpectator:function(i){var c=sideCritters[i||0];return !!(c&&tapFruitBuddy(c.x,c.y));},
  showSpectatorMood:function(kind){ reactCritters(kind,kind+"!","💖",1500);return critterMood.kind;},
  streak:function(){ return {n:store.streak,last:store.streakLast,bonus:streakBonus(store.streak)}; },
  bumpStreak:function(){ return bumpStreak(); },
  testStreak:function(last,n){ store.streakLast=last||""; store.streak=n||0; save(); },
  econ:function(){ return {
    dia:store.diamonds, inv:store.inv, name:store.profile.name, guest:store.profile.guest,
    dailyFree:store.dailyFree, dailyAds:store.dailyAds, claimed:store.claimed,
    dayBest:(store.dailyBest&&store.dailyBest.d===todayKey())?store.dailyBest.s:0,
    /* pickChallenges returns {key,list,base}; the harness wants the lists.
       The pool is exposed too so "weekly is harder than daily" can be checked
       as a structural property of all 7 types, not just the 9 dealt today. */
    daily:pickChallenges("daily").list, weekly:pickChallenges("weekly").list,
    pool:CH_POOL.map(function(c){ return {id:c.id,d:c.d,w:c.w,r:c.r}; }),
    adsLeft:adsLeftToday(), canRename:canRename(), daysLeft:renameDaysLeft(),
    lb:lbState.rows.length, page:lbState.page, net:netOn(),
    lbMax:LB_MAX, pageSize:LB_PAGE, adCap:AD_DAILY_CAP, adDia:AD_DIAMONDS, freeDia:DAILY_FREE,
    periodBest:store.periodBest||0, periodCombo:store.periodCombo||0,
    weekBest:store.weekBest||0, periodKey:store.periodKey||"", totalDrops:store.totalDrops||0
  }; },
  chProg:function(kind,id){ var ch=store.ch[kind]; if(!ch) return -1;
    var c=null; for(var i=0;i<ch.list.length;i++) if(ch.list[i].id===id) c=ch.list[i];
    return c? chProgress(kind,c) : -1; },
  dia0:function(){ store.diamonds=0; save(); },
  /* Action hooks. The harness drives these instead of clicking buttons because
     the shop/challenge rows are rebuilt from innerHTML, so their handlers are
     not reachable as element stubs. These call the SAME functions the buttons
     do -- a test that clicks the real UI would not exercise anything extra. */
  /* claimChallenge takes the challenge OBJECT, not its id -- resolve it the
     same way the claim button does. */
  claim:function(kind,id){
    var ch=store.ch[kind]; if(!ch) return false;
    var c=null; for(var i=0;i<ch.list.length;i++) if(ch.list[i].id===id) c=ch.list[i];
    return c? claimChallenge(kind,c) : false;
  },
  buy:function(id){ return buyItem(id); },
  watchAd:function(){ return grantAdDiamonds(); },
  takeFree:function(){ return takeDailyFree(); },
  setName:function(n){ return setName(n); },
  rollPeriod:function(){ return rollPeriod(); },
  chList:function(){ return store.ch; },
  /* Mirrors addDiamonds/spendDiamonds, which both save() AND refreshEcon().
     A test hook that only saved would let the pill drift out of sync and the
     "pill mirrors the balance" test would pass or fail on the wrong thing. */
  setDia:function(n){ store.diamonds=n; save(); refreshEcon(); },
  /* Test hooks for the two economy paths that cannot be forced from outside:
     an achievement must fire exactly once, and a merge must actually happen.
     achReset clears the unlock flags; mergeTwo seeds two identical fruits
     side by side and lets physics do the rest, so the real merge path runs. */
  achReset:function(){ store.ach={}; sessionAch=[]; save(); },
  mergeTwo:function(){
    /* Two identical stage-0 fruits dropped close together must merge. This
       drives the real drop() path (aimX -> drop), it does not fake a merge. */
    cur={st:0,sp:0}; nxt={st:0,sp:0};
    aimX=geo.boxX+geo.boxW/2-26; drop();
    aimX=geo.boxX+geo.boxW/2+26; canDrop=true; drop();
  },
  over:function(){ return state; },
  /* Is the fruit currently held in the aim slot a bomb ({st:2,sp:1})? The bomb
     button rewrites `cur`, and this is the only way to observe that from a
     test without reaching into module scope. */
  aimIsBomb:function(){ return !!(cur&&cur.sp===1); },
  /* Mirrors aimIsBomb for the golden fruit. Needed so a test can prove the
     bomb left the random queue WITHOUT golden silently doubling in its place. */
  aimIsGolden:function(){ return !!(cur&&cur.sp===2); },
  /* Phase K's ad tests must be able to guarantee an EMPTY inventory, because
     spendPower() now draws on paid stock before falling back to an ad. Phase M
     buys all four items, and K's deferred blocks drain after it. */
  setInv:function(k,v){ if(!store.inv) store.inv={}; store.inv[k]=v; save(); updatePowerUI(); refreshEcon(); },
  /* Leaderboard pagination cannot be observed in guest mode -- localRows()
     returns only the player's own score. Seed a full board so the real
     renderLbPage()/lbMove() code runs against 500 rows. */
  lbSeed:function(rows){ lbState.rows=rows.slice(0,LB_MAX); lbState.page=0; renderLbPage(); },
  lbGo:function(dir){ lbMove(dir); },
  lbRefresh:function(){ buildLeaderboard(); },
  /* The sign-in flag lives in the in-memory store, not in localStorage -- the
     harness cannot flip it by writing storage, because load() already ran. */
  setSiDismissed:function(v){ store.siDismissed=v; save(); refreshSignIn(); },
  setNet:function(url,key){ NET_CONFIG.url=url||""; NET_CONFIG.key=key||""; refreshSignIn(); refreshEcon(); },
  signedIn:function(){ return signedIn(); },
  bearer:function(){ return netHeaders()["Authorization"]; },
  apikey:function(){ return netHeaders()["apikey"]; },
  capture:function(){ return captureAuthHash(); },
  clearTok:function(){ clearAuthTok(); },
  /* Mid-game save/continue hooks (local snapshot, not cloud): the harness
     drives the real snapshot/restore paths through these. */
  midSnap:function(){ return snapshotBoard(); },
  midHas:function(){ return !!(readSnapshot()); },
  midScore:function(){ var s=readSnapshot(); return s? s.score : -1; },
  midFruits:function(){ var s=readSnapshot(); return s? s.f.length : -1; },
  midClear:function(){ clearSnapshot(); },
  midRestore:function(){ try{ continueGame(); return state; }catch(e){ return "ERR:"+e.message; } },
  midResume:function(){ refreshContinue(); return { btn: !document.getElementById("contBtn") ? null :
                          document.getElementById("contBtn").classList.contains("hide") }; },
  geoBox:function(){ return { boxX:geo.boxX, boxY:geo.boxY, boxW:geo.boxW, boxH:geo.boxH }; },
  adRequest:function(cb){ return requestReward(cb); },
  adSkip:function(){ return adsSkipped(); },
  /* Test hook: force a signed-in session so login-gated behaviour (rename,
     collect) can be exercised without a real OAuth round trip. */
  setTok:function(t){ authTok=t||null; if(store.profile) store.profile.guest=!t; refreshEcon(); },
  collectAch:function(k){ return collectAch(k); },
  achOn:function(){ return Object.assign({},store.ach); },
  google:function(){ return { configured:!!GOOGLE_CLIENT_ID, signed:signedIn(), google:!!store.profile.google, email:store.profile.email||"" }; },
  setGoogleId:function(v){ GOOGLE_CLIENT_ID = (v===null||v===undefined)? GOOGLE_DEFAULT_ID : v; },
  googleApply:function(p){ return applyGoogleProfile(p||{name:"Test User",email:"test@example.com",sub:"demo"},"demo-token"); },
  doLogout:function(){ logout(); },
  achCount:function(){ var n=0; for(var k in store.ach) if(store.ach[k]) n++; return n; },
  checkAchNow:function(){ checkAch(true); },
  pos:function(){ return fruits.filter(function(b){return !b.plugin.dead;}).map(function(b){return {x:b.position.x,y:b.position.y,r:b.circleRadius};}); },
  host:function(){ return detectHost(); },
  count:function(){return fruits.length;}, state:function(){return state;},
  basketGeometry:function(){return {visible:BASKET_OK,canvasW:W,canvasH:H,
    photoX:geo.basketX,photoY:geo.basketY,
    photoW:BASKET_MEASURE.w*geo.basketScale,photoH:BASKET_MEASURE.h*geo.basketScale,
    innerX:geo.boxX,innerY:geo.boxY,innerW:geo.boxW,innerH:geo.boxH,
    stripY:geo.stripY};},
  aim:function(){return cur.st;}, powers:function(){return powers;},
  ld:function(){ return !!(lastDrop&&fruits.indexOf(lastDrop.body)>=0); },
  canDrop:function(){ return canDrop; }, frozen:frozen, golden:goldenActive,
  combo:function(){return comboCount;}, pos0:function(){ return fruits[0]?{x:fruits[0].position.x,y:fruits[0].position.y}:null; },
  ads:function(){ return {shown:interstitialShown, games:store.games||0, banner:bannerShown}; },
  interstitial:function(cb){ showInterstitial(cb||function(){}); },
  initBanner:function(){ initBanner(); },
  /* Phase-2 juice: observe squash-pops / confetti / banner / floats, and
     seed a touching pair of any stage so melon merges are testable. */
  juice:function(){ var now=Date.now(); return {
    pops:fruits.filter(function(b){ return b.plugin.popT && now-b.plugin.popT<400; }).length,
    confetti:effects.confetti.length,
    banner:effects.banner?effects.banner.txt:null,
    floats:effects.floats.map(function(f){ return f.txt; }) }; },
  seedPair:function(st){ var cxm=geo.boxX+geo.boxW/2, off=Math.max(6,radius(st)*0.9),
    ym=geo.boxY+geo.boxH*0.4; spawnFruit(st,cxm-off,ym); spawnFruit(st,cxm+off,ym); },
  /* Watermelon rain hooks (15 Nov): observe stages/rainy flags directly, push
     real entries into rainQueue so processRain's own spawn path runs, and
     seed the destruction scenario the guard must prevent (normal melon +
     rainy melon overlapping). */
  stages:function(){ return fruits.filter(function(b){return !b.plugin.dead;}).map(function(b){
    return {st:b.plugin.stage,rs:b.plugin.rScale,rainy:!!b.plugin.rainy};}); },
  rainSeed:function(n){ var now=Date.now(); for(var i=0;i<(n||3);i++) rainQueue.push({at:now});
    return rainQueue.length; },
  rainProbe:function(){ var st=curF().length-1, xm=geo.boxX+geo.boxW/2, ym=geo.boxY+geo.boxH*0.5;
    spawnFruit(st,xm-4,ym); var r=spawnFruit(st,xm+4,ym); r.plugin.rainy=true; },
  /* Phase-3 Pop hooks: inspect arming/stock, fire the real hit-test, and
     seed a bomb in a corner (no physics step runs between seed and test,
     so its 380ms fuse can never fire mid-assertion). */
  popInfo:function(){ return {armed:popArmed, inv:(store.inv&&store.inv.pop)||0}; },
  popAt:function(x,y){ return popArmed? tryPopAt(x,y): false; },
  seedBomb:function(){ var b=spawnFruit(2,geo.boxX+46,geo.boxY+geo.boxH-30,{sp:1});
    return {x:b.position.x,y:b.position.y}; },
  sprites:function(){ return FRUIT_IMG.map(function(im){
    return !!(im&&im.complete&&im.naturalWidth>0); }); },
  smallFruits:function(){ return fruits.filter(function(b){ return b.plugin.sp===0 && b.plugin.stage<=2; }).length; },
  specials:function(){ return fruits.filter(function(b){return b.plugin.sp;}).length; }
};
})();
