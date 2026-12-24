import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { amountLabel, saveFood, type Food, type MealItem, type Nutrient } from '@/entities/meal';
import { Button, TextField, Txt } from '@/shared/ui';

import {
  allowBlanks,
  cellsToFill,
  estimatedCells,
  estimatesItself,
  estimateTarget,
  fillEstimate,
  isEstimated,
  rangeNotice,
  servingChoices,
  setGrams,
  setName,
  setNutrient,
  setServing,
  sourceOf,
  startDraft,
  toFood,
  type Estimate,
  type EstimateTarget,
} from '../model/food-draft';

/** 추정한 값이나, 추정하지 못한 까닭. retry 면 다시 시킬 수 있다. */
type EstimateResult = { estimate: Estimate } | { notice: string; retry: boolean };

type Props = {
  initial: Food | null;
  /** initial 에서 추정한 값 */
  estimated?: readonly Nutrient[];
  submitLabel: string;
  /** 음식 값 아래에 둘 것 */
  children?: ReactNode;
  /** 이름과 양으로 칼로리와 영양소를 추정한다. 빼면 직접 적기만 한다. */
  onEstimate?: (target: EstimateTarget) => Promise<EstimateResult>;
  /** source 는 추정한 값을 넣었을 때만 준다. estimated 는 저장할 값 가운데 추정한 것, toFill 은 뒤에서 채울 빈 칸 */
  onSubmit: (food: Food, source: MealItem['source'] | null, estimated: Nutrient[], toFill: Nutrient[]) => void;
};

const FIELDS: { key: Nutrient; label: string; unit: string }[][] = [
  [
    { key: 'kcal', label: '칼로리 (선택)', unit: 'kcal' },
    { key: 'proteinG', label: '단백질 (선택)', unit: 'g' },
  ],
  [
    { key: 'carbsG', label: '탄수화물 (선택)', unit: 'g' },
    { key: 'fatG', label: '지방 (선택)', unit: 'g' },
  ],
];

/** 이만큼 더 적지 않으면 입력을 마친 것으로 보고 한 번만 추정한다. */
const SETTLE_MS = 1000;
/** 중량이 없으면 이름을 다 적은 것인지 알기 어려워 조금 더 기다린다. */
const NAME_SETTLE_MS = 1500;

/** 음식 이름과 양. 칼로리와 영양소는 몰라도 된다. */
export function FoodForm({ initial, estimated = [], submitLabel, children, onEstimate, onSubmit }: Props) {
  const [draft, setDraft] = useState(() => startDraft(initial));
  // 글자를 키우면 한 줄에 똑같이 나누는 대신 다음 줄로 넘긴다.
  const { fontScale } = useWindowDimensions();
  const [toMenu, setToMenu] = useState(false);
  const { asking, notice, ask } = useEstimate(estimateTarget(draft), estimatesItself(draft), onEstimate, (target, estimate) =>
    setDraft((d) => fillEstimate(d, target, estimate)),
  );

  const food = toFood(draft);
  const servings = servingChoices(initial);
  const serving = draft.gramsText.trim() === '' ? draft.serving : null;
  const status = rangeNotice(draft) ?? (asking ? '칼로리와 영양소를 추정하는 중. 기다리지 않고 저장해도 됩니다.' : isEstimated(draft) ? '빈 칸을 추정한 값으로 채웠습니다. 다르면 고치세요.' : notice);

  const submit = () => {
    if (!food) return;
    if (toMenu) saveFood(food);
    onSubmit(food, sourceOf(draft), estimatedCells(draft, estimated), cellsToFill(draft));
  };

  return (
    <View className="flex-1">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16, gap: 20 }} keyboardShouldPersistTaps="handled">
        <TextField label="음식 이름" value={draft.name} autoFocus={!initial} maxLength={100} onChange={(t) => setDraft((d) => setName(d, t))} />
        <View>
          <TextField
            label="중량 (선택)"
            unit="g"
            keyboardType="number-pad"
            maxLength={4}
            value={draft.gramsText}
            onChange={(t) => setDraft((d) => setGrams(d, t))}
          />
          <Txt className="mb-2 mt-3 text-sm text-muted">중량을 모르면</Txt>
          <View className="flex-row flex-wrap gap-2">
            {servings.map((a) => (
              <Button
                key={a}
                label={amountLabel(a)}
                variant="line"
                selected={a === serving}
                className={servings.length > 4 || fontScale > 1.2 ? '' : 'flex-1'}
                onPress={() => setDraft((d) => setServing(d, a))}
              />
            ))}
          </View>
        </View>
        <View>
          <View className="gap-4">
            {FIELDS.map((row) => (
              <View key={row[0]!.key} className="flex-row gap-6">
                {row.map(({ key, label, unit }) => (
                  <View key={key} className="flex-1">
                    <TextField
                      label={label}
                      unit={unit}
                      keyboardType={key === 'kcal' ? 'number-pad' : 'decimal-pad'}
                      maxLength={5}
                      value={draft[key].text}
                      onChange={(t) => setDraft((d) => setNutrient(d, key, t))}
                    />
                  </View>
                ))}
              </View>
            ))}
          </View>
          {status ? (
            <Txt accessibilityLiveRegion="polite" className="mt-2 text-sm text-muted">
              {status}
            </Txt>
          ) : null}
          {ask ? (
            <Button
              label="칼로리와 영양소 추정"
              variant="line"
              className="mt-2 self-start"
              onPress={() => {
                setDraft(allowBlanks);
                ask();
              }}
            />
          ) : null}
        </View>
        <Button
          label="자주 먹는 메뉴에도 넣기"
          accessibilityRole="switch"
          accessibilityState={{ checked: toMenu }}
          variant="line"
          selected={toMenu}
          className="self-start"
          onPress={() => setToMenu(!toMenu)}
        />
        {children}
      </ScrollView>
      <View className="px-6 pt-2">
        <Button label={submitLabel} variant="solid" disabled={!food} onPress={submit} />
      </View>
    </View>
  );
}

