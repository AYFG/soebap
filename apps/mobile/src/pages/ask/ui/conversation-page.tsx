import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';

import { conversationQuery, type Question } from '@/entities/question';
import { describeEraseError } from '@/entities/server-connection';
import { canRetry, deleteConversation, describeAskError, resumeQuestion } from '@/features/ask-question';
import { Button, Header, Screen, Txt } from '@/shared/ui';

import { useAsk } from '../model/use-ask';
import { AskFooter } from './ask-footer';
import { SuggestionCard } from './suggestion-card';

export function ConversationPage({ id }: { id: string }) {
  const router = useRouter();
  const scroll = useRef<ScrollViewInstance>(null);
  const { data: questions = [] } = useQuery(conversationQuery(id));
  const asking = useAsk();
  const { state, runningId } = asking;
  const last = questions.at(-1);
  const progress = `${questions.length} ${last?.answer != null} ${last?.error}`;
  const scrolledRef = useRef<string | null>(null);
  const [removal, setRemoval] = useState<{ busy: boolean; error: string | null } | null>(null);

  const remove = async () => {
    setRemoval({ busy: true, error: null });
    try {
      await deleteConversation(id);
      router.back();
    } catch (e) {
      setRemoval({ busy: false, error: describeEraseError(e) });
    }
  };

  // 답을 기다리다 앱이 꺼졌으면 서버가 만들어 둔 답을 찾는다.
  const lostId = questions.find((q) => q.answer === null && q.error === null && q.id !== runningId)?.id;
  const connected = state.kind !== 'LOADING' && state.kind !== 'NOT_CONNECTED';
  // 답을 기다리는 대화를 지우면 늦게 온 답이 서버에 새 대화로 남을 수 있다.
  const waiting = asking.connected && questions.some((q) => q.answer === null && q.error === null);
  useEffect(() => {
    if (lostId && connected && runningId === null) void resumeQuestion(lostId);
  }, [lostId, connected, runningId]);

  return (
    <Screen>
      <Header
        title="질문"
        onBack={() => router.back()}
        right={questions.length > 0 ? <Button label="지우기" disabled={waiting || removal !== null} onPress={() => setRemoval({ busy: false, error: null })} /> : undefined}
      />
      {removal ? (
        <View className="border-b border-line px-6 pb-4 pt-2">
          <Txt accessibilityLiveRegion="polite">
            {removal.error ??
              (asking.connected
                ? '이 대화를 휴대폰과 서버에서 지울까요? 되돌릴 수 없고, 이번 달 사용 금액은 줄지 않습니다.'
                : '이 대화를 휴대폰에서 지울까요? 되돌릴 수 없습니다. 서버에 연결하지 않아 서버에 있는 대화는 남습니다.')}
          </Txt>
          <View className="mt-3 flex-row gap-2">
            <Button label="취소" variant="line" className="flex-1" disabled={removal.busy} onPress={() => setRemoval(null)} />
            <Button label={removal.busy ? '지우는 중' : '대화 지우기'} variant="line" className="flex-1" disabled={removal.busy || waiting} onPress={() => void remove()} />
          </View>
        </View>
      ) : null}
      <ScrollView
        ref={scroll}
        className="flex-1"
        contentContainerClassName="gap-10 px-6 pb-8 pt-4"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          // 질문이나 답이 늘었을 때만 내린다. 제안을 고르거나 넣어 높이가 바뀔 때는 보던 자리에 둔다.
          if (scrolledRef.current === progress) return;
          scrolledRef.current = progress;
          // 늘어난 높이가 화면에 놓인 다음에 불러야 끝까지 내려간다.
          requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
        }}
      >
        {questions.map((q) => (
          <View key={q.id}>
            <Txt className="text-lg font-black">{q.question}</Txt>
            <Answer
              question={q}
              running={q.id === runningId}
              onRetry={q.id === last?.id && (state.kind === 'READY' || state.kind === 'ERROR') && runningId === null ? () => asking.retry(q.id) : null}
            />
            {q.mealSuggestions?.map((s, index) => (
              <SuggestionCard key={index} target={{ questionId: q.id, index }} suggestion={s} />
            ))}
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
