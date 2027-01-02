/* ---- app/analytics.js: anonymous play counts (0.1.77.0, Kelbo, 11 December 2026; copied from Prairie Engine Works'
   app/analytics.js, 1.76.171.0). Kelbo wants to see how the game is really played: where people start, which fights they
   finish and where they stop. This file sends short anonymous notes to PostHog (the studio's analytics service, stored in
   the United States) in its cookieless mode: nothing is stored on the phone for it, no id is made here, and PostHog throws
   the IP address away and tells visits apart with a code that changes every day. There is no SDK: each batch of notes is
   one small POST this file builds itself, so what leaves the phone is exactly what is written here. No screen recordings.
     What a note may carry: its name, the game version, whether it runs as an installed app, the kind of device, the seconds
   played and a few plain facts about what just happened (won or lost, how it ended, the career week, how smoothly it ran). anClean lets through
   numbers, true or false and short plain words only. Never a save, a backup, cloud or replay code, a team or bot name, or
   anything typed.
     Off on itch.io (ON_ITCH), off on any address but scrapline.longlight.games (a local copy, a preview), and off when the
   player switches it off in Settings › Help and about › Play counts. That choice lives in scr-analytics on this phone,
   holding "off" only while it is off: like scr-cloud it is not a save key (never in scr-save, a slot, a backup code or the
   cloud copy; not in buMake or buWrite).
     anTrack(name, props)  queue a note (sent a moment later, several at once)
     anOn / anPref / anSet is it on; this phone's choice; the Settings switch (app/boot.js)
   Notes: $pageview (here), game_ready and game_started (app/boot.js), fight_finished (ftEnd, app/fight.js), week_closed
   (crCloseWeek, app/career.js), support_tapped (here) and $pageleave (here).
     How smoothly it ran (0.1.84.0, Kelbo): fight_finished and $pageleave also carry fps, one word ("smooth", "okay" or
   "slow"), and tier (lite, full or ultra). The word is the middle one-second frame rate of the fights played, against what
   the tier was trying to draw (anFps, anFpsWord, anRan below). Never a number of frames or anything about the device.
   The privacy page (https://longlight.games/privacy.html) says all of this in plain words: keep the two in step. ---- */
const AN_TOKEN="phc_pu8YscfDveLzvjrL9YFFZUVsnMKpKj5unJZwBQKvpbAP",   // PostHog's public project token: it can only send notes, never read them
  AN_URL="https://us.i.posthog.com/i/v0/e/",AN_HOST="scrapline.longlight.games",AN_KEY="scr-analytics",
  AN_WAIT=1500,AN_MAX=400;   // notes go out together 1.5 s after the first; at most 400 a visit, so a loop can't flood the free plan
const AN_Q=[],AN_T0=Date.now();let AN_N=0,AN_TIMER=0,AN_BASE=null;
function anPref(){try{return localStorage.getItem(AN_KEY)==="off"?"off":"on";}catch(e){return"on";}}
function anOn(){return location.hostname===AN_HOST&&!ON_ITCH&&anPref()!=="off";}
/* only plain facts leave: a finite number, true or false, or a short word made of letters, digits, spaces and . : + - _ */
function anClean(p){const o={};if(!p||typeof p!=="object")return o;
  for(const k of Object.keys(p)){const v=p[k];if(!/^[a-z_]{1,24}$/.test(k))continue;
    if(typeof v==="boolean"||(typeof v==="number"&&isFinite(v)))o[k]=v;
    else if(typeof v==="string"&&/^[\w .:+-]{1,40}$/.test(v))o[k]=v;}
  return o;}
/* an address with everything after the path cut off, so nothing in a query or a # can ride along */
function anUrl(u){try{const x=new URL(u);return x.origin+x.pathname;}catch(e){return"";}}
/* the facts every note shares, worked out once: where the game is, the kind of device, how it was reached */
function anBase(){if(AN_BASE)return AN_BASE;const ua=navigator.userAgent||"",ref=anUrl(document.referrer);let tz="";
  try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||"";}catch(e){}
  let pwa=false;try{pwa=!!(window.matchMedia&&matchMedia("(display-mode: standalone)").matches)||navigator.standalone===true;}catch(e){}
  AN_BASE={distinct_id:"$posthog_cookieless",$cookieless_mode:true,$process_person_profile:false,$lib:"longlight-lite",token:AN_TOKEN,   // cookieless: PostHog makes the daily code itself
    $host:location.host,$pathname:location.pathname,$current_url:location.origin+location.pathname,
    $raw_user_agent:ua,$timezone:tz,$browser_language:navigator.language||"",   // PostHog needs the browser's own description to make the daily code, then drops it
    $device_type:/iPad|Tablet/i.test(ua)?"Tablet":/Mobi|iPhone|iPod|Android/i.test(ua)?"Mobile":"Desktop",
    $os:/iPhone|iPad|iPod/.test(ua)?"iOS":/Android/.test(ua)?"Android":/Windows/.test(ua)?"Windows":/CrOS/.test(ua)?"Chrome OS":/Mac OS X/.test(ua)?"Mac OS X":/Linux/.test(ua)?"Linux":"",
    $browser:/Edg\//.test(ua)?"Microsoft Edge":/Firefox\/|FxiOS/.test(ua)?"Firefox":/Chrome\/|CriOS/.test(ua)?"Chrome":/Safari\//.test(ua)?"Safari":"",
    $screen_width:screen.width,$screen_height:screen.height,$viewport_width:innerWidth,$viewport_height:innerHeight,
    $referrer:ref||"$direct",$referring_domain:ref?new URL(ref).hostname:"$direct",
    site:AN_HOST,version:VERSION,pwa};
  return AN_BASE;}