/**
 * 입력이 끝나면 한 번만 추정한다. 같은 이름과 양은 다시 시킬 때만 또 묻고, 받아 둔 값이 있으면 그것을 쓴다. 기다리는 동안에도 저장할 수 있다.
 * @param auto 시키지 않아도 추정할지. 아니면 ask 를 부를 때만 한다
 */
function useEstimate(target: EstimateTarget | null, auto: boolean, onEstimate: Props['onEstimate'], onFill: (target: EstimateTarget, estimate: Estimate) => void) {
  /** 마지막으로 물은 것. failed 가 없으면 답을 기다리는 중 */
  const [state, setState] = useState<{ key: string; failed: { notice: string; retry: boolean } | null } | null>(null);
  const latest = useRef({ onEstimate, onFill });
  /** 물은 것과 받은 값. 받지 못했으면 null */
  const asked = useRef(new Map<string, Estimate | null>());
  useEffect(() => {
    latest.current = { onEstimate, onFill };
  });

  const ask = async (key: string, food: EstimateTarget) => {
    asked.current.set(key, null);
    setState({ key, failed: null });
    const result = await latest.current.onEstimate!(food);
    if ('estimate' in result) {
      asked.current.set(key, result.estimate);
      latest.current.onFill(food, result.estimate);
    }
    setState((s) => (s?.key !== key ? s : 'estimate' in result ? null : { key, failed: result }));
  };
  const askRef = useRef(ask);

  const enabled = !!onEstimate && auto;
  const name = target?.name;
  const amount = target?.amount;
  const key = target ? `${name}|${amount}` : null;
  useEffect(() => {
    if (!enabled || !key || !name || !amount) return;
    const known = asked.current.get(key);
    if (known === null) return;
    const timer = known
      ? setTimeout(() => latest.current.onFill({ name, amount }, known), 0)
      : setTimeout(() => void askRef.current(key, { name, amount }), amount.endsWith('g') ? SETTLE_MS : NAME_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [enabled, key, name, amount]);

  const current = state && state.key === key ? state : null;
  const canAsk = !!onEstimate && target && key && (current ? current.failed?.retry : !auto);
  return {
    asking: current !== null && current.failed === null,
    notice: current?.failed?.notice ?? null,
    ask: canAsk ? () => void ask(key, target) : null,
  };
}
