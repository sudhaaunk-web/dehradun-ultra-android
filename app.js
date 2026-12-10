"use strict";
const $ = id => document.getElementById(id);
const day = 86400000;
const race = "2027-03-14";
const key = "dehradun50k-v1";
const days = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const types = ["Rest","Intervals","Strength","Easy run","Threshold","Long run","Race"];
const defaults = [0,1,2,3,0,4,5];
const screens = [
  {path:"plan",label:"Plan",title:"Weekly plan"},
  {path:"log",label:"Log",title:"Workout log"},
  {path:"progress",label:"Progress",title:"Training progress"},
  {path:"recovery",label:"Recovery",title:"Recovery"},
  {path:"taper",label:"Taper",title:"Taper"},
  {path:"race",label:"Race",title:"Race day"},
  {path:"settings",title:"Settings"}
];
const checks = ["Confirm 50K start time, cutoff and any intermediate gates with Thrill Zone","Confirm bib pickup and travel to Hotel JSR Inn","Review the latest route and aid station locations","Pack tested shoes, socks, vest and anti-chafe supplies","Pack tested fuel, fluids and backup supplies","Charge watch and plan elapsed-time alerts","Set a climb, descent and aid-stop strategy"];
const empty = () => ({workouts:[],weeks:{},schedule:[...defaults],second:"none",cutoff:540,pace:"9:30",stops:20,checks:[]});
let data;
try { data = JSON.parse(localStorage.getItem(key)) || empty(); } catch { data = empty(); }

