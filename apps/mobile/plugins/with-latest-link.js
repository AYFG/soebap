const { withMainActivity } = require('expo/config-plugins');

// 앱이 메모리에서 정리된 뒤 링크로 다시 열리면, 새 링크는 JS 가 뜨기 전에 onNewIntent 로 들어온다.
// 라우터는 activity.intent 만 읽으므로 바꿔 두지 않으면 등록 QR 을 찍어도 예전 화면이 열린다.
const CODE = `
  override fun onNewIntent(intent: android.content.Intent) {
    setIntent(intent)
    super.onNewIntent(intent)
  }
`;

module.exports = (config) =>
  withMainActivity(config, (c) => {
    const { contents } = c.modResults;
    if (contents.includes('override fun onNewIntent')) return c;
    const anchor = 'class MainActivity : ReactActivity() {\n';
    if (!contents.includes(anchor)) throw new Error('MainActivity 의 모양이 바뀌어 onNewIntent 를 넣지 못했습니다');
    c.modResults.contents = contents.replace(anchor, anchor + CODE);
    return c;
  });
