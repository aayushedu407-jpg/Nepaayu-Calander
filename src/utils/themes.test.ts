import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOLIDAY_COLOR_PRESETS,
  contrastRatio,
  pickReadableContrast,
} from './themes.ts';

const SEMANTIC_SURFACES = {
  light: {
    canvas: '#f5f6f2',
    surface: '#ffffff',
    elevated: '#ffffff',
    ink: '#11240a',
    secondary: '#2b3d24',
    muted: '#4e5e48',
    faint: '#63735d',
    disabled: '#7b8876',
    accent: '#163b06',
    accentContrast: '#ffffff',
    danger: '#c42138',
    dangerContrast: '#ffffff',
    success: '#15733b',
    successContrast: '#ffffff',
    warning: '#b45309',
    warningContrast: '#ffffff',
    cultural: '#5b48a8',
  },
  dark: {
    canvas: '#101511',
    surface: '#19211b',
    elevated: '#222b24',
    ink: '#eef4ef',
    secondary: '#cad6cc',
    muted: '#9dad9f',
    faint: '#829285',
    disabled: '#7b8a7e',
    accent: '#85cf69',
    accentContrast: '#0d1a09',
    danger: '#c92c44',
    dangerContrast: '#ffffff',
    success: '#5ece86',
    successContrast: '#072110',
    warning: '#f0b24d',
    warningContrast: '#241403',
    cultural: '#aba0f5',
  },
  pitchBlack: {
    canvas: '#000000',
    surface: '#000000',
    elevated: '#141414',
    ink: '#f5f5f5',
    secondary: '#d4d4d4',
    muted: '#a6a6a6',
    faint: '#8a8a8a',
    disabled: '#7a7a7a',
  },
};

test('light & dark primary, secondary, muted, and faint text pass accessible contrast', () => {
  for (const mode of ['light', 'dark'] as const) {
    const t = SEMANTIC_SURFACES[mode];
    for (const bg of [t.canvas, t.surface, t.elevated]) {
      assert.ok(contrastRatio(t.ink, bg) >= 10, `${mode} ink vs ${bg}`);
      assert.ok(contrastRatio(t.secondary, bg) >= 7, `${mode} secondary vs ${bg}`);
      assert.ok(contrastRatio(t.muted, bg) >= 4.5, `${mode} muted vs ${bg}`);
      assert.ok(contrastRatio(t.faint, bg) >= 4.1, `${mode} faint vs ${bg}`);
      assert.ok(contrastRatio(t.disabled, bg) >= 3.2, `${mode} disabled vs ${bg}`);
      assert.ok(contrastRatio(t.cultural, bg) >= 4.5, `${mode} cultural vs ${bg}`);
    }
    assert.ok(contrastRatio(t.accentContrast, t.accent) >= 7, `${mode} accent button contrast`);
    assert.ok(contrastRatio(t.dangerContrast, t.danger) >= 4.5, `${mode} danger button contrast`);
    assert.ok(contrastRatio(t.successContrast, t.success) >= 4.5, `${mode} success button contrast`);
    assert.ok(contrastRatio(t.warningContrast, t.warning) >= 4.5, `${mode} warning button contrast`);
  }
});

test('pitch-black AMOLED maintains readable faint and disabled text on #000000 and #141414', () => {
  const p = SEMANTIC_SURFACES.pitchBlack;
  for (const bg of [p.surface, p.elevated]) {
    assert.ok(contrastRatio(p.ink, bg) >= 14);
    assert.ok(contrastRatio(p.secondary, bg) >= 10);
    assert.ok(contrastRatio(p.muted, bg) >= 6);
    assert.ok(contrastRatio(p.faint, bg) >= 4.8);
    assert.ok(contrastRatio(p.disabled, bg) >= 3.9);
  }
});

test('all holiday color presets pass contrast for indicator text and badge pills', () => {
  for (const preset of HOLIDAY_COLOR_PRESETS) {
    assert.ok(
      contrastRatio(preset.light.holiday, SEMANTIC_SURFACES.light.surface) >= 4.5,
      `${preset.id} light holiday text vs white surface`,
    );
    assert.ok(
      contrastRatio(preset.light.contrast, preset.light.badge) >= 4.5,
      `${preset.id} light badge contrast`,
    );
    assert.ok(
      contrastRatio(preset.dark.holiday, SEMANTIC_SURFACES.dark.surface) >= 4.5,
      `${preset.id} dark holiday text vs dark surface`,
    );
    assert.ok(
      contrastRatio(preset.dark.contrast, preset.dark.badge) >= 4.5,
      `${preset.id} dark badge contrast`,
    );
  }
});

test('pickReadableContrast chooses dark ink on bright accents and white on deep accents', () => {
  assert.equal(pickReadableContrast('#85cf69'), '#111111');
  assert.equal(pickReadableContrast('#163b06'), '#ffffff');
});
