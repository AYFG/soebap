const { colors, fonts } = require('./src/shared/config/tokens');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    colors: {
      transparent: 'transparent',
      background: colors.background,
      ink: colors.ink,
      muted: colors.muted,
      line: colors.line,
      elapsed: colors.elapsed,
      'rest-done': colors.restDone,
      'rest-done-text': colors.restDoneText,
    },
    fontFamily: { regular: fonts.regular, semibold: fonts.semibold, black: fonts.black },
    // 굵기는 글꼴 파일로 정한다. font-black 이 fontWeight 900 도 넣으면 안드로이드가 다른 파일을 찾다가 시스템 글꼴로 바꾼다.
    fontWeight: {},
    extend: { minHeight: { touch: '48px' }, minWidth: { touch: '48px' } },
  },
};
