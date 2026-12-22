import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { addRoutineExercises, reorderRoutineExercises, routinesQuery, setRoutineDeleted } from '@/entities/routine';
import { RoutineExerciseEditor } from '@/features/edit-routine';
import { routineLetter } from '@/shared/lib';
import { BigText, Button, DragList, Header, Screen, showUndo, Txt } from '@/shared/ui';
import { ExercisePicker } from '@/widgets/exercise-picker';

export function RoutineEditPage({ id }: { id: string }) {
  const router = useRouter();
  const { data } = useQuery(routinesQuery);
  const [adding, setAdding] = useState(false);
  const index = data?.routines.findIndex((r) => r.id === id) ?? -1;
  const routine = data?.routines[index];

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
    setRoutineDeleted(id, true);
    router.back();
    showUndo(`루틴 ${routineLetter(index)} 지움`, () => setRoutineDeleted(id, false));
  };

  return (
    <Screen>
      <Header onBack={() => router.back()} right={<Button label="루틴 지우기" onPress={remove} />} />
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
            <BigText max={150}>{routineLetter(index)}</BigText>
            <Txt className="text-2xl font-semibold">{routine.name || '종목 없음'}</Txt>
          </View>
        }
        renderItem={(item) => <RoutineExerciseEditor item={item} />}
      />
      <View className="px-6 pt-2">
        <Button label="종목 추가" variant="solid" onPress={() => setAdding(true)} />
      </View>
    </Screen>
  );
}