const iso = ms => new Date(ms).toISOString().slice(0,10);
const today = () => new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const add = (date,n) => iso(Date.parse(date)+n*day);
const diff = (a,b) => Math.round((Date.parse(a)-Date.parse(b))/day);
const monday = date => add(date,-((new Date(date).getUTCDay()+6)%7));
const pretty = date => new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(date));
const sorted = rows => [...rows].sort((a,b)=>b.date.localeCompare(a.date)||String(b.id).localeCompare(String(a.id)));
const escapeCodes = {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
const esc = value => String(value??"").replace(/[&<>"']/g,c=>escapeCodes[c]);
const n = value => Number(value)||0;
const round = value => Math.round(value*10)/10;
const paceSeconds = value => {
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(value||"");
  return match ? Number(match[1])*60+Number(match[2]) : 0;
};
const clock = value => {
  const minutes = Math.round(Math.abs(value));
  return `${Math.floor(minutes/60)}h ${String(minutes%60).padStart(2,"0")}m`;
};
const raceWeek = monday(race);
let week = monday(today());
const currentScreen = () => Math.max(0,screens.findIndex(screen=>"#"+screen.path===location.hash));
let tab = currentScreen();

function save() { localStorage.setItem(key,JSON.stringify(data)); render(); }
const rowsFor = date => sorted(data.workouts.filter(row=>monday(row.date)===date));
function summary(date) {
  const rows = rowsFor(date);
  const info = data.weeks[date]||{};
  const runs = rows.filter(row=>n(row.km)>0);
  const long = Math.max(n(info.long),...rows.filter(row=>row.type===5).map(row=>n(row.km)));
  return {rows, info, long, volume:info.mileage!==undefined&&info.mileage!==""?n(info.mileage):round(runs.reduce((total,row)=>total+n(row.km),0)),strength:rows.filter(row=>row.type===2).length};
}
function assessment(date) {
  const boundary = date>today()?today():add(date,6)<today()?add(date,6):today();
  const records = sorted(data.workouts.filter(row=>row.date<=boundary));
  const checkDate = Object.keys(data.weeks).filter(d=>d<=monday(boundary)).sort().at(-1);
  const check = data.weeks[checkDate]||{};
  const workoutSignals = ["symptom","recovery"].map(field=>records.find(row=>row[field]&&row[field]!=="Unknown"));
  const checkDay = check.date||checkDate;
  const signals = [checkDay?{...check,date:checkDay}:null,...workoutSignals].filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date));
  const pain = signals.find(signal=>signal.symptom&&signal.symptom!=="Unknown");
  const recovery = signals.find(signal=>signal.recovery&&signal.recovery!=="Unknown");
  const prior = [...new Set([...Object.keys(data.weeks),...records.map(row=>monday(row.date))])].filter(d=>d<date).sort().reverse().map(summary);
  const baseline = prior.find(item=>item.volume>0||item.info.mileage==="0");
  const long = prior.find(item=>item.long>0);
  const priorRuns = records.filter(row=>row.date<date&&n(row.km)>0);
  const recentLong = priorRuns.find(row=>row.type===5);
  const daysTo = diff(race,date);
  const taper = daysTo<=20 && daysTo>=0;
  if (pain?.symptom==="Pain") return {mode:"Pause running", reason:"Your latest symptom report records pain. Pause running and loaded strength. Seek assessment for severe, persistent or worsening symptoms.",halt:true};
  const stale = !pain||!recovery||diff(boundary,pain.date)>10||diff(boundary,recovery.date)>10;
  const latestRun = records.find(row=>n(row.km)>0);
  const hardLong = recentLong?.effort==="Hard" && diff(boundary,recentLong.date)<=14;
  const reduced = pain?.symptom==="Sore"||recovery?.recovery==="Poor"||hardLong;
  const fresh = !stale&&!reduced&&recovery?.recovery==="Good";
  const baseDate = baseline?.rows[0]?.date||baseline?.info.date;
  const trusted = baseDate&&diff(date,baseDate)<=21;
  let factor = 1;
  if (taper) factor = daysTo<=6 ? 0.4 : daysTo<=13 ? 0.6 : 0.75;
  if (reduced) factor = Math.min(factor,0.7);
  return {
    mode: reduced?"Reduce load":taper?"Taper":fresh&&trusted?"Hold recent load":"Establish baseline",
    reason: reduced?"Recent soreness, poor recovery or a hard long run calls for shorter easy sessions and less strength.":taper?"Reduce training volume before race day. Suggested mileage excludes the 50K.":fresh&&trusted?"Targets repeat recent completed work. Increase only after you review how that load felt.":"Log a recent week and check in on symptoms and recovery before adding distance or intensity.",
    volume:trusted?round(baseline.volume*factor):null,
    long:trusted&&long&&baseline.long===long.long?round(Math.min(long.long,baseline.volume)*factor):null,
    easy:!fresh||reduced||!trusted||taper,
    strength:fresh&&trusted&&!taper,
    latestRun
  };
}
function metric(label,value,sub) {
  return `<article class="card"><small>${label}</small><strong class="metric">${value}</strong><small>${sub}</small></article>`;
}
const card = (title,body)=>`<section class="card"><h3>${title}</h3>${body}</section>`;
const flag = plan=>`<section class="card flag ${plan.easy||plan.halt?"caution":""}"><h3>${plan.mode}</h3><p>${plan.reason}</p></section>`;
function table(head,rows) {
  return `<div class="table"><table><thead><tr>${head.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map(cells=>`<tr>${cells.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function planView(current,plan) {
  const descriptions = ["Rest and recover.","Warm up, then run 4 × 2 min at controlled effort with easy jog recoveries. Cool down.","Strength A · controlled split squat or reverse lunge, hinge, calf raises and core.","Conversational effort. Use a flatter road if your legs feel heavy.","Warm up, then run 2 × 8 min at comfortably hard effort with 3 min easy. Cool down.","Easy time on feet. Rehearse fueling and walking steep climbs.","50 km on Kimadi Road."];
  let todayCard = "";
  const rows = days.map((label,i)=>{
    const date = add(week,i);
    const scheduled = date===race&& !plan.halt ? 6 : data.schedule[i];
    let title = types[scheduled];
    let note = descriptions[scheduled];
    if(date>race) { title="Recovery"; note="Review race recovery before resuming training."; }
    else if(plan.halt) { title="Rest"; note="Running and loaded strength paused."; }
    else if(plan.easy&&[1,4].includes(scheduled)) { title="Easy run or rest"; note="Keep it short and conversational if comfortable."; }
    else if(scheduled===2&&!plan.strength) { title="Rest or light mobility"; note="Leave loaded strength out this week."; }
    else if(scheduled===5) { note = plan.long===null?"Set a comfortable distance after logging a recent long run.":`Up to ${plan.long} km if recovered. ${note}`; }
    if(data.second===String(i)&&plan.strength&&scheduled===3&&data.schedule.filter(type=>type===2).length<2&&date<race) note += " Optional Strength B · light step-ups, calf raises and core if recovered.";
    const logged = current.rows.filter(row=>row.date===date);
    const disabled = date>today()?"disabled":"";
    const action = logged.length?`${logged.length} logged <button class="quiet" data-action="log" data-date="${date}" data-type="${scheduled}">Add</button>`:`<button class="quiet" data-action="log" data-date="${date}" data-type="${scheduled}" ${disabled}>Log</button>`;
    if(date===today()) {
      const label = logged.length ? "Log another workout" : "Log today's workout";
      todayCard = `<section class="card today-card"><small>Today · ${pretty(date)}</small><h2>${title}</h2><p>${note}</p><div class="actions"><button data-action="log" data-date="${date}" data-type="${scheduled}">${label}</button>${logged.length?`<small>${logged.length} logged today</small>`:""}</div></section>`;
    }
    return `<li class="schedule-day ${date===today()?"is-today":""}"><div><strong>${label}</strong><br><small>${pretty(date)}</small></div><div><strong>${title}</strong><p>${note}</p></div><div class="day-action">${action}</div></li>`;
  });
  const observed = plan.latestRun;
  const latest = observed ? card("Latest logged run",`<p>${pretty(observed.date)} · ${esc(observed.km)} km${observed.pace?" · "+esc(observed.pace)+"/km":""}${observed.hr?" · "+esc(observed.hr)+" bpm":""} · ${esc(observed.effort)} effort</p>`) : "";
  return todayCard+flag(plan)+`<div class="two">`+card("Training schedule",`<ol class="schedule-list">${rows.join("")}</ol>`)+
    "<aside>"+latest+card("Road and hills",`<ul class="list"><li>Build on rolling paved roads before adding sustained climbs similar to Kimadi Road.</li><li>Keep effort steady uphill and practice purposeful walking on steeper grades.</li><li>Ease into descents with short, controlled steps. Keep downhill work light when sore.</li><li>Use either Tuesday intervals or short uphill reps when recovered. If Sunday is hilly, keep Saturday easy.</li></ul><a href="https://www.thrillzone.in/dehradun-ultra-run.html">Thrill Zone race page</a>`)+"</aside></div>";
}
function summaryView(current) {
  const sessions = current.rows.map(row=>{
    const stats = [row.km?`${esc(row.km)} km`:"",row.pace?`${esc(row.pace)} /km`:"",row.hr?`${esc(row.hr)} bpm`:""].filter(Boolean);
    const signals = [row.effort,row.symptom,row.recovery].filter(value=>value&&value!=="Unknown");
    return `<li class="workout-row"><div><small>${pretty(row.date)}</small><h4>${types[row.type]}</h4>${stats.length?`<p class="workout-stats">${stats.join(" · ")}</p>`:""}${signals.length?`<p class="muted">${signals.map(esc).join(" · ")}</p>`:""}${row.notes?`<p class="workout-notes">${esc(row.notes)}</p>`:""}</div><button class="quiet" data-action="edit" data-id="${esc(row.id)}" aria-label="Edit ${types[row.type]} on ${pretty(row.date)}">Edit</button></li>`;
  });
  return card("Completed sessions",sessions.length?`<ul class="workout-list">${sessions.join("")}</ul>`:'<p class="muted">Nothing logged for this week yet.</p>')+
    card("Weekly check-in",`<p>${esc(current.info.readiness)||"No readiness update for this week."}</p><p class="muted">${current.info.mileage!==undefined&&current.info.mileage!==""?"Mileage uses your manual weekly total.":"Mileage is calculated from logged workouts."}</p><div class="actions"><button data-action="check">Edit weekly check-in</button></div>`);
}
const chartMetrics = [
  {key:"mileage",label:"Mileage",title:"Weekly mileage",unit:"km"},
  {key:"long",label:"Long runs",title:"Long-run distance",unit:"km"},
  {key:"pace",label:"Pace",title:"Moving pace",unit:"/km"},
  {key:"hr",label:"Heart rate",title:"Average heart rate",unit:"bpm"}
];
let chartMetric = chartMetrics[0];
let chartWeeks = 8;
let chartSelection = null;

function chartValues(longRuns, start, end) {
  if(chartMetric.key==="mileage") {
    return Array.from({length:chartWeeks},(_,index)=>{
      const date=add(start,index*7);
      const item=summary(date);
      const hasReportedMileage=item.info.mileage!==undefined&&item.info.mileage!=="";
      const hasRun=item.rows.some(row=>n(row.km)>0);
      return {date,value:hasReportedMileage||hasRun?item.volume:null,label:date===monday(end)?"Current week":"Week total"};
    });
  }
  const isLong=chartMetric.key==="long";
  const source=isLong?longRuns:data.workouts;
  return source.filter(row=>row.date>=start&&row.date<=end&&(isLong||n(row.km)>0)).map(row=>({
    date:row.date,
    value:isLong?n(row.km):chartMetric.key==="pace"?paceSeconds(row.pace):n(row.hr),
    label:row.source||types[row.type]
  })).filter(point=>point.value>0).sort((a,b)=>a.date.localeCompare(b.date));
}

function chartNumber(value) {
  if(chartMetric.key!=="pace") return String(round(value));
  const seconds=Math.round(value);
  return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}`;
}
function chartValue(value) {
  return chartNumber(value)+(chartMetric.key==="pace"?"/km":" "+chartMetric.unit);
}

function chartGraphic(points,start,end,selected) {
  const values=points.filter(point=>point.value!==null).map(point=>point.value);
  const high=Math.max(...values), low=Math.min(...values);
  const distance=chartMetric.unit==="km";
  const rawStep=(distance?high:high-low)/4;
  const steps=distance?[1,2,5,10,20,25,50,100,200,500]:chartMetric.key==="pace"?[5,10,15,30,60,120,300,600,1800]:[5,10,15,20,30,50,100];
  const step=steps.find(value=>value>=rawStep)||steps.at(-1);
  const floor=distance?0:Math.max(0,Math.min(Math.floor(low/step)*step,Math.ceil(high/step)*step-4*step));
  const top=18,bottom=174,left=42,right=340;
  const y=value=>bottom-(value-floor)/(step*4)*(bottom-top);
  const x=date=>left+diff(date,start)/Math.max(1,diff(end,start))*(right-left);
  const grid=Array.from({length:5},(_,i)=>{
    const value=floor+i*step;
    return `<line class="chart-grid" x1="${left}" y1="${y(value)}" x2="${right}" y2="${y(value)}"/><text x="${left-7}" y="${y(value)+4}" text-anchor="end">${chartNumber(value)}</text>`;
  }).join("");
  const dates=Array.from({length:4},(_,i)=>add(start,Math.round(diff(end,start)*i/3)));
  const axis=dates.map((date,i)=>`<text x="${x(date)}" y="200" text-anchor="${i===0?"start":i===3?"end":"middle"}">${pretty(date)}</text>`).join("");
  const line=points.map((point,i)=>point.value===null?"":`${i&&points[i-1].value!==null?"L":"M"} ${x(point.date)} ${y(point.value)}`).join(" ");
  const dots=points.map((point,i)=>point.value===null?"":`<g data-chart-point="${i}"><circle class="chart-hit" cx="${x(point.date)}" cy="${y(point.value)}" r="12"/><circle class="chart-point${selected===i?" selected":""}" cx="${x(point.date)}" cy="${y(point.value)}" r="${selected===i?5:3.5}"/></g>`).join("");
  return `<svg class="trend-chart" viewBox="0 0 360 208" aria-hidden="true">${grid}${axis}<line class="chart-guide" x1="${x(points[selected].date)}" x2="${x(points[selected].date)}" y1="${top}" y2="${bottom}"/><path class="chart-line" d="${line}"/>${dots}</svg>`;
}

function trendCard(longRuns) {
  const end=today();
  const start=add(monday(end),(1-chartWeeks)*7);
  const points=chartValues(longRuns,start,end);
  const available=points.map((point,index)=>point.value===null?null:index).filter(index=>index!==null);
  const selected=available.includes(chartSelection)?chartSelection:available.at(-1);
  const controls=`<div class="trend-controls"><div class="segments" role="group" aria-label="Chart metric">${chartMetrics.map(metric=>`<button type="button" data-chart-metric="${metric.key}" aria-pressed="${chartMetric===metric}">${metric.label}</button>`).join("")}</div><label class="range-select">Range<select id="chartRange">${[4,8,12].map(weeks=>`<option value="${weeks}" ${chartWeeks===weeks?"selected":""}>${weeks} weeks</option>`).join("")}</select></label></div>`;
  const title=`<h2>${chartMetric.title}</h2>`;
  if(selected===undefined) {
    return `<section class="card trend-card">${controls}${title}<div class="chart-empty"><p>No ${chartMetric.label.toLowerCase()} recorded in this range.</p><small>Log a workout or choose another metric or date range.</small></div></section>`;
  }
  const point=points[selected];
  const first=points[available[0]];
  const latest=points[available.at(-1)];
  const change=round(latest.value-first.value);
  const changeLabel=available.length<2?"—":change===0?chartValue(0):`${change<0?"−":"+"}${chartValue(Math.abs(change))}`;
  const options=available.map(index=>`<option value="${index}" ${index===selected?"selected":""}>${pretty(points[index].date)} · ${esc(points[index].label)} · ${chartValue(points[index].value)}</option>`).join("");
  return `<section class="card trend-card">${controls}${title}<div class="chart-readout" aria-live="polite"><div><small>Selected · ${pretty(point.date)}</small><strong>${chartValue(point.value)}</strong></div><div><small>First recorded</small><strong>${chartValue(first.value)}</strong></div><div><small>Change to latest</small><strong>${changeLabel}</strong></div></div>
    ${chartGraphic(points,start,end,selected)}
    <label class="point-picker">Inspect a point<select id="chartPoint">${options}</select></label>
    ${chartMetric.key==="mileage"?'<small class="chart-note">Unreported weeks appear as gaps. The current week is in progress.</small>':""}
    </section>`;
}

function longRuns() {
  const workouts = sorted(data.workouts.filter(row=>row.type===5&&n(row.km)>0));
  const manual = Object.entries(data.weeks)
    .filter(([date,item])=>n(item.long)>0&&!workouts.some(row=>monday(row.date)===date&&n(row.km)===n(item.long)))
    .map(([date,item])=>({date:item.date||date,km:item.long,source:"Weekly check-in"}));
  return sorted([...workouts,...manual]);
}
function longView() {
  const rows=longRuns();
  const max = Math.max(1,...rows.map(row=>n(row.km)));
  const overview = rows.length ? `<div class="grid progress-metrics">${metric("Latest long run",`${round(n(rows[0].km))} km`,pretty(rows[0].date))}${metric("Longest recorded",`${round(Math.max(...rows.map(row=>n(row.km))))} km`,"Across your training log")}</div>` : "";
  return `<div id="trendPanel">${trendCard(rows)}</div>`+overview+card("Long-run history",rows.length?table(["Date","Distance","Moving pace","Avg HR","Effort / source"],rows.map(row=>[pretty(row.date),`${esc(row.km)} km<div class="bar" aria-hidden="true"><span style="width:${100*n(row.km)/max}%"></span></div>`,esc(row.pace)||"—",esc(row.hr)||"—",esc(row.source||row.effort)])):'<p class="muted">Log a long run or enter a long-run distance in a weekly check-in.</p>')+
  card("What to record",'<p>Note time on feet, climb and descent effort, walk breaks, fuel tolerance and how you feel the next day.</p>');
}
function recoveryView(plan) {
  const recent = sorted([...data.workouts,...Object.entries(data.weeks).map(([date,item])=>({...item,date:item.date||date,notes:item.readiness}))]).filter(row=>row.symptom&&row.symptom!=="Unknown"||row.recovery&&row.recovery!=="Unknown");
  return flag(plan)+card("Recovery history",recent.length?table(["Date","Symptoms","Recovery","Notes"],recent.slice(0,20).map(row=>[pretty(row.date),esc(row.symptom),esc(row.recovery),esc(row.notes)])):'<p class="muted">Record symptoms and recovery in a workout or weekly check-in.</p>')+
  card("Running with symptoms",'<p>Pause running while you have pain. Seek medical advice for sharp or worsening pain, persistent symptoms or swelling.</p><p><a href="https://www.nhs.uk/live-well/exercise/knee-pain-and-other-running-injuries/">NHS running injury guidance</a></p>');
}
function taperView() {
  return card("Taper calendar",table(["Week","Suggested ceiling","Focus"],[
    ["22–28 Feb","75% of a recent completed week","Shorten the long run. Keep optional strength light."],
    ["1–7 Mar","60% of a recent completed week","Trim climbing and downhill load. Review your fueling and kit."],
    ["8–14 Mar","40% of a recent completed week, excluding the race","Keep pre-race runs short and easy. Skip hard sessions and heavy lifting."]
  ]))+card("Adjust to your recovery","<p>These are planning ceilings. The weekly plan uses logged mileage and recovery to lower or pause training when needed. A missed week calls for a fresh check-in before resuming.</p>");
}
function raceView() {
  const cutoff = n(data.cutoff);
  const latestLong = sorted(data.workouts.filter(row=>row.type===5&&n(row.km)>0&&row.date<=today()))[0];
  const moving = 50*paceSeconds(data.pace)/60;
  const elapsed = moving+n(data.stops);
  const margin = cutoff-elapsed;
  const maxPace = Math.floor(cutoff*60/50);
  const maxLabel = `${Math.floor(maxPace/60)}:${String(maxPace%60).padStart(2,"0")}/km`;
  return `<div class="grid">${metric("Cutoff",clock(cutoff),`${maxLabel} average elapsed pace`)}${metric("Estimated finish",clock(elapsed),"50 km moving time + planned stops")}${metric("Cutoff margin",clock(margin),margin>=0?"Inside your selected cutoff":"Over your selected cutoff")}</div>`+
  card("Cutoff calculator",`<p>Thrill Zone lists 9 hours. The registration listing shows 8.5 hours. Confirm the final cutoff and intermediate gates before race day.</p><p><a href="https://www.thrillzone.in/dehradun-ultra-run.html">Organizer</a> · <a href="https://www.spinandstride.com/event-details.php?id=72">Registration listing</a></p><p>Use an all-course moving pace that includes slower climbs and planned walking. This calculator shows a scenario based on your inputs.</p><div class="actions"><button data-action="race">Edit cutoff and pace</button></div>`)+
  card("Training evidence",latestLong?`<p>Latest logged long run: ${esc(latestLong.km)} km on ${pretty(latestLong.date)}${latestLong.pace?" at "+esc(latestLong.pace)+"/km moving pace":""}, ${esc(latestLong.effort).toLowerCase()} effort.</p><p class="muted">Use comparable rolling-road outings to refine your pace and stops.</p>`:'<p class="muted">Log a long run to see recent distance, pace and effort beside your cutoff estimate.</p>')+
  card("Race-day checklist",checks.map((item,i)=>`<label class="check"><input type="checkbox" data-check="${i}" ${data.checks.includes(i)?"checked":""}> ${item}</label>`).join(""));
}
function render() {
  const screen = screens[tab];
  document.title = screen.title+" | Dehradun Ultra 50K";
  for (const link of $("tabs").children) {
    if(link.hash==="#"+screen.path) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  }
  $("settings").hidden = screen.path!=="settings";
  const current = summary(week);
  const plan = assessment(week);
  const weekControl = tab<2?`<div class="actions"><button class="quiet" data-action="prev">Previous week</button><label>Week of <input id="pick" type="date" value="${week}"></label><button class="quiet" data-action="next">Next week</button></div>`:"";
  const actions = tab<2?`<div class="actions"><button class="quiet" data-action="check">Weekly check-in</button>${tab===0?'<button class="quiet" data-action="schedule">Edit schedule</button>':""}</div>`:"";
  const header = `<div class="toolbar"><h1 id="screenTitle" tabindex="-1">${screen.title}${tab<2?` · ${pretty(week)}–${pretty(add(week,6))}`:""}</h1>${weekControl}${actions}</div>`;
  const metrics = `<div class="grid">${metric("Weekly mileage",`${current.volume} km`,plan.halt?"Training paused":plan.volume===null?"Awaiting a recent baseline":`Suggested ceiling ${plan.volume} km`)}${metric("Long run",`${current.long} km`,"Farthest logged this week")}${metric("Strength",current.strength,"Sessions logged this week")}${metric("Race readiness",esc(current.info.rating||"Unrated"),"Weekly self-assessment")}</div>`;
  const contents = [()=>planView(current,plan),()=>metrics+summaryView(current),longView,()=>recoveryView(assessment(monday(today()))),taperView,
    ()=>card("Dehradun Ultra 50K",`<p>14 March 2027 · Kimadi Road, Dehradun</p><p>${diff(race,today())>0?diff(race,today())+" days to race":diff(race,today())===0?"Race day":"Race date has passed"}</p>`)+raceView(),
    ()=>""];
  $("view").innerHTML = header+contents[tab]();
}
const recoveryValues = ["Unknown","Good","Fair","Poor"];
const symptomValues = ["Unknown","Clear","Sore","Pain"];
const effortValues = ["Unknown","Easy","Moderate","Hard"];
const ratings = ["Unrated","Building","On track","Needs adjustment","Ready"];
const select = (name,label,choices,value) => `<label>${label}<select name="${name}">${choices.map(choice=>{
  const [id,text] = Array.isArray(choice)?choice:[choice,choice];
  return `<option value="${esc(id)}" ${String(id)===String(value)?"selected":""}>${esc(text)}</option>`;
}).join("")}</select></label>`;
const field = (name,label,value,attrs="")=>`<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const note = (name,label,value)=>`<label class="wide">${label}<textarea name="${name}" maxlength="3000">${esc(value)}</textarea></label>`;
const numeric = (min,max,step=1)=>`type="number" min="${min}" max="${max}" step="${step}"`;
const paceInput = 'pattern="[0-9]{1,2}:[0-5][0-9]" placeholder="MM:SS"';
const symptoms = item=>select("symptom","Symptoms",symptomValues,item.symptom)+select("recovery","Recovery",recoveryValues,item.recovery);
function form(title, fields, submit, extra="", saveLabel="Save") {
  $("editor").innerHTML = `<h2 id="editorTitle">${title}</h2><div class="fields">${fields}</div><div class="actions"><button type="submit">${saveLabel}</button><button type="button" data-action="close" class="quiet">Cancel</button>${extra}</div>`;
  $("editor").onsubmit = event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if(submit(values)===false) return;
    save();
    $("modal").close();
  };
  $("modal").setAttribute("aria-labelledby","editorTitle");
  $("modal").showModal();
}
function workout(existing, date, type) {
  const item = existing||{date,type,effort:"Unknown",symptom:"Unknown",recovery:"Unknown"};
  form(existing?"Edit workout":"Log a workout",
    field("date","Date",item.date,`type="date" required max="${today()}"`)+
    select("type","Session",types.map((name,i)=>[i,name]),item.type)+
    field("km","Distance (km)",item.km,numeric(0,200,.01))+
    select("effort","Effort",effortValues,item.effort)+
    symptoms(item)+
    `<details class="wide workout-extra" ${item.pace||item.hr||item.notes?"open":""}><summary>Optional pace, heart rate and notes</summary><div class="fields">${field("pace","Moving pace (min/km)",item.pace,paceInput)+field("hr","Average heart rate (bpm)",item.hr,numeric(30,250))+note("notes","Workout details or symptom notes",item.notes)}</div></details>`,
    values=>{
      if(values.pace&&!paceSeconds(values.pace)) { $("editor").elements.pace.focus(); alert("Enter a pace greater than 0:00."); return false; }
      const row = {...values,type:n(values.type),id:existing?.id||crypto.randomUUID()};
      data.workouts = data.workouts.filter(old=>old.id!==row.id);
      data.workouts.push(row);
      week = monday(row.date);
      if(location.hash!=="#log") location.hash = "log";
    },existing?`<button type="button" class="quiet danger" data-action="delete" data-id="${esc(item.id)}">Delete workout</button>`:"","Save workout");
}
function checkIn() {
  const item = data.weeks[week]||{};
  const maxDate = today()<add(week,6)?today():add(week,6);
  if(week>maxDate) { alert("Select a current or past week to report completed training."); return; }
  form("Weekly check-in",field("date","Check-in date",item.date||maxDate,`type="date" required min="${week}" max="${maxDate}"`)+
    select("rating","Race readiness",ratings,item.rating)+
    field("mileage","Total mileage override (km)",item.mileage,numeric(0,500,.1))+
    field("long","Reported long run (km)",item.long,numeric(0,200,.01))+
    symptoms(item)+note("readiness","Readiness and recovery notes",item.readiness),
    values=>{ data.weeks[week]=values; });
}
function schedule() {
  form("Edit preferred schedule",days.map((label,i)=>select("day"+i,label,types.slice(0,6).map((name,j)=>[j,name]),data.schedule[i])).join("")+
    select("second","Optional strength after an easy run",[["none","Off"],...days.map((label,i)=>[i,label])],data.second)+
    '<p class="wide muted">Schedule up to two strength sessions. The optional add-on appears only on an easy day when your latest check-in supports it.</p>',
    values=>{
      const next = days.map((_,i)=>n(values["day"+i]));
      if(next.filter(type=>type===2).length>2) { alert("Choose up to two strength days."); return false; }
      if(values.second!=="none"&&next[n(values.second)]!==3) { alert("Place the optional strength add-on on a day set to Easy run."); return false; }
      data.schedule=next; data.second=values.second;
    });
}
function raceEditor() {
  form("Edit race estimate",
    field("cutoff","Cutoff (minutes)",data.cutoff,numeric(200,1000)+" required")+
    field("pace","Planned moving pace (min/km)",data.pace,paceInput+" required")+
    field("stops","Total stopped time (minutes)",data.stops,numeric(0,300)+" required"),
    values=>{
      if(!paceSeconds(values.pace)) { alert("Enter a pace greater than 0:00."); return false; }
      Object.assign(data,values);
    });
}
document.addEventListener("click",event=>{
  const button = event.target.closest("[data-action]");
  if(!button||button.disabled) return;
  const {action,date,type,id} = button.dataset;
  switch(action) {
    case "prev": week=add(week,-7); render(); $("view").querySelector('[data-action="prev"]').focus(); break;
    case "next": week=add(week,7); render(); $("view").querySelector('[data-action="next"]').focus(); break;
    case "log": workout(null,date>today()?today():date,n(type)); break;
    case "edit": workout(data.workouts.find(row=>row.id===id)); break;
    case "delete": if(confirm("Delete this workout from your log?")) {
      data.workouts=data.workouts.filter(row=>row.id!==id); save(); $("modal").close();
    } break;
    case "check": checkIn(); break;
    case "schedule": schedule(); break;
    case "race": raceEditor(); break;
    case "close": $("modal").close(); break;
  }
});
$("log").onclick = ()=>workout(null,today(),data.schedule[diff(today(),monday(today()))]);
function refreshChart(focusSelector) {
  const panel=$("trendPanel");
  panel.innerHTML=trendCard(longRuns());
  if(focusSelector) panel.querySelector(focusSelector)?.focus({preventScroll:true});
}
$("view").addEventListener("click",event=>{
  const metric=event.target.closest("[data-chart-metric]");
  const point=event.target.closest("[data-chart-point]");
  if(metric) {
    chartMetric=chartMetrics.find(item=>item.key===metric.dataset.chartMetric);
    chartSelection=null;
    refreshChart(`[data-chart-metric="${chartMetric.key}"]`);
  } else if(point) {
    chartSelection=n(point.dataset.chartPoint);
    refreshChart();
  }
});
$("view").onchange = event=>{
  const input=event.target;
  if(input.id==="chartRange") {
    chartWeeks=n(input.value);
    chartSelection=null;
    refreshChart("#chartRange");
  } else if(input.id==="chartPoint") {
    chartSelection=n(input.value);
    refreshChart("#chartPoint");
  }
  if(input.id==="pick"&&input.value) { week=monday(input.value); render(); $("pick").focus(); }
  if(input.dataset.check!==undefined) {
    const index = n(input.dataset.check);
    data.checks = input.checked?[...new Set([...data.checks,index])]:data.checks.filter(i=>i!==index);
    localStorage.setItem(key,JSON.stringify(data));
  }
};
$("backup").onclick = ()=>{
  const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const link = document.createElement("a");
  link.href=url; link.download=`dehradun-50k-${today()}.json`; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
const dateValid = value => typeof value==="string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && iso(Date.parse(value))===value;
const validType = value => Number.isInteger(value)&&value>=0&&value<types.length;
function validBackup(value) {
  return value&&Array.isArray(value.workouts)&&value.workouts.every(row=>row&&dateValid(row.date)&&validType(row.type)&&typeof row.id==="string")&&
    value.weeks&&typeof value.weeks==="object"&&!Array.isArray(value.weeks)&&Object.entries(value.weeks).every(([date,item])=>dateValid(date)&&item&&typeof item==="object"&&(!item.date||dateValid(item.date)))&&
    Array.isArray(value.schedule)&&value.schedule.length===7&&value.schedule.every(type=>validType(type)&&type<6)&&value.schedule.filter(type=>type===2).length<=2&&
    ["none","0","1","2","3","4","5","6"].includes(value.second)&&Array.isArray(value.checks)&&value.checks.every(index=>Number.isInteger(index)&&index>=0&&index<checks.length)&&
    n(value.cutoff)>=200&&n(value.cutoff)<=1000&&paceSeconds(value.pace)>0&&n(value.stops)>=0&&n(value.stops)<=300;
}
$("import").onchange = async event=>{
  const input = event.target;
  try {
    const file = input.files[0];
    if(!file) return;
    const imported = JSON.parse(await file.text());
    if(!validBackup(imported)) throw new Error("Invalid backup");
    if(!confirm("Replace the training data in this browser with this backup?")) return;
    data=imported;
    save();
    $("backupStatus").textContent="Backup imported.";
  } catch {
    $("backupStatus").textContent="Could not import this file. Choose a tracker backup.";
  } finally { input.value=""; }
};
const tabIcons = [
  '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/>',
  '<path d="M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M8 12h8m-8 4h8"/>',
  '<path d="M4 4v16h16M7 15l4-5 4 3 5-7"/>',
  '<path d="M12 20S3 15 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 15 12 20 12 20Z"/><path d="M6 12h3l2-3 2 5 2-2h3"/>',
  '<path d="M5 4v16m5-13h10m-10 5h7m-7 5h4"/>',
  '<path d="M5 21V4m0 0c5-4 9 4 15 0v11c-6 4-10-4-15 0"/>'
];
$("tabs").innerHTML = screens.filter(screen=>screen.label).map((screen,index)=>
  `<a href="#${screen.path}"><span class="tab-icon"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${tabIcons[index]}</svg></span><span>${screen.label}</span></a>`
).join("");
window.addEventListener("hashchange",()=>{
  tab=currentScreen();
  render();
  window.scrollTo(0,0);
  $("screenTitle").focus({preventScroll:true});
});
render();
