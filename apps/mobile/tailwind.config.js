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
    extend: { minHeight: { touch: '48px' }, minWidth: { touch: '48px' } },
  },
};
