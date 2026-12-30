// UFA WEATHER 1.3 • Obsidian Software Works
// Replace code of the existing ufa-weather Worker. Keep BOT_TOKEN, ADMIN_ID,
// WEBHOOK_SECRET and cron 30 2 * * *. Optional D1 binding: DB.
const districts = [
  ['Дёмский',54.709,55.832], ['Калининский',54.796,56.135],
  ['Кировский',54.703,56.004], ['Ленинский',54.780,55.901],
  ['Октябрьский',54.769,56.065], ['Орджоникидзевский',54.817,56.062],
  ['Советский',54.742,55.986]
];
const B = {now:'🌤 Погода сейчас',daily:'📅 Сегодня',rank:'🏙 Сравнить районы',
  out:'🚶 Когда выйти',change:'📉 Что изменится',district:'📍 Мой район',
  alerts:'🔔 Умные уведомления',alertsOn:'✅ Включить предупреждения',alertsOff:'🔕 Отключить предупреждения',all:'🌍 Все районы',settings:'⚙️ Сменить район',reset:'🌍 Без основного района',subscribe:'🔔 Подписаться',unsubscribe:'🔕 Отписаться',back:'⬅️ Главное меню'};
const source = '\n\n<a href="https://open-meteo.com/">Open-Meteo</a> · модельный прогноз по одной точке района';
const menu = env => ({keyboard:[[B.now,B.daily],[B.rank,B.out],[B.change,B.district],
  [B.all,...(env.DB?[B.settings]:[])],...(env.DB?[[B.alerts],[B.subscribe,B.unsubscribe]]:[])],resize_keyboard:true,is_persistent:true});
