(() => {
"use strict";

const form=document.getElementById("booking-form");
if(!form) return;
const hpInput=document.getElementById("booking-website");
const formStarted=Date.now();
const dateInput=document.getElementById("booking-date");
try{
  const saved=JSON.parse(sessionStorage.getItem("tbgc_booking_prefill")||"null");
  if(saved){
    if(saved.name) document.getElementById("booking-name").value=saved.name;
    if(saved.email) document.getElementById("booking-email").value=saved.email;
    if(saved.phone) document.getElementById("booking-phone").value=saved.phone;
    sessionStorage.removeItem("tbgc_booking_prefill");
  }
}catch(_){}
const timeSelect=document.getElementById("booking-time");
const durationSelect=document.getElementById("booking-duration");
const sizeInput=document.getElementById("booking-size");
const arrivalDateInput=document.getElementById("booking-arrival-date");
const timeStatus=document.getElementById("booking-time-status");
const statusEl=document.getElementById("booking-status");
const submitBtn=document.getElementById("booking-submit");
const plan=document.getElementById("booking-plan");
const planDetails=document.getElementById("booking-plan-details");
const estimateAmount=document.getElementById("booking-estimate-amount");
const seatingNote=document.getElementById("booking-seating-note");
const groupRoute=document.getElementById("booking-group-route");
const contactDetails=document.getElementById("booking-contact-details");
const requestActions=document.getElementById("booking-request-actions");
const visitDetails=document.getElementById("booking-visit-details");
const reviewButton=document.getElementById("booking-review");
const reviewActions=document.getElementById("booking-review-actions");
const editButton=document.getElementById("booking-edit");
const editActions=document.getElementById("booking-edit-actions");
const stepLabel=document.getElementById("booking-step-label");
const estimateRow=document.getElementById("booking-estimate-row");
const priceNote=document.getElementById("booking-price-note");
const activitySummary=document.createElement("strong");
activitySummary.id="booking-activity-summary";
planDetails.before(activitySummary);
let reviewing=false;
const hours={0:[14,23],1:[19,24],2:null,3:[19,24],4:[19,24],5:[19,26],6:[16,26]};
const tableHour=8;
let maxTableRequestGuests=6;

/* Live bookings. A reservation is confirmed when the café accepts it or the card payment succeeds.
   Without a booking configuration the form stays a booking request. */
const apiBase=(form.dataset.bookingApi||"").trim().replace(/\/$/,"");
const live={on:false,pending:Boolean(apiBase),config:null,slots:new Map(),request:0,key:null,busy:false};
const activityField=document.getElementById("booking-activity-field");
const activitySelect=document.getElementById("booking-activity");
const liveActions=document.getElementById("booking-live-actions");
const payLaterButton=document.getElementById("booking-pay-later");
const payNowButton=document.getElementById("booking-pay-now");
const pounds=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"});
const refundDeadline=new Intl.DateTimeFormat("en-GB",{
  timeZone:"Europe/London",weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZoneName:"short"
});
const paymentTerms=document.createElement("p");
paymentTerms.id="booking-payment-terms";
paymentTerms.className="form-note";
paymentTerms.setAttribute("aria-live","polite");
liveActions.prepend(paymentTerms);
const availabilityIssue=document.createElement("div");
availabilityIssue.hidden=true;
const issueText=document.createElement("p");
issueText.className="booking-status";
issueText.setAttribute("role","status");
const retryButton=document.createElement("button");
retryButton.type="button";
retryButton.id="booking-retry-times";
retryButton.className="booking-edit-button";
retryButton.textContent="Check availability again";
retryButton.addEventListener("click",()=>void refreshLiveTimes(true));
availabilityIssue.append(issueText,retryButton);
visitDetails.append(availabilityIssue);
const nearby=document.createElement("div");
nearby.className="booking-nearby";
nearby.tabIndex=-1;
nearby.hidden=true;
visitDetails.append(nearby);
let deadlineTimer;
let bookingCalendar;
async function liveFetch(path,body){
  const response=await fetch(apiBase+path,{
    method:body?"POST":"GET",
    headers:body?{Accept:"application/json","Content-Type":"application/json"}:{Accept:"application/json"},
    body:body?JSON.stringify(body):undefined,
    signal:AbortSignal.timeout(15000)
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data){
    const error=new Error(typeof data?.error==="string"&&data.error.length<280?data.error:"Something went wrong. Please try again.");
    error.status = response.status;
    if (response.status === 409 && data?.code === 'matching_booking' && typeof data.additionalTableToken === 'string') {
      error.additionalTableToken = data.additionalTableToken;
    }
    throw error;
  }
  return data;
}
function liveSlot(){return live.slots.get(timeSelect.selectedOptions[0]?.dataset.start||"")}
function liveQuote(){return liveSlot()?.durations.get(Number.parseInt(durationSelect.value,10))}
function liveGuestLimit(){
  const defaultLimit=["pool","carrom"].includes(activitySelect.value)?2:4;
  return live.config?.activities?.find(activity=>activity.id===activitySelect.value)?.maxPartySize||defaultLimit;
}
const queryParams=new URLSearchParams(location.search);
const requestedPlayers=queryParams.get("players");
const players=/^[1-9]\d{0,2}$/.test(requestedPlayers)?Number(requestedPlayers):0;
const gameInput=document.getElementById("booking-game");
const groupLink=document.querySelector(".booking-small-note a");
const game=queryParams.get("game")?.trim();
if(game&&/^[\p{L}\p{N}][\p{L}\p{N} ’'&.,:!?()+/–-]{0,79}$/u.test(game)){
  gameInput.value=game.toLowerCase()==="catan"?"Catan":game;
}
const preferredGame=gameInput.value;
const initialActivity=/pool/i.test(preferredGame)?"pool":/carrom/i.test(preferredGame)?"carrom"
  :/ps5|playstation|fc ?27|ea sports|gta|ufc/i.test(preferredGame)?"ps5":"board-games";
activitySelect.value=initialActivity;
if(players) sizeInput.name="Players";
function ukNow(){
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
  const value=Object.fromEntries(parts.filter(p=>p.type!=="literal").map(p=>[p.type,Number(p.value)]));
  return new Date(value.year,value.month-1,value.day,value.hour,value.minute,value.second);
}
function pad(n){return String(n).padStart(2,"0")}
function labelTime(v){const h=Math.floor(v)%24,m=v%1?30:0,ap=h>=12?"pm":"am",hh=h%12||12;return hh+":"+pad(m)+ap}
function key(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
function formatVisitDate(value){
  return new Date(value+"T00:00:00").toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"});
}
function inBookingWindow(value){
  return (!dateInput.min||value>=dateInput.min)&&(!dateInput.max||value<=dateInput.max);
}
function bookingWindowMessage(){
  return dateInput.min&&dateInput.max
    ?"Choose a date between "+formatVisitDate(dateInput.min)+" and "+formatVisitDate(dateInput.max)+"."
    :"Please choose an available date.";
}
function availableStartHours(selected,now){
  const schedule=hours[selected.getDay()];
  if(!schedule) return [];
  const starts=[];
  for(let t=schedule[0];t<=schedule[1]-1;t+=0.5){
    const slot=new Date(selected);
    slot.setHours(Math.floor(t)%24,t%1?30:0,0,0);
    if(t>=24) slot.setDate(slot.getDate()+1);
    if(slot.getTime()>=now.getTime()+30*60*1000) starts.push(t);
  }
  return starts;
}
// Keep the original controls as the single source for booking requests and game links.
// Only offer shortcuts once the server has returned the rules for this visit.
function addActivityChoices(){
  const icons={
    "board-games":'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 8h.1m7.9 0h.1M12 12h.1M8 16h.1m7.9 0h.1"/>',
    ps5:'<path d="M7 7h10a4 4 0 0 1 4 3l1 4a3 3 0 0 1-5 3l-2-2H9l-2 2a3 3 0 0 1-5-3l1-4a4 4 0 0 1 4-3Z"/><path d="M6 11h4m-2-2v4m7-1h.1m2.9-2h.1"/>',
    pool:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.1"/>',
    carrom:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 7h.1m9.9 0h.1M7 17h.1m9.9 0h.1"/><circle cx="12" cy="12" r="3"/>'
  };
  const cards=document.createElement("div");
  cards.className="booking-activities";
  const question=activityField.querySelector("label");
  question.id="booking-activity-question";
  question.textContent="What would you like to play?";
  cards.setAttribute("role","group");
  cards.setAttribute("aria-labelledby",question.id);
  for(const option of activitySelect.options){
    const id=option.value;
    const capacity=live.config.activities.find(item=>item.id===id)?.maxPartySize;
    if(!icons[id]||!Number.isInteger(capacity)) return;
    const button=document.createElement("button");
    button.type="button";
    button.dataset.activity=id;
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[id]+'</svg>';
    const name=document.createElement("span");
    name.textContent=option.textContent.replace(/ (table|booth)$/,"");
    const note=document.createElement("small");
    note.textContent="Up to "+capacity+" guests";
    name.append(note);
    button.append(name);
    button.addEventListener("click",()=>{
      if(activitySelect.value===id) return;
      activitySelect.value=id;
      activitySelect.dispatchEvent(new Event("change",{bubbles:true}));
    });
    cards.append(button);
  }
  question.removeAttribute("for");
  activitySelect.tabIndex=-1;
  activitySelect.setAttribute("aria-hidden","true");
  activitySelect.classList.add("booking-card-source");
  activityField.append(cards);
}
function addDateChoices(){
  const field=dateInput.closest(".field");
  const label=field.querySelector("label");
  const days=document.createElement("div");
  days.className="booking-days";
  days.setAttribute("role","group");
  days.setAttribute("aria-label","Upcoming dates");
  const now=ukNow();
  const first=new Date(dateInput.min+"T00:00:00");
  for(let offset=0;offset<9&&days.childElementCount<5;offset++){
    const date=new Date(first);
    date.setDate(first.getDate()+offset);
    const value=key(date);
    if(!inBookingWindow(value)||!availableStartHours(date,now).length) continue;
    const button=document.createElement("button");
    button.type="button";
    button.dataset.visitDay=value;
    const weekday=value===key(now)?"Today":date.toLocaleDateString("en-GB",{weekday:"short"});
    button.setAttribute("aria-label",weekday+" "+date.toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"}));
    const number=document.createElement("strong");
    number.textContent=date.getDate();
    button.append(weekday,number,date.toLocaleDateString("en-GB",{month:"short"}));
    button.addEventListener("click",()=>{
      if(dateInput.value===value) return;
      dateInput.value=value;
      dateInput.dispatchEvent(new Event("change",{bubbles:true}));
    });
    days.append(button);
  }
  if(!days.childElementCount) return;
  const entry=document.createElement("div");
  entry.className="booking-date-entry";
  const heading=document.createElement("strong");
  heading.textContent="When are you coming?";
  heading.className="booking-day-question";
  label.textContent="Visit date";
  entry.append(label,dateInput);
  field.prepend(heading,days,entry);
  const hint=document.getElementById("booking-date-hint");
  hint.textContent="Choose any available date. Closed on Tuesdays.";
  hint.classList.add("sr-only");
}
// The game finder knows the player count. Direct bookings still reserve a whole table.
function syncSeats(){
  maxTableRequestGuests=liveGuestLimit();
  sizeInput.value=String(players||maxTableRequestGuests);
  const hint=document.getElementById("booking-duration-hint");
  if(hint) hint.hidden=activitySelect.value!=="board-games";
  const original=activitySelect.value===initialActivity;
  for(const button of activityField.querySelectorAll("[data-activity]")){
    button.setAttribute("aria-pressed",String(button.dataset.activity===activitySelect.value));
  }
  for(const button of visitDetails.querySelectorAll("[data-visit-day]")){
    button.setAttribute("aria-pressed",String(button.dataset.visitDay===dateInput.value));
  }
  gameInput.disabled=!original||!preferredGame;
  document.getElementById("booking-game-field").hidden=gameInput.disabled;
  if(groupLink){
    const note=groupLink.parentElement;
    const cap="Up to "+maxTableRequestGuests+" guests per "+(activitySelect.value==="ps5"?"booth":"table")+". ";
    if(note.firstChild.nodeType===Node.TEXT_NODE) note.firstChild.textContent=cap;
    groupLink.textContent="Plan a larger visit";
    groupLink.href="group-bookings.html";
  }
}
function showGroupRoute(groupVisit){
  groupRoute.hidden=!groupVisit;
  plan.hidden=groupVisit;
  for(const field of [dateInput,timeSelect,durationSelect]) field.closest(".field").hidden=groupVisit;
  if(bookingCalendar) document.getElementById("booking-calendar").hidden=groupVisit||reviewing||live.done;
  if(!groupVisit) return;
  const title=activitySelect.selectedOptions[0].textContent;
  const selectedGame=gameInput.disabled?title:gameInput.value.trim()||title;
  const params=new URLSearchParams({type:"group",game:selectedGame,players:String(players)});
  groupRoute.querySelector("p").textContent=selectedGame+" for "+players+" players. Each "+
    (activitySelect.value==="ps5"?"booth":"table")+" seats up to "+maxTableRequestGuests+". Ask us about your group before booking.";
  groupRoute.querySelector("a").href="contact.html?"+params+"#enquiry-form";
  if(groupLink) groupLink.href=groupRoute.querySelector("a").href;
}
function showPaymentTerms(quote){
  clearTimeout(deadlineTimer);
  paymentTerms.replaceChildren();
  if(!quote||!reviewing) return;
  const venue=document.createElement("strong");
  venue.textContent="Pay at the café";
  paymentTerms.append(venue," · Cancel free any time before your start.");
  if(!live.prepay) return;
  const cutoff=Date.parse(quote.freeCancellationUntil);
  const remaining=cutoff-Date.now();
  const late=quote.freeCancellationAvailable===false||remaining<0;
  const rule=late?"Less than 24 hours to go. A refund is not guaranteed."
    :Number.isFinite(cutoff)?"Cancel by "+refundDeadline.format(cutoff)+" for a full refund."
    :"Cancel at least 24 hours before your start for a full refund.";
  const card=document.createElement("strong");
  card.textContent="Pay now";
  paymentTerms.append(document.createElement("br"),card," · Confirmed after successful payment. "+rule);
  // Keep the notice accurate if the guest is filling in details as the deadline passes.
  if(!late&&remaining>=0&&remaining<2147483000) deadlineTimer=setTimeout(()=>showPaymentTerms(quote),remaining+1);
}
function updatePlan(){
  if(live.done) return;
  syncSeats();
  const partySize=sizeInput.validity.valid?sizeInput.valueAsNumber:0;
  const groupVisit=partySize>maxTableRequestGuests;
  if(groupVisit) reviewing=false;
  const busy=form.getAttribute("aria-busy")==="true";
  showGroupRoute(groupVisit);
  visitDetails.hidden=reviewing||(groupVisit&&!live.on);
  contactDetails.hidden=!reviewing;
  contactDetails.disabled=!reviewing;
  if(!reviewing) dismissDuplicate();
  requestActions.hidden=!reviewing||live.on;
  liveActions.hidden=!reviewing||!live.on||Boolean(live.duplicate);
  reviewActions.hidden=reviewing||groupVisit;
  editActions.hidden=!reviewing;
  reviewButton.disabled=busy||live.pending;
  editButton.disabled=busy||live.busy;
  estimateRow.hidden=groupVisit;
  priceNote.hidden=groupVisit||!priceNote.textContent;
  seatingNote.hidden=partySize<5||groupVisit;
  stepLabel.textContent=groupVisit?"Group enquiry":reviewing?"Step 2 of 2 · Your details":"Step 1 of 2 · No account needed";
  submitBtn.disabled=!reviewing||groupVisit||!partySize||!timeSelect.value||!durationSelect.value||busy;

  const details=[];
  if(players&&!gameInput.disabled&&gameInput.value.trim()) details.push(gameInput.value.trim());
  if(players) details.push(players+(players===1?" player":" players"));
  // The picker selects a service night; the visit itself can start on the following calendar day.
  const visitDate=(live.on?londonDay(liveSlot()?.start):arrivalDateInput.value)||dateInput.value;
  if(visitDate) details.push(formatVisitDate(visitDate));
  if(timeSelect.value) details.push(timeSelect.value);
  if(durationSelect.value) details.push(durationSelect.value);
  planDetails.textContent=details.join(" · ")||"Your visit details will appear here.";

  const duration=durationSelect.value;
  if(live.on){
    // The total and the buttons come from the booking server's own price for this time and length.
    const quote=groupVisit?null:liveQuote();
    timeStatus.toggleAttribute("data-ready",Boolean(quote));
    activitySummary.textContent=quote?activitySelect.selectedOptions[0].textContent:"";
    estimateRow.hidden=groupVisit||!quote;
    document.getElementById("booking-estimate-label").textContent=quote&&live.prepay?"Pay at the café":"Total for your table";
    estimateAmount.textContent=quote?pounds.format(quote.base/100):"—";
    seatingNote.hidden=true;
    priceNote.classList.toggle("booking-online-total",Boolean(quote&&live.prepay));
    priceNote.textContent="";
    if(quote&&live.prepay){
      const online=document.createElement("strong");
      online.textContent=pounds.format(quote.amount/100);
      priceNote.append("Pay online ",online);
    }else if(!quote){
      priceNote.textContent="Choose a time and length to see the total.";
    }
    priceNote.hidden=groupVisit||!priceNote.textContent;
    payLaterButton.textContent=quote?"Book now · pay "+pounds.format(quote.base/100)+" at the café":"Book now and pay at the café";
    const prepay=quote&&live.prepay&&quote.amount<quote.base;
    payNowButton.hidden=!live.prepay;
    payNowButton.textContent=quote?"Pay now · "+pounds.format(quote.amount/100)+(prepay?" (save "+pounds.format((quote.base-quote.amount)/100)+")":""):"Pay now";
    showPaymentTerms(quote);
    payLaterButton.disabled=payNowButton.disabled=!quote||busy||live.busy;
    return;
  }
  if(groupVisit||!partySize||!duration){
    estimateAmount.textContent="—";
    return;
  }
  const total=tableHour*Number.parseInt(duration,10);
  estimateAmount.textContent=(duration==="4+ hours"?"From ":"")+"£"+total;
}
function reviewPlan(){
  if(live.pending) return;
  if(sizeInput.valueAsNumber>maxTableRequestGuests){
    updatePlan();
    return;
  }
  if(!dateInput.value){
    const calendar=document.getElementById("booking-calendar");
    if(calendar&&!calendar.hidden&&calendar.getClientRects().length){
      document.getElementById("booking-calendar-status").textContent="Choose a date to plan your visit.";
      const target=calendar.querySelector('[data-calendar-date][tabindex="0"]')
        ||calendar.querySelector('[data-calendar-month="1"]');
      target.focus();
      return;
    }
  }
  for(const field of [dateInput,timeSelect,durationSelect]){
    if(!field.reportValidity()) return;
  }
  if(!timeSelect.value||!durationSelect.value){
    dateInput.focus();
    return;
  }
  reviewing=true;
  statusEl.textContent="";
  updatePlan();
  document.getElementById("booking-name").focus();
}
reviewButton.addEventListener("click",reviewPlan);
editButton.addEventListener("click",()=>{
  reviewing=false;
  statusEl.textContent="";
  updatePlan();
  dateInput.focus();
});
function resetDuration(){
  durationSelect.disabled=true;
  durationSelect.innerHTML='<option value="">Choose a time first</option>';
}
function refreshDurations(){
  if(live.on){refreshLiveDurations();return}
  arrivalDateInput.value="";
  timeStatus.textContent="";
  const option=timeSelect.selectedOptions[0];
  const start=Number(option?.dataset.hour);
  const close=Number(option?.dataset.close);
  if(!Number.isFinite(start)||!Number.isFinite(close)){resetDuration();return}
  const remaining=close-start;
  durationSelect.innerHTML='<option value="">Choose duration</option>';
  [1,2,3].forEach(h=>{
    if(remaining>=h){
      const o=document.createElement("option");
      o.value=h+" hour"+(h>1?"s":"");
      o.textContent=o.value;
      durationSelect.appendChild(o);
    }
  });
  if(remaining>=4){
    const o=document.createElement("option");
    o.value="4+ hours";
    o.textContent="4+ hours";
    durationSelect.appendChild(o);
  }
  durationSelect.disabled=durationSelect.options.length<=1;
  const actualDate=new Date(dateInput.value+"T00:00:00");
  if(start>=24)actualDate.setDate(actualDate.getDate()+1);
  arrivalDateInput.value=key(actualDate);
}
function refreshLiveDurations(){
  arrivalDateInput.value="";
  timeStatus.textContent="";
  const slot=liveSlot();
  if(!slot){resetDuration();return}
  arrivalDateInput.value=londonDay(slot.start);
  durationSelect.innerHTML='<option value="">Choose duration</option>';
  for(const [hoursBooked,quote] of slot.durations){
    const o=document.createElement("option");
    o.value=hoursBooked+" hour"+(hoursBooked>1?"s":"");
    o.textContent=o.value+" · "+pounds.format(quote.base/100);
    durationSelect.appendChild(o);
  }
  durationSelect.disabled=false;
  showTableCount();
}
function showTableCount(){
  const slot=liveSlot();
  if(!slot) return;
  const quote=liveQuote();
  const arrivalNote=arrivalDateInput.value!==dateInput.value?" on "+formatVisitDate(arrivalDateInput.value):"";
  const arrival=slot.label+arrivalNote;
  timeStatus.textContent=quote
    ?quote.free+(quote.free===1?" table":" tables")+" free at "+arrival+" for "+durationSelect.value+"."
    :arrivalNote?"Arrival at "+arrival+".":"";
}
// Availability is grouped by service night. Customer summaries use the actual arrival date in London.
const londonCalendar=new Intl.DateTimeFormat("en-GB",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"Europe/London"});
function londonDay(start){
  const instant=new Date(start);
  if(Number.isNaN(instant.getTime()))return "";
  const parts={};
  for(const part of londonCalendar.formatToParts(instant))parts[part.type]=part.value;
  return parts.year+"-"+parts.month+"-"+parts.day;
}
function timeList(late){
  if(!late)return timeSelect;
  let group=timeSelect.querySelector("optgroup");
  if(!group){
    group=document.createElement("optgroup");
    group.label="After midnight";
    timeSelect.appendChild(group);
  }
  return group;
}
function plainTime(label){return String(label==null?"":label).replace(/\s*·\s*next day\s*$/i,"");}
// Offer up to two verified starts within two hours, without changing the guest's choice for them.
function showNearby(slots,previous,duration){
  const length=Number.parseInt(duration,10);
  const distance=slot=>Math.abs(Date.parse(slot.start)-Date.parse(previous));
  const suggestions=slots.filter(slot=>slot.start!==previous&&slot.durations.has(length)&&distance(slot)<=7200000)
    .sort((a,b)=>distance(a)-distance(b)).slice(0,2);
  if(!suggestions.length) return;
  const prompt=document.createElement("p");
  prompt.textContent="Other times for "+duration;
  nearby.replaceChildren(prompt);
  for(const slot of suggestions){
    const option=[...timeSelect.options].find(item=>item.dataset.start===slot.start);
    const button=document.createElement("button");
    button.type="button";
    button.textContent=option.textContent;
    button.addEventListener("click",()=>{
      option.selected=true;
      refreshLiveDurations();
      durationSelect.value=duration;
      showTableCount();
      nearby.hidden=true;
      statusEl.textContent="";
      updatePlan();
      reviewButton.focus();
    });
    nearby.append(button);
  }
  nearby.hidden=false;
}
// Ask the booking server which start times still have a free table, for one, two and three hours.
async function refreshLiveTimes(retry=false,conflict=false){
  const serial=++live.request;
  const previousStart=retry&&liveSlot()?.start;
  const previousDuration=durationSelect.value;
  nearby.hidden=true;
  if(!conflict) statusEl.textContent="";
  availabilityIssue.hidden=true;
  live.slots=new Map();
  live.key=null;
  arrivalDateInput.value="";
  resetDuration();
  timeSelect.disabled=true;
  syncSeats();
  const partySize=sizeInput.validity.valid?sizeInput.valueAsNumber:0;
  if(!dateInput.value||!partySize){
    timeSelect.innerHTML='<option value="">Choose a date first</option>';
    timeStatus.textContent="";
    return;
  }
  if(!inBookingWindow(dateInput.value)){
    timeSelect.innerHTML='<option value="">Choose an available date</option>';
    timeStatus.textContent=bookingWindowMessage();
    updatePlan();
    return;
  }
  if(partySize>liveGuestLimit()){
    timeSelect.innerHTML='<option value="">Group visit</option>';
    timeStatus.textContent="";
    return;
  }
  timeSelect.innerHTML='<option value="">Checking tables…</option>';
  timeStatus.textContent="Checking which tables are free…";
  updatePlan();
  const query="date="+encodeURIComponent(dateInput.value)+"&partySize="+partySize+"&activity="+encodeURIComponent(activitySelect.value);
  const answers=await Promise.allSettled([1,2,3].map(async length=>{
    const result=await liveFetch("/api/availability?"+query+"&duration="+length);
    if(!Array.isArray(result.slots)||!Number.isSafeInteger(result.amount)||!Number.isSafeInteger(result.baseAmount??result.amount)
      ||result.slots.some(slot=>!Number.isFinite(Date.parse(slot?.start))||!slot.label||!Number.isInteger(slot.tablesFree)||slot.tablesFree<1)){
      throw new Error("Incomplete availability");
    }
    return result;
  }));
  if(serial!==live.request) return;
  const missing=[];
  answers.forEach((answer,index)=>{
    if(answer.status!=="fulfilled"){
      missing.push(index+1);
      return;
    }
    const result=answer.value;
    for(const slot of result.slots){
      const entry=live.slots.get(slot.start)||{start:slot.start,label:plainTime(slot.label),durations:new Map()};
      entry.durations.set(index+1,{
        amount:result.amount,base:result.baseAmount??result.amount,free:slot.tablesFree,
        freeCancellationUntil:slot.freeCancellationUntil,freeCancellationAvailable:slot.freeCancellationAvailable
      });
      live.slots.set(slot.start,entry);
    }
  });
  // A missing duration is unknown, not sold out. Keep the other verified lengths bookable.
  const slots=[...live.slots.values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  if(missing.length){
    const error=answers[0].reason;
    issueText.textContent=missing.length===answers.length
      ?(error?.status===400?error.message:"We couldn’t check availability just now. Try again or call 07768 489048.")
      :"We couldn’t check "+missing.join("- or ")+"-hour visits. Other results are shown where available.";
    availabilityIssue.hidden=false;
  }
  timeSelect.innerHTML='<option value="">'+(slots.length?"Choose a time":missing.length?"Availability unknown":"No tables free")+'</option>';
  for(const slot of slots){
    const o=document.createElement("option");
    o.value=slot.label;
    o.dataset.start=slot.start;
    const nextDay=londonDay(slot.start)>dateInput.value;
    o.textContent=slot.label+(nextDay?" · next day":"");
    timeList(nextDay).appendChild(o);
    if(!conflict&&slot.start===previousStart) o.selected=true;
  }
  timeSelect.disabled=slots.length===0;
  timeStatus.textContent=slots.length||missing.length?"":"No tables are free on this date for your group. Please choose another date.";
  if(liveSlot()){
    refreshLiveDurations();
    if(liveSlot().durations.has(Number.parseInt(previousDuration,10))) durationSelect.value=previousDuration;
    showTableCount();
  }
  const length=Number.parseInt(previousDuration,10);
  if(previousStart&&length&&!liveQuote()&&!missing.includes(length)){
    showNearby(slots,previousStart,previousDuration);
  }
  updatePlan();
  if(retry) (!nearby.hidden?nearby:slots.length?timeSelect:missing.length?retryButton:dateInput).focus();
}
function refreshTimes(){
  if(live.on){void refreshLiveTimes();return}
  syncSeats();
  arrivalDateInput.value="";
  timeSelect.innerHTML="";
  resetDuration();
  if(players>maxTableRequestGuests){
    timeSelect.disabled=true;
    timeStatus.textContent="";
    return;
  }
  if(!dateInput.value){
    timeSelect.disabled=true;
    timeSelect.innerHTML='<option value="">Choose a date first</option>';
    timeStatus.textContent="";
    return;
  }
  if(!inBookingWindow(dateInput.value)){
    timeSelect.disabled=true;
    timeSelect.innerHTML='<option value="">Choose an available date</option>';
    timeStatus.textContent=bookingWindowMessage();
    return;
  }
  const selected=new Date(dateInput.value+"T00:00:00"),schedule=hours[selected.getDay()];
  if(!schedule){
    timeSelect.disabled=true;
    timeSelect.innerHTML='<option value="">Closed Tuesdays</option>';
    timeStatus.textContent="We’re closed on Tuesdays — please choose another date.";
    return;
  }
  timeStatus.textContent="";
  timeSelect.innerHTML='<option value="">Choose a time</option>';
  const now=ukNow();
  for(const t of availableStartHours(selected,now)){
    const o=document.createElement("option");
    o.value=labelTime(t);
    o.textContent=labelTime(t);
    o.dataset.hour=String(t);
    o.dataset.close=String(schedule[1]);
    timeList(t>=24).appendChild(o);
  }
  timeSelect.disabled=timeSelect.options.length<=1;
  if(timeSelect.disabled){
    timeStatus.textContent="No remaining booking times are available to request for today. Please choose another date.";
  }
}
const today=ukNow();
const previousDay=new Date(today);
previousDay.setDate(today.getDate()-1);
const previousSchedule=hours[previousDay.getDay()];
const currentHour=today.getHours()+today.getMinutes()/60;
const inLateNightSpillover=Boolean(previousSchedule&&previousSchedule[1]>24&&currentHour<(previousSchedule[1]-24));
dateInput.min=key(inLateNightSpillover?previousDay:today);

dateInput.addEventListener("change",()=>{
  reviewing=false;
  refreshTimes();
  updatePlan();
});
timeSelect.addEventListener("change",()=>{
  reviewing=false;
  nearby.hidden=true;
  statusEl.textContent="";
  refreshDurations();
  updatePlan();
});
sizeInput.addEventListener("input",()=>{
  reviewing=false;
  if(live.on) refreshTimes();
  updatePlan();
});
if(players) gameInput.addEventListener("change",updatePlan);
activitySelect.addEventListener("change",()=>{
  reviewing=false;
  refreshTimes();
  updatePlan();
});
function showConfirmation(booking){
  const panel=document.getElementById("booking-confirmed");
  const length=booking.duration+" hour"+(booking.duration>1?"s":"");
  const arrivalDate=londonDay(booking.start)||booking.date;
  document.getElementById("booking-confirmed-summary").textContent=formatVisitDate(arrivalDate)+" · "+plainTime(booking.label)+" · "+length;
  document.getElementById("booking-confirmed-reference").textContent=booking.reference;
  document.getElementById("booking-confirmed-payment").textContent="Pay "+pounds.format(booking.amount/100)+" at the café when you arrive. We hold your table for 15 minutes after your start time.";
  document.getElementById("booking-confirmed-calendar").href=apiBase+"/api/bookings/"+encodeURIComponent(booking.token)+"/calendar";
  document.getElementById("booking-confirmed-manage").href=apiBase+"/booking#booking="+encodeURIComponent(booking.token);
  live.done=true;
  form.hidden=true;
  stepLabel.textContent="Booking confirmed";
  document.querySelector(".booking-planner-intro")?.setAttribute("hidden","");
  panel.hidden=false;
  panel.focus();
}
const duplicatePanel=document.getElementById('booking-duplicate');
const continueDuplicate=document.getElementById('duplicate-continue');
function dismissDuplicate(){
  if(!live.duplicate) return;
  live.duplicate=null;
  duplicatePanel.hidden=true;
  liveActions.hidden=!reviewing||!live.on;
}
// Separate consent from the payment button so a double tap cannot reserve an extra table.
const duplicateIntent=document.getElementById('duplicate-intent');
form.addEventListener('input',event=>{if(event.target!==duplicateIntent) dismissDuplicate()});
duplicateIntent.addEventListener('change',()=>{continueDuplicate.disabled=!duplicateIntent.checked});
window.addEventListener('pagehide',dismissDuplicate);
document.getElementById('duplicate-back').addEventListener('click',()=>{
  const button=live.duplicate?.payment==='venue'?payLaterButton:payNowButton;
  dismissDuplicate();
  button.focus();
});
continueDuplicate.addEventListener('click',()=>{
  if(live.duplicate&&duplicateIntent.checked) void submitLive(live.duplicate.payment,live.duplicate);
});
async function submitLive(payment,approval=null){
  if(live.duplicate&&!approval){duplicatePanel.focus();return}
  if(live.busy||hpInput?.value||Date.now()-formStarted<800) return;
  const slot=liveSlot(),quote=liveQuote();
  if(!slot||!quote){reviewing=false;updatePlan();return}
  for(const id of ["booking-name","booking-phone","booking-email","booking-game","booking-message"]){
    if(!document.getElementById(id).reportValidity()) return;
  }
  // These details belong to the saved booking and staff diary, not a separate browser-sent email.
  const preferredGame=gameInput.disabled?"":gameInput.value.trim();
  const notes=document.getElementById("booking-message").value.trim();
  if(preferredGame.length>120||notes.length>1000){
    statusEl.textContent="Keep your preferred game to 120 characters and booking notes to 1,000 characters.";
    document.getElementById(notes.length>1000?"booking-message":"booking-game").focus();
    return;
  }
  const body={
    // Keep the service date with its canonical start timestamp for the server's availability checks.
    activity:activitySelect.value,date:dateInput.value,start:slot.start,duration:Number.parseInt(durationSelect.value,10),partySize:sizeInput.valueAsNumber,
    name:document.getElementById("booking-name").value.trim(),email:document.getElementById("booking-email").value.trim(),phone:document.getElementById("booking-phone").value.trim(),
    preferredGame,notes
  };
  if(payment==="venue") body.payment="venue";
  const fingerprint=JSON.stringify(body);
  if(live.key?.fingerprint!==fingerprint) live.key={fingerprint,value:crypto.randomUUID()};
  const key=live.key.value;
  dismissDuplicate();
  if(approval&&approval.key!==key){statusEl.textContent='Your visit has changed. Review the details before continuing.';return}
  live.busy=true;
  statusEl.textContent=payment==="venue"?"Booking your table…":"Taking you to payment…";
  updatePlan();
  try{
    const {booking}=await liveFetch("/api/bookings",{...body,idempotencyKey:key,additionalTableToken:approval?.token});
    if(payment==="venue"){
      if(booking.status!=="confirmed") throw new Error("We couldn’t confirm that table. Please try again.");
      try{window.dispatchEvent(new CustomEvent("site:conversion",{detail:{form:"booking"}}));}catch(_){}
      statusEl.textContent="";
      showConfirmation(booking);
      return;
    }
    if(!booking.checkoutUrl) throw new Error("Online payment isn’t available just now. You can book and pay at the café instead.");
    location.href=new URL(booking.checkoutUrl,apiBase+"/").href;
  }catch(error){
    if(error.additionalTableToken&&reviewing){
      duplicateIntent.checked=false;
      continueDuplicate.disabled=true;
      live.duplicate={payment,token:error.additionalTableToken,key};
      statusEl.textContent='';
      continueDuplicate.textContent=payment==='venue'
        ? 'Extra table · pay '+pounds.format(quote.base/100)+' at café'
        : 'Extra table · pay '+pounds.format(quote.amount/100)+' now';
      liveActions.hidden=true;
      duplicatePanel.hidden=false;
      duplicatePanel.focus();
      return;
    }
    statusEl.textContent=error.status===429?"Too many attempts. Please wait a moment and try again.":error.message;
    if(error.status===409&&/time is no longer available|arrival is too soon/i.test(error.message)){
      // A timing conflict needs a fresh quote. Other 409s may concern an existing payment.
      reviewing=false;
      void refreshLiveTimes(true,true);
    }
  }finally{
    live.busy=false;
    updatePlan();
  }
}
payLaterButton.addEventListener("click",()=>void submitLive("venue"));
payNowButton.addEventListener("click",()=>void submitLive("online"));
durationSelect.addEventListener("change",()=>{
  reviewing=false;
  nearby.hidden=true;
  statusEl.textContent="";
  if(live.on) showTableCount();
  updatePlan();
});
form.addEventListener("submit",async e=>{
  e.preventDefault();
  if(!reviewing){
    reviewPlan();
    return;
  }
  // With live bookings on, pressing Enter books the table and pays at the café; it never sends a request.
  if(live.on){
    void submitLive("venue");
    return;
  }
  if(hpInput?.value || Date.now()-formStarted<800) return;
  if(sizeInput.valueAsNumber>maxTableRequestGuests || !timeSelect.value || !durationSelect.value || !form.reportValidity()) return;
  if(form.getAttribute("aria-busy")==="true") return;
  form.setAttribute("aria-busy","true");
  const previous=submitBtn.textContent;
  submitBtn.disabled=true;
  submitBtn.textContent="Sending…";
  statusEl.textContent="Sending your booking request…";
  try{
    const payload = new FormData(form);
    const arrivalDate=arrivalDateInput.value||dateInput.value;
    if(arrivalDate!==dateInput.value) payload.set("Booking night",dateInput.value);
    payload.set("Date",arrivalDate);
    payload.delete("Actual arrival date");
    for (const [field, value] of Array.from(payload)) {
      if (value === "") payload.delete(field);
    }
    const response=await fetch(form.action,{method:"POST",body:payload,signal:AbortSignal.timeout(20000)});
    const data=await response.json().catch(()=>null);
    if(!response.ok || data?.success!==true) throw new Error("Submission failed");
    try{window.dispatchEvent(new CustomEvent("site:conversion",{detail:{form:"booking"}}));}catch(_){}
    try{sessionStorage.setItem("tbgc_form_receipt",JSON.stringify({form:form.id==="booking-form"?"booking":"enquiry",time:Date.now()}))}catch(_){}
    location.href="booking-thanks.html";
  }catch(_){
    statusEl.textContent="We couldn’t send your request just now. Please try again, call 07768 489048, or use the contact page.";
    form.removeAttribute("aria-busy");
    submitBtn.textContent=previous;
    updatePlan();
  }
});
refreshTimes();
updatePlan();
if(apiBase){
  reviewActions.querySelector(".form-note")?.replaceChildren("Checking live booking options…");
  liveFetch("/api/config").then(config=>{
    if(!Array.isArray(config.activities)||config.payAtVenue!==true) return;
    live.on=true;
    live.config=config;
    if(/^\d{4}-\d{2}-\d{2}$/.test(config.minDate||"")) dateInput.min=config.minDate;
    if(/^\d{4}-\d{2}-\d{2}$/.test(config.maxDate||"")) dateInput.max=config.maxDate;
    if(dateInput.value&&!inBookingWindow(dateInput.value)) dateInput.value="";
    bookingCalendar?.refresh();
    // Paying now by card appears only once the booking server says it takes card payments.
    live.prepay=config.features?.prepay===true||form.dataset.bookingPrepay==="test";
    activitySelect.disabled=false;
    activityField.hidden=false;
    addActivityChoices();
    addDateChoices();
    document.querySelector(".booking-planner-intro")?.replaceChildren("Check times and see the total before you book.");
    const saving=Number.isInteger(config.prepayDiscountPercent)&&config.prepayDiscountPercent>0?" and save "+config.prepayDiscountPercent+"%":"";
    const example=document.getElementById('table-example');
    if(example && live.prepay && Number.isInteger(config.prepayDiscountPercent) && config.prepayDiscountPercent>0 && config.prepayDiscountPercent<100){
      const paid=(1600-Math.round(16*config.prepayDiscountPercent))/100;
      example.textContent="Four people, two hours. £16 or "+pounds.format(paid)+" prepaid";
    }
    document.querySelector(".booking-intro")?.replaceChildren(live.prepay
      ?"Reserve now and pay at the café, or pay online"+saving+"."
      :"Reserve your table now and pay at the café when you arrive.");
    reviewActions.querySelector(".form-note")?.replaceChildren(live.prepay
      ?"Choose how to pay on the next step."
      :"Pay at the café when you arrive.");
    const liveNote=document.getElementById("booking-live-note");
    if(liveNote?.firstChild) liveNote.firstChild.textContent="By booking, you acknowledge our ";
    reviewing=false;
    refreshTimes();
    updatePlan();
  }).catch(()=>{}).finally(()=>{
    live.pending=false;
    if(!live.on){
      reviewActions.querySelector(".form-note")?.replaceChildren("We can’t check live tables. Send a request and wait for our reply before visiting.");
    }
    updatePlan();
  });
}
bookingCalendar=window.setupCafeCalendar?.({
  calendar:document.getElementById("booking-calendar"),
  dateInput,
  isDateAvailable:(date,now)=>availableStartHours(date,now).length>0
});
// The desktop calendar sits alongside the planner instead of pushing choices below it.
if(bookingCalendar){
  document.querySelector(".booking-copy")?.append(document.getElementById("booking-calendar"));
  document.getElementById("booking-calendar").hidden=players>maxTableRequestGuests;
}
// The phone and email fallback remains available if scripts are blocked or fail to initialise.
form.hidden=false;
document.getElementById("booking-help-offline")?.setAttribute("hidden","");

})();
