import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';

import { conversationQuery, type Question } from '@/entities/question';
import { canRetry, describeAskError, resumeQuestion } from '@/features/ask-question';
import { Button, Header, Screen, Txt } from '@/shared/ui';

import { useAsk } from '../model/use-ask';
import { AskFooter } from './ask-footer';

export function ConversationPage({ id }: { id: string }) {
  const router = useRouter();
  const scroll = useRef<ScrollViewInstance>(null);
  const { data: questions = [] } = useQuery(conversationQuery(id));
  const asking = useAsk();
  const { state, runningId } = asking;
  const last = questions.at(-1);

  // 답을 기다리다 앱이 꺼졌으면 서버가 만들어 둔 답을 찾는다.
  const lostId = questions.find((q) => q.answer === null && q.error === null && q.id !== runningId)?.id;
  const connected = state.kind !== 'LOADING' && state.kind !== 'NOT_CONNECTED';
  useEffect(() => {
    if (lostId && connected && runningId === null) void resumeQuestion(lostId);
  }, [lostId, connected, runningId]);

  return (
    <Screen>
      <Header title="질문" onBack={() => router.back()} />
      <ScrollView
        ref={scroll}
        className="flex-1"
        contentContainerClassName="gap-10 px-6 pb-8 pt-4"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        {questions.map((q) => (
          <View key={q.id}>
            <Txt className="text-lg font-black">{q.question}</Txt>
            <Answer
              question={q}
              running={q.id === runningId}
              onRetry={q.id === last?.id && (state.kind === 'READY' || state.kind === 'ERROR') && runningId === null ? () => asking.retry(q.id) : null}
            />
          </View>
        ))}
      </ScrollView>
      <AskFooter asking={asking} placeholder="이어서 물어보세요" onAsk={(text) => asking.ask(text, id) !== null} />
    </Screen>
  );
}

function Answer({ question: { answer, error }, running, onRetry }: { question: Question; running: boolean; onRetry: (() => void) | null }) {
  if (answer !== null) {
    return (
      <Txt selectable accessibilityLiveRegion="polite" className="mt-3 text-lg leading-7">
        {answer}
      </Txt>
    );
  }
  if (running || error === null) {
    return (
      <Txt accessibilityLiveRegion="polite" className="mt-3 text-muted">
        {running ? '기록을 보고 답하는 중입니다. 1분 넘게 걸릴 수 있습니다.' : '답을 받지 못했습니다.'}
      </Txt>
    );
  }
  return (
    <View className="mt-3 items-start">
      <Txt accessibilityLiveRegion="polite" className="text-muted">
        {describeAskError(error)}
      </Txt>
      {onRetry && canRetry(error) ? <Button label="다시 묻기" variant="line" className="mt-3" onPress={onRetry} /> : null}
    </View>
  );
}