const choices = {keyboard:[...districts.map(d=>['📍 '+d[0]]),[B.back]],resize_keyboard:true};
const alertMenu = {keyboard:[[B.alertsOn,B.alertsOff],[B.back]],resize_keyboard:true};
const settingsMenu = {keyboard:[...districts.map(d=>['⭐ '+d[0]]),[B.reset],[B.back]],resize_keyboard:true};
const num=Number.isFinite;
const temp=t=>num(t)?(Math.round(t)>0?'+':'')+Math.round(t)+'°':'—';
const pct=t=>num(t)?Math.round(t)+'%':'—';
const speed=t=>num(t)?Math.round(t)+' м/с':'—';
const hour=t=>typeof t==='string'?t.slice(11,16):'—';
function sky(c,day=true) {
  if(c===0) return day?'☀️ ясно':'🌙 ясно';
  if(c===1) return '🌤 малооблачно';
  if(c===2) return '⛅ переменная облачность';
  if(c===3) return '☁️ пасмурно';
  if([45,48].includes(c)) return '🌫 туман';
  if([56,57,66,67].includes(c)) return '🧊 ледяные осадки';
  if([51,53,55].includes(c)) return '🌧 морось';
  if([61,63,65,80,81,82].includes(c)) return '🌧 дождь';
  if([71,73,75,77,85,86].includes(c)) return '❄️ снег';
  if([95,96,99].includes(c)) return '⛈ гроза';
  return 'нет данных';
}
let cached=null, pending=null;
async function weather(){
  if(cached && Date.now()-cached.at<300000) return cached.data;
  if(pending) return pending;
  pending=(async()=>{
    const q=new URLSearchParams({
      latitude:districts.map(d=>d[1]).join(','),longitude:districts.map(d=>d[2]).join(','),
      current:'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m',
      hourly:'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_gusts_10m',
      daily:'temperature_2m_min,temperature_2m_max,precipitation_probability_max,weather_code',
      forecast_days:'3',timezone:'Asia/Yekaterinburg',wind_speed_unit:'ms'
    });
    const r=await fetch('https://api.open-meteo.com/v1/forecast?'+q,{signal:AbortSignal.timeout(9000)});
    if(!r.ok) throw Error('Weather '+r.status);
    const a=await r.json();
    if(!Array.isArray(a)||a.length!==7||!a.every(x=>x.current?.time&&Array.isArray(x.hourly?.time))) throw Error('Weather data');
    const data=a.map((x,i)=>({...x,name:districts[i][0]}));
    cached={at:Date.now(),data};return data;
  })();
  try{return await pending;}finally{pending=null;}
}
function nextHours(a,n=12){
  const h=a.hourly;
  return h.time.map((t,i)=>({t,temp:h.temperature_2m?.[i],feel:h.apparent_temperature?.[i],
    p:h.precipitation_probability?.[i],pr:h.precipitation?.[i],gust:h.wind_gusts_10m?.[i],code:h.weather_code?.[i]}))
    .filter(x=>x.t>=a.current.time).slice(0,n);
}
function report(a,daily=false){
  const t=a[0].current.time;
  return '<b>Уфа • '+t.slice(8,10)+'.'+t.slice(5,7)+' • '+(daily?'сегодня':hour(t))+'</b>\n\n'+a.map(x=>{
    const c=x.current,d=x.daily;
    if(daily)return '<b>'+x.name+'</b> '+temp(d?.temperature_2m_min?.[0])+' … '+temp(d?.temperature_2m_max?.[0])+
      '\n'+sky(d?.weather_code?.[0])+' · вероятность осадков до '+pct(d?.precipitation_probability_max?.[0]);
    return '<b>'+x.name+'</b> '+temp(c.temperature_2m)+'  '+sky(c.weather_code,c.is_day===1)+'\nОщущается '+temp(c.apparent_temperature)+' · ветер '+speed(c.wind_speed_10m);
  }).join('\n\n')+source;
}
function ranking(a){
  const sorted=a.filter(x=>num(x.current.temperature_2m)).sort((x,y)=>y.current.temperature_2m-x.current.temperature_2m);
  if(!sorted.length)return 'Нет данных для сравнения.';
  const warm=sorted[0],cold=sorted.at(-1),delta=warm.current.temperature_2m-cold.current.temperature_2m;
  return '<b>🏙 Сравнение районов • '+hour(a[0].current.time)+'</b>\n\n'+sorted.map((x,i)=>
    (i+1)+'. '+x.name+' — '+temp(x.current.temperature_2m)+' (ощущается '+temp(x.current.apparent_temperature)+')').join('\n')+
    '\n\n'+(delta<1?'Температура почти одинаковая во всех доступных точках.':
      'Разница между самой тёплой и холодной точками — '+delta.toFixed(1)+'°C.')+source;
}
function outing(a){
  return '<b>🚶 Когда лучше выйти</b>\nБлижайшие 12 часов. Прогноз по выбранным районам.\n\n'+a.map(x=>{
    const hs=nextHours(x,12).filter(h=>[h.feel,h.p,h.pr,h.gust].every(num));
    // A one-hour forecast starts at its displayed local time. Avoid known severe weather codes.
    const options=hs.filter(h=>h.p<=30&&h.pr<=0.1&&h.gust<=12&&h.feel>=-25&&h.feel<=32&&![56,57,66,67,95,96,99].includes(h.code));
    options.sort((x,y)=>(x.p-y.p)|| (Math.abs(x.feel-16)-Math.abs(y.feel-16)) || (x.gust-y.gust));
    const h=options[0];
    return '<b>'+x.name+'</b>\n'+(h?hour(h.t)+' · ощущается '+temp(h.feel)+' · осадки '+pct(h.p)+' · порывы '+speed(h.gust):
      hs.length?'Подходящего часа по заданным критериям не найдено.':'Мало данных.');
  }).join('\n\n')+'\n\nКритерии: вероятность осадков ≤30%, слабые осадки, порывы ≤12 м/с, ощущаемая температура от −25 до +32°C. Это ориентир, а не гарантия комфортной или безопасной погоды.'+source;
}
function changes(a){
  const lines=a.map(x=>{
    const hs=nextHours(x,12).filter(h=>num(h.temp));
    if(!hs.length)return '<b>'+x.name+'</b> · мало данных';
    const current=x.current.temperature_2m;
    const min=hs.reduce((a,b)=>a.temp<=b.temp?a:b),max=hs.reduce((a,b)=>a.temp>=b.temp?a:b);
    const events=[];
    if(num(current)&&current-min.temp>=5)events.push('⬇️ до '+temp(min.temp)+' к '+hour(min.t));
    if(num(current)&&max.temp-current>=5)events.push('⬆️ до '+temp(max.temp)+' к '+hour(max.t));
    const rain=hs.find(h=>num(h.p)&&h.p>=60&&num(h.pr)&&h.pr>0);
    if(rain)events.push('🌧 возможны осадки с '+hour(rain.t)+' ('+pct(rain.p)+') · '+sky(rain.code));
    const wind=hs.find(h=>num(h.gust)&&h.gust>=15);
    if(wind)events.push('💨 порывы до '+speed(wind.gust)+' к '+hour(wind.t));
    return '<b>'+x.name+'</b>\n'+(events.length?events.join('\n'):'Резких изменений по выбранным критериям не ожидается.');
  });
  return '<b>📉 Что изменится за 12 часов</b>\n\n'+lines.join('\n\n')+
    '\n\nЭто предупреждения по прогнозу, не официальные оповещения МЧС.'+source;
}
function detail(x){
  const hs=nextHours(x,8);
  return '<b>📍 '+x.name+' район</b>\n'+temp(x.current.temperature_2m)+' · '+sky(x.current.weather_code,x.current.is_day===1)+
    '\nОщущается '+temp(x.current.apparent_temperature)+'\n\n<b>Ближайшие 8 часов</b>\n'+hs.map(h=>
      hour(h.t)+' · '+temp(h.temp)+' · '+sky(h.code)+' · осадки '+pct(h.p)).join('\n')+source;
}
async function tg(env,method,data){
  const r=await fetch('https://api.telegram.org/bot'+env.BOT_TOKEN+'/'+method,{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Telegram '+r.status);
  const a=await r.json();if(!a.ok)throw Error('Telegram response');return a.result;
}
async function send(env,id,text,keyboard=menu(env),silent=false){
  await tg(env,'sendMessage',{chat_id:id,text,parse_mode:'HTML',link_preview_options:{is_disabled:true},
    ...(keyboard?{reply_markup:keyboard}:{}),...(silent?{disable_notification:true}:{})});
}
async function dbInit(env){
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS weather_subscribers (chat_id TEXT PRIMARY KEY)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS weather_preferences (chat_id TEXT PRIMARY KEY, district TEXT NOT NULL)').run();
}
async function preferred(env,id){
  if(!env.DB)return null;
  await dbInit(env);
  const x=await env.DB.prepare('SELECT district FROM weather_preferences WHERE chat_id=?').bind(String(id)).first();
  return districts.some(d=>d[0]===x?.district)?x.district:null;
}
async function setPreferred(env,id,district){
  await dbInit(env);
  if(district===null){await env.DB.prepare('DELETE FROM weather_preferences WHERE chat_id=?').bind(String(id)).run();return;}
  if(!districts.some(d=>d[0]===district))throw Error('Unknown district');
  await env.DB.prepare('INSERT INTO weather_preferences(chat_id,district) VALUES(?,?) ON CONFLICT(chat_id) DO UPDATE SET district=excluded.district').bind(String(id),district).run();
}
function selectDistrict(a,name){
  const found=a.find(x=>x.name===name);
  return found?[found]:a;
}
async function subscription(env,id,on){
  if(String(id)===String(env.ADMIN_ID))return on?'Твоя ежедневная сводка уже включена.':'У владельца рассылка управляется расписанием Worker.';
  if(!env.DB)return 'Подписки пока недоступны. Прогноз по кнопкам работает.';
  await dbInit(env);
  if(!on){await env.DB.prepare('DELETE FROM weather_subscribers WHERE chat_id=?').bind(String(id)).run();return '🔕 Утренняя рассылка отключена.';}
  // Small initial audience keeps one scheduled run within the free Worker request budget.
  await env.DB.prepare('INSERT OR IGNORE INTO weather_subscribers(chat_id) SELECT ? WHERE (SELECT COUNT(*) FROM weather_subscribers)<35').bind(String(id)).run();
  const exists=await env.DB.prepare('SELECT chat_id FROM weather_subscribers WHERE chat_id=?').bind(String(id)).first();
  return exists?'🔔 Подписка включена. Каждый день в 07:30 по Уфе. Отменить можно кнопкой «Отписаться».':
    'Все 35 мест в тестовой рассылке заняты. Прогноз по кнопкам доступен.';
}
// Opt-in smart alerts. State is stored independently from the daily subscription.
const ALERT_CRON='15,45 * * * *';
const ALERT_COOLDOWN=6*60*60*1000;
const ALERT_LIMIT=35;
async function alertInit(env){
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS weather_alert_subscribers (chat_id TEXT PRIMARY KEY, state TEXT NOT NULL DEFAULT '{}')").run();
}
async function alertSettings(env,id,mode){
  if(!env.DB)return send(env,id,'Умные уведомления временно недоступны.');
  try{
    await alertInit(env);
    const key=String(id);
    if(mode==='on'){
      await env.DB.prepare('INSERT OR IGNORE INTO weather_alert_subscribers(chat_id) SELECT ? WHERE (SELECT COUNT(*) FROM weather_alert_subscribers)<?').bind(key,ALERT_LIMIT).run();
    }else if(mode==='off'){
      await env.DB.prepare('DELETE FROM weather_alert_subscribers WHERE chat_id=?').bind(key).run();
    }
    const row=await env.DB.prepare('SELECT chat_id FROM weather_alert_subscribers WHERE chat_id=?').bind(key).first();
    const prefix=mode==='on'&&!row?'Пока все места в тестовой рассылке заняты.\n\n':'';
    return send(env,id,prefix+'<b>🔔 Умные уведомления</b>\nСтатус: '+(row?'включены ✅':'выключены')+
      '\n\nПроверка прогноза каждые 30 минут. Предупреждения на ближайшие 3 часа по основному району, либо по всем районам, если он не выбран.\n'+
      '• Дождь или снег с вероятностью от 60%\n• Ледяные осадки и гроза\n• Порывы ветра от 15 м/с\n• Изменение температуры от 5°C\n\nПовторы одного типа в том же районе не чаще раза в 6 часов. С 23:00 до 07:00 по Уфе сообщения без звука. Утренняя сводка управляется отдельно.',alertMenu);
  }catch{return send(env,id,'Не удалось изменить настройки уведомлений. Попробуй позже.',menu(env));}
}
function forecastEvents(x){
  const events=[];
  const hs=nextHours(x,3);
  const add=(id,h,desc)=>{if(h)events.push({key:x.name+'|'+id,district:x.name,time:h.t,desc:desc(h)});};
  const snow=[71,73,75,77,85,86],rain=[51,53,55,61,63,65,80,81,82],ice=[56,57,66,67],storm=[95,96,99];
  const precip=h=>num(h.p)&&h.p>=60&&num(h.pr)&&h.pr>0;
  add('snow',hs.find(h=>snow.includes(h.code)&&precip(h)),h=>'❄️ возможен снег ('+pct(h.p)+')');
  add('rain',hs.find(h=>rain.includes(h.code)&&precip(h)),h=>'🌧 возможен дождь ('+pct(h.p)+')');
  add('ice',hs.find(h=>ice.includes(h.code)),()=> '🧊 возможны ледяные осадки');
  add('storm',hs.find(h=>storm.includes(h.code)),()=> '⛈ возможна гроза');
  add('wind',hs.find(h=>num(h.gust)&&h.gust>=15),h=>'💨 порывы до '+speed(h.gust));
  const current=x.current.temperature_2m;
  if(num(current)){
    add('cold',hs.find(h=>num(h.temp)&&current-h.temp>=5),h=>'⬇️ похолодание с '+temp(current)+' до '+temp(h.temp));
    add('warm',hs.find(h=>num(h.temp)&&h.temp-current>=5),h=>'⬆️ потепление с '+temp(current)+' до '+temp(h.temp));
  }
  return events;
}
function alertText(events){
  const groups=new Map();
  for(const e of events){if(!groups.has(e.district))groups.set(e.district,[]);groups.get(e.district).push(e);}
  return '<b>⚠️ Погодное уведомление | Уфа</b>\nВозможные изменения в ближайшие 3 часа.\n\n'+
    [...groups].map(([d,es])=>'<b>'+d+'</b>\n'+es.map(e=>hour(e.time)+' · '+e.desc).join('\n')).join('\n\n')+
    '\n\nЭто модельный прогноз, а не официальное предупреждение МЧС.'+source;
}
async function smartAlerts(event,env){
  if(!env.DB)return;
  let rows;
  try{
    await dbInit(env);await alertInit(env);
    ({results:rows}=await env.DB.prepare('SELECT a.chat_id,a.state,p.district FROM weather_alert_subscribers a LEFT JOIN weather_preferences p ON p.chat_id=a.chat_id ORDER BY a.chat_id LIMIT 35').all());
  }catch{console.warn('Alert database unavailable');return;}
  if(!rows.length)return;
  let a;try{a=await weather();}catch{console.warn('Alert forecast unavailable');return;}
  const at=Number.isFinite(event?.scheduledTime)?event.scheduledTime:Date.now();
  // UTC+5 throughout the year in Ufa. Telegram's disable_notification delivers without sound.
  const ufaHour=new Date(at+5*3600000).getUTCHours();
  const silent=ufaHour>=23||ufaHour<7;
  const byDistrict=new Map(a.map(x=>[x.name,forecastEvents(x)]));
  const all=[...byDistrict.values()].flat();
  const updates=[];
  for(let i=0;i<rows.length;i+=5){
    await Promise.allSettled(rows.slice(i,i+5).map(async row=>{
      let state={};try{const v=JSON.parse(row.state||'{}');if(v&&typeof v==='object'&&!Array.isArray(v))state=v;}catch{}
      const available=byDistrict.get(row.district)??all;
      const fresh=available.filter(e=>!num(state[e.key])||at-state[e.key]>=ALERT_COOLDOWN);
      if(!fresh.length)return;
      await send(env,row.chat_id,alertText(fresh),null,silent);
      for(const e of fresh)state[e.key]=at;
      updates.push({id:row.chat_id,state:JSON.stringify(state)});
    }));
    if(i+5<rows.length)await new Promise(r=>setTimeout(r,250));
  }
  // Update only rows still subscribed; one statement keeps D1 query count low.
  if(updates.length){
    const json=JSON.stringify(updates);
    try{await env.DB.prepare("UPDATE weather_alert_subscribers SET state=(SELECT json_extract(value,'$.state') FROM json_each(?) WHERE json_extract(value,'$.id')=weather_alert_subscribers.chat_id) WHERE chat_id IN (SELECT json_extract(value,'$.id') FROM json_each(?))").bind(json,json).run();}
    catch{console.warn('Alert state update failed');}
  }
}
async function handle(env,m){
  if(m?.chat?.type!=='private'||!Number.isSafeInteger(m.chat.id)||typeof m.text!=='string')return;
  const id=m.chat.id,txt=m.text.trim();
  if(txt==='/version')return send(env,id,'<b>UFA WEATHER | 102</b>\nВерсия 1.3.0\n'+(env.DB?'Основной район, подписки и умные уведомления доступны.':'Сводка и прогнозы доступны. Сохранение района пока не подключено.'));
  if([B.alerts,'/alerts',B.alertsOn,B.alertsOff,'/alertson','/alertsoff'].includes(txt)){
    return alertSettings(env,id,[B.alertsOn,'/alertson'].includes(txt)?'on':[B.alertsOff,'/alertsoff'].includes(txt)?'off':'status');
  }
  if(txt===B.settings||txt==='/settings'){
    if(!env.DB)return send(env,id,'Сохранение района пока недоступно. Можно посмотреть любой район через «Мой район».');
    let current=null;
    try{current=await preferred(env,id);}catch{return send(env,id,'Не удалось открыть настройки. Попробуй позже.');}
    return send(env,id,'<b>Основной район</b>\n'+(current?'Сейчас: '+current+'.\n':'Сейчас: вся Уфа.\n')+'Выбери район для прогнозов и ежедневной сводки.',settingsMenu);
  }
  const pick=districts.find(d=>txt==='⭐ '+d[0]);
  if(pick||txt===B.reset){
    if(!env.DB)return send(env,id,'Сохранение района пока недоступно.');
    try{
      await setPreferred(env,id,pick?.[0]??null);
      return send(env,id,pick?'✅ Основной район: <b>'+pick[0]+'</b>. Прогнозы и утренняя рассылка будут учитывать твой выбор.':'✅ Теперь основные прогнозы снова по всей Уфе.');
    }catch{return send(env,id,'Не удалось сохранить выбор. Попробуй позже.',settingsMenu);}
  }
  if(txt===B.back||txt==='/help'){return send(env,id,'<b>UFA WEATHER | 102</b>\nВыбери нужный прогноз.',menu(env));}
  if([B.subscribe,'/subscribe',B.unsubscribe,'/unsubscribe'].includes(txt)){
    try{return await send(env,id,await subscription(env,id,[B.subscribe,'/subscribe'].includes(txt)));}
    catch{return send(env,id,'Не удалось изменить подписку. Попробуй позже.');}
  }
  const i=districts.findIndex(d=>txt==='📍 '+d[0]);
  const actions=[B.now,B.daily,B.rank,B.out,B.change,B.district,B.all,'/start','/weather','/today','/rank','/out','/changes','/district','/all'];
  if(i<0&&!actions.includes(txt))return;
  let primary=null, text;
  if(env.DB)try{primary=await preferred(env,id);}catch{console.warn('Preferences unavailable');}
  if([B.district,'/district'].includes(txt)&&!primary){
    return send(env,id,env.DB?'Выбери основной район. Его можно изменить в настройках.':'Выбери район.',env.DB?settingsMenu:choices);
  }
  try{
    const a=await weather(), selected=selectDistrict(a,primary);
    if(i>=0)text=detail(a[i]);
    else if([B.district,'/district'].includes(txt))text=detail(selected[0]);
    else if([B.rank,'/rank'].includes(txt))text=ranking(a);
    else if([B.all,'/all'].includes(txt))text=report(a);
    else if([B.out,'/out'].includes(txt))text=outing(selected);
    else if([B.change,'/changes'].includes(txt))text=changes(selected);
    else text=report(selected,[B.daily,'/today'].includes(txt));
    if(txt==='/start'&&env.DB&&!primary)text+='\n\n📍 Укажи основной район через кнопку «Мой район».';
  }catch{text='Не удалось получить прогноз. Попробуй ещё раз через пару минут.';}
  return send(env,id,text,i>=0?choices:menu(env));
}
export default {
  async scheduled(event,env){
    if(event?.cron===ALERT_CRON)return smartAlerts(event,env);
    let a=null;
    try{a=await weather();}catch{console.warn('Weather unavailable');}
    const recipients=new Map([[String(env.ADMIN_ID),null]]);
    if(env.DB){
      try{
        await dbInit(env);
        const owner=await env.DB.prepare('SELECT district FROM weather_preferences WHERE chat_id=?').bind(String(env.ADMIN_ID)).first();
        recipients.set(String(env.ADMIN_ID),owner?.district??null);
        const {results}=await env.DB.prepare('SELECT s.chat_id,p.district FROM weather_subscribers s LEFT JOIN weather_preferences p ON p.chat_id=s.chat_id LIMIT 35').all();
        for(const x of results)recipients.set(x.chat_id,x.district);
      }catch{console.warn('Subscriber database unavailable');}
    }
    const ids=[...recipients];
    for(let i=0;i<ids.length;i+=5){
      await Promise.allSettled(ids.slice(i,i+5).map(([id,d])=>send(env,id,a?report(selectDistrict(a,d),true):'Не удалось получить утренний прогноз.')));
    }
  },
  async fetch(req,env){
    const u=new URL(req.url);
    const reply=(s,status=200)=>new Response(s,{status,headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'}});
    if(!env.BOT_TOKEN||!/^\d+$/.test(env.ADMIN_ID||'')||!/^[-_a-zA-Z0-9]{24,128}$/.test(env.WEBHOOK_SECRET||''))return reply('Проверь настройки Worker',503);
    if(u.pathname==='/'&&req.method==='GET')return new Response('<meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><h2>Погода в Уфе 1.3</h2><form method=post action="/setup"><input type=password name=key placeholder="WEBHOOK_SECRET" required><button>Подключить Telegram</button></form>',{headers:{'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'"}});
    if(req.method!=='POST')return reply('Нет страницы',404);
    if(u.pathname==='/setup'){
      if((await req.formData()).get('key')!==env.WEBHOOK_SECRET)return reply('Неверный секрет',403);
      try{await tg(env,'setWebhook',{url:u.origin+'/telegram',secret_token:env.WEBHOOK_SECRET,allowed_updates:['message']});return reply('Подключено. Отправь боту /start');}
      catch{return reply('Не удалось подключить. Проверь BOT_TOKEN и адрес Worker.',502);}
    }
    if(u.pathname!=='/telegram'||req.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.WEBHOOK_SECRET)return reply('Доступ закрыт',403);
    const {message}=await req.json();
    await handle(env,message);
    return reply('ok');
  }
};
// Source: Open-Meteo, noncommercial free tier. Forecasts are model-derived.
// D1 is optional. No need to reconnect webhook or change existing secrets / cron.


