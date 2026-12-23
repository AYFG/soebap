import { useState } from 'react';
import { View } from 'react-native';

import {
  CARDIO_FIELDS,
  CARDIO_KIND_LABELS,
  CARDIO_KINDS,
  cardioPace,
  formatKm,
  needsDistance,
  type Cardio,
  type CardioField,
  type CardioKind,
  type CardioValues,
} from '@/entities/cardio';
import { formatClock } from '@/shared/lib';
import { BigValue, Button, Txt, useKeyboardVisible, ValuePicker, type ValueFormat } from '@/shared/ui';

import { prefillCardio, prefillKind, saveCardio } from '../model/log-cardio';

type Props = {
  date: string;
  /** 고치는 기록. 새로 추가하면 null */
  original: Cardio | null;
  /** 이 날짜의 운동. 없으면 묶을 수 없다. */
  daySessionId: string | null;
  /** 처음부터 묶어 둘지 */
  linked: boolean;
  onSaved: (undo: () => void) => void;
};

const NAMES: Record<CardioField, string> = {
  durationSeconds: '시간',
  distanceMeters: '거리',
  speedLevel: '속도 단계',
  incline: '경사',
  resistance: '저항',
};

const level = (step: number): ValueFormat => ({ step, min: 0, max: 999, decimals: 1, show: String });

const FORMATS: Record<CardioField, ValueFormat> = {
  durationSeconds: { step: 300, min: 1, max: 86_400, decimals: 'clock', show: formatClock },
  // 화면에서는 km 로 고르고 저장할 때 m 로 바꾼다.
  distanceMeters: { step: 0.5, min: 0, max: 1000, decimals: 2, show: (km) => String(Math.round(km * 100) / 100) },
  speedLevel: level(1),
  incline: level(0.5),
  resistance: level(1),
};

export function CardioForm({ date, original, daySessionId, linked: initiallyLinked, onSaved }: Props) {
  const [kind, setKind] = useState<CardioKind>(() => original?.kind ?? prefillKind(date));
  const [values, setValues] = useState<CardioValues>(() => original ?? prefillCardio(date, kind));
  const [linked, setLinked] = useState(initiallyLinked);
  const [picking, setPicking] = useState<CardioField | null>(null);
  // 키보드가 올라오면 고르는 값만 남겨 글자가 겹치지 않게 한다.
  const typing = useKeyboardVisible() && picking !== null;
  const { main, extra } = CARDIO_FIELDS[kind];
  const pace = cardioPace(kind, values);

  const changeKind = (next: CardioKind) => {
    setKind(next);
    setPicking(null);
    setValues(original?.kind === next ? original : prefillCardio(date, next));
  };

  const read = (field: CardioField) => (field === 'distanceMeters' ? (values.distanceMeters ?? 0) / 1000 : (values[field] ?? 0));
  const pick = (field: CardioField, value: number) => {
    setValues({ ...values, [field]: field === 'distanceMeters' ? Math.round(value * 1000) : value });
    setPicking(null);
  };

  const save = () =>
    onSaved(saveCardio({ ...values, kind, date, sessionId: linked ? daySessionId : null }, original));

  return (
    <View className="flex-1 px-6">
      <View className="-mx-3 flex-row flex-wrap">
        {CARDIO_KINDS.map((k) => (
          <Button key={k} label={CARDIO_KIND_LABELS[k]} selected={k === kind} onPress={() => changeKind(k)} />
        ))}
      </View>

      <View className="flex-1 justify-center">
        {typing && picking !== 'durationSeconds' ? null : (
          <BigValue
            text={formatClock(values.durationSeconds)}
            unit=""
            label="시간 바꾸기"
            active={picking === 'durationSeconds'}
            onPress={() => setPicking('durationSeconds')}
          />
        )}
        {typing && picking !== main ? null : (
          <BigValue
            text={main === 'distanceMeters' ? formatKm(values.distanceMeters ?? 0) : String(values.speedLevel ?? 0)}
            unit={main === 'distanceMeters' ? 'km' : '단계'}
            label={`${NAMES[main]} 바꾸기`}
            active={picking === main}
            onPress={() => setPicking(main)}
          />
        )}
        {typing ? null : (
          <View className="mt-2 min-h-touch flex-row items-center justify-between">
            <Txt className="text-xl text-muted">{pace ?? ''}</Txt>
            {extra ? <Button label={`${NAMES[extra]} ${read(extra)}`} variant="line" onPress={() => setPicking(extra)} /> : null}
          </View>
        )}
      </View>

      {picking ? (
        <ValuePicker
          key={picking}
          label={NAMES[picking]}
          value={read(picking)}
          format={FORMATS[picking]}
          onPick={(v) => pick(picking, v)}
          onClose={() => setPicking(null)}
        />
      ) : (
        <View className="gap-2">
          {daySessionId ? (
            <View className="flex-row gap-2">
              <Button label="그날 운동에 묶기" variant="line" selected={linked} className="flex-1" onPress={() => setLinked(true)} />
              <Button label="따로 기록" variant="line" selected={!linked} className="flex-1" onPress={() => setLinked(false)} />
            </View>
          ) : null}
          {needsDistance(kind, values) ? <Txt className="text-muted">거리를 적으면 저장할 수 있습니다.</Txt> : null}
          <Button label="저장" variant="solid" disabled={needsDistance(kind, values)} onPress={save} />
        </View>
      )}
    </View>
  );
}
