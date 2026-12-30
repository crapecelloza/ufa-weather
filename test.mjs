import worker from './worker.js';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync(':memory:');
const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...v){params=v;return this;},async run(){return stmt.run(...params);},async first(){return stmt.get(...params);},async all(){return {results:stmt.all(...params)};}};}};
const env={BOT_TOKEN:'fake',ADMIN_ID:'42',WEBHOOK_SECRET:'x'.repeat(32),DB};
let messages=[],calls=0;
let fixtureTime='2026-12-31T07:30';
global.fetch=async (url,opts)=>{
 if(url.includes('telegram.org')){messages.push(JSON.parse(opts.body)); return Response.json({ok:true})}
 calls++;
 const q=new URL(url).searchParams;
 assert.equal(q.get('latitude').split(',').length,7);
 assert.match(q.get('hourly'),/precipitation_probability/);
 return Response.json(Array.from({length:7},(_,i)=>({current:{time:fixtureTime,temperature_2m:-5-i,weather_code:3,is_day:1,apparent_temperature:-9-i,wind_speed_10m:3},
 daily:{temperature_2m_min:[-10],temperature_2m_max:[-2],precipitation_probability_max:[70],weather_code:[71]},
 hourly:{time:Array.from({length:24},(_,j)=>'2026-12-31T'+String(j).padStart(2,'0')+':00'),temperature_2m:Array.from({length:24},(_,j)=>-j),apparent_temperature:Array(24).fill(-10),precipitation_probability:Array.from({length:24},(_,j)=>i===0&&j===8?80:10),precipitation:Array.from({length:24},(_,j)=>i===0&&j===8?1:0),wind_gusts_10m:Array.from({length:24},(_,j)=>i===0&&j===9?17:5),weather_code:Array.from({length:24},(_,j)=>i===0&&j===8?71:3)}})));
}
const req=(text,id=99,key=env.WEBHOOK_SECRET,e=env)=>worker.fetch(new Request('https://example.org/telegram',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':key},body:JSON.stringify({message:{chat:{id,type:'private'},text}})}),e);
assert.equal((await req('/start',42,'z')).status,403);
assert.equal(messages.length,0);
for(const [cmd,expected] of [['/start','Ощущается'],['📅 Сегодня','шанс дождя или снега'],['🏙 Сравнить районы','Разница'],['🚶 Когда выйти','Дождь или снег маловероятны'],['📉 Что изменится','⬇️'],['📍 Мой район','Выбери основной район'],['📍 Кировский','Ближайшие 8 часов']]){
 await req(cmd);assert.ok(messages.at(-1).text.includes(expected),cmd);assert.equal(messages.at(-1).chat_id,99);
 assert.ok(messages.at(-1).text.length<4096);
}
assert.equal(calls,1);
await req('/subscribe');assert.match(messages.at(-1).text,/Включён/);
await req('/subscribe');assert.equal(db.prepare('SELECT COUNT(*) n FROM weather_subscribers').get().n,1);
await worker.scheduled({},env);assert.deepEqual(messages.slice(-2).map(x=>String(x.chat_id)).sort(),['42','99']);
await req('/unsubscribe');assert.equal(db.prepare('SELECT COUNT(*) n FROM weather_subscribers').get().n,0);
await worker.scheduled({},env);assert.equal(String(messages.at(-1).chat_id),'42');
await req('/start',100,env.WEBHOOK_SECRET,{...env,DB:undefined});assert.equal(messages.at(-1).chat_id,100);assert.ok(!messages.at(-1).reply_markup.keyboard.flat().includes('🔔 Подписаться'));
console.log('PASS: public forecasts, seven districts, menu, hourly trend, district forecast, subscription, unsubscribe, owner cron, webhook security, no DB mode, caching.');

await req('⭐ Дёмский',99);
assert.match(messages.at(-1).text,/Основной район: <b>Дёмский/);
await req('/weather',99);
assert.match(messages.at(-1).text,/Дёмский/);
assert.doesNotMatch(messages.at(-1).text,/Кировский/);
await req('/today',99);
assert.match(messages.at(-1).text,/Дёмский/);
assert.doesNotMatch(messages.at(-1).text,/Кировский/);
await req('/district',99);
assert.match(messages.at(-1).text,/Ближайшие 8 часов/);
await req('/all',99);
assert.match(messages.at(-1).text,/Кировский/);
await req('/rank',99);
assert.match(messages.at(-1).text,/Кировский/);
await req('/out',99);
assert.match(messages.at(-1).text,/Дёмский/);
assert.doesNotMatch(messages.at(-1).text,/Кировский/);
await req('/weather',100);
assert.match(messages.at(-1).text,/Кировский/);
await req('⭐ Кировский',42);
await req('/subscribe',99);
await worker.scheduled({},env);
const owner=messages.slice(-2).find(x=>String(x.chat_id)==='42');
const sub=messages.slice(-2).find(x=>String(x.chat_id)==='99');
assert.match(owner.text,/Кировский/);
assert.doesNotMatch(owner.text,/Дёмский/);
assert.match(sub.text,/Дёмский/);
assert.doesNotMatch(sub.text,/Кировский/);
await req('🌍 Без основного района',99);
await req('/weather',99);
assert.match(messages.at(-1).text,/Кировский/);
await req('/version',99);
assert.match(messages.at(-1).text,/1\.4\.1/);
console.log('PASS: primary district selection, user isolation, forecasts, whole city, ranking, personalized cron, reset, version.');


const alertEvent={cron:'15,45 * * * *',scheduledTime:Date.parse('2026-12-31T02:45:00Z')};
await req('⭐ Дёмский',99);
await req('⭐ Кировский',100);
await req('/alerts',99);assert.match(messages.at(-1).text,/выключены/);
await worker.scheduled(alertEvent,env);
assert.match(messages.at(-1).text,/выключены/);
await req('/alertson',99);assert.match(messages.at(-1).text,/включены/);
await req('/alertson',100);
const before=messages.length;
await worker.scheduled(alertEvent,env);
assert.equal(messages.length,before+1);
const notice=messages.at(-1);
assert.equal(String(notice.chat_id),'99');
assert.match(notice.text,/Дёмский/);
assert.match(notice.text,/возможен снег/);
assert.match(notice.text,/сильный ветер до 17 м\/с/);
assert.match(notice.text,/похолодание/);
assert.doesNotMatch(notice.text,/Кировский/);
assert.equal(notice.reply_markup,undefined);
assert.equal(notice.disable_notification,undefined);
assert.ok(notice.text.length<4096);
await worker.scheduled({...alertEvent,scheduledTime:alertEvent.scheduledTime+30*60*1000},env);
assert.equal(messages.length,before+1,'Duplicate suppressed');
assert.ok(db.prepare('SELECT state FROM weather_alert_subscribers WHERE chat_id=?').get('99').state.includes('Дёмский|snow'));
await worker.scheduled({...alertEvent,scheduledTime:Date.parse('2026-12-31T19:45:00Z')},env);
assert.equal(messages.length,before+2);
assert.equal(messages.at(-1).disable_notification,true);
await req('/alertsoff',99);
assert.match(messages.at(-1).text,/выключены/);
const after=messages.length;
await worker.scheduled({...alertEvent,scheduledTime:alertEvent.scheduledTime+24*60*60*1000},env);
assert.equal(messages.length,after);
assert.equal(db.prepare('SELECT COUNT(*) n FROM weather_alert_subscribers').get().n,1);
await worker.scheduled({cron:'30 2 * * *'},env);
assert.match(messages.at(-1).text,/сегодня/);
console.log('PASS: opt-in, district filtering, snow/wind/cooling, no repeated alerts, quiet hours, opt-out, existing morning cron.');


fixtureTime='2026-12-31T01:45';
const {default:nightWorker}=await import('./worker.js?night');
const nightReq=async text=>nightWorker.fetch(new Request('https://example.org/telegram',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':env.WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:99,type:'private'},text}})}),env);
await nightReq('⭐ Дёмский');
await nightReq('🚶 Когда выйти');
assert.match(messages.at(-1).text,/сегодня в 10:00/);
assert.match(messages.at(-1).text,/На улице мороз/);
assert.doesNotMatch(messages.at(-1).text,/Критерии|≤|модельный/);
assert.ok(messages.at(-1).reply_markup.keyboard.flat().includes('🌙 В любое время'));
await nightReq('🌙 В любое время');
assert.match(messages.at(-1).text,/сегодня в 02:00/);
await nightReq('☀️ Только днём');
assert.match(messages.at(-1).text,/сегодня в 10:00/);
console.log('PASS: plain language, daylight window, all-hours option, no technical explanation, cold-weather note.');


await req('/start',42);
assert.ok(messages.at(-1).reply_markup.keyboard.flat().includes('🌅 Утренний прогноз'));
assert.ok(!messages.at(-1).reply_markup.keyboard.flat().includes('🔔 Подписаться'));
await req('🌅 Утренний прогноз',42);
assert.match(messages.at(-1).text,/Включён/);
await req('🔕 Выключить утренний прогноз',42);
assert.match(messages.at(-1).text,/Выключен/);
const iOff=messages.length;
await worker.scheduled({cron:'30 2 * * *'},env);
assert.deepEqual(messages.slice(iOff).map(x=>String(x.chat_id)),['99']);
await req('✅ Включить на 07:30',42);
assert.match(messages.at(-1).text,/Включён/);
const iOn=messages.length;
await worker.scheduled({cron:'30 2 * * *'},env);
assert.deepEqual(messages.slice(iOn).map(x=>String(x.chat_id)).sort(),['42','99']);
await req('🔕 Отписаться',42);assert.match(messages.at(-1).text,/Выключен/);
await req('🔔 Подписаться',42);assert.match(messages.at(-1).text,/Включён/);
await req('🌅 Утренний прогноз',99);assert.match(messages.at(-1).text,/Включён/);
assert.equal(db.prepare('SELECT COUNT(*) n FROM weather_alert_subscribers').get().n,1);
console.log('PASS: clear morning menu, owner can disable/re-enable, other subscribers unchanged, legacy buttons, smart alerts independent.');
