import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';

test('첫 방문에서 예시 산문 제목과 빈 줄이 보인다', async ({ page }) => {
  await page.goto('/');
  const firstRow = page.locator('#grid .weaving-note__row').first();
  await expect(firstRow).toBeVisible();
  await expect(firstRow).toHaveText(/^<[^<>]+>$/);
  await expect(page.locator('#grid .weaving-note__row').nth(1)).toBeEmpty();
});

test('원고 중간을 수정하고 용지를 바꿔도 검색과 자동저장이 유지된다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '아무 칸이나 눌러 글을 시작하세요' }).click();
  const editor = page.getByRole('textbox', { name: '원고지 본문' });
  const paragraph = '동해물과 백두산이 마르고 닳도록\n';
  const draft = paragraph.repeat(60);
  const middle = paragraph.length * 30;
  await editor.fill(draft);
  await editor.evaluate((field, offset) => field.setSelectionRange(offset, offset), middle);
  await page.keyboard.insertText('커피를 마셨다.\n');
  const edited = draft.slice(0, middle) + '커피를 마셨다.\n' + draft.slice(middle);
  await expect(editor).toHaveValue(edited);

  await page.keyboard.press('Control+f');
  await page.getByRole('searchbox', { name: '찾을 글자' }).fill('커피');
  await expect(page.locator('#find-count')).toHaveText('1 / 1');
  await page.keyboard.press('Escape');
  for (const format of ['100', '200', '400']) {
    await page.locator('#format').selectOption(format);
    await expect(editor).toHaveValue(edited);
    await editor.focus();
    await page.keyboard.press('Control+f');
    await expect(page.locator('#find-count')).toHaveText('1 / 1');
    await page.keyboard.press('Escape');
  }
  await page.reload();
  await expect(editor).toHaveValue(edited);
  await expect(page.locator('#format')).toHaveValue('400');
});

test('설정과 소개 모달은 Escape로 닫힌다', async ({ page }) => {
  await page.goto('/');
  for (const [button, dialogName] of [['설정', '설정'], ['엮다 소개', '엮다']]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: dialogName, exact: true });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
});

test('설정 버튼, 읽기 버튼, 원고 통계의 배경색이 종이색을 따른다', async ({ page }) => {
  await page.goto('/');
  const settings = page.getByRole('button', { name: '설정', exact: true });
  await settings.click();
  await page.locator('#paper-color').selectOption('#FFFAF0');
  await page.keyboard.press('Escape');
  await page.mouse.move(0, 0);
  await expect(settings).toHaveCSS('background-color', 'rgb(255, 250, 240)');
  await expect(page.locator('#read-start')).toHaveCSS('background-color', 'rgb(255, 250, 240)');
  const counts = page.locator('.document-counts');
  await expect(counts).toHaveCSS('background-color', 'rgb(255, 250, 240)');
});

test('원고를 복원하면 복원 직전 원고가 버전 기록에 남는다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '아무 칸이나 눌러 글을 시작하세요' }).click();
  const editor = page.getByRole('textbox', { name: '원고지 본문' });
  const history = page.getByRole('dialog', { name: '버전 관리' });
  const openHistory = page.getByRole('button', { name: '버전 관리' });
  await editor.fill('보관한 초고');
  await openHistory.click();
  await history.getByRole('button', { name: '현재 버전 보관' }).click();
  await expect(history.getByRole('region', { name: '원고 미리보기' })).toHaveText('보관한 초고');
  await history.getByRole('button', { name: '닫기' }).click();

  await editor.fill('편집 중인 원고');
  await openHistory.click();
  const saved = history.getByRole('list', { name: '보관한 버전' });
  await saved.getByRole('button').click();
  await history.getByRole('button', { name: '이 버전으로 복원' }).click();
  await history.getByRole('button', { name: '복원', exact: true }).click();
  await expect(editor).toHaveValue('보관한 초고');

  await openHistory.click();
  await expect(saved.getByRole('button')).toHaveCount(2);
  await saved.getByRole('button').first().click();
  await expect(history.getByRole('region', { name: '원고 미리보기' })).toHaveText('편집 중인 원고');
});

