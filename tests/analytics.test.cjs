const { test } = require('node:test');
const assert = require('node:assert/strict');
const { select, group, average, csv } = require('../analytics');
const reading = (date,kg) => ({time:new Date(date).getTime(),kg,bmi:kg/4});
const now = new Date('2026-03-10T16:00:00').getTime();

test('last seven local dates, newest reading per day, unaggregated CSV',()=>{
  const records = [
    reading('2026-03-10T14:00',75),reading('2026-03-10T08:00',74),
    reading('2026-03-04T00:00',71),reading('2026-03-03T23:59',69),
    reading('2026-03-11T01:00',80),{time:0,bmi:NaN,kg:1}
  ];
  const {rows,points} = select(records,7,now);
  assert.deepEqual(points.map(p=>p.kg),[71,75]);
  assert.equal(points[1].day-points[0].day,6);
  assert.equal(average(points,'kg'),73);
  assert.equal(csv(rows).split('\r\n').length,4);
  assert.equal(select(records,0,now).rows.length,4);
  assert.deepEqual(select([],30,now).points,[]);
});

test('calendar weeks start Monday, monthly buckets span year boundaries',()=>{
  const {points} = select(['2025-12-31','2026-01-01','2026-01-04','2026-01-05']
    .map(day=>reading(day+'T12:00',70)),0,now);
  assert.deepEqual(group(points,'week').map(rows=>rows.length),[1,3]);
  assert.deepEqual(group(points,'month').map(rows=>rows.length),[3,1]);
  assert.equal(average(points,'bmi'),17.5);
});
