import { requireNativeModule } from 'expo';

/** 미리 들은 결과. 'played' 가 아니면 진동만 했고 소리는 나지 않았다. */
export type RestPreview = 'played' | 'vibrateMode' | 'silentMode' | 'volumeZero';

type RestAlertKind = 'warning' | 'end' | 'endOpen';

/**
 * 휴식 알림의 예약. modules/rest-alert 의 네이티브 코드다.
 * 소리를 낼지 진동만 할지는 울리는 순간의 소리 모드와 이어폰을 보고 정해야 하는데, 그때 JS 는 꺼져 있을 수 있다.
 */
export const restAlert = requireNativeModule<{
  /** 알림 채널을 만든다. */
  setup(): void;
  /** 'end' 와 'endOpen' 은 같은 알림이라 나중에 예약한 것만 남는다. */
  schedule(kind: RestAlertKind, at: number, title: string, body: string, timeoutAfter: number): void;
  /** 알림 없이 지금 소리 모드에서 울릴 때와 같게 소리와 진동을 낸다. */
  preview(kind: RestAlertKind): Promise<RestPreview>;
  cancel(kinds: RestAlertKind[]): void;
}>('RestAlert');
