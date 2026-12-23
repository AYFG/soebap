import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { describeError } from '@/entities/server-connection';
import { formatDate, localDate } from '@/shared/lib';
import { Button, Txt } from '@/shared/ui';

import type { useAsk } from '../model/use-ask';
import { QuestionInput } from './question-input';

type Props = {
  asking: ReturnType<typeof useAsk>;
  placeholder: string;
  onAsk: (text: string) => boolean;
};

/** 질문 입력. 물을 수 없으면 그 까닭과 할 일을 대신 보여준다. */
export function AskFooter({ asking, placeholder, onAsk }: Props) {
  const router = useRouter();
  const { state, checking, recheck } = asking;
  switch (state.kind) {
    case 'READY':
    case 'LOADING':
      return <QuestionInput placeholder={placeholder} disabled={!asking.canAsk} onAsk={onAsk} />;
    case 'NOT_CONNECTED':
      return (
        <Notice title="서버에 연결해야 물을 수 있습니다" body="답은 내 서버에 올린 기록을 보고 만듭니다.">
          <Button label="서버 연결" variant="solid" onPress={() => router.push('/settings/server')} />
        </Notice>
      );
    case 'NOT_CONFIGURED':
      return (
        <Notice title="서버에 Claude API 키가 없습니다" body="서버 설정에 키를 넣고 서버를 다시 켜면 물을 수 있습니다.">
          <Button label="다시 확인" variant="line" disabled={checking} onPress={recheck} />
        </Notice>
      );
    case 'LIMIT':
      return (
        <Notice
          title={`이번 달 한도 $${state.usage.limitUsd}를 다 썼습니다`}
          body={`${formatDate(localDate(Date.parse(state.usage.resetsAt)))}부터 다시 물을 수 있습니다.`}
        />
      );
    case 'OLD_SERVER':
      return (
        <Notice title="서버가 질문을 받지 못합니다" body="서버를 새 버전으로 바꾸세요.">
          <Button label="다시 확인" variant="line" disabled={checking} onPress={recheck} />
        </Notice>
      );
    case 'ERROR':
      return (
        <Notice title="지금은 물을 수 없습니다" body={describeError(state.error)}>
          <Button label="다시 확인" variant="line" disabled={checking} onPress={recheck} />
        </Notice>
      );
  }
}

function Notice({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <View accessibilityLiveRegion="polite" className="border-t border-line px-6 pt-4">
      <Txt className="text-lg font-semibold">{title}</Txt>
      <Txt className="mb-4 mt-1 text-muted">{body}</Txt>
      {children}
    </View>
  );
}
