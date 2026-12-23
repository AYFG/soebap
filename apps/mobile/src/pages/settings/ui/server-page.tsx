import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { connectionQuery, describeError, forgetConnection, normalizeCode, normalizeServerUrl, type Connection } from '@/entities/server-connection';
import { SYNC_TYPE_LABELS, uploadStateQuery, type SyncRejection, type SyncType } from '@/entities/sync-record';
import { restoreFromServer, skipRestore } from '@/features/restore-data';
import { upload, useUploadState } from '@/features/upload-changes';
import { formatDate, localDate } from '@/shared/lib';
import { Button, Header, Screen, TextField, Txt } from '@/shared/ui';

export function ServerPage() {
  const router = useRouter();
  const { data: connection } = useQuery(connectionQuery);
  const restore = useRestore();
  return (
    <Screen>
      <Header title="서버 연결" onBack={() => router.back()} />
      {connection === undefined ? null : !connection || connection.revoked ? (
        <NotConnected revoked={!!connection} />
      ) : connection.importStep === 'ASK' ? (
        <ImportChoice restore={restore} />
      ) : (
        <Connected connection={connection} restore={restore} />
      )}
    </Screen>
  );
}

function NotConnected({ revoked }: { revoked: boolean }) {
  const router = useRouter();
  const [typing, setTyping] = useState(false);
  const [address, setAddress] = useState('');
  const [code, setCode] = useState('');
  const url = normalizeServerUrl(address, __DEV__);
  return (
    <ScrollView className="flex-1" contentContainerClassName="px-6 pb-6" keyboardShouldPersistTaps="handled">
      <Txt className="pt-6 text-3xl font-black">{revoked ? '연결이 끊겼습니다' : '연결한 서버가 없습니다'}</Txt>
      <Txt className="mt-3 text-muted">
        {revoked
          ? '서버가 이 휴대폰을 받지 않습니다. 다른 휴대폰을 연결하면 이 휴대폰은 끊깁니다. 이 휴대폰의 기록은 그대로 있습니다.'
          : '연결하지 않아도 모든 기록은 이 휴대폰에 남습니다. 내 서버에 연결하면 기록의 사본을 두고, 휴대폰을 바꿀 때 가져올 수 있습니다.'}
      </Txt>
      <Txt className="mt-6">컴퓨터에서 서버의 연결 화면을 열고 QR을 만든 뒤 찍으세요.</Txt>
      <Button label="QR 찍기" variant="solid" className="mt-4" onPress={() => router.push('/settings/scan')} />
      {typing ? (
        <View className="mt-8 gap-5">
          <TextField label="서버 주소" value={address} onChange={setAddress} placeholder="soebap.example" keyboardType="url" autoCapitalize="none" autoCorrect={false} autoFocus />
          <TextField label="등록 코드" value={code} onChange={setCode} placeholder="7K3M9QX2TB" autoCapitalize="characters" autoCorrect={false} />
          <Button
            label="다음"
            variant="line"
            disabled={!url || !normalizeCode(code)}
            onPress={() => url && router.push({ pathname: '/pair', params: { url, code: normalizeCode(code) } })}
          />
        </View>
      ) : (
        <Button label="주소와 코드 직접 입력" className="mt-2" onPress={() => setTyping(true)} />
      )}
    </ScrollView>
  );
}

type Restore = ReturnType<typeof useRestore>;

function useRestore() {
  const [state, setState] = useState<{ busy: boolean; count: number; message: string | null }>({ busy: false, count: 0, message: null });
  const run = async (work: typeof restoreFromServer, done: (count: number) => string | null) => {
    setState({ busy: true, count: 0, message: null });
    try {
      const count = await work((n) => setState({ busy: true, count: n, message: null }));
      setState({ busy: false, count, message: done(count) });
      void upload({ retryRejected: true });
    } catch (e) {
      setState({ busy: false, count: 0, message: describeError(e) });
    }
  };
  return {
    ...state,
    start: () => void run(restoreFromServer, (count) => `기록 ${count.toLocaleString()}개를 가져왔습니다`),
    skip: () => void run(skipRestore, () => null),
  };
}

function ImportChoice({ restore }: { restore: Restore }) {
  const router = useRouter();
  return (
    <View className="flex-1 px-6 pb-4">
      <View className="flex-1 justify-center">
        <Txt className="text-3xl font-black">서버에 기록이 있습니다</Txt>
        <Txt className="mt-3 text-muted">가져오면 이 휴대폰의 기록과 합칩니다. 같은 기록은 더 나중에 고친 것을 남기고, 이름이 같은 종목과 같은 날의 체중, 목표는 하나로 모읍니다. 고를 때까지 새 기록을 올리지 않습니다.</Txt>
        <Txt className="mt-3 text-muted">가져오지 않고 올리기만 하면 따로 만든 같은 종목과 같은 날의 체중이 서버에 두 벌로 남아, 질문의 답이 틀릴 수 있습니다. 나중에 가져오면 하나로 모읍니다.</Txt>
      </View>
      <Txt accessibilityLiveRegion="polite" className="mb-4">
        {restore.busy ? `${restore.count.toLocaleString()}개 확인함` : (restore.message ?? '')}
      </Txt>
      <Button label={restore.busy ? '확인하는 중' : '기록 가져오기'} variant="solid" disabled={restore.busy} onPress={restore.start} />
      <Button
        label="가져오지 않고 올리기만"
        className="mt-2"
        disabled={restore.busy}
        onPress={restore.skip}
      />
      <Button label="나중에 고르기" disabled={restore.busy} onPress={() => router.back()} />
    </View>
  );
}

