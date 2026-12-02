// @vitest-environment jsdom
import { screen } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import html from '../../index.html?raw';
import { t } from '../../src/i18n/translate.js';

it('엮다 소개를 열고 닫기 버튼으로 닫는다', async () => {
  const markup = html.replace(/\{\{t:([\w.]+)\}\}/g, (_, key) => t(key));
  document.body.innerHTML = new DOMParser().parseFromString(markup, 'text/html').body.innerHTML;
  const dialog = document.querySelector('#about-app');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  try {
    await import('../../src/features/about.js');
    const user = userEvent.setup();
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: t('about.open') }));
    expect(screen.getByRole('dialog', { name: t('app.name') })).toBe(dialog);
    const sourceLink = screen.getByRole('link', { name: t('about.sourceLink') });
    expect(sourceLink.href).toBe('https://github.com/paperboxlab/weaving');
    const updatesLink = screen.getByRole('link', { name: t('about.updates') });
    expect(updatesLink.href).toBe('https://github.com/paperboxlab/weaving/blob/main/CHANGELOG.md');
    await user.click(screen.getByRole('button', { name: t('common.close') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  }
});
