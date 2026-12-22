import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { finishAbandonedWorkout } from '@/features/finish-workout';

/** 종료를 잊은 운동을 앱을 열 때, 돌아올 때, 켜 둔 동안 1분마다 확인한다. */
export function useAutoFinish(): void {
  const router = useRouter();
  useEffect(() => {
    const check = () => {
      const result = finishAbandonedWorkout();
      if (!result) return;
      if (result.kept) router.navigate({ pathname: '/summary/[id]', params: { id: result.sessionId } });
      else router.dismissTo('/');
    };
    check();
    const timer = setInterval(check, 60_000);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [router]);
}
