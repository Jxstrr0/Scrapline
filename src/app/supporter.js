/* ---- app/supporter.js: the Longlight Supporter check (studio kit; adapted from On the Record game/ui/supporter.ts,
   8 December 2026). Asks Longlight's account service whether this player is a Longlight Supporter, so the game can show
   its small thank-you perks (Kelbo picked them, 8 December 2026): the Sun team emblem, the Gold and Chrome team colours,
   a "Thanks, Supporter" venue board, and a badge in Settings and on the home screen. The service answers yes or no and
   nothing else: the game never sees an email address or anything about the player. A player signs in once on
   longlight.games.
     The answer is kept on this phone under scr-supporter, so the perks still show offline. A yes is kept for 60 days
   while the player is signed out, because Safari may end the sign-in after about a week; a "no" from a signed-in check
   (a cancelled monthly Supporter, say) clears it at once. Like scr-passport and scr-cloud it is not a save key: never in
   scr-save, a slot, a backup code or the cloud copy. Perks are looks only, never a mode or content that is free today,
   and a team already wearing one keeps it.
     supYes      true when this phone knows the player is a Supporter
     supCheck    ask the service again (offline or down: keep what this phone knows)
     supOn       call fn(yes) whenever the answer changes
     supLineHtml the badge (or a quiet sign-in link), plus the thank-you everyone sees
     whyLink     a why-support line as a link (whyWinTake: the win line's once-a-visit turn) ---- */
const SUP_ME="https://account.longlight.games/api/me",SUP_SIGN="https://longlight.games/account.html",SUP_KEY="scr-supporter",
  SUP_KEEP=60*24*3600*1000,SUP_WAIT=6000,SUP_AGAIN=30000;   // a yes lasts 60 days signed out; a slow check gives up after 6 s; re-check at most every 30 s
const SUP_SUBS=new Set();
function supRead(){if(ON_ITCH)return false;   // the check never runs on itch, so a stored yes there was put in by something else
  try{const v=JSON.parse(localStorage.getItem(SUP_KEY)||"null"),now=Date.now();
  return!!v&&v.yes===true&&typeof v.at==="number"&&now-v.at<SUP_KEEP&&v.at<=now+60000;}catch(e){return false;}}
let SUP_YES=supRead(),SUP_LAST=0;
function supSet(now){try{if(now)localStorage.setItem(SUP_KEY,JSON.stringify({yes:true,at:Date.now()}));else localStorage.removeItem(SUP_KEY);}catch(e){}   // storage full or blocked: this visit only
  if(now===SUP_YES)return;SUP_YES=now;for(const fn of SUP_SUBS){try{fn(SUP_YES);}catch(e){}}}
async function supCheck(){if(typeof fetch!=="function"||ON_ITCH)return;   // on itch the sign-in cookie never reaches the check
  SUP_LAST=Date.now();
  const ctl=typeof AbortController==="function"?new AbortController():null,timer=ctl?setTimeout(()=>ctl.abort(),SUP_WAIT):0;
  try{const r=await fetch(SUP_ME,{credentials:"include",cache:"no-store",signal:ctl?ctl.signal:undefined});if(!r.ok)return;
    const d=await r.json();if(d&&d.signedIn===true)supSet(d.supporter===true);}   // signed out: keep a recent yes
  catch(e){}finally{if(timer)clearTimeout(timer);}}
const supYes=()=>SUP_YES;
function supOn(fn){SUP_SUBS.add(fn);return()=>SUP_SUBS.delete(fn);}
function supLineHtml(thanks){return(SUP_YES?`<span class="llbadge">Longlight Supporter</span>`:ON_ITCH?"":`<a href="${SUP_SIGN}" target="_blank" rel="noopener">Longlight Supporter? Sign in</a>`)+
  (thanks?`<span>Thanks to everyone who supports Longlight.</span>`:"");}
/* every Supporter line on the page ([data-supline], "thanks" for the one with the thank-you) redraws on a new answer, and the 3D's boards follow */
/* the why-support lines (0.1.74.0, Kelbo, 8 December 2026): three quiet lines that say why someone might back Longlight, each
   one link to the studio's tip page, never for a Supporter. title: the start screen's foot; menu: the fight's Paused card, in place
   of the bare Support Longlight link (a Supporter sees that link, data-plain); win: the end-of-fight card after a fight or bout you
   win, at most once a visit (a flag, nothing stored). Fixed strings only: nothing from a save reaches them. */
const WHY_URL="https://longlight.games/support.html",WHY={
  title:["One person builds these out on the prairies. ","Supporters keep the shop open"," and get the games still on the bench."],
  menu:["","Supporters pay for the next update"," and get a few extras in every game."],
  win:["Clean win. If it made your break, you can ","chip in for the next one","."]};
let WHY_WIN=false;
function whyInner(where,plain){if(ON_ITCH)return"";if(SUP_YES||!where)return plain||"";const w=WHY[where];return w?`<span>${w[0]}<u>${w[1]}</u>${w[2]}</span>`:"";}   // one span, so a flex link keeps the sentence in one piece
function whyLink(where,cls,plain){const h=whyInner(where,plain);
  return `<a class="${cls}${SUP_YES?"":" why"}" href="${WHY_URL}" target="_blank" rel="noopener" data-why="${where}" data-plain="${plain||""}"${h?"":" hidden"}>${h}</a>`;}
function whyWinTake(){if(WHY_WIN||SUP_YES)return false;WHY_WIN=true;return true;}   // the win line's turn: once a visit, never for a Supporter
function whyOne(e){const w=e.dataset.why,h=whyInner(w,e.dataset.plain);e.innerHTML=h;e.hidden=!h;e.classList.toggle("why",!!w&&!SUP_YES);}
function whyPaint(){document.querySelectorAll("[data-why]").forEach(whyOne);}
function supPaint(){document.querySelectorAll("[data-supline]").forEach(e=>{e.innerHTML=supLineHtml(e.dataset.supline==="thanks");});whyPaint();
  if(window.SCRAP_VIS&&SCRAP_VIS.setSupporter)SCRAP_VIS.setSupporter(SUP_YES);}
supOn(supPaint);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&Date.now()-SUP_LAST>SUP_AGAIN)supCheck();});   // back from the sign-in tab
