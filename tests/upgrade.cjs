const assert = require('node:assert/strict');
const { context, html } = require('./context.cjs');

function setup(code = '') {
    const c = context();
    c.run(`members=normalizeMembers([{name:'A'},{name:'B'},{name:'C'},{name:'D'}]); currentSchedule={}; historyArchive=[]; historySchedule={}; holidays=[]; currentOff=[]; slotsConfig={san:['Thứ 2']}; ${code}`);
    return c;
}

(async () => {
    // 1. Ensure html2canvas CDN removed & semantic landmarks + theme-init present
    assert.ok(!html.includes('cdnjs.cloudflare.com') && !/<script[^>]*html2canvas/i.test(html), 'must not depend on external html2canvas CDN');
    assert.ok(html.includes('<header') && html.includes('<nav') && html.includes('<main') && html.includes('<footer'), 'semantic HTML landmarks must exist');
    assert.ok(html.includes('<script id="theme-init">'), 'anti-FOUC script must carry id attribute so context.cjs extracts main script cleanly');

    // 2. allowBalanceBreak distributes overflow fairly (not pinned to first free index)
    let c = setup(`
        let seed = 7;
        Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    `);
    let overflowPicked = new Set();
    for (let i = 0; i < 30; i++) {
        c.run(`
            members = normalizeMembers([{name:'P0'},{name:'P1'},{name:'P2'},{name:'P3'}]);
            slotsConfig = { san:['Thứ 2','Thứ 3'], tret:['Thứ 2'], phong:['Thứ 2'] };
            members[0].busyDays = ['Thứ 2'];
        `);
        let out = null;
        try { out = c.run(`tryGenerate(true, true, false)`); } catch (e) { continue; }
        assert.ok(!out.localModeText.includes('<span') && !out.localModeText.includes('<br'), 'localModeText must not contain raw HTML tags');
        for (const day of ['Thứ 2', 'Thứ 3']) {
            for (const cell of Object.values(out.tempSchedule[day] || {})) {
                if (cell.name.startsWith('⚖️ ')) overflowPicked.add(cell.name.slice('⚖️ '.length));
            }
        }
    }
    assert.ok(overflowPicked.size >= 2, `allowBalanceBreak should spread extra shifts across eligible members, got: ${[...overflowPicked].join(',')}`);

    // 3. localModeText preserves warnings even when baseShifts === 0
    c = setup(`
        members = normalizeMembers([{name:'P0'},{name:'P1'},{name:'P2'},{name:'P3'},{name:'P4'}]);
        slotsConfig = { san:['Thứ 2'], tret:['Thứ 2'] }; // 2 slots < 5 members => baseShifts === 0
        members.forEach(m => m.busyDays = ['Thứ 2']); // forces allowBusyBreak
    `);
    const busyRes = c.run(`tryGenerate(true, true, true)`);
    assert.ok(busyRes.localModeText.includes('Dư người. Danh sách OFF:'), 'must preserve OFF list');
    assert.ok(busyRes.localModeText.includes('⚠️'), 'must preserve warning even when baseShifts === 0');
    assert.ok(!busyRes.localModeText.includes('<span') && !busyRes.localModeText.includes('<br'), 'warnings must be plain text');

    // 4. getShiftCount ignores holidays & full-holiday chotTuan does not mark offCycle
    c = setup(`
        holidays = ['Thứ 2'];
        currentSchedule = {'Thứ 2': { san: {name:'A', status:'pending'}, tret: {holiday:true} }};
    `);
    assert.equal(c.run(`getShiftCount('A')`), 0, 'getShiftCount must skip holiday days');
    await c.run(`chotTuan()`);
    assert.equal(c.run(`members.every(m => !m.offCycle)`), true, 'holiday-only week must not consume offCycle');

    // 5. scoreScheduleCandidate penalizes consecutive days & last-week repeats
    c = setup(`
        historySchedule = { 'Thứ 2': { san: {name:'A', status:'done'} } };
    `);
    const consecutiveScore = c.run(`scoreScheduleCandidate({
        'Thứ 2': { san: {name:'B', status:'pending'} },
        'Thứ 3': { san: {name:'B', status:'pending'} }
    })`);
    const spacedScore = c.run(`scoreScheduleCandidate({
        'Thứ 2': { san: {name:'B', status:'pending'} },
        'Thứ 4': { san: {name:'B', status:'pending'} }
    })`);
    const repeatSameDayTask = c.run(`scoreScheduleCandidate({ 'Thứ 2': { san: {name:'A', status:'pending'} } })`);
    const differentDayTask = c.run(`scoreScheduleCandidate({ 'Thứ 5': { phong: {name:'A', status:'pending'} } })`);
    assert.ok(consecutiveScore > spacedScore, 'consecutive days must score higher penalty than spaced days');
    assert.ok(repeatSameDayTask > differentDayTask, 'repeating last week day+task must score higher penalty');

    // 6. applyDebug supports both members array (cleaning orphaned schedule/off) and full backup state
    c = setup(`
        currentSchedule = {'Thứ 2': { san: {name:'A', status:'pending'}, tret: {name:'Ghost', status:'pending'} }};
        currentOff = ['A', 'Ghost'];
    `);
    c.element('debug-json').value = JSON.stringify([{name:'A'}, {name:'NewUser'}]);
    await c.run(`applyDebug()`);
    assert.equal(c.run(`members.length`), 2);
    assert.equal(c.run(`currentSchedule['Thứ 2'].tret`), undefined, 'orphaned member must be pruned from schedule');
    assert.deepEqual(Array.from(c.run(`currentOff`)), ['NewUser'], 'orphaned member must be pruned from currentOff');

    c.element('debug-json').value = JSON.stringify({
        members: [{name:'Z'}],
        schedule: {'Thứ 3': {san: {name:'Z', status:'done'}}},
        holidays: ['Chủ Nhật']
    });
    await c.run(`applyDebug()`);
    assert.equal(c.run(`members[0].name`), 'Z');
    assert.equal(c.run(`currentSchedule['Thứ 3'].san.status`), 'done');
    assert.deepEqual(Array.from(c.run(`holidays`)), ['Chủ Nhật']);

    // Invalid JSON rejected without crashing
    c.element('debug-json').value = '{bad json';
    await c.run(`applyDebug()`);
    assert.ok(c.alerts.some(a => a.includes('Lỗi JSON')), 'invalid JSON must report error');

    // 7. markAllPendingDone only updates non-holiday pending shifts
    c = setup(`
        holidays = ['Thứ 3'];
        currentSchedule = {
            'Thứ 2': { san: {name:'A', status:'pending'}, tret: {name:'B', status:'missed'} },
            'Thứ 3': { san: {name:'C', status:'pending'} }
        };
    `);
    await c.run(`markAllPendingDone({ skipConfirm: true })`);
    assert.equal(c.run(`currentSchedule['Thứ 2'].san.status`), 'done');
    assert.equal(c.run(`currentSchedule['Thứ 2'].tret.status`), 'missed', 'missed status must remain missed');
    assert.equal(c.run(`currentSchedule['Thứ 3'].san.status`), 'pending', 'holiday day must remain untouched');

    // 8. clearAllBusyDays clears busyDays while preserving longLeave & debts
    c = setup(`
        members[0].busyDays = ['Thứ 2', 'Thứ 3'];
        members[0].debts = [{day:'Thứ 2', task:'san', frozen:false}];
        members[1].isLongLeave = true;
    `);
    await c.run(`clearAllBusyDays({ skipConfirm: true })`);
    assert.equal(c.run(`members[0].busyDays.length`), 0);
    assert.equal(c.run(`members[0].debts.length`), 1);
    assert.equal(c.run(`members[1].isLongLeave`), true);

    // 9. buildScheduleText formats cleanly without HTML tags & marks (Phạt) and holidays
    c = setup(`
        holidays = ['Chủ Nhật'];
        currentSchedule = {
            'Thứ 2': { san: {name:'⚠️ A', isDebt:true, status:'pending'}, fridge: {name:'B', isDebt:false, status:'done'} }
        };
    `);
    const schText = c.run(`buildScheduleText(currentSchedule, { dateLabel: '30/11 – 06/12/2026', holidays, modeText: 'Dư người <span>x</span>' })`);
    assert.ok(schText.includes('Sân: A (Phạt)'));
    assert.ok(schText.includes('Tủ lạnh: B'));
    assert.ok(schText.includes('Chủ Nhật: 🌴 Nghỉ lễ'));
    assert.ok(!schText.includes('<span>') && !schText.includes('⚠️ '));

    // 10. computeScheduleSummary counts accurately
    const sum = c.run(`computeScheduleSummary({
        'Thứ 2': { san: {name:'A', isDebt:true, status:'done'}, tret: {name:'B', isDebt:false, status:'missed'} },
        'Thứ 3': { san: {name:'C', isDebt:false, status:'pending'} },
        'Chủ Nhật': { san: {name:'D', isDebt:false, status:'done'} }
    }, ['Chủ Nhật'])`);
    assert.deepEqual({...sum}, { total: 3, done: 1, missed: 1, pending: 1, debtCount: 1 });

    // 11. getCurrentWeekRange handles Sunday correctly (Sun Dec 6 2026 -> 30/11 – 06/12/2026)
    const sunRange = c.run(`getCurrentWeekRange(new Date(2026, 11, 6))`);
    assert.equal(sunRange.label, '30/11 – 06/12/2026');

    // 12. renameMember works with explicit newNameOverride without prompt()
    c = setup(`currentSchedule={'Thứ 2':{san:{name:'A',status:'pending'}}}; currentOff=['A'];`);
    c.run(`renameMember('A', "D'Anh")`);
    assert.equal(c.run(`members[0].name`), "D'Anh");
    assert.equal(c.run(`currentSchedule['Thứ 2'].san.name`), "D'Anh");
    assert.deepEqual(Array.from(c.run(`currentOff`)), ['B','C','D']);

    // 13. XSS escaping across rendered Spotlight, Mobile Cards, Leaderboard, and Member Table
    c = setup();
    c.ctx.xss = `Bad"><img src=x onerror=alert(1)>`;
    c.run(`
        members = normalizeMembers([{name: xss}]);
        currentSchedule = {'Thứ 2': {san: {name: xss, status: 'pending'}}};
        realRenderUI();
    `);
    for (const id of ['today-shifts-list', 'schedule-table-body', 'schedule-cards', 'leaderboard-body', 'member-table-body', 'busy-matrix-body']) {
        const rendered = c.element(id).innerHTML;
        assert.ok(!rendered.includes('<img'), `${id} must escape raw HTML`);
    }

    // 14. Poster themes contract & offline theme switching
    assert.deepEqual(Array.from(c.run(`Object.keys(POSTER_THEMES)`)), ['vibrant', 'pastel', 'midnight']);
    const beforeMembersJson = c.run(`JSON.stringify(members)`);
    c.run(`setPosterTheme('midnight')`);
    assert.equal(c.run(`posterTheme`), 'midnight');
    assert.equal(c.saved.get('cuxa_ui_poster_theme'), 'midnight');
    c.run(`setPosterTheme('invalid-theme')`);
    assert.equal(c.run(`posterTheme`), 'vibrant');
    assert.equal(c.run(`JSON.stringify(members)`), beforeMembersJson, 'poster theme must not touch member state');

    console.log('PASS: all 14 upgrade checks passed.');
})();
