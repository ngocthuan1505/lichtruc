const assert = require('node:assert/strict');
const {context} = require('./context.cjs');
const c = context();
c.run(`
    applyRemoteState({
        members:[{name:'Thuận'},{name:'Hân'},{name:'Trang'},{name:'Xa',isLongLeave:true}],
        schedule:Object.fromEntries(days.map(day=>[day,{san:{name:'Thuận',isDebt:true,debt:{day,task:'san'}}}])),
        off:['Thuận'], mode:'Dư người. Danh sách OFF: Thuận'
    });
`);
const off = expected => {
    assert.equal(c.run("currentOff.join()"),expected);
    assert.equal(JSON.parse(c.saved.get('cuxa_off_v22')).join(),expected);
};
off('Hân,Trang');
assert.equal(c.run("buildScheduleText().split('Thuận (Phạt)').length-1"),7);
const labels=[];
const paint=new Proxy({
    fillText:label=>labels.push(label),
    measureText:s=>({width:String(s).length*7}),
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}})
},{get:(obj,k)=>obj[k]??(()=>{})});
c.ctx.document.createElement=()=>({getContext:()=>paint});
for(const theme of ['vibrant','pastel','midnight']){
    labels.length=0;
    c.run(`renderSchedulePosterCanvas({theme:'${theme}'})`);
    assert.equal(labels.filter(s=>s==='Phạt').length,8); // seven cells plus the legend
    assert.ok(!labels.includes('Bù'));
}
const change = value => c.run(`manualChangeCell(days[0],'san',{value:'${value}'})`);
change('Trang');
off('Hân');
assert.equal(c.run('weekModeText'),'Danh sách OFF: Hân');
assert.equal(c.run('members[0].debts[0].kind'),'penalty');
change('---');
off('Hân,Trang');
change('Thuận');
off('Hân,Trang');
assert.equal(c.run('members[0].debts.length'),0);
c.run(`
    holidays=[days[0]];
    currentSchedule[days[0]].tret={name:'Trang'};
    members[1].debts=normalizeMembers([{name:'Hân',debts:[{day:days[1],task:'tret',kind:'makeup'}]}])[0].debts;
    manualChangeCell(days[1],'tret',{value:'Hân'});
`);
off('Trang');
assert.match(c.run('buildScheduleText()'),/Hân \(Bù\)/);
labels.length=0;
c.run('renderSchedulePosterCanvas({showStatus:true})');
assert.equal(labels.filter(s=>s==='Phạt').length,6);
assert.ok(labels.includes('Bù'));
c.run('currentSchedule={}; saveData()');
off('');
assert.ok(!c.run('weekModeText').includes('Trang'));
console.log('PASS: legacy penalties, PNG themes, Zalo, manual swap, refund, makeup, leave and OFF cache.');
