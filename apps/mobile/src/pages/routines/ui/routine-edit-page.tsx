import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { addRoutineExercises, deleteRoutine, reorderRoutineExercises, routinesQuery } from '@/entities/routine';
import { RoutineExerciseEditor } from '@/features/edit-routine';
import { routineLetter } from '@/shared/lib';
import { BigText, Button, ConfirmBar, DragList, Header, Screen, showUndo, Txt } from '@/shared/ui';
import { ExercisePicker } from '@/widgets/exercise-picker';

export function RoutineEditPage({ id }: { id: string }) {
  const router = useRouter();
  const { data } = useQuery(routinesQuery);
  const [adding, setAdding] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const routine = data?.routines.find((r) => r.id === id);

  useEffect(() => {
    if (!adding) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setAdding(false);
      return true;
    });
    return () => sub.remove();
  }, [adding]);

  if (!routine) return <Screen>{null}</Screen>;

  if (adding) {
    return (
      <Screen>
        <ExercisePicker
          title="종목 추가"
          excludeIds={routine.exercises.map((e) => e.exerciseId)}
          onCancel={() => setAdding(false)}
          onDone={(exerciseIds) => {
            addRoutineExercises(id, exerciseIds);
            setAdding(false);
          }}
        />
      </Screen>
    );
  }

  const remove = () => {
    const undo = deleteRoutine(id);
    router.back();
    showUndo(`루틴 ${routineLetter(routine.position)} 지움`, undo);
  };

  return (
    <Screen>
      <Header onBack={() => router.back()} right={<Button label="루틴 지우기" disabled={confirming} onPress={() => setConfirming(true)} />} />
      <DragList
        items={routine.exercises}
        onReorder={(items) =>
          reorderRoutineExercises(
            id,
            items.map((e) => e.id),
          )
        }
        header={
          <View className="border-b border-line px-6 pb-4">
            <BigText max={150}>{routineLetter(routine.position)}</BigText>
            <Txt className="text-2xl font-semibold">{routine.name}</Txt>
          </View>
        }
        renderItem={(item) => <RoutineExerciseEditor item={item} />}
      />
      {confirming ? (
        <ConfirmBar
          title="이 루틴을 지울까요?"
          text={`넣어 둔 종목 ${routine.exercises.length}개의 구성도 지웁니다. 지난 기록은 그대로 남습니다. 지운 직후에만 되돌릴 수 있습니다.`}
          onCancel={() => setConfirming(false)}
          onConfirm={remove}
        />
      ) : (
        <View className="px-6 pt-2">
          <Button label="종목 추가" variant="solid" onPress={() => setAdding(true)} />
        </View>
      )}
    </Screen>
  );
}
