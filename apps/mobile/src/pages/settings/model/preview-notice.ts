import type { RestPreview } from '@/shared/notifications';

/** 미리 듣기를 눌렀는데 소리가 나지 않은 까닭 */
export const PREVIEW_NOTICE: Record<RestPreview, string | null> = {
  played: null,
  vibrateMode: '진동 모드라 이어폰을 연결했을 때만 소리가 납니다.',
  silentMode: '무음 모드라 소리 없이 진동만 합니다.',
  volumeZero: '미디어 음량이 0이라 소리가 나지 않습니다.',
};
