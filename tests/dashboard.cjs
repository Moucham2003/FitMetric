const assert = require('node:assert/strict')
const els = {}
const $ = id => els[id] ??= {value:'', get valueAsNumber(){return this.value===''?NaN:Number(this.value)},addEventListener(){},replaceChildren(){},showModal(){},append(){},querySelector(){return {}}}
global.document = {querySelector:$,createElement:()=>({querySelector:()=>({})})}
global.matchMedia=()=>({matches:false})
let storage
global.localStorage={getItem:()=>storage,setItem:(k,v)=>storage=v}
$('#cm').value=170
$('#wt').value=68
require(process.cwd()+'/script.js')
const f=$('#measure')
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
assert.equal(JSON.parse(storage).length,2)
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
console.log('Passed')
