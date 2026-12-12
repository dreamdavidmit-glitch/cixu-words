'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const dir = path.resolve(__dirname, process.argv[2] || '../dist');
const C = require(path.join(dir, 'core.js'));
const Week = require(path.join(dir, 'weekly.js'));
const catalog = {ids:new Set(['a','b']), trackOf:new Map([['a','reading'],['b','listening']]), lists:new Map()};
const report = (s, today, offset=0) => Week.build({today, offset, log:s.studyLog,
  activity:d=>!!s.activity[d], words:Object.entries(s.words).map(([id,w])=>({
    id,source:'',first:w.firstLearnedReportOn,word:id,lapse:w.lastLapseDate
  }))});

test('Beijing midnight splits active time, even when Sunday crosses into a new week', () => {
  const s = C.fresh(), midnight = Date.parse('2026-12-13T16:00:00Z');
  C.recordStudyTime(s,midnight-30000,midnight+15000);
  assert.equal(C.studyDay(midnight),'2026-12-14');
  assert.equal(report(s,'2026-12-14').activeMs,15000);
  assert.equal(report(s,'2026-12-14',-1).activeMs,30000);
  assert.equal(report(s,'2026-12-14').previous.activeMs,0);
});

test('word views do not become answers and practice retries do not add new words', () => {
  const s = C.fresh(), date = '2026-12-07', now = Date.parse(date+'T13:00:00+08:00');
  C.see(s,'a',now);
  assert.equal(report(s,date).accuracy,null);
  s.session = C.makeSession('group','reading','1',0,['a'],'quiz');
  C.answer(s,'a',false,date,now+1,'recall');
  C.answer(s,'a',true,date,now+2,'recall');
  C.answer(s,'a',true,date,now+3,'recall');
  s.session=null;
  C.answer(s,'b',false,date,now+4,'recall');
  const restored=C.validate(JSON.parse(JSON.stringify(s)),catalog);
  const r=report(restored,date);
  assert.equal(r.newWords,1);
  assert.equal(r.attempts,4);
  assert.equal(r.accuracy,0.5);
  assert.deepEqual(r.hardest.map(w=>w.wrong),[1,1]);
  assert.equal(r.partial,false);
  assert.equal(report(C.fresh(),date).studyDays,0);
});

test('unfinished weeks use weighted accuracy, no future values, and same weekdays of the prior week', () => {
  const s=C.fresh();
  const add=(d,n,c)=>s.studyLog[d]={attempts:n,correct:c,activeMs:0};
  add('2026-12-21',20,10);
  add('2026-12-25',40,7);
  add('2026-12-28',1,1);
  add('2026-12-29',99,29);
  add('2026-12-30',40,40);
  const r=report(s,'2026-12-29');
  assert.deepEqual([r.start,r.end,r.attempts,r.accuracy],['2026-12-28','2027-01-03',100,0.30]);
  assert.equal(r.previous.attempts,20);
  assert.equal(r.days.filter(d=>d.future).length,5);
  assert.equal(report(s,'2026-12-29',1).start,r.start);
});

test('legacy backups and invalid breakdowns never invent results', () => {
  const s=C.fresh(), date='2026-12-13';
  delete s.studyLog;
  s.activity[date]=30;
  const restored=C.validate(s,catalog);
  const r=report(restored,date);
  assert.equal(r.legacy,true);
  assert.equal(r.accuracy,null);
  assert.equal(r.attempts,0);
  restored.studyLog[date]={attempts:3,correct:1,activeMs:30000,misses:[['','a',3],['wrong','a',1],['','unknown',1],['','b',-1],['','a',1]]};
  const log=C.validate(restored,catalog).studyLog;
  assert.deepEqual(log[date].misses,[['','a',1]]);
  Week.trim(log,'2027-02-07');
  assert.deepEqual(log[date],{attempts:3,correct:1,activeMs:30000});
});
