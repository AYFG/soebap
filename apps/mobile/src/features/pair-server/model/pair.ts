import { saveConnection, type PairLink } from '@/entities/server-connection';
import { resetUploaded } from '@/entities/sync-record';
import { pairDevice } from '@/shared/api';

/** 일회용 코드로 이 휴대폰을 등록한다. 이전 휴대폰의 연결은 서버가 끊는다. */
export async function pairServer({ url, code }: PairLink, deviceName: string): Promise<void> {
  const { deviceToken } = await pairDevice(url, { code, deviceName });
  resetUploaded();
  saveConnection({ url, token: deviceToken });
}
