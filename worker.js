// UFA WEATHER 2.0.1 • Obsidian Software Works
// Replace code of the existing ufa-weather Worker. Keep BOT_TOKEN, ADMIN_ID,
// WEBHOOK_SECRET and D1 binding DB. See wrangler.toml for cron schedules.
const districts = [
  ['Дёмский',54.709,55.832], ['Калининский',54.796,56.135],
  ['Кировский',54.703,56.004], ['Ленинский',54.780,55.901],
  ['Октябрьский',54.769,56.065], ['Орджоникидзевский',54.817,56.062],
  ['Советский',54.742,55.986]
];
const B = {week:'🗓 На неделю',clothes:'🧥 Что надеть',help:'❓ Помощь',admin:'📊 Статистика',morningTime:'⏰ Выбрать время',forget:'🗑 Удалить мои данные',forgetYes:'✅ Удалить мои данные',now:'🌤 Погода сейчас',daily:'📅 Сегодня',rank:'🏙 Сравнить районы',
  out:'🚶 Когда выйти',outAny:'🌙 В любое время',outDay:'☀️ Только днём',change:'📉 Что изменится',district:'📍 Мой район',
  alerts:'🔔 Умные уведомления',alertsOn:'✅ Включить предупреждения',alertsOff:'🔕 Отключить предупреждения',all:'🌍 Все районы',settings:'⚙️ Сменить район',reset:'🌍 Без основного района',morning:'🌅 Утренний прогноз',morningOn:'✅ Включить на 07:30',morningOff:'🔕 Выключить утренний прогноз',subscribe:'🔔 Подписаться',unsubscribe:'🔕 Отписаться',back:'⬅️ Главное меню'};
const source = '\n\n<a href="https://open-meteo.com/">Open-Meteo</a> · прогноз для одной точки района';
const menu = (env,id) => ({keyboard:[[B.now,B.daily],[B.week,B.clothes],[B.rank,B.out],[B.change,B.district],
  [B.all,...(env.DB?[B.settings]:[])],...(env.DB?[[B.alerts,B.morning]]:[]),[B.help,...(String(id)===String(env.ADMIN_ID)?[B.admin]:[])]],resize_keyboard:true,is_persistent:true});
