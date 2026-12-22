import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import notifee, { AuthorizationStatus } from 'react-native-notify-kit';

/** 휴대폰 설정에서 이 앱의 알림이 꺼져 있는지. 아직 물어보지 않았으면 false. 설정을 바꾸고 돌아오면 다시 확인한다. */
export function useNotificationsBlocked(): boolean {
  const { data, refetch } = useQuery({
    queryKey: ['notifications-blocked'],
    queryFn: async () => (await notifee.getNotificationSettings()).authorizationStatus === AuthorizationStatus.DENIED,
    staleTime: 0,
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && void refetch());
    return () => sub.remove();
  }, [refetch]);
  return data ?? false;
}

export const openNotificationSettings = () => void notifee.openNotificationSettings();
