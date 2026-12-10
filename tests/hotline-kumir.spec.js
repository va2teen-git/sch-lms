import { test, expect } from '@playwright/test';
import Database from 'better-sqlite3';
import path from 'path';

const TEST_STUDENT = {
  firstName: 'ТестХК',
  lastName: 'Агент',
  className: '8-класс',
};

function cleanupTestStudentDb() {
  try {
    const db = new Database(path.join(process.cwd(), 'telemetry.db'));
    for (const table of ['telemetry', 'hotline_kumir_progress', 'hotline_kumir_state']) {
      try {
        db.prepare(`DELETE FROM ${table} WHERE first_name = ? AND last_name = ?`).run(
          TEST_STUDENT.firstName,
          TEST_STUDENT.lastName
        );
      } catch {
        // table may not exist yet before first API hit
      }
    }
    db.close();
  } catch {
    // telemetry.db may not exist yet
  }
}

async function setupStudentSession(page) {
  await page.addInitScript((student) => {
    localStorage.setItem('student_firstName', student.firstName);
    localStorage.setItem('student_lastName', student.lastName);
    localStorage.setItem('student_class', student.className);
  }, TEST_STUDENT);
}

async function enterEditorRun(page, code) {
  await page.locator('#hk-code-editor').fill(code);
  await page.locator('#hk-btn-run').click();
}

async function runLinuxInModal(page, commands) {
  await expect(page.locator('#hk-terminal-overlay')).toBeVisible();
  const input = page.locator('#hk-term-input');
  for (const cmd of commands) {
    await input.fill(cmd);
    await input.press('Enter');
  }
  await page.locator('#hk-term-close').click();
  await expect(page.locator('#hk-terminal-overlay')).toBeHidden();
}