test('공유 링크로 읽은 원고는 수신자의 자동저장 원고를 덮어쓰지 않는다', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '아무 칸이나 눌러 글을 시작하세요' }).click();
  const editor = page.getByRole('textbox', { name: '원고지 본문' });
  await editor.fill('함께 읽을 원고');
  await page.getByRole('button', { name: '공유', exact: true }).click();
  const share = page.getByRole('dialog', { name: '원고 공유' });
  const link = share.getByRole('textbox', { name: '공유 링크' });
  await expect(link).toHaveValue(/https?:\/\//);
  const url = await link.inputValue();
  await share.getByRole('button', { name: '닫기' }).click();
  await editor.fill('별도로 편집 중인 원고');

  const reader = await context.newPage();
  await reader.goto(url);
  const sharedEditor = reader.getByRole('textbox', { name: '원고지 본문' });
  await expect(sharedEditor).toHaveValue('함께 읽을 원고');
  await expect(sharedEditor).not.toBeEditable();
  await reader.goto('/');
  await expect(sharedEditor).toHaveValue('별도로 편집 중인 원고');
});

test('공유 원고의 꺾쇠 제목과 본문을 이어서 읽는다', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '아무 칸이나 눌러 글을 시작하세요' }).click();
  const draft = '<제목>\n\n본문을 읽습니다.';
  await page.getByRole('textbox', { name: '원고지 본문' }).fill(draft);
  await page.getByRole('button', { name: '공유', exact: true }).click();
  const link = page.getByRole('textbox', { name: '공유 링크' });
  await expect(link).toHaveValue(/#share=/);

  const reader = await context.newPage();
  await reader.addInitScript(() => {
    const spoken = [];
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [],
        addEventListener() {},
        speak(utterance) {
          spoken.push(utterance.text);
          document.documentElement.dataset.spoken = JSON.stringify(spoken);
          queueMicrotask(() => utterance.onend());
        },
      },
    });
  });
  await reader.goto(await link.inputValue());
  const editor = reader.getByRole('textbox', { name: '원고지 본문' });
  await expect(editor).toHaveValue(draft);
  await reader.getByRole('button', { name: '읽기', exact: false }).click();
  const spoken = JSON.stringify(['제목', '본문을 읽습니다.']);
  await expect(reader.locator('html')).toHaveAttribute('data-spoken', spoken);
});

test('공유 분량 안내와 원고지가 같은 기준으로 글자 수를 센다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '아무 칸이나 눌러 글을 시작하세요' }).click();
  const editor = page.getByRole('textbox', { name: '원고지 본문' });
  const longText = Array.from({ length: 1200 }, (_, index) =>
    String.fromCodePoint(0x4e00 + index)
  ).join('');
  await editor.fill(`👨‍👩‍👧‍👦\n${longText}`);
  await expect(page.locator('#count')).toHaveText('1,201자');
  await page.getByRole('button', { name: '공유', exact: true }).click();
  await expect(page.locator('#share-status')).toContainText('현재 본문은 1,201자입니다.');
});

test('TXT로 저장하고 새 파일을 열기 전에 현재 원고 교체를 확인한다', async ({ page }) => {
  // Keep this test on the download path even when a system file picker is available.
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
  await page.goto('/');
  await page.getByRole('button', { name: '아무 칸이나 눌러 글을 시작하세요' }).click();
  const editor = page.getByRole('textbox', { name: '원고지 본문' });
  const draft = '저장할 글\n둘째 문단';
  await editor.fill(draft);

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/\.txt$/);
  expect(await readFile(await download.path(), 'utf8')).toBe(draft);

  const opening = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '불러오기', exact: true }).click();
  const picker = await opening;
  await picker.setFiles({
    name: '원고.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('다른 기기에서 작성한 글'),
  });
  const confirmation = page.getByRole('dialog', { name: '원고 교체' });
  await expect(confirmation).toBeVisible();
  await expect(editor).toHaveValue(draft);
  await confirmation.getByRole('button', { name: '교체', exact: true }).click();
  await expect(editor).toHaveValue('다른 기기에서 작성한 글');
});
