const assert = require('node:assert/strict')
const els = {}
const classes = () => {
 const set = new Set()
 return {add:n=>set.add(n),remove:n=>set.delete(n),toggle:(n,on)=>on?set.add(n):set.delete(n),contains:n=>set.has(n)}
}
const $ = id => els[id] ??= {id:id.slice(1),classList:classes(),setAttribute(k,v){this[k]=v},value:'', get valueAsNumber(){return this.value===''?NaN:Number(this.value)},addEventListener(){},replaceChildren(){},showModal(){},append(){},querySelector(){return {}}}
global.document = {documentElement:{classList:classes()},querySelector:$,createElement:()=>({querySelector:()=>({})})}
global.matchMedia=()=>({matches:false})
const storage=new Map()
global.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
$('#activity').value='1.4'
$('#protein').value='20'
$('#fat').value='30'
$('#cm').value=170
$('#wt').value=68
require(process.cwd()+'/script.js')
const f=$('#measure')
f.elements={namedItem:()=>f.unit}
const submit=()=>f.onsubmit({preventDefault(){}})
const edit=(id,v)=>{$(id).value=v;f.oninput({target:$(id)})}
assert.match($('#result').innerHTML,/23.5/)
assert.equal($('#save').disabled,true)
edit('#wt',72);submit()
assert.match($('#result').innerHTML,/Healthy weight/)
assert.match($('#stats').innerHTML,/Within range/)
$('#save').onclick()
for(let i=0;i<10;i++) {
 f.unit={name:'unit',value:i%2?'metric':'imperial'}
 f.oninput({target:f.unit})
 assert.equal($('#wt').value,i%2?72:158.733)
}
edit('#wt',80);submit()
assert.match($('#result').innerHTML,/Overweight/)
$('#save').onclick()
$('#history').onclick()
assert.match($('#entries').innerHTML,/polyline/)
assert.equal(JSON.parse(storage.get("fitmetric.readings.v1")).length,2)
edit('#cm',200)
for (const [bmi,label] of [[18.49,'Underweight'],[18.5,'Healthy weight'],[25,'Overweight'],[30,'class I'],[35,'class II'],[40,'class III']]){
 edit('#wt',4*bmi);submit()
 assert.ok($('#result').innerHTML.includes(label))
}
$('#asian').checked=true
edit('#wt',92);submit()
assert.match($('#result').innerHTML,/at risk/)
edit('#wt',0);submit()
assert.match($('#error').textContent,/weight/)

const click=id=>$('#'+id).onclick()
const score=pattern=>assert.match($('#result').innerHTML,pattern)
edit('#cm',180)
edit('#wt',80)
submit()
click('calories')
assert.match($('#result').textContent,/age and sex/)
edit('#age',30)
edit('#sex','m')
submit()
score(/2,492/)
assert.match($('#stats').innerHTML,/1,780/)
edit('#activity','2')
score(/3,560/)
click('nutrition')
score(/3,560/)
assert.match($('#stats').innerHTML,/178 g/)
assert.match($('#stats').innerHTML,/445 g/)
assert.match($('#stats').innerHTML,/119 g/)
for (const id of ['protein','fat']) {
 for(const val of [35,10,35]) {
  $('#'+id).value=id==='fat'?Math.max(val,20):val
  $('#'+id).oninput()
  const carbs=100-Number($('#protein').value)-Number($('#fat').value)
  assert.ok(carbs>=45 && carbs<=65)
 }
}
edit('#sex','f')
submit()
score(/3,228/)
click('body')
score(/31.1%/)
assert.match($('#stats').innerHTML,/55.1 kg/)
click('goals')
$('#target').value=90
click('setGoal')
edit('#wt',85)
submit()
score(/50%/)
$('#target').value=75
click('setGoal')
edit('#wt',80)
submit()
score(/50%/)
edit('#wt',74)
submit()
score(/100%/)
click('clearGoal')
assert.ok(!storage.has('fitmetric.goal.v1'))
click('theme')
assert.equal(storage.get('fitmetric.theme'),'dark')
click('theme')
assert.equal(storage.get('fitmetric.theme'),'light')
$('#series').value='bmi'
$('#series').onchange()
assert.match($('#entries').innerHTML,/BMI · last 2/)
click('dashboard')
score(/22.8/)
console.log('Dashboard, energy, macros, composition, goals, history and theme passed')
