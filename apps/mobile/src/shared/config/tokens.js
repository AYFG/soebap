// docs/design.md 의 값. Tailwind 설정에서도 읽으므로 CommonJS 로 둔다.
const colors = {
  background: '#121212',
  ink: '#ebebeb',
  muted: '#b8b8b8',
  line: '#4a4a4a',
  elapsed: '#6f6f6f',
  restDone: '#2438d6',
  restDoneText: '#ffffff',
};

const fonts = {
  regular: 'Pretendard-Regular',
  semibold: 'Pretendard-SemiBold',
  black: 'Pretendard-ExtraBold',
};

module.exports = { colors, fonts };
