import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { amountLabel, saveFood, type Food, type MealItem } from '@/entities/meal';
import { Button, TextField, Txt } from '@/shared/ui';

import {
  describeExtra,
  estimateTarget,
  fillEstimate,
  isEstimated,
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
  submitLabel: string;
  /** 이름과 중량으로 칼로리와 단백질을 추정한다. 빼면 직접 적기만 한다. */
  onEstimate?: (target: EstimateTarget) => Promise<EstimateResult>;
  /** source 는 추정한 값을 넣었을 때만 준다. */
  onSubmit: (food: Food, source: MealItem['source'] | null) => void;
};

/** 이만큼 더 적지 않으면 입력을 마친 것으로 보고 한 번만 추정한다. */
const SETTLE_MS = 1000;

/** 음식 이름과 양. 칼로리와 단백질은 몰라도 된다. */
export function FoodForm({ initial, submitLabel, onEstimate, onSubmit }: Props) {
  const [draft, setDraft] = useState(() => startDraft(initial));
  const [toMenu, setToMenu] = useState(false);
  const { asking, notice, retry } = useEstimate(estimateTarget(draft), onEstimate, (target, estimate) => setDraft((d) => fillEstimate(d, target, estimate)));

  const food = toFood(draft);
  const servings = servingChoices(initial);
  const serving = draft.gramsText.trim() === '' ? draft.serving : null;
  const extra = describeExtra(draft);
  const status = asking ? '칼로리와 단백질을 추정하는 중' : isEstimated(draft) ? '추정한 값입니다. 다르면 고치세요.' : notice;

  const submit = () => {
    if (!food) return;
    if (toMenu) saveFood(food);
    onSubmit(food, sourceOf(draft));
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
                className={servings.length > 4 ? '' : 'flex-1'}
                onPress={() => setDraft((d) => setServing(d, a))}
              />
            ))}
          </View>
        </View>
        <View>
          <View className="flex-row gap-6">
            <View className="flex-1">
              <TextField
                label="칼로리 (선택)"
                unit="kcal"
                keyboardType="number-pad"
                maxLength={5}
                value={draft.kcal.text}
                onChange={(t) => setDraft((d) => setNutrient(d, 'kcal', t))}
              />
            </View>
            <View className="flex-1">
              <TextField
                label="단백질 (선택)"
                unit="g"
                keyboardType="decimal-pad"
                maxLength={5}
                value={draft.proteinG.text}
                onChange={(t) => setDraft((d) => setNutrient(d, 'proteinG', t))}
              />
            </View>
          </View>
          {status ? (
            <Txt accessibilityLiveRegion="polite" className="mt-2 text-sm text-muted">
              {status}
            </Txt>
          ) : null}
          {extra ? <Txt className="mt-1 text-sm text-muted">{`${extra} (기록에는 남지 않습니다)`}</Txt> : null}
          {retry ? <Button label="다시 추정" variant="line" className="mt-2 self-start" onPress={retry} /> : null}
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
      </ScrollView>
      <View className="px-6 pt-2">
        <Button label={submitLabel} variant="solid" disabled={!food} onPress={submit} />
      </View>
    </View>
  );
}

/** 입력이 끝나면 한 번만 추정한다. 같은 이름과 중량은 다시 시킬 때만 또 묻는다. 기다리는 동안에도 저장할 수 있다. */
function useEstimate(target: EstimateTarget | null, onEstimate: Props['onEstimate'], onFill: (target: EstimateTarget, estimate: Estimate) => void) {
  /** 마지막으로 물은 것. failed 가 없으면 답을 기다리는 중 */
  const [state, setState] = useState<{ key: string; failed: { notice: string; retry: boolean } | null } | null>(null);
  const latest = useRef({ onEstimate, onFill });
  const asked = useRef(new Set<string>());
  useEffect(() => {
    latest.current = { onEstimate, onFill };
  });

  const ask = async (key: string, food: EstimateTarget) => {
    asked.current.add(key);
    setState({ key, failed: null });
    const result = await latest.current.onEstimate!(food);
    if ('estimate' in result) latest.current.onFill(food, result.estimate);
    setState((s) => (s?.key !== key ? s : 'estimate' in result ? null : { key, failed: result }));
  };
  const askRef = useRef(ask);

  const enabled = !!onEstimate;
  const name = target?.name;
  const grams = target?.grams;
  const key = target ? `${name}|${grams}` : null;
  useEffect(() => {
    if (!enabled || !key || !name || !grams || asked.current.has(key)) return;
    const timer = setTimeout(() => void askRef.current(key, { name, grams }), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [enabled, key, name, grams]);

  const current = state && state.key === key ? state : null;
  return {
    asking: current !== null && current.failed === null,
    notice: current?.failed?.notice ?? null,
    retry: target && key && current?.failed?.retry ? () => void ask(key, target) : null,
  };
}
