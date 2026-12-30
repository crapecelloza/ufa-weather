// UFA WEATHER 1.1 • Obsidian Software Works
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
  subscribe:'🔔 Подписаться',unsubscribe:'🔕 Отписаться',back:'⬅️ Главное меню'};
const source = '\n\n<a href="https://open-meteo.com/">Open-Meteo</a> · модельный прогноз по одной точке района';
const menu = env => ({keyboard:[[B.now,B.daily],[B.rank,B.out],[B.change,B.district],
  ...(env.DB?[[B.subscribe,B.unsubscribe]]:[])],resize_keyboard:true,is_persistent:true});
const choices = {keyboard:[...districts.map(d=>['📍 '+d[0]]),[B.back]],resize_keyboard:true};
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
  return '<b>🚶 Когда лучше выйти</b>\nБлижайшие 12 часов, отдельный прогноз для каждого района.\n\n'+a.map(x=>{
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
async function send(env,id,text,keyboard=menu(env)){
  await tg(env,'sendMessage',{chat_id:id,text,parse_mode:'HTML',link_preview_options:{is_disabled:true},reply_markup:keyboard});
}
async function dbInit(env){
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS weather_subscribers (chat_id TEXT PRIMARY KEY)').run();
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
async function handle(env,m){
  if(m?.chat?.type!=='private'||!Number.isSafeInteger(m.chat.id)||typeof m.text!=='string')return;
  const id=m.chat.id,txt=m.text.trim();
  if(txt==='/version')return send(env,id,'<b>UFA WEATHER | 102</b>\nВерсия 1.1.0\n'+(env.DB?'Утренние подписки доступны.':'Утренняя рассылка подключена для владельца.'));
  if(txt===B.district||txt==='/district'){return send(env,id,'Выбери район.',choices);}
  if(txt===B.back||txt==='/help'){return send(env,id,'<b>UFA WEATHER | 102</b>\nВыбери нужный прогноз.',menu(env));}
  if([B.subscribe,'/subscribe',B.unsubscribe,'/unsubscribe'].includes(txt)){
    try{return await send(env,id,await subscription(env,id,[B.subscribe,'/subscribe'].includes(txt)));}
    catch{return send(env,id,'Не удалось изменить подписку. Попробуй позже.');}
  }
  const i=districts.findIndex(d=>txt==='📍 '+d[0]);
  const actions=[ B.now,B.daily,B.rank,B.out,B.change,'/start','/weather','/today','/rank','/out','/changes'];
  if(i<0&&!actions.includes(txt))return;
  let text;
  try{
    const a=await weather();
    if(i>=0)text=detail(a[i]);
    else if([B.rank,'/rank'].includes(txt))text=ranking(a);
    else if([B.out,'/out'].includes(txt))text=outing(a);
    else if([B.change,'/changes'].includes(txt))text=changes(a);
    else text=report(a,[B.daily,'/today'].includes(txt));
  }catch{text='Не удалось получить прогноз. Попробуй ещё раз через пару минут.';}
  return send(env,id,text,i>=0?choices:menu(env));
}
export default {
  async scheduled(event,env){
    let text;
    try{text=report(await weather(),true);}catch{text='Не удалось получить утренний прогноз.';}
    const recipients=new Set([String(env.ADMIN_ID)]);
    if(env.DB){
      try{await dbInit(env);const {results}=await env.DB.prepare('SELECT chat_id FROM weather_subscribers LIMIT 35').all();for(const x of results)recipients.add(x.chat_id);}
      catch{console.warn('Subscriber database unavailable');}
    }
    const ids=[...recipients];
    for(let i=0;i<ids.length;i+=5){
      await Promise.allSettled(ids.slice(i,i+5).map(id=>send(env,id,text)));
    }
  },
  async fetch(req,env){
    const u=new URL(req.url);
    const reply=(s,status=200)=>new Response(s,{status,headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'}});
    if(!env.BOT_TOKEN||!/^\d+$/.test(env.ADMIN_ID||'')||!/^[-_a-zA-Z0-9]{24,128}$/.test(env.WEBHOOK_SECRET||''))return reply('Проверь настройки Worker',503);
    if(u.pathname==='/'&&req.method==='GET')return new Response('<meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><h2>Погода в Уфе 1.1</h2><form method=post action="/setup"><input type=password name=key placeholder="WEBHOOK_SECRET" required><button>Подключить Telegram</button></form>',{headers:{'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'"}});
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