function Connected({ connection, restore }: { connection: Connection; restore: Restore }) {
  const { data } = useQuery(uploadStateQuery);
  const { running, error } = useUploadState();
  const [leaving, setLeaving] = useState(false);
  if (!data) return null;
  const { pending, rejections } = data;
  const waiting = connection.importStep === 'CHECK';
  const detail =
    running && pending > 0
      ? `${pending.toLocaleString()}개 남았습니다`
      : connection.lastUploadedAt
        ? `마지막으로 올린 때 ${formatMoment(connection.lastUploadedAt)}`
        : null;
  return (
    <ScrollView className="flex-1" contentContainerClassName="pb-6">
      <View className="px-6 pt-6">
        <Txt accessibilityLiveRegion="polite" className="text-3xl font-black">
          {running ? '올리는 중' : waiting ? '서버를 확인하지 못했습니다' : pending === 0 ? '모두 올렸습니다' : `${pending.toLocaleString()}개를 올려야 합니다`}
        </Txt>
        {detail ? <Txt className="mt-3 text-muted">{detail}</Txt> : null}
        {error && !running ? <Txt className="mt-3">{describeError(error)} 기록은 휴대폰에 있고, 나중에 다시 올립니다.</Txt> : null}
        {pending > 0 || waiting ? (
          <Button
            label={waiting ? '다시 확인' : '지금 올리기'}
            variant="solid"
            className="mt-6"
            disabled={running || restore.busy}
            onPress={() => void upload({ retryRejected: true })}
          />
        ) : null}
      </View>
      {rejections.length > 0 ? <Rejections rejections={rejections} /> : null}
      <Txt className="px-6 pb-2 pt-10 text-muted">서버</Txt>
      <View className="min-h-[64px] justify-center border-b border-line px-6 py-3">
        <Txt className="text-lg">{connection.server.url.replace(/^https:\/\//i, '')}</Txt>
      </View>
      <View className="px-6 pt-4">
        <Button label={restore.busy ? `${restore.count.toLocaleString()}개 받음` : '서버의 기록 가져오기'} variant="line" disabled={restore.busy || running} onPress={restore.start} />
        {restore.message ? (
          <Txt accessibilityLiveRegion="polite" className="mt-3">
            {restore.message}
          </Txt>
        ) : null}
        {leaving ? (
          <View className="mt-6">
            <Txt>서버의 사본과 휴대폰의 기록은 그대로 두고, 더 올리지 않습니다. 다시 연결하려면 새 QR이 필요합니다.</Txt>
            <View className="mt-3 flex-row gap-2">
              <Button label="취소" variant="line" className="flex-1" onPress={() => setLeaving(false)} />
              <Button label="연결 끊기" variant="line" className="flex-1" onPress={() => void forgetConnection()} />
            </View>
          </View>
        ) : (
          <Button label="연결 끊기" className="mt-2" onPress={() => setLeaving(true)} />
        )}
      </View>
    </ScrollView>
  );
}

const SHOWN = 20;

function Rejections({ rejections }: { rejections: SyncRejection[] }) {
  return (
    <View className="pt-10">
      <Txt className="px-6 text-muted">서버가 받지 않은 기록 {rejections.length}개</Txt>
      <Txt className="px-6 pb-3 pt-1 text-sm text-muted">휴대폰에는 그대로 있습니다. 고치면 다시 올립니다.</Txt>
      {rejections.slice(0, SHOWN).map((r) => (
        <View key={r.id} className="border-b border-line px-6 py-3">
          <Txt className="text-lg">{SYNC_TYPE_LABELS[r.type as SyncType] ?? r.type}</Txt>
          <Txt className="mt-1 text-sm text-muted">{reason(r)}</Txt>
        </View>
      ))}
      {rejections.length > SHOWN ? <Txt className="px-6 pt-3 text-muted">그 밖에 {rejections.length - SHOWN}개</Txt> : null}
    </View>
  );
}

function reason({ code, message }: SyncRejection): string {
  if (code === 'PARENT_NOT_FOUND') return '함께 묶인 기록이 서버에 없습니다';
  if (code === 'UNKNOWN_TYPE') return '서버가 이 기록을 모릅니다. 서버를 새 버전으로 바꾸세요.';
  if (code === 'ID_CONFLICT') return '서버의 다른 기록과 번호가 겹칩니다';
  if (code === 'REQUEST_TOO_LARGE') return '너무 커서 서버가 받지 못합니다';
  if (code === 'INVALID_REQUEST') return '서버가 읽지 못하는 기록입니다';
  return `값이 빠졌거나 범위를 벗어났습니다 (${message})`;
}

function formatMoment(ms: number): string {
  const d = new Date(ms);
  return `${formatDate(localDate(ms))} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}