test.describe('Кибер-Boy: E2E (5 Levels, Manual Input, Lore Commands, 30/70, Interactables, Help, GBR Anim)', () => {
  test.beforeEach(() => {
    cleanupTestStudentDb();
  });

  test.afterAll(() => {
    cleanupTestStudentDb();
  });

  test('1. Viewport 1366x768, 30/70 split, mission panel, no unused UI, Help & Interactables, Anti-Paste & Idle-Zero', async ({ page }) => {
    await setupStudentSession(page);
    await page.setViewportSize({ width: 1366, height: 768 });

    const externalUrls = [];
    const consoleErrors = [];
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost') && !url.startsWith('data:')) {
        externalUrls.push(url);
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/games/hotline-kumir?seed=42&fastAnim=1&mute=1');
    await expect(page.locator('#hk-briefing-overlay')).toBeVisible();
    await page.locator('#hk-btn-start-mission').click();
    await expect(page.locator('#hk-briefing-overlay')).toBeHidden();

    expect(externalUrls).toEqual([]);
    expect(consoleErrors).toEqual([]);

    // No level selector in header, no bottom command reference buttons; level badge lives in mission panel
    await expect(page.locator('#hk-level-select')).toHaveCount(0);
    await expect(page.locator('header #hk-level-badge')).toHaveCount(0);
    await expect(page.locator('#hk-mission-panel #hk-level-badge')).toBeVisible();
    await expect(page.locator('#hk-mission-panel #hk-level-badge')).toContainText('Ур.1/6');
    await expect(page.locator('#hk-mission-desc')).toContainText('Старший');
    await expect(page.locator('#hk-mission-desc')).toContainText('Красный Синдикат');
    const missionDescText = await page.locator('#hk-mission-desc').innerText();
    expect(missionDescText).not.toMatch(/куратор|гбр/i);
    await expect(page.locator('#hk-mission-desc')).toContainText('ПК (T)');
    await expect(page.locator('#hk-clues-panel')).toHaveCount(0);
    await expect(page.locator('#hk-clue-slots')).toHaveCount(0);
    await expect(page.locator('#hk-inventory-panel')).toHaveCount(0);
    await expect(page.locator('#hk-inventory-grid')).toHaveCount(0);
    await expect(page.locator('#hk-inventory-detail')).toHaveCount(0);
    await expect(page.locator('#hk-btn-step')).toHaveCount(0);
    await expect(page.locator('#hk-btn-open-term')).toHaveCount(0);
    await expect(page.locator('#hk-code-panel #hk-btn-open-inventory')).toBeVisible();
    await expect(page.locator('#hk-inventory-count')).toContainText('2 · 0/8');
    await expect(page.locator('#hk-inventory-unread-dot')).toBeHidden();
    await expect(page.locator('#hk-snippets')).toHaveCount(0);
    await expect(page.locator('#hk-command-ref')).toHaveCount(0);

    // Live runner UI: no "Робот", radio budget visible, Starshiy contract visible, draft advisor triggers on 3x repeat
    await expect(page.locator('#hk-btn-cam-follow')).toContainText('БОЕЦ');
    await expect(page.locator('#hk-code-panel')).toContainText('РАПОРТ СТАРШЕМУ');
    await expect(page.locator('#hk-radio-budget')).toContainText('ЭФИР: ∞');
    await expect(page.locator('#hk-mission-objectives')).toContainText('Заказ Старшего');
    const rootVisibleText = await page.locator('#hotline-kumir-root').innerText();
    expect(rootVisibleText).not.toMatch(/робот/i);

    await page.locator('#hk-code-editor').fill('вправо\nвправо\nвправо');
    await expect(page.locator('#hk-algo-advisor')).toBeVisible();
    await expect(page.locator('#hk-algo-advisor')).toContainText('нц 3 раз');
    await page.locator('#hk-code-editor').fill('нц 3 раз\nвправо\nкц');
    await expect(page.locator('#hk-algo-advisor')).toBeHidden();

    // Progressive 3-tier Senior Radio Advisor button (#hk-btn-hint)
    await expect(page.locator('#hk-btn-hint')).toContainText('1/3');
    await page.locator('#hk-btn-hint').click();
    await expect(page.locator('#hk-algo-advisor')).toBeVisible();
    await expect(page.locator('#hk-algo-advisor')).toContainText('[1/3]');
    await expect(page.locator('#hk-btn-hint')).toContainText('2/3');
    await page.locator('#hk-btn-hint').click();
    await expect(page.locator('#hk-algo-advisor')).toContainText('[2/3]');
    await page.locator('#hk-btn-hint').click();
    await expect(page.locator('#hk-algo-advisor')).toContainText('[3/3]');

    const layoutOk = await page.evaluate(() => {
      const doc = document.documentElement;
      const editorPane = document.getElementById('hk-editor-pane').getBoundingClientRect();
      const arenaPane = document.getElementById('hk-arena-pane').getBoundingClientRect();
      const missionPanel = document.getElementById('hk-mission-panel').getBoundingClientRect();
      const codePanel = document.getElementById('hk-code-panel').getBoundingClientRect();
      const invBtn = document.getElementById('hk-btn-open-inventory').getBoundingClientRect();
      const editor = document.getElementById('hk-code-editor').getBoundingClientRect();
      const canvas = document.getElementById('hk-arena-canvas').getBoundingClientRect();
      const timer = document.getElementById('hk-turn-timer').getBoundingClientRect();
      const total = editorPane.width + arenaPane.width;
      return {
        noHorizontalOverflow: doc.scrollWidth <= doc.clientWidth,
        editorRatio: editorPane.width / total,
        arenaRatio: arenaPane.width / total,
        missionAboveEditor: missionPanel.bottom <= editor.top + 4,
        invBtnInsideCodePanel: invBtn.top >= codePanel.top && invBtn.bottom <= codePanel.bottom + 2 && invBtn.width > 80,
        editorVisible: editor.width > 200 && editor.height > 150,
        canvasVisible: canvas.width > 600 && canvas.height > 150,
        timerVisible: timer.width > 40 && timer.height > 20,
      };
    });
    expect(layoutOk.noHorizontalOverflow).toBe(true);
    expect(layoutOk.editorRatio).toBeGreaterThan(0.27);
    expect(layoutOk.editorRatio).toBeLessThan(0.33);
    expect(layoutOk.arenaRatio).toBeGreaterThan(0.67);
    expect(layoutOk.arenaRatio).toBeLessThan(0.73);
    expect(layoutOk.missionAboveEditor).toBe(true);
    expect(layoutOk.invBtnInsideCodePanel).toBe(true);
    expect(layoutOk.editorVisible).toBe(true);
    expect(layoutOk.canvasVisible).toBe(true);
    expect(layoutOk.timerVisible).toBe(true);

    // Anti-Paste protection on code editor
    const pasteBlocked = await page.evaluate(() => {
      const ed = document.getElementById('hk-code-editor');
      const ev = new Event('paste', { bubbles: true, cancelable: true });
      ed.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(pasteBlocked).toBe(true);
    await expect(page.locator('#hk-error-box')).toBeVisible();
    await expect(page.locator('#hk-error-box')).toContainText('Вставка отключена');

    // Help commands ("помощь" & "справка") open language manual without spending a turn
    await enterEditorRun(page, 'помощь');
    await expect(page.locator('#hk-help-overlay')).toBeVisible();
    await expect(page.locator('#hk-help-content')).toContainText('1. Движение и тактика');
    await expect(page.locator('#hk-help-content')).toContainText('2. Объекты и интерьер');
    await expect(page.locator('#hk-help-content')).toContainText('4. Арсенал штурма крыши');
    await expect(page.locator('#hk-help-content')).toContainText('5. Датчики (условия)');
    await expect(page.locator('#hk-help-content')).toContainText('бригада в здании');
    const helpModalText = await page.locator('#hk-help-content').innerText();
    expect(helpModalText).not.toMatch(/куратор|гбр/i);
    await page.locator('#hk-help-close').click();
    await expect(page.locator('#hk-help-overlay')).toBeHidden();
    expect(await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().turnIndex)).toBe(0);

    await enterEditorRun(page, 'справка датчики');
    await expect(page.locator('#hk-help-overlay')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#hk-help-overlay')).toBeHidden();
    expect(await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().turnIndex)).toBe(0);

    // Submitting empty code executes a 1-tick wait turn without errors
    await enterEditorRun(page, '');
    await expect(page.locator('#hk-error-box')).toBeHidden();
    expect(await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().turnIndex)).toBe(1);

    // Inspect two interior objects (urn at 8,2 and locker at 10,2) -> inventory button badge & unread dot update, modal shows artifacts
    await enterEditorRun(page, 'вверх; вверх\nнц 7 раз\nвправо\nкц\nосмотреть сверху');
    await expect(page.locator('#hk-inventory-count')).toContainText('3 · 1/8');
    await expect(page.locator('#hk-inventory-unread-dot')).toBeVisible();

    await enterEditorRun(page, 'вправо; вправо; осмотреть сверху');
    await expect(page.locator('#hk-inventory-count')).toContainText('4 · 2/8');
    expect(await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().inspectedCount)).toBe(2);

    // Open full inventory modal, read latest artifact, switch to l1-urn, filter categories & close via Escape without advancing turns
    const turnsBeforeInvModal = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().turnIndex);
    await page.locator('#hk-btn-open-inventory').click();
    await expect(page.locator('#hk-inventory-overlay')).toBeVisible();
    await expect(page.locator('#hk-inventory-modal-list [data-artifact-id]')).toHaveCount(4);
    await expect(page.locator('#hk-inventory-modal-viewer')).toContainText('Журнал дежурств КПП');
    await expect(page.locator('#hk-inventory-modal-viewer')).toContainText('unlock');

    await page.locator('#hk-inventory-modal-list [data-artifact-id="l1-urn"]').click();
    await expect(page.locator('#hk-inventory-modal-viewer')).toContainText('Скомканный лист смены');
    await expect(page.locator('#hk-inventory-modal-viewer')).toContainText('.gate.conf');
    await expect(page.locator('#hk-inventory-modal-viewer')).toContainText('Мысли бойца:');
    await expect(page.locator('#hk-inventory-unread-dot')).toBeHidden();

    await page.locator('#hk-inventory-filters [data-inv-filter="documents"]').click();
    await expect(page.locator('#hk-inventory-modal-list [data-artifact-id]')).toHaveCount(2);
    await page.locator('#hk-inventory-filters [data-inv-filter="gear"]').click();
    await expect(page.locator('#hk-inventory-modal-list [data-artifact-id]')).toHaveCount(2);
    await page.locator('#hk-inventory-modal-list [data-artifact-id="starter-usb"]').click();
    await expect(page.locator('#hk-inventory-modal-viewer')).toContainText('Накопитель /mnt/usb');
    await page.locator('#hk-inventory-filters [data-inv-filter="all"]').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('#hk-inventory-overlay')).toBeHidden();
    expect(await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().turnIndex)).toBe(turnsBeforeInvModal);

    // Highlight rectangles are sized to individual objects (door != urn != sofa)
    const rectsCheck = await page.evaluate(() => {
      const r = window.__HOTLINE_KUMIR_TEST__.getHighlightRects();
      const door = r.doors[0]?.rect;
      const urn = r.interactables.find((i) => i.id === 'l1-urn')?.rect;
      const sofa = r.interactables.find((i) => i.id === 'l1-sofa')?.rect;
      return { door, urn, sofa, exit: r.exit };
    });
    expect(rectsCheck.door.w).toBeLessThanOrEqual(20);
    expect(rectsCheck.door.h).toBeGreaterThanOrEqual(44);
    expect(rectsCheck.urn.w).toBeLessThanOrEqual(24);
    expect(rectsCheck.sofa.w).toBeGreaterThan(75);
    expect(rectsCheck.exit.w).toBeLessThanOrEqual(26);

    // Idle-Zero check: rAF must stay stopped during idle coding
    const statsBefore = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getRenderStats());
    await page.waitForTimeout(450);
    const statsAfter = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getRenderStats());
    expect(statsAfter.isLoopRunning).toBe(false);
    expect(statsAfter.rafFrames).toBe(statsBefore.rafFrames);
  });

  test('2. Browser KuMir interpreter handles valid steps, lore hints for «закрасить», syntax errors, and infinite loops', async ({ page }) => {
    await setupStudentSession(page);
    await page.goto('/games/hotline-kumir?seed=42&fastAnim=1&mute=1&skipBriefing=1');

    // Valid command moves agent
    await enterEditorRun(page, 'вправо');
    const st1 = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState());
    expect(st1.player.x).toBe(2);

    // Legacy "закрасить" guides student to "пометить"
    await enterEditorRun(page, 'закрасить');
    await expect(page.locator('#hk-error-box')).toBeVisible();
    await expect(page.locator('#hk-error-box')).toContainText('пометить');

    // Syntax error displays Russian message with line number
    await enterEditorRun(page, 'вправо\nнц 3 раз\n  вниз');
    await expect(page.locator('#hk-error-box')).toBeVisible();
    const errTxt = await page.locator('#hk-error-box').textContent();
    expect(errTxt).toContain('Строка 2');
    expect(errTxt).toContain('кц');

    // Empty infinite loop aborts safely via E_RT_INFINITE_LOOP
    await enterEditorRun(page, 'нц пока сверху свободно\nкц');
    await expect(page.locator('#hk-error-box')).toBeVisible();
    const loopErr = await page.locator('#hk-error-box').textContent();
    expect(loopErr).toContain('зацикливание');
  });

  test('3. Lesson header entry left of Logo-Storm, removed from /courses, sequential 6-level playthrough with SQLite progress', async ({ page }) => {
    await setupStudentSession(page);
    await page.setViewportSize({ width: 1366, height: 768 });

    // Verify /courses no longer renders Hotline KuMir button
    await page.goto('/courses');
    await expect(page.locator('#hotline-kumir-counter')).toHaveCount(0);

    // Verify lesson header has "Кибер-Boy" link strictly to the left of "Лого-Шторм"
    await page.goto('/lesson/8-класс/7');
    const cyberLink = page.locator('#cyber-boy-link');
    const sprintBtn = page.locator('#sprint-toggle');
    await expect(cyberLink).toBeVisible();
    await expect(cyberLink).toContainText('Кибер-Boy');
    await expect(sprintBtn).toBeVisible();

    const headerPositions = await page.evaluate(() => {
      const c = document.getElementById('cyber-boy-link').getBoundingClientRect();
      const s = document.getElementById('sprint-toggle').getBoundingClientRect();
      return { cyberRight: c.x + c.width, sprintLeft: s.x };
    });
    expect(headerPositions.cyberRight).toBeLessThanOrEqual(headerPositions.sprintLeft + 2);

    await cyberLink.click();
    await page.waitForURL(/\/games\/hotline-kumir\?returnTo=/);
    await expect(page.locator('#hk-back-link')).toHaveAttribute('href', '/lesson/8-класс/7');

    // Trying to skip to ?level=6 must still load level 1
    await page.goto('/games/hotline-kumir?level=6&seed=42&fastAnim=1&mute=1&skipBriefing=1');
    await expect.poll(() => page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().levelId)).toBe(1);

    // Level 1
    const tel1Promise = page.waitForResponse((r) => r.url().includes('/api/hotline-kumir/progress') && r.status() === 200);
    await enterEditorRun(page, 'вверх; вверх\nнц 4 раз\nвправо\nкц\nподключиться');
    await expect(page.locator('#hk-terminal-overlay')).toBeVisible();
    await expect(page.locator('#hk-term-output')).toContainText('КПП-01');
    await page.locator('#hk-term-coach').click();
    await expect(page.locator('#hk-term-advisor')).toBeVisible();
    await expect(page.locator('#hk-term-advisor')).toContainText('[1/3]');
    const termIn = page.locator('#hk-term-input');
    for (const c of ['ls -la', 'gatectl status', 'cat .gate.conf', 'unlock 4821']) {
      await termIn.fill(c);
      await termIn.press('Enter');
    }
    await page.locator('#hk-term-close').click();
    await expect(page.locator('#hk-terminal-overlay')).toBeHidden();
    await enterEditorRun(page, 'нц 10 раз\nвправо\nкц\nпометить\nвправо; вправо; вправо\nнц 4 раз\nвниз\nкц');
    await expect(page.locator('#hk-result-overlay')).toBeVisible();
    await expect(page.locator('#hk-result-debrief')).toBeVisible();
    await expect(page.locator('#hk-result-debrief')).toContainText('Старший:');
    await tel1Promise;

    // Clear localStorage level cache & reload -> server SQLite state must resume directly at Level 2!
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith('cyber_boy_level:')) localStorage.removeItem(k);
      }
    });
    await page.goto('/games/hotline-kumir?seed=42&fastAnim=1&mute=1&skipBriefing=1');
    await expect.poll(() => page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().levelId)).toBe(2);
    await expect(page.locator('#hk-level-badge')).toContainText('Ур.2/6');
    await expect(page.locator('#hk-radio-budget')).toContainText('ЭФИР: 0/6');
    await expect(page.locator('#hk-mission-objectives')).toContainText('Заказ Старшего');

    // Level 2 (inspect mandatory badge clue l2-urn, then terminal, relay & lift)
    await enterEditorRun(page, 'нц 6 раз\nвправо\nкц\nосмотреть сверху\nвлево; вниз; подключиться');
    await runLinuxInModal(page, [
      'cat ~/.bash_history',
      'camctl status',
      'laserctl status',
      'cd /srv/desk',
      'grep -i token .env',
      'camctl off cam-01 NEON-774',
      'laserctl off L1 NEON-774',
    ]);
    await enterEditorRun(page, 'вверх\nнц 5 раз\nвправо\nкц\nнц 5 раз\nвниз\nкц\nпометить\nнц 5 раз\nвверх\nкц\nнц 9 раз\nвправо\nкц\nвниз');
    await expect(page.locator('#hk-result-overlay')).toBeVisible();
    await expect(page.locator('#hk-result-debrief')).toContainText('Старший:');

    // Level 3 (3-tile cable bus, split vault_unlock A03 + MEOA-902)
    await page.locator('#hk-btn-next-level').click();
    await expect(page.locator('#hk-briefing-text')).toContainText('Неон-Плаз');
    await page.locator('#hk-btn-start-mission').click();
    await enterEditorRun(
      page,
      'нц 4 раз\nвправо\nкц\nвверх\nнц 5 раз\nвправо\nкц\nвниз; укрыться; бросить вправо; вниз; вправо; вправо; вниз; подключиться'
    );
    await runLinuxInModal(page, [
      'chmod +r /opt/vault/coords.txt',
      'cat /opt/vault/coords.txt',
      'find /home -name "*.dmp"',
      'strings /home/analyst/.cache/core.dmp | grep PASS',
      'echo TUVPQS05MDI= | base64 -d',
      'vault_unlock A03 MEOA-902',
    ]);
    await enterEditorRun(
      page,
      'вниз; вниз; вниз\nнц 3 раз\nвправо\nкц\nнц 3 раз\nвправо\nпометить\nкц\nвлево; влево; вверх; выбить дверь вверх; вверх; вверх\nнц 5 раз\nвправо\nкц'
    );
    await expect(page.locator('#hk-result-overlay')).toBeVisible();

    // Level 4 (2 relays, sudo gridctl --port 9090, cron 777 append)
    await page.locator('#hk-btn-next-level').click();
    await page.locator('#hk-btn-start-mission').click();
    await enterEditorRun(page, 'нц 4 раз\nвправо\nкц\nнц 5 раз\nвниз\nкц\nнц 8 раз\nвправо\nкц\nподключиться');
    await runLinuxInModal(page, [
      'ps aux',
      'ss -tulpn',
      'sudo -l',
      'sudo gridctl reset --port 9090 --no-alarm',
      'echo "tar -czf /mnt/usb/audit.tar.gz /srv/secret" >> /opt/scripts/backup.sh',
    ]);
    await enterEditorRun(
      page,
      'вверх\nнц 8 раз\nвправо\nкц\nпометить\nнц 8 раз\nвлево\nкц\nвверх; вверх; бросить влево\nнц 3 раз\nвверх\nкц\nнц 3 раз\nвправо\nкц\nпометить'
    );
    await enterEditorRun(
      page,
      'вправо; вправо; вправо; вниз\nнц пока не снизу опасно\n  ждать\nкц\nвниз; отключить влево; вправо; вправо; вправо; вниз'
    );
    await expect(page.locator('#hk-result-overlay')).toBeVisible();

    // Level 5 (2 relays)
    await page.locator('#hk-btn-next-level').click();
    await page.locator('#hk-btn-start-mission').click();
    await enterEditorRun(
      page,
      'нц 4 раз\nвправо\nкц\nнц 6 раз\nвниз\nкц\nвправо; пометить\nнц 6 раз\nвправо\nкц\nнц 3 раз\nвверх\nкц\nподключиться'
    );
    await runLinuxInModal(page, [
      'find / -name "id_rsa" 2>/dev/null',
      'chmod 600 /home/root_backup/.ssh/id_rsa',
      'scp -P 2222 -i /home/root_backup/.ssh/id_rsa master@127.0.0.1:/vault/dump.sql /mnt/usb/',
      'rm /var/log/access.log',
    ]);
    await expect(page.locator('#hk-gbr-tracker')).toBeVisible();
    const tel5Promise = page.waitForResponse((r) => r.url().includes('/api/hotline-kumir/progress') && r.status() === 200);
    await enterEditorRun(
      page,
      'вниз; вниз; вниз\nнц 8 раз\nвправо\nкц\nвверх\nнц пока не сверху опасно\n  ждать\nкц\nвверх; вверх; отключить влево\nнц 6 раз\nвправо\nкц\nвверх; пометить; вверх; влево; вверх; вверх; вправо'
    );
    await expect(page.locator('#hk-result-overlay')).toBeVisible();
    await tel5Promise;

    // Level 6: Rooftop Boss Fight (Dark Souls intro cutscene -> mandatory loops + branches, 3 phases)
    await page.locator('#hk-btn-next-level').click();
    await expect(page.locator('#hk-briefing-title')).toContainText('КРЫША СИНДИКАТА');
    await page.locator('#hk-btn-start-mission').click();

    // Verify Dark Souls boss intro cutscene appears with subtitle & skip button, then transitions cleanly into combat
    await expect(page.locator('#hk-boss-cutscene')).toBeVisible();
    await expect(page.locator('#hk-cutscene-canvas')).toBeVisible();
    await expect(page.locator('#hk-boss-cutscene')).toContainText(/(05:05|Никто не уходит|Активирую|ЖЕЛЕЗНЫЙ АРХИТЕКТОР)/);
    const cutscenePlaying = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.isCutsceneActive());
    expect(cutscenePlaying).toBe(true);
    await page.locator('#hk-cutscene-skip').click();
    await expect(page.locator('#hk-boss-cutscene')).toBeHidden();
    const cutsceneAfterSkip = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.isCutsceneActive());
    expect(cutsceneAfterSkip).toBe(false);

    await expect(page.locator('#hk-level-badge')).toContainText('Ур.6/6');
    await expect(page.locator('#hk-track-label')).toHaveText('07 · ЖЕЛЕЗНЫЙ АРХИТЕКТОР');

    // Quick [R] reset on Level 6 skips cutscene and stays directly in combat
    await page.locator('#hk-btn-reset').click();
    await expect(page.locator('#hk-boss-cutscene')).toBeHidden();
    await expect(page.locator('#hk-boss-bar')).toBeVisible();
    const bossAudioP1 = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getAudioState());
    expect(bossAudioP1.bossTrackUnlocked).toBe(true);
    expect(bossAudioP1.trackCount).toBe(7);
    expect(bossAudioP1.trackId).toBe('iron-architect');
    expect(bossAudioP1.bossPhase).toBe(1);
    expect(bossAudioP1.bpm).toBe(152);
    await expect(page.locator('#hk-boss-bar')).toBeVisible();
    await expect(page.locator('#hk-boss-name')).toContainText('ЖЕЛЕЗНЫЙ АРХИТЕКТОР');
    await expect(page.locator('#hk-boss-phase')).toContainText('ФАЗА 1/3');
    await expect(page.locator('#hk-boss-hp-text')).toContainText('15/15 HP');
    await expect(page.locator('#hk-ammo-badge')).toContainText('4/4');
    await expect(page.locator('#hk-dodge-badge')).toContainText('ГОТОВ');

    // Verify 1366x768 layout still fits cleanly without viewport overflow when Boss HUD bar is shown
    const bossLayout = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      scrollH: document.documentElement.scrollHeight,
      clientH: document.documentElement.clientHeight,
    }));
    expect(bossLayout.scrollW).toBeLessThanOrEqual(bossLayout.clientW + 2);
    expect(bossLayout.scrollH).toBeLessThanOrEqual(bossLayout.clientH + 2);

    // Single commands without loop+branching must be blocked by roof EW
    await enterEditorRun(page, 'вправо');
    await expect(page.locator('#hk-error-box')).toBeVisible();
    await expect(page.locator('#hk-error-box')).toContainText('РЭБ крыши глушит');

    const bossCombatAi = [
      'алг Штурм',
      'нач',
      '  нц 24 раз',
      '    если под прицелом то Маневр иначе Бой все',
      '  кц',
      'кон',
      'алг Маневр',
      'нач',
      '  если уворот готов то',
      '    если слева свободно и не слева опасно то уворот влево',
      '    иначе если справа свободно и не справа опасно то уворот вправо',
      '    иначе если сверху свободно и не сверху опасно то уворот вверх',
      '    иначе если снизу свободно и не снизу опасно то уворот вниз',
      '    иначе уворот влево все все все все',
      '  иначе',
      '    если слева свободно и не слева опасно то влево',
      '    иначе если справа свободно и не справа опасно то вправо',
      '    иначе если сверху свободно и не сверху опасно то вверх',
      '    иначе если снизу свободно и не снизу опасно то вниз',
      '    иначе ждать все все все все',
      '  все',
      'кон',
      'алг Бой',
      'нач',
      '  если босс оглушен и рядом босс то',
      '    нож',
      '  иначе',
      '    если босс уязвим и босс в прицеле и есть патроны то',
      '      выстрел',
      '    иначе',
      '      если рядом босс то',
      '        нож',
      '      иначе',
      '        если не есть патроны то',
      '          перезарядка',
      '        иначе',
      '          если босс в прицеле то',
      '            ждать',
      '          иначе',
      '            если сверху свободно и не сверху опасно то вверх',
      '            иначе если справа свободно и не справа опасно то вправо',
      '            иначе если снизу свободно и не снизу опасно то вниз',
      '            иначе ждать все все все',
      '          все',
      '        все',
      '      все',
      '    все',
      '  все',
      'кон',
    ].join('\n');

    for (let burst = 0; burst < 6; burst++) {
      const bState = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState());
      if ((bState.boss?.hp ?? 0) <= 0) break;
      await enterEditorRun(page, bossCombatAi);
    }

    const postBossState = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState());
    expect(postBossState.boss.hp).toBe(0);
    expect(postBossState.exitUnlocked).toBe(true);
    await expect(page.locator('#hk-boss-hp-text')).toContainText('0/15 HP');
    const bossAudioP3 = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getAudioState());
    expect(bossAudioP3.bossPhase).toBe(3);
    expect(bossAudioP3.bpm).toBe(176);

    // Compute clean path to rooftop exit E(10,1) and extract
    const exitProgram = await page.evaluate(() => {
      const s = window.__HOTLINE_KUMIR_TEST__.getState();
      const cmds = [];
      let cx = s.player.x;
      let cy = s.player.y;
      while (cy > 2) {
        if (s.tiles[cy - 1][cx] !== 'WALL') {
          cmds.push('вверх');
          cy--;
        } else if (cx > 6) {
          cmds.push('влево');
          cx--;
        } else {
          cmds.push('вправо');
          cx++;
        }
      }
      while (cx < 10) {
        cmds.push('вправо');
        cx++;
      }
      while (cx > 10) {
        cmds.push('влево');
        cx--;
      }
      cmds.push('вверх');
      return cmds.join('\n');
    });
    const tel6Promise = page.waitForResponse((r) => r.url().includes('/api/hotline-kumir/progress') && r.status() === 200);
    await enterEditorRun(page, exitProgram);
    await expect(page.locator('#hk-result-overlay')).toBeVisible();
    await expect(page.locator('#hk-result-title')).toContainText('МИССИЯ 6 ВЫПОЛНЕНА');
    await expect(page.locator('#hk-campaign-badge')).toBeVisible();
    await expect(page.locator('#hk-campaign-badge')).toContainText('6/6');
    await tel6Promise;

    // Verify SQLite records directly
    const db = new Database(path.join(process.cwd(), 'telemetry.db'));
    const telRows = db
      .prepare(
        `SELECT action_type, course_slug, lesson_id, level_number
         FROM telemetry
         WHERE first_name = ? AND last_name = ? AND action_type = 'hotline_kumir_complete'`
      )
      .all(TEST_STUDENT.firstName, TEST_STUDENT.lastName);
    expect(telRows.length).toBeGreaterThanOrEqual(6);
    expect(telRows[0].course_slug).toBe('games');
    expect(telRows[0].lesson_id).toBe('hotline-kumir');
    expect(telRows[0].level_number).toBe(0);

    const progRows = db
      .prepare(`SELECT level_id, best_rank FROM hotline_kumir_progress WHERE first_name = ? AND last_name = ?`)
      .all(TEST_STUDENT.firstName, TEST_STUDENT.lastName);
    expect(progRows.length).toBe(6);

    const stateRow = db
      .prepare(`SELECT current_level FROM hotline_kumir_state WHERE first_name = ? AND last_name = ?`)
      .get(TEST_STUDENT.firstName, TEST_STUDENT.lastName);
    expect(stateRow?.current_level).toBe(6);
    db.close();
  });

  test('4. Fail-Forward ESCAPE_RACE: camera alarm triggers GBR dispatch (not Game Over) and allows extraction', async ({ page }) => {
    await setupStudentSession(page);
    await page.goto('/games/hotline-kumir?seed=77&fastAnim=1&mute=1&skipBriefing=1');

    // Intentionally enter camera cone (12,7)
    await enterEditorRun(page, 'нц 6 раз\nвправо\nкц\nвниз; вниз\nнц 5 раз\nвправо\nкц');
    await expect(page.locator('#hk-gbr-tracker')).toBeVisible();
    const stAlarm = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState());
    expect(stAlarm.phase).toBe('ESCAPE_RACE');

    // Move back, unlock door, extract before ETA hits 0
    await enterEditorRun(page, 'нц 5 раз\nвлево\nкц\nвверх; вверх; влево; вверх; вверх; подключиться');
    await runLinuxInModal(page, ['unlock 4821']);
    await enterEditorRun(page, 'нц 9 раз\nвправо\nкц\nпометить\nвправо; вправо; вправо\nнц 4 раз\nвниз\nкц');

    await expect(page.locator('#hk-result-overlay')).toBeVisible();
    const endState = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState());
    expect(endState.lastResult.styleBadge).toBe('ESCAPE');
    expect(endState.lastResult.outcomeBranch).toBe('escape_before_gbr');
  });

  test('5. Fail-Forward GBR_BREACH_COMBAT: wait until ETA=0, fight spawned GBR unit with KuMir, extract', async ({ page }) => {
    await setupStudentSession(page);
    await page.goto('/games/hotline-kumir?mask=tony&seed=77&fastAnim=1&mute=1&skipBriefing=1');

    await enterEditorRun(page, 'нц 6 раз\nвправо\nкц\nвниз; вниз\nнц 5 раз\nвправо\nкц');
    await expect(page.locator('#hk-gbr-tracker')).toBeVisible();

    // Advance timeouts until GBR enters the building
    await page.evaluate(() => {
      while (!window.__HOTLINE_KUMIR_TEST__.getState().gbrSpawned) {
        window.__HOTLINE_KUMIR_TEST__.forceTimeout();
      }
    });

    const combatState = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState());
    expect(combatState.phase).toBe('GBR_BREACH_COMBAT');
    await expect(page.locator('#hk-phase-badge')).toContainText('БОЙ С БРИГАДОЙ');
    await expect(page.locator('#hk-gbr-tracker')).toContainText('БРИГАДА');
    const trackerText = await page.locator('#hk-gbr-tracker').innerText();
    expect(trackerText).not.toMatch(/гбр/i);

    const killIfNear = 'если рядом враг то\n  оглушить\n  обезвредить\nвсе';
    await enterEditorRun(
      page,
      `${killIfNear}\nнц 5 раз\n  ${killIfNear}\n  влево\nкц\nвверх; ${killIfNear}; вверх; ${killIfNear}; влево; ${killIfNear}; вверх; ${killIfNear}; вверх; подключиться`
    );
    await runLinuxInModal(page, ['unlock 4821']);

    await enterEditorRun(
      page,
      `${killIfNear}\nнц 9 раз\n  ${killIfNear}\n  вправо\nкц\nпометить\nнц 3 раз\n  ${killIfNear}\n  вправо\nкц\nнц 4 раз\n  ${killIfNear}\n  вниз\nкц\nнц пока не рядом враг\n  ждать\nкц\nоглушить\nобезвредить`
    );

    await expect(page.locator('#hk-result-overlay')).toBeVisible();
    const finalState = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState());
    expect(finalState.lastResult.styleBadge).toBe('COMBAT');
    expect(finalState.lastResult.outcomeBranch).toBe('combat_gbr');
  });

  test('6. Approaching GBR van animation, FX Idle-Zero <= 420ms, Atlas + Camera modes & render all 5 themes', async ({ page }) => {
    await setupStudentSession(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/games/hotline-kumir?seed=42&mute=1&skipBriefing=1');
    await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.waitForAtlasReady());

    // Trigger alarm on Level 1 in normal mode and verify approaching GBR van animation
    await enterEditorRun(page, 'нц 6 раз\nвправо\nкц\nвниз; вниз\nнц 5 раз\nвправо\nкц');
    await expect(page.locator('#hk-gbr-tracker')).toBeVisible();
    await expect(page.locator('#hk-gbr-van-marker')).toBeVisible();
    await page.waitForTimeout(550);

    const gbr1 = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getGbrAnimationState());
    expect(gbr1.active).toBe(true);
    expect(gbr1.x).not.toBeNull();
    expect(gbr1.animating).toBe(false);

    // Advance 2 turns so GBR drives closer to building entrance
    await page.evaluate(() => {
      window.__HOTLINE_KUMIR_TEST__.forceTimeout();
      window.__HOTLINE_KUMIR_TEST__.forceTimeout();
    });
    await page.waitForTimeout(550);
    const gbr2 = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getGbrAnimationState());
    expect(gbr2.progress).toBeGreaterThan(gbr1.progress);
    expect(gbr2.x).toBeGreaterThan(gbr1.x);
    expect(gbr2.animating).toBe(false);

    const markerLeft = await page.locator('#hk-gbr-van-marker').evaluate((el) => parseFloat(el.style.left || '0'));
    expect(markerLeft).toBeGreaterThan(0);

    // Switch to Level 3 Rasmus for tactical throw + dash Idle-Zero check
    await page.evaluate(() => {
      window.__HOTLINE_KUMIR_TEST__.selectLevel(3, 'rasmus');
    });
    await enterEditorRun(page, 'бросить вправо; рывок вправо');
    await page.waitForTimeout(550);
    const s1 = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getRenderStats());
    expect(s1.isLoopRunning).toBe(false);
    await page.waitForTimeout(250);
    const s2 = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getRenderStats());
    expect(s2.rafFrames).toBe(s1.rafFrames);

    // Verify camera OVERVIEW & FOLLOW toggles via HUD buttons
    await page.locator('#hk-btn-cam-overview').click();
    const camOver = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getCameraState());
    expect(camOver.mode).toBe('OVERVIEW');
    await page.locator('#hk-btn-cam-follow').click();
    const camFol = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getCameraState());
    expect(camFol.mode).toBe('FOLLOW');

    const cases = [
      { level: 1, mask: 'richard' },
      { level: 2, mask: 'sprint' },
      { level: 3, mask: 'rasmus' },
      { level: 4, mask: 'tony' },
      { level: 5, mask: 'richard' },
      { level: 6, mask: 'richard' },
    ];
    for (const c of cases) {
      await page.evaluate(({ level, mask }) => {
        window.__HOTLINE_KUMIR_TEST__.selectLevel(level, mask);
        window.__HOTLINE_KUMIR_TEST__.setCameraMode('FOLLOW');
      }, c);
      if (c.level === 5) {
        await page.evaluate(() => {
          window.__HOTLINE_KUMIR_TEST__.execLinux('chmod 600 /home/root_backup/.ssh/id_rsa');
          window.__HOTLINE_KUMIR_TEST__.execLinux(
            'scp -P 2222 -i /home/root_backup/.ssh/id_rsa master@127.0.0.1:/vault/dump.sql /mnt/usb/'
          );
          window.__HOTLINE_KUMIR_TEST__.execLinux('rm /var/log/access.log');
          while (!window.__HOTLINE_KUMIR_TEST__.getState().gbrSpawned) {
            window.__HOTLINE_KUMIR_TEST__.forceTimeout();
          }
          window.__HOTLINE_KUMIR_TEST__.flushAnimations();
        });
      }
      const theme = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().theme);
      expect(theme).toBeTruthy();
    }
  });

  test('7. Synthwave Cassette Playlist HUD, Track Switching & Terminal Muffle Reactivity', async ({ page }) => {
    await setupStudentSession(page);
    await page.setViewportSize({ width: 1366, height: 768 });

    const externalUrls = [];
    const consoleErrors = [];
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost') && !url.startsWith('data:')) {
        externalUrls.push(url);
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/games/hotline-kumir?seed=42&fastAnim=1&mute=1&skipBriefing=1');

    const btnTrack = page.locator('#hk-btn-track');
    const trackLabel = page.locator('#hk-track-label');
    await expect(btnTrack).toBeVisible();
    await expect(trackLabel).toHaveText('01 · НЕОНОВОЕ КУПЕ');

    const initialAudio = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getAudioState());
    expect(initialAudio.trackId).toBe('neon-coupe');
    expect(initialAudio.trackCount).toBe(6);
    expect(initialAudio.bossTrackUnlocked).toBe(false);
    expect(initialAudio.bpm).toBeGreaterThan(90);
    expect(initialAudio.terminalMuffled).toBe(false);

    const expectedCycle = [
      { id: 'hydrogen-pulse', label: '02 · СИГНАЛ СТАРШЕГО' },
      { id: 'velvet-wiretap', label: '03 · БАРХАТНЫЙ ПЕРЕХВАТ' },
      { id: 'cryo-mainframe', label: '04 · КРИО-МЕЙНФРЕЙМ' },
      { id: 'red-syndicate', label: '05 · КРАСНАЯ ЛИНИЯ' },
      { id: 'cassette-dawn', label: '06 · РАССВЕТ НА ТРАССЕ' },
      { id: 'neon-coupe', label: '01 · НЕОНОВОЕ КУПЕ' },
    ];

    for (const expected of expectedCycle) {
      await btnTrack.click();
      await expect(trackLabel).toHaveText(expected.label);
      expect(expected.label).not.toMatch(/робот|куратор|гбр/i);
      const state = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getAudioState());
      expect(state.trackId).toBe(expected.id);
    }

    // Opening Linux terminal via KuMir command muffles audio; closing restores open cutoff
    await enterEditorRun(page, 'вверх; вверх\nнц 4 раз\nвправо\nкц\nподключиться');
    await expect(page.locator('#hk-terminal-overlay')).toBeVisible();
    const muffledState = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getAudioState());
    expect(muffledState.terminalMuffled).toBe(true);

    await page.locator('#hk-term-close').click();
    await expect(page.locator('#hk-terminal-overlay')).toBeHidden();
    const unmuffledState = await page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getAudioState());
    expect(unmuffledState.terminalMuffled).toBe(false);

    expect(externalUrls).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('8. Offline save failure shows visible warning, queues progress, retries & syncs to SQLite without losing level; 503 GET does not reset level', async ({ page }) => {
    await setupStudentSession(page);
    await page.setViewportSize({ width: 1366, height: 768 });

    let abortPost = true;
    let forceGet503 = false;
    await page.route('**/api/hotline-kumir/progress*', async (route) => {
      const req = route.request();
      if (req.method() === 'POST' && abortPost) {
        await route.abort('failed');
        return;
      }
      if (req.method() === 'GET' && forceGet503) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, error: 'Database temporarily unavailable' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/games/hotline-kumir?seed=42&fastAnim=1&mute=1&skipBriefing=1');
    await expect.poll(() => page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().levelId)).toBe(1);

    // Beat Level 1 while POST /api/hotline-kumir/progress fails
    await enterEditorRun(page, 'вверх; вверх\nнц 4 раз\nвправо\nкц\nподключиться');
    await runLinuxInModal(page, ['cat .gate.conf', 'unlock 4821']);
    await enterEditorRun(page, 'нц 10 раз\nвправо\nкц\nпометить\nвправо; вправо; вправо\nнц 4 раз\nвниз\nкц');

    await expect(page.locator('#hk-result-overlay')).toBeVisible();
    await expect(page.locator('#hk-result-sync-box')).toBeVisible();
    await expect(page.locator('#hk-result-sync-text')).toContainText('очереди');
    await expect(page.locator('#hk-btn-retry-sync')).toBeVisible();
    await expect(page.locator('#hk-sync-badge')).toContainText('ОЧЕРЕДЬ (1)');

    const pendingAfterFail = await page.evaluate(() =>
      localStorage.getItem('cyber_boy_pending:8-класс:Агент:ТестХК')
    );
    expect(pendingAfterFail).toBeTruthy();
    expect(pendingAfterFail).toContain('"levelId":1');

    // Restore network and retry via button
    abortPost = false;
    const retryPostPromise = page.waitForResponse(
      (r) => r.url().includes('/api/hotline-kumir/progress') && r.request().method() === 'POST' && r.status() === 200
    );
    await page.locator('#hk-btn-retry-sync').click();
    await retryPostPromise;

    await expect(page.locator('#hk-result-sync-text')).toContainText('сохранён');
    await expect(page.locator('#hk-btn-retry-sync')).toBeHidden();
    await expect(page.locator('#hk-sync-badge')).toContainText('ОК');

    const pendingAfterRetry = await page.evaluate(() =>
      localStorage.getItem('cyber_boy_pending:8-класс:Агент:ТестХК')
    );
    expect(pendingAfterRetry).toBeNull();

    // 503 on GET must NOT overwrite cached level 2 back to 1
    forceGet503 = true;
    await page.goto('/games/hotline-kumir?seed=42&fastAnim=1&mute=1&skipBriefing=1');
    await expect.poll(() => page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().levelId)).toBe(2);
    await expect(page.locator('#hk-sync-badge')).toContainText('НЕТ СВЯЗИ');

    // Lowercase + swapped First/Last name login still resumes at Level 2 from server
    forceGet503 = false;
    await page.addInitScript(() => {
      localStorage.setItem('student_firstName', 'агент');
      localStorage.setItem('student_lastName', 'тестхк');
      localStorage.setItem('student_class', '8-класс');
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith('cyber_boy_')) localStorage.removeItem(k);
      }
    });
    await page.goto('/games/hotline-kumir?seed=42&fastAnim=1&mute=1&skipBriefing=1');
    await expect.poll(() => page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().levelId)).toBe(2);
    await expect(page.locator('#hk-sync-badge')).toContainText('ОК');
  });

  test('Dark Lord test account allows free level selection while hidden for regular students', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });

    // 1. Regular student: level selector controls stay hidden
    await page.goto('/games/hotline-kumir?seed=42&fastAnim=1&mute=1');
    await page.evaluate(() => {
      localStorage.setItem('student_firstName', 'Иван');
      localStorage.setItem('student_lastName', 'Петров');
      localStorage.setItem('student_class', '8-класс');
    });
    await page.goto('/games/hotline-kumir?seed=42&fastAnim=1&mute=1');
    await expect(page.locator('#hk-briefing-overlay')).toBeVisible();
    await expect(page.locator('#hk-test-mode-badge')).toHaveCount(0);
    await expect(page.locator('#hk-level-select')).toHaveCount(0);
    await expect(page.locator('#hk-briefing-level-picker')).toBeHidden();

    // 2. Dark Lord test account (case & yo-insensitive): free level picker is active
    await page.evaluate(() => {
      localStorage.setItem('student_firstName', 'Тёмный');
      localStorage.setItem('student_lastName', 'Лорд');
      localStorage.setItem('student_class', '8-класс');
    });
    await page.goto('/games/hotline-kumir?seed=42&fastAnim=1&mute=1');
    await expect(page.locator('#hk-briefing-overlay')).toBeVisible();
    await expect(page.locator('#hk-test-mode-badge')).toBeVisible();
    await expect(page.locator('#hk-level-select')).toBeVisible();
    await expect(page.locator('#hk-briefing-level-picker')).toBeVisible();

    // Switch directly to Level 6 via briefing picker button
    await page.locator('#hk-briefing-level-buttons [data-level-choice="6"]').click();
    await expect.poll(() => page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().levelId)).toBe(6);
    await expect(page.locator('#hk-briefing-title')).toContainText('КРЫША СИНДИКАТА');

    // Start Level 6 and skip cutscene, then switch to Level 3 via top HUD dropdown
    await page.locator('#hk-btn-start-mission').click();
    await page.locator('#hk-cutscene-skip').click();
    await expect(page.locator('#hk-boss-cutscene')).toBeHidden();

    await page.locator('#hk-level-select').selectOption('3');
    await expect.poll(() => page.evaluate(() => window.__HOTLINE_KUMIR_TEST__.getState().levelId)).toBe(3);
    await expect(page.locator('#hk-level-badge')).toContainText('Ур.3/6');
  });
});
