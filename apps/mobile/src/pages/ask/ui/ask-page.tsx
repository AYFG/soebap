import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { conversationsQuery } from '@/entities/question';
import { EXAMPLES } from '@/features/ask-question';
import { formatDate, localDate } from '@/shared/lib';
import { Header, Screen, Txt } from '@/shared/ui';

import { useAsk } from '../model/use-ask';
import { AskFooter } from './ask-footer';

/** 새로 묻거나 이전 대화를 고른다. */
export function AskPage() {
  const router = useRouter();
  const { data: conversations } = useQuery(conversationsQuery);
  const asking = useAsk();
  const { state, canAsk } = asking;
  const open = (id: string) => router.push({ pathname: '/ask/[id]', params: { id } });

  const start = (text: string): boolean => {
    const id = asking.ask(text, null);
    if (id) open(id);
    return id !== null;
  };

  return (
    <Screen>
      <Header title="질문" onBack={() => router.back()} />
      <ScrollView className="flex-1" contentContainerClassName="pb-6" keyboardShouldPersistTaps="handled">
        <Txt className="px-6 pt-4 text-muted">질문과 답에 필요한 기록은 내 서버를 거쳐 Claude로 전송됩니다. 먹은 음식을 적으면 식단에 넣을 수 있게 정리해 줍니다.</Txt>
        {conversations?.length === 0 && (state.kind === 'READY' || state.kind === 'LOADING') ? (
          <View className="pt-6">
            <Txt className="px-6 pb-2 text-muted">누르면 바로 묻습니다</Txt>
            {EXAMPLES.map((text) => (
              <Pressable
                key={text}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canAsk }}
                disabled={!canAsk}
                onPress={() => start(text)}
                className={`min-h-[56px] justify-center border-b border-line px-6 active:opacity-60 ${canAsk ? '' : 'opacity-40'}`}
              >
                <Txt className="text-lg">{text}</Txt>
              </Pressable>
            ))}
          </View>
        ) : null}
        {conversations && conversations.length > 0 ? (
          <View className="pt-8">
            <Txt className="px-6 pb-2 text-muted">이전 대화</Txt>
            {conversations.map((c) => (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                onPress={() => open(c.id)}
                className="min-h-[64px] justify-center border-b border-line px-6 py-3 active:opacity-60"
              >
                <Txt className="text-lg" numberOfLines={1}>
                  {c.title}
                </Txt>
                <Txt className="mt-1 text-sm text-muted">{formatDate(localDate(c.lastAskedAt))}</Txt>
              </Pressable>
            ))}
          </View>
        ) : null}
        {state.kind === 'READY' ? (
          <Txt className="px-6 pt-8 text-sm text-muted">
            이번 달 ${state.usage.costUsd.toFixed(2)} / ${state.usage.limitUsd} · 질문 {state.usage.questions}개
          </Txt>
        ) : null}
      </ScrollView>
      <AskFooter asking={asking} placeholder="기록에 대해 물어보세요" onAsk={start} />
    </Screen>
  );
}