const choices = {keyboard:[...districts.map(d=>['📍 '+d[0]]),[B.back]],resize_keyboard:true};
const outingMenu = {keyboard:[[B.outDay,B.outAny],[B.back]],resize_keyboard:true};
const MORNING_TIMES=['06:00','06:30','07:00','07:30','08:00','08:30','09:00','09:30','10:00'];
const MORNING_CRON='0,30 1-5 * * *';
const morningMenu = {keyboard:[['✅ Включить утренний прогноз'],[B.morningOff,B.morningTime],[B.back]],resize_keyboard:true};
const timeMenu={keyboard:[...Array.from({length:3},(_,i)=>MORNING_TIMES.slice(i*3,i*3+3).map(t=>'⏰ '+t)),[B.back]],resize_keyboard:true};
const helpMenu={keyboard:[[B.forget],[B.back]],resize_keyboard:true};
const forgetMenu={keyboard:[[B.forgetYes],[B.back]],resize_keyboard:true};
const alertMenu = {keyboard:[[B.alertsOn,B.alertsOff],[B.back]],resize_keyboard:true};
const settingsMenu = {keyboard:[...districts.map(d=>['⭐ '+d[0]]),[B.reset],[B.back]],resize_keyboard:true};
const num=Number.isFinite;
const temp=t=>num(t)?(Math.round(t)>0?'+':'')+Math.round(t)+'°':'—';
const pct=t=>num(t)?Math.round(t)+'%':'—';
const speed=t=>num(t)?Math.round(t)+' м/с':'—';
const hour=t=>typeof t==='string'?t.slice(11,16):'—';
function sky(c,day=true) {
  if(c===0) return day?'☀️ ясно':'🌙 ясно';
  if(c===1) return '🌤 немного облаков';
  if(c===2) return '⛅ облачно с прояснениями';
  if(c===3) return '☁️ пасмурно';
  if([45,48].includes(c)) return '🌫 туман';
  if([56,57,66,67].includes(c)) return '🧊 ледяной дождь или морось';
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
      forecast_days:'7',timezone:'Asia/Yekaterinburg',wind_speed_unit:'ms'
    });
    const r=await fetch('https://api.open-meteo.com/v1/forecast?'+q,{signal:AbortSignal.timeout(9000),cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':300,'400-599':0}}});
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
      '\n'+sky(d?.weather_code?.[0])+' · шанс дождя или снега до '+pct(d?.precipitation_probability_max?.[0]);
    return '<b>'+x.name+'</b> '+temp(c.temperature_2m)+'  '+sky(c.weather_code,c.is_day===1)+'\nОщущается '+temp(c.apparent_temperature)+' · ветер '+speed(c.wind_speed_10m);
  }).join('\n\n')+source;
}
function weekReport(a){
  const first=a[0],dates=first.daily?.time??[];
  if(!dates.length)return 'Прогноз на неделю пока недоступен.';
  const lines=dates.slice(0,7).map((day,i)=>{
    const rows=a.map(x=>{const j=x.daily?.time?.indexOf(day)??-1;return j<0?null:{lo:x.daily.temperature_2m_min?.[j],hi:x.daily.temperature_2m_max?.[j],p:x.daily.precipitation_probability_max?.[j],code:x.daily.weather_code?.[j]};}).filter(Boolean);
    const lows=rows.map(r=>r.lo).filter(num),highs=rows.map(r=>r.hi).filter(num),ps=rows.map(r=>r.p).filter(num),codes=rows.map(r=>r.code).filter(num);
    const dt=new Date(day+'T00:00:00Z'),label=dt.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'numeric',timeZone:'UTC'});
    return '<b>'+label+'</b> '+temp(lows.length?Math.min(...lows):null)+' … '+temp(highs.length?Math.max(...highs):null)+' · '+sky(codes.length?Math.max(...codes):null)+'\nШанс дождя или снега: '+pct(ps.length?Math.max(...ps):null);
  });
  return '<b>🗓 На неделю • '+(a.length===1?first.name:'вся Уфа')+'</b>\n\n'+lines.join('\n\n')+(a.length>1?'\n\nМинимум и максимум по всем районам.':'')+source;
}
function clothing(a){
  const feelings=a.map(x=>x.current.apparent_temperature).filter(num);
  if(!feelings.length)return 'Пока нет данных для совета по одежде.';
  const t=Math.min(...feelings),hs=a.flatMap(x=>nextHours(x,8)),wet=hs.some(h=>num(h.p)&&h.p>=60),wind=hs.some(h=>num(h.gust)&&h.gust>=15);
  let clothes=t<=-20?'Очень тёплая зимняя куртка, несколько слоёв, шапка, шарф, варежки и утеплённая обувь.':t<=-10?'Зимняя куртка, тёплый свитер, шапка, перчатки и зимняя обувь.':t<=0?'Тёплая куртка, свитер, шапка и закрытая обувь.':t<=10?'Куртка, кофта и закрытая обувь.':t<=18?'Лёгкая куртка или толстовка.':t<=26?'Футболка и лёгкая одежда. На вечер можно взять кофту.':'Лёгкая свободная одежда и головной убор.';
  return '<b>🧥 Что надеть • '+(a.length===1?a[0].name:'вся Уфа')+'</b>\nПо ощущениям '+temp(t)+(a.length>1?' в самом холодном районе':'')+'.\n\n'+clothes+
    (wet?'\n☔ Возможны дождь или снег — возьми одежду, защищающую от осадков.':'')+(wind?'\n💨 Может быть сильный ветер — пригодится непродуваемая куртка.':'')+
    '\n\nЭто общий совет; учитывай свою чувствительность к холоду и жаре.'+source;
}
function ranking(a){
  const sorted=a.filter(x=>num(x.current.temperature_2m)).sort((x,y)=>y.current.temperature_2m-x.current.temperature_2m);
  if(!sorted.length)return 'Нет данных для сравнения.';
  const warm=sorted[0],cold=sorted.at(-1),delta=warm.current.temperature_2m-cold.current.temperature_2m;
  return '<b>🏙 Сравнение районов • '+hour(a[0].current.time)+'</b>\n\n'+sorted.map((x,i)=>
    (i+1)+'. '+x.name+' — '+temp(x.current.temperature_2m)+' (ощущается '+temp(x.current.apparent_temperature)+')').join('\n')+
    '\n\n'+(delta<1?'По прогнозу во всех районах почти одинаковая температура.':
      'Разница температур по городу — '+delta.toFixed(1)+'°C.')+source;
}
function when(t,now){
  if(typeof t!=='string')return '—';
  if(t.slice(0,10)===now.slice(0,10))return 'сегодня в '+hour(t);
  const next=new Date(now.slice(0,10)+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+1);
  if(t.slice(0,10)===next.toISOString().slice(0,10))return 'завтра в '+hour(t);
  return t.slice(8,10)+'.'+t.slice(5,7)+' в '+hour(t);
}
function windWords(gust){
  if(!num(gust))return 'нет данных о ветре';
  if(gust<=5)return 'слабый ветер';
  if(gust<=10)return 'умеренный ветер';
  return 'ветрено';
}
function outing(a,any=false){
  return '<b>🚶 Когда лучше выйти</b>\n'+(any?'В течение ближайших 24 часов.':'Днём, с 08:00 до 21:00.')+'\n\n'+a.map(x=>{
    const hours=nextHours(x,24).filter(h=>any||(+h.t.slice(11,13)>=8&&+h.t.slice(11,13)<21));
    const hs=hours.filter(h=>[h.feel,h.p,h.pr,h.gust].every(num));
    // Keep the existing weather filters and select a comfortable forecast hour.
    const options=hs.filter(h=>h.p<=30&&h.pr<=0.1&&h.gust<=12&&h.feel>=-25&&h.feel<=32&&![56,57,66,67,95,96,99].includes(h.code));
    options.sort((x,y)=>(x.p-y.p)|| (Math.abs(x.feel-16)-Math.abs(y.feel-16)) || (x.gust-y.gust));
    const h=options[0];
    if(!h)return '<b>'+x.name+'</b>\n'+(hs.length?'Удобного времени по прогнозу пока нет.':'Пока мало данных.');
    return '<b>'+x.name+'</b>\n🕒 '+when(h.t,x.current.time)+'\n🌡 Ощущается '+temp(h.feel)+'\n'+
      (h.p<=10?'☁️ Дождь или снег маловероятны ('+pct(h.p)+')':'🌦 Шанс дождя или снега '+pct(h.p))+
      '\n💨 '+windWords(h.gust)+' (до '+speed(h.gust)+')'+
      (h.feel<=-10?'\n🧣 На улице мороз. Одевайся теплее.':h.feel>=28?'\n☀️ На улице жарко.':'');
  }).join('\n\n')+'\n\nПогода может измениться.'+source;
}
function changes(a){
  const lines=a.map(x=>{
    const hs=nextHours(x,12).filter(h=>num(h.temp));
    if(!hs.length)return '<b>'+x.name+'</b> · мало данных';
    const current=x.current.temperature_2m;
    const min=hs.reduce((a,b)=>a.temp<=b.temp?a:b),max=hs.reduce((a,b)=>a.temp>=b.temp?a:b);
    const events=[];
    if(num(current)&&current-min.temp>=5)events.push('⬇️ Похолодает до '+temp(min.temp)+' — '+when(min.t,x.current.time));
    if(num(current)&&max.temp-current>=5)events.push('⬆️ Потеплеет до '+temp(max.temp)+' — '+when(max.t,x.current.time));
    const rain=hs.find(h=>num(h.p)&&h.p>=60&&num(h.pr)&&h.pr>0);
    if(rain)events.push('🌧 Возможны дождь или снег — '+when(rain.t,x.current.time)+' ('+pct(rain.p)+') · '+sky(rain.code));
    const wind=hs.find(h=>num(h.gust)&&h.gust>=15);
    if(wind)events.push('💨 Сильный ветер до '+speed(wind.gust)+' — '+when(wind.t,x.current.time));
    return '<b>'+x.name+'</b>\n'+(events.length?events.join('\n'):'По прогнозу резких перемен не будет.');
  });
  return '<b>📉 Что изменится за 12 часов</b>\n\n'+lines.join('\n\n')+
    '\n\nПогода может измениться. Официальные предупреждения выпускает МЧС.'+source;
}
function detail(x){
  const hs=nextHours(x,8);
  return '<b>📍 '+x.name+' район</b>\n'+temp(x.current.temperature_2m)+' · '+sky(x.current.weather_code,x.current.is_day===1)+
    '\nОщущается '+temp(x.current.apparent_temperature)+'\n\n<b>Ближайшие 8 часов</b>\n'+hs.map(h=>
      hour(h.t)+' · '+temp(h.temp)+' · '+sky(h.code)+' · шанс дождя или снега '+pct(h.p)).join('\n')+source;
}
async function tg(env,method,data){
  const r=await fetch('https://api.telegram.org/bot'+env.BOT_TOKEN+'/'+method,{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Telegram '+r.status);
  const a=await r.json();if(!a.ok)throw Error('Telegram response');return a.result;
}
async function send(env,id,text,keyboard=menu(env,id),silent=false){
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
async function morningInit(env){
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS weather_morning_optouts (chat_id TEXT PRIMARY KEY)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS weather_morning_times (chat_id TEXT PRIMARY KEY, time TEXT NOT NULL)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS weather_daily_deliveries (chat_id TEXT PRIMARY KEY, day TEXT NOT NULL)').run();
}
async function morningSettings(env,id,mode,time){
  const key=String(id),owner=key===String(env.ADMIN_ID);
  if(!env.DB)return send(env,id,owner?'Утренний прогноз включён по расписанию. Настройки пока недоступны.':'Утренняя рассылка пока недоступна.');
  try{
    await dbInit(env);await morningInit(env);
    if(mode==='time'){
      if(!MORNING_TIMES.includes(time))return send(env,id,'Выбери время из списка.',timeMenu);
      await env.DB.prepare('INSERT INTO weather_morning_times(chat_id,time) VALUES(?,?) ON CONFLICT(chat_id) DO UPDATE SET time=excluded.time').bind(key,time).run();
    }else if(mode==='choose'){
      return send(env,id,'<b>⏰ Когда присылать прогноз?</b>\nВремя указано по Уфе.',timeMenu);
    }else if(mode==='on'){
      if(owner)await env.DB.prepare('DELETE FROM weather_morning_optouts WHERE chat_id=?').bind(key).run();
      else await env.DB.prepare('INSERT OR IGNORE INTO weather_subscribers(chat_id) SELECT ? WHERE (SELECT COUNT(*) FROM weather_subscribers)<35').bind(key).run();
    }else if(mode==='off'){
      if(owner)await env.DB.prepare('INSERT OR IGNORE INTO weather_morning_optouts(chat_id) VALUES(?)').bind(key).run();
      else await env.DB.prepare('DELETE FROM weather_subscribers WHERE chat_id=?').bind(key).run();
    }
    const row=await env.DB.prepare(owner?'SELECT chat_id FROM weather_morning_optouts WHERE chat_id=?':'SELECT chat_id FROM weather_subscribers WHERE chat_id=?').bind(key).first();
    const enabled=owner?!row:!!row;
    const saved=await env.DB.prepare('SELECT time FROM weather_morning_times WHERE chat_id=?').bind(key).first();
    const chosen=MORNING_TIMES.includes(saved?.time)?saved.time:'07:30';
    const prefix=mode==='on'&&!enabled?'Пока все места заняты.\n\n':'';
    return send(env,id,prefix+'<b>🌅 Утренний прогноз</b>\n'+(enabled?'✅ Включён':'🔕 Выключен')+
      '\n⏰ Время: '+chosen+' по Уфе.'+(mode==='time'?'\nВремя сохранено.':'')+
      '\n\n'+(enabled?'Каждое утро бот будет присылать прогноз.':'Сообщения по утрам не будут приходить.')+
      '\nУмные предупреждения работают отдельно.',morningMenu);
  }catch{return send(env,id,'Не удалось изменить настройку. Попробуй позже.',morningMenu);}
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
    const prefix=mode==='on'&&!row?'Пока все места заняты.\n\n':'';
    return send(env,id,prefix+'<b>🔔 Умные уведомления</b>\nСтатус: '+(row?'включены ✅':'выключены')+
      '\n\nБот проверяет погоду каждые 30 минут. Сообщит заранее, если в ближайшие 3 часа ожидаются:\n'+
      '• Дождь или снег\n• Ледяной дождь или гроза\n• Сильный ветер\n• Резкое потепление или похолодание\n\nЕсли выбран район, уведомления будут по нему. Одинаковые предупреждения — не чаще раза в 6 часов. Ночью с 23:00 до 07:00 — без звука. Утренний прогноз работает отдельно.',alertMenu);
  }catch{return send(env,id,'Не удалось изменить настройки уведомлений. Попробуй позже.',menu(env,id));}
}
function forecastEvents(x){
  const events=[];
  const hs=nextHours(x,3);
  const add=(id,h,desc)=>{if(h)events.push({key:x.name+'|'+id,district:x.name,time:h.t,desc:desc(h)});};
  const snow=[71,73,75,77,85,86],rain=[51,53,55,61,63,65,80,81,82],ice=[56,57,66,67],storm=[95,96,99];
  const precip=h=>num(h.p)&&h.p>=60&&num(h.pr)&&h.pr>0;
  add('snow',hs.find(h=>snow.includes(h.code)&&precip(h)),h=>'❄️ возможен снег ('+pct(h.p)+')');
  add('rain',hs.find(h=>rain.includes(h.code)&&precip(h)),h=>'🌧 возможен дождь ('+pct(h.p)+')');
  add('ice',hs.find(h=>ice.includes(h.code)),()=> '🧊 возможен ледяной дождь');
  add('storm',hs.find(h=>storm.includes(h.code)),()=> '⛈ возможна гроза');
  add('wind',hs.find(h=>num(h.gust)&&h.gust>=15),h=>'💨 сильный ветер до '+speed(h.gust));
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
  return '<b>⚠️ Погодное уведомление | Уфа</b>\nВ ближайшие 3 часа может измениться погода.\n\n'+
    [...groups].map(([d,es])=>'<b>'+d+'</b>\n'+es.map(e=>hour(e.time)+' · '+e.desc).join('\n')).join('\n\n')+
    '\n\nЭто прогноз. Официальные предупреждения выпускает МЧС.'+source;
}
async function smartAlerts(event,env){
  if(!env.DB)return {status:'База не подключена',failed:1};
  let rows;
  try{
    await dbInit(env);await alertInit(env);
    ({results:rows}=await env.DB.prepare('SELECT a.chat_id,a.state,p.district FROM weather_alert_subscribers a LEFT JOIN weather_preferences p ON p.chat_id=a.chat_id ORDER BY a.chat_id LIMIT 35').all());
  }catch{console.warn('Alert database unavailable');return {status:'Ошибка базы',failed:1};}
  if(!rows.length)return {status:'Нет подписчиков',sent:0,failed:0};
  let a;try{a=await weather();}catch{console.warn('Alert forecast unavailable');return {status:'Прогноз недоступен',failed:1};}
  const at=Number.isFinite(event?.scheduledTime)?event.scheduledTime:Date.now();
  // UTC+5 throughout the year in Ufa. Telegram's disable_notification delivers without sound.
  const ufaHour=new Date(at+5*3600000).getUTCHours();
  const silent=ufaHour>=23||ufaHour<7;
  const byDistrict=new Map(a.map(x=>[x.name,forecastEvents(x)]));
  const all=[...byDistrict.values()].flat();
  const updates=[];let failures=0;
  for(let i=0;i<rows.length;i+=5){
    const batch=await Promise.allSettled(rows.slice(i,i+5).map(async row=>{
      let state={};try{const v=JSON.parse(row.state||'{}');if(v&&typeof v==='object'&&!Array.isArray(v))state=v;}catch{}
      const available=byDistrict.get(row.district)??all;
      const fresh=available.filter(e=>!num(state[e.key])||at-state[e.key]>=ALERT_COOLDOWN);
      if(!fresh.length)return;
      await send(env,row.chat_id,alertText(fresh),null,silent);
      for(const e of fresh)state[e.key]=at;
      updates.push({id:row.chat_id,state:JSON.stringify(state)});
    }));
    failures+=batch.filter(x=>x.status==='rejected').length;
    if(i+5<rows.length)await new Promise(r=>setTimeout(r,250));
  }
  // Update only rows still subscribed; one statement keeps D1 query count low.
  if(updates.length){
    const json=JSON.stringify(updates);
    try{await env.DB.prepare("UPDATE weather_alert_subscribers SET state=(SELECT json_extract(value,'$.state') FROM json_each(?) WHERE json_extract(value,'$.id')=weather_alert_subscribers.chat_id) WHERE chat_id IN (SELECT json_extract(value,'$.id') FROM json_each(?))").bind(json,json).run();}
    catch{console.warn('Alert state update failed');failures++;}
  }
  return {status:updates.length?'Предупреждения обработаны':'Новых предупреждений нет',sent:updates.length,failed:failures};
}
async function usageInit(env){
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS weather_usage (chat_id TEXT PRIMARY KEY, bucket INTEGER NOT NULL, hits INTEGER NOT NULL, seen_at INTEGER NOT NULL)').run();
}
const localUsage=new Map();
async function requestAllowed(env,id){
  const now=Date.now(),bucket=Math.floor(now/60000),key=String(id),limit=key===String(env.ADMIN_ID)?60:12;
  let hits;
  if(env.DB)try{
    await usageInit(env);
    const row=await env.DB.prepare('INSERT INTO weather_usage(chat_id,bucket,hits,seen_at) VALUES(?,?,1,?) ON CONFLICT(chat_id) DO UPDATE SET hits=CASE WHEN bucket=excluded.bucket THEN MIN(hits+1,1000) ELSE 1 END,bucket=excluded.bucket,seen_at=excluded.seen_at RETURNING hits').bind(key,bucket,now).first();
    hits=row?.hits;
  }catch{console.warn('Usage database unavailable');}
  if(!num(hits)){
    if(localUsage.size>2000)localUsage.clear();
    const old=localUsage.get(key);hits=old?.bucket===bucket?old.hits+1:1;
    localUsage.set(key,{bucket,hits});
  }
  if(hits<=limit)return true;
  if(hits===limit+1)await send(env,id,'Слишком много запросов. Подожди минуту и попробуй снова.');
  return false;
}
async function jobInit(env){
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS weather_jobs (name TEXT PRIMARY KEY, checked_at INTEGER NOT NULL, sent INTEGER NOT NULL, failed INTEGER NOT NULL, status TEXT NOT NULL)').run();
}
async function recordJob(env,name,event,result){
  if(!env.DB)return;
  try{
    await jobInit(env);
    await env.DB.prepare('INSERT INTO weather_jobs(name,checked_at,sent,failed,status) VALUES(?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET checked_at=excluded.checked_at,sent=excluded.sent,failed=excluded.failed,status=excluded.status').bind(name,event?.scheduledTime??Date.now(),result.sent??0,result.failed??0,result.status??'Проверено').run();
  }catch{console.warn('Job statistics unavailable');}
}
function ufaLocal(ms){
  return new Date(ms+5*3600000).toISOString();
}
async function adminPanel(env,id){
  if(String(id)!==String(env.ADMIN_ID))return;
  if(!env.DB)return send(env,id,'База данных недоступна.');
  try{
    await dbInit(env);await morningInit(env);await alertInit(env);await usageInit(env);await jobInit(env);
    const counts=await env.DB.prepare('SELECT (SELECT COUNT(*) FROM weather_usage WHERE seen_at>=?) AS active,(SELECT COUNT(*) FROM weather_preferences) AS districts,(SELECT COUNT(*) FROM weather_subscribers) AS morning,(SELECT COUNT(*) FROM weather_alert_subscribers) AS alerts').bind(Date.now()-86400000).first();
    const ownerOff=await env.DB.prepare('SELECT chat_id FROM weather_morning_optouts WHERE chat_id=?').bind(String(id)).first();
    const {results}=await env.DB.prepare('SELECT name,checked_at,sent,failed,status FROM weather_jobs ORDER BY name').all();
    const jobs=results.map(x=>(x.name==='morning'?'🌅 Утренний прогноз':'🔔 Умные уведомления')+'\nПоследняя проверка: '+ufaLocal(x.checked_at).slice(0,16).replace('T',' ')+' (Уфа)\nОтправлено: '+x.sent+' · ошибок: '+x.failed+'\n'+x.status);
    return send(env,id,'<b>📊 Статистика владельца</b>\nАктивных за последние 24 часа: '+counts.active+'\nВыбрали район: '+counts.districts+'\nУтренний прогноз: '+(counts.morning+(ownerOff?0:1))+' (включая владельца)\nУмные уведомления: '+counts.alerts+'\n\n'+(jobs.length?jobs.join('\n\n'):'Проверок по расписанию пока нет.')+'\n\nНовые пользователи могут получать прогнозы без подписки. Лимит каждой рассылки — 35 подписчиков плюс владелец для утренней.',menu(env,id));
  }catch{return send(env,id,'Статистика пока недоступна.');}
}
function helpText(){
  return '<b>❓ Как пользоваться ботом</b>\n\n📍 Мой район — выбери район, чтобы видеть его погоду.\n🗓 На неделю — прогноз на 7 дней.\n🧥 Что надеть — совет по погоде.\n🚶 Когда выйти — удобное время на улице.\n🌅 Утренний прогноз — выбери время и включи ежедневную рассылку.\n🔔 Умные уведомления — предупреждения о переменах погоды.\n\nПогода рассчитана для одной точки района, прогноз может меняться. Источник: <a href="https://open-meteo.com/">Open-Meteo</a>. Для работы бот хранит числовой Telegram ID, выбранный район, время и статус рассылок, время последних запросов и предупреждений. Данные не показываются другим пользователям. Можно удалить свои настройки кнопкой ниже.\n\nПроект Obsidian Software Works.';
}
async function forgetData(env,id){
  if(!env.DB)return send(env,id,'Настройки не сохранены.');
  try{
    await dbInit(env);await morningInit(env);await alertInit(env);await usageInit(env);
    const k=String(id);
    for(const table of ['weather_preferences','weather_subscribers','weather_alert_subscribers','weather_morning_times','weather_daily_deliveries','weather_morning_optouts','weather_usage']){
      await env.DB.prepare('DELETE FROM '+table+' WHERE chat_id=?').bind(k).run();
    }
    // The operator ID is a deployment setting; disable its default morning subscription after reset.
    if(k===String(env.ADMIN_ID))await env.DB.prepare('INSERT OR IGNORE INTO weather_morning_optouts(chat_id) VALUES(?)').bind(k).run();
    return send(env,id,'✅ Район и персональные настройки удалены, рассылки выключены.'+(k===String(env.ADMIN_ID)?' ID владельца остаётся в настройках сервера.':''));
  }catch{return send(env,id,'Не удалось полностью удалить настройки. Попробуй ещё раз.');}
}
// Release metadata can be applied once by the owner without exposing a bot token.
const publicCommands=[
  {command:'start',description:'Открыть главное меню'},
  {command:'weather',description:'Погода сейчас'},
  {command:'today',description:'Прогноз на сегодня'},
  {command:'week',description:'Прогноз на неделю'},
  {command:'district',description:'Мой район'},
  {command:'all',description:'Погода по всем районам'},
  {command:'rank',description:'Сравнить районы'},
  {command:'out',description:'Когда лучше выйти'},
  {command:'clothes',description:'Что надеть'},
  {command:'changes',description:'Что изменится'},
  {command:'morning',description:'Утренний прогноз'},
  {command:'alerts',description:'Умные уведомления'},
  {command:'help',description:'Помощь и настройки данных'}
];
async function releaseProfile(env,id){
  if(String(id)!==String(env.ADMIN_ID))return;
  const short='Погода по 7 районам Уфы, прогноз на неделю и умные уведомления. Obsidian Software Works.';
  const description='🌦 Погода Уфы | 102\n\n• Прогноз по всем семи районам.\n• Погода на неделю и сравнение районов.\n• Когда лучше выйти и что надеть.\n• Утренний прогноз в выбранное время.\n• Предупреждения о переменах погоды.\n\nБесплатно. Места в автоматических рассылках ограничены. Источник прогноза: Open-Meteo.\n\nПроект Obsidian Software Works.';
  const tasks=[
    ['Краткое описание','setMyShortDescription',{short_description:short}],
    ['Полное описание','setMyDescription',{description}],
    ['Команды','setMyCommands',{commands:publicCommands}],
    ['Команды владельца','setMyCommands',{scope:{type:'chat',chat_id:id},commands:[...publicCommands,{command:'admin',description:'Статистика владельца'},{command:'releaseprofile',description:'Обновить профиль бота'}]}]
  ];
  const result=[];
  for(const [name,method,args] of tasks){
    try{await tg(env,method,args);result.push('✅ '+name);}catch{result.push('❌ '+name);}
  }
  return send(env,id,'<b>Профиль бота</b>\n'+result.join('\n')+'\n\n'+(result.every(x=>x.startsWith('✅'))?'Описание и команды обновлены.':'Не все изменения применены. Повтори /releaseprofile позже.'));
}
async function handle(env,m){
  if(m?.chat?.type!=='private'||!Number.isSafeInteger(m.chat.id)||typeof m.text!=='string')return;
  const id=m.chat.id,txt=m.text.trim();
  const valid=Object.values(B).includes(txt)||['/start','/help','/version','/admin','/releaseprofile','/week','/clothes','/weather','/today','/rank','/out','/changes','/district','/all','/settings','/alerts','/alertson','/alertsoff','/morning','/subscribe','/unsubscribe','/forget','✅ Включить утренний прогноз'].includes(txt)||districts.some(d=>txt==='📍 '+d[0]||txt==='⭐ '+d[0])||MORNING_TIMES.some(t=>txt==='⏰ '+t);
  if(!valid)return;
  if(![B.morningOff,B.unsubscribe,'/unsubscribe',B.alertsOff,'/alertsoff',B.forgetYes].includes(txt)&&!await requestAllowed(env,id))return;
  if(txt===B.admin||txt==='/admin')return adminPanel(env,id);
  if(txt==='/releaseprofile')return releaseProfile(env,id);
  if(txt===B.help||txt==='/help')return send(env,id,helpText(),helpMenu);
  if(txt===B.forget||txt==='/forget')return send(env,id,'Удалить выбранный район, историю уведомлений и отключить рассылки? Это можно настроить заново.',forgetMenu);
  if(txt===B.forgetYes)return forgetData(env,id);
  if(txt==='/version')return send(env,id,'<b>UFA WEATHER | 102</b>\nВерсия 2.0.1\n'+(env.DB?'Основной район, подписки и умные уведомления доступны.':'Сводка и прогнозы доступны. Сохранение района пока не подключено.'));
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
  if(txt===B.back){return send(env,id,'<b>UFA WEATHER | 102</b>\nВыбери нужный прогноз.',menu(env,id));}
  if(txt===B.morningTime)return morningSettings(env,id,'choose');
  const chosenTime=MORNING_TIMES.find(t=>txt==='⏰ '+t);
  if(chosenTime)return morningSettings(env,id,'time',chosenTime);
  if([B.morning,B.morningOn,B.morningOff,B.subscribe,B.unsubscribe,'/morning','/subscribe','/unsubscribe','✅ Включить утренний прогноз'].includes(txt)){
    return morningSettings(env,id,[B.morningOn,B.subscribe,'/subscribe','✅ Включить утренний прогноз'].includes(txt)?'on':[B.morningOff,B.unsubscribe,'/unsubscribe'].includes(txt)?'off':'status');
  }
  const i=districts.findIndex(d=>txt==='📍 '+d[0]);
  const actions=[B.now,B.daily,B.week,B.clothes,B.rank,B.out,B.outAny,B.outDay,B.change,B.district,B.all,'/start','/weather','/today','/rank','/out','/changes','/district','/all','/week','/clothes'];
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
    else if([B.week,'/week'].includes(txt))text=weekReport(selected);
    else if([B.clothes,'/clothes'].includes(txt))text=clothing(selected);
    else if([B.rank,'/rank'].includes(txt))text=ranking(a);
    else if([B.all,'/all'].includes(txt))text=report(a);
    else if([B.out,B.outDay,B.outAny,'/out'].includes(txt))text=outing(selected,txt===B.outAny);
    else if([B.change,'/changes'].includes(txt))text=changes(selected);
    else text=report(selected,[B.daily,'/today'].includes(txt));
    if(txt==='/start'&&env.DB&&!primary)text+='\n\n📍 Для начала выбери «Мой район», затем настрой утренний прогноз.';
  }catch{text='Не удалось получить прогноз. Попробуй ещё раз через пару минут.';}
  return send(env,id,text,i>=0?choices:[B.out,B.outDay,B.outAny,'/out'].includes(txt)?outingMenu:menu(env,id));
}
export default {
  async scheduled(event,env){
    if(event?.cron===ALERT_CRON){const result=await smartAlerts(event,env);await recordJob(env,'alerts',event,result??{});return;}
    // Recognize only the new production schedule. Legacy cron is ignored during propagation.
    if(event?.cron&&event.cron!==MORNING_CRON)return;
    const at=num(event?.scheduledTime)?event.scheduledTime:Date.now();
    const slot=event?.cron===MORNING_CRON?ufaLocal(at).slice(11,16):'07:30';
    const day=ufaLocal(at).slice(0,10);
    if(!MORNING_TIMES.includes(slot))return;
    const ownerId=String(env.ADMIN_ID);
    const recipients=new Map();
    if(!env.DB&&slot==='07:30')recipients.set(ownerId,null);
    if(env.DB){
      try{
        await dbInit(env);await morningInit(env);
        const owner=await env.DB.prepare("SELECT p.district,COALESCE(t.time,'07:30') AS time FROM (SELECT ? AS chat_id) o LEFT JOIN weather_preferences p ON p.chat_id=o.chat_id LEFT JOIN weather_morning_times t ON t.chat_id=o.chat_id LEFT JOIN weather_morning_optouts x ON x.chat_id=o.chat_id LEFT JOIN weather_daily_deliveries d ON d.chat_id=o.chat_id WHERE x.chat_id IS NULL AND (d.day IS NULL OR d.day<>?)").bind(ownerId,day).first();
        if(owner&&owner.time===slot)recipients.set(ownerId,owner.district??null);
        const {results}=await env.DB.prepare("SELECT s.chat_id,p.district FROM weather_subscribers s LEFT JOIN weather_preferences p ON p.chat_id=s.chat_id LEFT JOIN weather_morning_times t ON t.chat_id=s.chat_id LEFT JOIN weather_daily_deliveries d ON d.chat_id=s.chat_id WHERE COALESCE(t.time,'07:30')=? AND (d.day IS NULL OR d.day<>?) LIMIT 35").bind(slot,day).all();
        for(const x of results)if(x.chat_id!==ownerId)recipients.set(x.chat_id,x.district);
        if(slot==='07:30'){await usageInit(env);await env.DB.prepare('DELETE FROM weather_usage WHERE seen_at<?').bind(at-30*86400000).run();}
      }catch{await recordJob(env,'morning',event,{status:'Ошибка базы',failed:1});return;}
    }
    const ids=[...recipients];
    if(!ids.length){await recordJob(env,'morning',event,{status:'На это время нет рассылок',sent:0,failed:0});return;}
    let a;try{a=await weather();}catch{await recordJob(env,'morning',event,{status:'Прогноз недоступен',failed:ids.length});return;}
    const delivered=[];let failed=0;
    for(let i=0;i<ids.length;i+=5){
      const batch=await Promise.allSettled(ids.slice(i,i+5).map(async ([id,d])=>{await send(env,id,report(selectDistrict(a,d),true));delivered.push(String(id));}));
      failed+=batch.filter(x=>x.status==='rejected').length;
      if(i+5<ids.length)await new Promise(r=>setTimeout(r,250));
    }
    if(env.DB&&delivered.length)try{
      await env.DB.prepare("INSERT INTO weather_daily_deliveries(chat_id,day) SELECT value,? FROM json_each(?) WHERE 1 ON CONFLICT(chat_id) DO UPDATE SET day=excluded.day").bind(day,JSON.stringify(delivered)).run();
    }catch{failed++;console.warn('Morning delivery log unavailable');}
    await recordJob(env,'morning',event,{status:'Проверка завершена',sent:delivered.length,failed});
  },
  async fetch(req,env){
    const u=new URL(req.url);
    const reply=(s,status=200)=>new Response(s,{status,headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'}});
    if(!env.BOT_TOKEN||!/^\d+$/.test(env.ADMIN_ID||'')||!/^[-_a-zA-Z0-9]{24,128}$/.test(env.WEBHOOK_SECRET||''))return reply('Проверь настройки Worker',503);
    if(u.pathname==='/'&&req.method==='GET')return new Response('<meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><h2>Погода в Уфе 2.0.0</h2><form method=post action="/setup"><input type=password name=key placeholder="WEBHOOK_SECRET" required><button>Подключить Telegram</button></form>',{headers:{'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'"}});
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






