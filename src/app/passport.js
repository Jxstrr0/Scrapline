/* ============================ LONGLIGHT PASSPORT (studio piece) ============================
   The Longlight Passport (https://longlight.games/passport) collects a small "stamp" from every Longlight game: the
   game's name, version and a few headline numbers. This file builds Scrapline's stamp from the save and keeps it under
   its own localStorage key, `scr-passport`, where the bridge page (`passport-stamp.html` at the repo root) can read it
   when the Passport opens that page in a hidden frame. The "Add to Longlight Passport" button in Settings sends the
   same stamp by link instead.
   The stamp is not a save key: it is rebuilt from the save on every save(), so it stays out of buMake / buWrite, KEYS in
   check-savecode.js and the backups (the same call as Prairie Engine Works). Numbers only: never a team or bot name the
   player typed, a seed or the save itself.
   Flags: `open_won` once any career (this one or one in the Hall of fame) has won the Scrapline Open (the studio's
   Title Fight badge reads it); `career_complete` once a career has ended into the Hall of fame.
   Uses LonglightPassport from app/passport-stamp.js (the studio kit, copied in unchanged).
   Hooks elsewhere: save() (app/state.js) -> ppSync; the Passport field in Settings (app/boot.js) -> ppOpen. */
const PP_KEY="scr-passport";
let ppLast="";
/* a whole number from the save, or 0 when it isn't a real, positive one */
const ppNum=v=>{v=+v;return isFinite(v)&&v>0?Math.floor(v):0;};
/* the stamp for the game as it stands now, or null before there is anything to show */
function ppMake(){
  if(typeof LonglightPassport==="undefined"||!S)return null;
  const c=buObjS(S.career)?S.career:null,hall=(Array.isArray(S.hall)?S.hall:[]).filter(r=>buObjS(r));
  /* a career already in the Hall of fame is counted by its row there, not twice */
  const live=c&&!c.hof?c:null;
  const ev=live&&buObjS(live.events)?Object.keys(live.events).map(k=>live.events[k]).filter(r=>buObjS(r)&&!r.forfeit&&!r.dev):[];
  const T=live?crTitle(live):{wins:[],level:0};
  /* events and Opens won: this career plus every career in the Hall of fame (each row is kept once, when it ends) */
  const wins=ev.filter(r=>r.place===1).length+hall.reduce((n,r)=>n+ppNum(r.wins),0);
  const opens=T.wins.length+hall.reduce((n,r)=>n+(Array.isArray(r.titles)?r.titles.length:0),0);
  const sc=buObjS(S.school)?S.school:{},gold=Object.keys(sc).filter(k=>buObjS(sc[k])&&sc[k].m===3).length;
  const rep=c?ppNum(c.rep):0,legend=c&&c.act>=3?ppNum(T.level):0;
  if(!ev.length&&!hall.length&&!gold)return null;
  const stats=[];
  for(const m of [["events_won","Events won",wins],["open_titles","Scrapline Open titles",opens],["legend","Legend level",legend],
    ["rep","Reputation",rep],["school_golds","Driving school golds",gold],["careers","Careers in the Hall of fame",hall.length]])
    if(ppNum(m[2]))stats.push({id:m[0],label:m[1],value:ppNum(m[2])});
  if(!stats.length)stats.push({id:"events_won",label:"Events won",value:0});
  const flags=[];if(opens)flags.push("open_won");if(hall.length)flags.push("career_complete");
  const headline=c&&!c.over?`Career, season ${ppNum(c.season)+1}`:hall.length?"Hall of fame":"Sandbox and school";
  return LonglightPassport.make({game:"scrapline",ver:VERSION,headline,stats:stats.slice(0,6),flags});
}
/* called by save(): keep the stamp for the bridge page, writing only when it changed */
function ppSync(){try{const s=ppMake();if(!s)return;const j=JSON.stringify(s);if(j===ppLast)return;if(LonglightPassport.save(PP_KEY,s))ppLast=j;}catch(e){}}
/* the Settings field: hidden on a browser the kit can't open the Passport from */
const ppSupported=()=>!ON_ITCH&&typeof LonglightPassport!=="undefined"&&LonglightPassport.supported();   // not on itch: no bridge page there, so no stamp could arrive (red-team round, 9 Dec 2026)
/* the button: open the Passport with the stamp, straight from the tap (the browser only allows a new tab from one) */
function ppOpen(){const s=ppMake();if(!s){toast("Fight an event or earn a school gold first");return;}ppSync();
  LonglightPassport.open(s).catch(()=>toast("Couldn't open the Passport"));}
