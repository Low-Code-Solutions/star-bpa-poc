import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// BPA-146 CP0, rows I4, A13, A19, I1: the prototype's tokens, read from the stylesheet (jsdom does not apply it). Source: docs/ui-prototype (Personas: button A(), tool pill, status pill, toast).
const css = readFileSync('src/styles/global.css', 'utf8').replace(/\s+/g, ' ');
const rule = (selector: string) => {
  const m = css.match(new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([^}]*)\\}'));
  if (!m) throw new Error('no rule ' + selector);
  return m[1];
};

describe('BPA-146 design tokens', () => {
  it('BPA146_buttonIs44pxHighWith20pxPaddingRadius8And14pxSemiBold', () => {
    const r = rule('.button');
    expect(r).toContain('min-height: 2.75rem');
    expect(r).toContain('padding: 0 20px');
    expect(r).toContain('border-radius: 8px');
    expect(r).toContain('font-size: 14px');
    expect(r).toContain('font-weight: 600');
  });

  it('BPA146_buttonKindsHaveTheirColours', () => {
    expect(rule('.button--primary')).toMatch(/background: var\(--primary\)/i);
    expect(rule('.button--primary')).toMatch(/color: #ffffff/i);
    expect(rule('.button--warn')).toMatch(/color: #b54708/i);
    expect(rule('.button--warn')).toMatch(/border-color: #b88a00/i);
    expect(rule('.button--bad')).toMatch(/color: #b42318/i);
    expect(rule('.button--bad')).toMatch(/border-color: #d64545/i);
  });

  it('BPA146_aDisabledButtonIsAtOpacity045AndNotAllowed', () => {
    const r = rule('.button:disabled');
    expect(r).toContain('opacity: 0.45');
    expect(r).toContain('cursor: not-allowed');
  });

  it('BPA146_toolPillIs40pxWithBorder289CC1AndFillE9F5FA', () => {
    const r = rule('.tool-pill');
    expect(r).toContain('min-height: 2.5rem');
    expect(r).toContain('padding: 0 16px');
    expect(r).toMatch(/border: 1px solid var\(--primary\)/i);
    expect(r).toMatch(/background: var\(--primary-tint-2\)/i);
    expect(r).toMatch(/color: var\(--primary-dark\)/i);
    expect(r).toContain('font-size: 14px');
    expect(r).toContain('font-weight: 600');
  });

  it.each([
    ['draft', '#b54708'],
    ['released', 'var\\(--primary\\)'],
    ['in-progress', 'var\\(--primary\\)'],
    ['completed', '#1f6b42'],
    ['open', '#1f6b42'],
    ['closed', '#475467'],
    ['locked', '#475467'],
  ])('BPA146_statusPillColour_%s', (kind, colour) => {
    expect(rule('.status-pill--' + kind)).toMatch(new RegExp('color: ' + colour, 'i'));
  });

  it('BPA146_toastIsGreenWithRadius10AndSemiBold14px', () => {
    const r = rule('.toast');
    expect(r).toMatch(/background: #e8f5ee/i);
    expect(r).toMatch(/color: #1f6b42/i);
    expect(r).toContain('border-radius: 10px');
    expect(r).toContain('padding: 12px 14px');
    expect(r).toContain('font-size: 14px');
    expect(r).toContain('font-weight: 600');
  });
});