function anSend(beacon){clearTimeout(AN_TIMER);AN_TIMER=0;if(!AN_Q.length)return;
  const body=JSON.stringify({api_key:AN_TOKEN,batch:AN_Q.splice(0),sent_at:new Date().toISOString()});
  try{if(beacon&&navigator.sendBeacon){navigator.sendBeacon(AN_URL,new Blob([body],{type:"text/plain"}));return;}   // the page is going away: a beacon outlives it
    fetch(AN_URL,{method:"POST",body,headers:{"Content-Type":"text/plain"},keepalive:true,credentials:"omit"}).catch(()=>{});}catch(e){}}   // offline or blocked: the notes are dropped, never kept
function anTrack(name,props){try{if(!anOn()||AN_N>=AN_MAX||typeof name!=="string"||!/^\$?[a-z_]{1,32}$/.test(name))return;AN_N++;
    const p=Object.assign(anClean(props),anBase());
    p.played_s=Math.round((Date.now()-AN_T0)/1000);
    AN_Q.push({event:name,properties:p,timestamp:new Date().toISOString()});
    if(!AN_TIMER)AN_TIMER=setTimeout(anSend,AN_WAIT);}catch(e){}}
/* ---- how smoothly it ran (0.1.84.0). The 3D view already counts the frames it draws and works out a frame rate once a second
   (SCRAP_VIS.fps(), vis/workshop.js); the fight's own frame (ftFrame, app/fight.js) hands that here while a fight is in play, so
   there is no loop or timer of its own and nothing is counted on the bench, in a pause or in a replay. Each second is kept as a
   share of what the tier was trying to draw: Lite caps itself at 30 a second, so 30 there is as smooth as 60 on Full or Ultra.
   A second is left out when the one before it wasn't in play too (a pause, the intro, the page put away: its count may
   span the gap). Nothing is kept while play counts are off. ---- */
const AN_FPS=[],AN_FPS_MAX=3600;let AN_F=null,AN_FPS_I=0;   // at most an hour of seconds a visit; AN_FPS_I: where the fights since the last fight_finished begin
function anFps(f){if(!f||f===AN_F)return;const p=AN_F;AN_F=f;   // the same reading as last frame: nothing new this second
  if(!p||f.at-p.at>1500||AN_FPS.length>=AN_FPS_MAX||!anOn())return;
  if(f.fps>0)AN_FPS.push(f.fps/(anTier()==="lite"?30:60));}
/* the graphics tier as one of our own three words. The setting comes from the save, and a save can hold anything (a hand-made backup
   code), so it is never passed on as it is; an unknown tier is drawn as Lite (setQuality, vis/api.js) and says so here */
function anTier(){const t=gfxTier();return t==="full"||t==="ultra"?t:"lite";}
/* smooth: the middle second drew at least 85% of what the game was trying for; okay: 55 to 85%; slow: less. Under five
   seconds of play says nothing, so there is no word */
function anFpsWord(a){if(!a||a.length<5)return"";const s=a.slice().sort((x,y)=>x-y),m=s.length>>1,mid=s.length%2?s[m]:(s[m-1]+s[m])/2;
  return mid>=0.85?"smooth":mid>=0.55?"okay":"slow";}
/* the two facts for a note: all=false for the fights since the last fight_finished, true for the whole visit ($pageleave) */
function anRan(all){const o={},w=anFpsWord(all?AN_FPS:AN_FPS.slice(AN_FPS_I));if(w)o.fps=w;if(!all)AN_FPS_I=AN_FPS.length;
  o.tier=anTier();return o;}
/* the Settings switch (Help and about, app/boot.js): On is the default and stores nothing; Off is remembered on this phone,
   what is waiting is dropped and nothing more is sent */
function anSet(on){if(ON_ITCH)return;try{if(on)localStorage.removeItem(AN_KEY);else{AN_Q.length=0;clearTimeout(AN_TIMER);AN_TIMER=0;localStorage.setItem(AN_KEY,"off");}}catch(e){}}
(()=>{document.addEventListener("click",e=>{const a=e.target&&e.target.closest&&e.target.closest('a[href^="https://longlight.games/support"]');   // the Support Longlight and why-support links
    if(a)anTrack("support_tapped",{from:a.dataset.why||"link"});},true);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")anSend(true);});   // a phone often never says goodbye: send what is waiting whenever the game is put away
  window.addEventListener("pagehide",()=>{anTrack("$pageleave",anRan(true));anSend(true);});
  anTrack("$pageview",{});})();
