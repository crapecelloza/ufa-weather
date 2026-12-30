import worker from './worker.js';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync(':memory:');
const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...v){params=v;return this;},async run(){return stmt.run(...params);},async first(){return stmt.get(...params);},async all(){return {results:stmt.all(...params)};}};}};
const env={BOT_TOKEN:'fake',ADMIN_ID:'42',WEBHOOK_SECRET:'x'.repeat(32),DB};
let messages=[],calls=0;
global.fetch=async (url,opts)=>{
 if(url.includes('telegram.org')){messages.push(JSON.parse(opts.body)); return Response.json({ok:true})}
 calls++;
 const q=new URL(url).searchParams;
 assert.equal(q.get('latitude').split(',').length,7);
 assert.match(q.get('hourly'),/precipitation_probability/);
 return Response.json(Array.from({length:7},(_,i)=>({current:{time:'2026-12-31T07:30',temperature_2m:-5-i,weather_code:3,is_day:1,apparent_temperature:-9-i,wind_speed_10m:3},
 daily:{temperature_2m_min:[-10],temperature_2m_max:[-2],precipitation_probability_max:[70],weather_code:[71]},
 hourly:{time:Array.from({length:24},(_,j)=>'2026-12-31T'+String(j).padStart(2,'0')+':00'),temperature_2m:Array.from({length:24},(_,j)=>-j),apparent_temperature:Array(24).fill(-10),precipitation_probability:Array(24).fill(10),precipitation:Array(24).fill(0),wind_gusts_10m:Array(24).fill(5),weather_code:Array(24).fill(3)}})));
}
const req=(text,id=99,key=env.WEBHOOK_SECRET,e=env)=>worker.fetch(new Request('https://example.org/telegram',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':key},body:JSON.stringify({message:{chat:{id,type:'private'},text}})}),e);
assert.equal((await req('/start',42,'z')).status,403);
assert.equal(messages.length,0);
for(const [cmd,expected] of [['/start','Ощущается'],['📅 Сегодня','вероятность осадков'],['🏙 Сравнить районы','Разница'],['🚶 Когда выйти','осадки 10%'],['📉 Что изменится','⬇️'],['📍 Мой район','Выбери основной район'],['📍 Кировский','Ближайшие 8 часов']]){
 await req(cmd);assert.ok(messages.at(-1).text.includes(expected),cmd);assert.equal(messages.at(-1).chat_id,99);
 assert.ok(messages.at(-1).text.length<4096);
}
assert.equal(calls,1);
await req('/subscribe');assert.match(messages.at(-1).text,/Подписка включена/);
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
assert.match(messages.at(-1).text,/1\.2\.0/);
console.log('PASS: primary district selection, user isolation, forecasts, whole city, ranking, personalized cron, reset, version.');
