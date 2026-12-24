import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { amountLabel, describeBasis, describeNutrition, ESTIMATE_TEXTS, listSavedFoods, NUTRIENTS, saveFood, setSavedFoodDeleted, type Food, type MealItem, type Nutrient } from '@/entities/meal';
import { connectionQuery } from '@/entities/server-connection';
import { Button, TextField, Txt } from '@/shared/ui';

import {
  asksServing,
  asksAgain,
  cellsToFill,
  cellsToRedo,
  estimatedCells,
  estimatesItself,
  estimateTarget,
  fillEstimate,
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
  type FoodDraft,
} from '../model/food-draft';

/** 추정한 값이나, 추정하지 못한 까닭 */
type EstimateResult = { estimate: Estimate } | { notice: string; /** 이름을 고치기 전에는 다시 물어도 같은지 */ unknown: boolean };

/** 저장할 때 음식과 함께 주는 것. toFill 은 뒤에서 채울 빈 칸, estimated 는 추정한 값인 칸, error 는 채울 수 없는 것을 이미 아는 까닭 */
type SubmitInfo = { toFill: Nutrient[]; estimated: Nutrient[]; guess: FoodDraft['guess']; error: string | null };

type Props = {
  initial: Food | null;
  /** initial 에서 추정한 값 */
  estimated?: readonly Nutrient[];
  /** initial 을 무엇을 기준으로 추정했는지 */
  guess?: FoodDraft['guess'];
  /** initial 의 빈 칸을 채우는 중이었는지 */
  filling?: boolean;
  /** initial 이 모르는 음식이라 채우지 못했는지 */
  unknown?: boolean;
  submitLabel: string;
  /** 고칠 때 '자세히' 안에 둘 것 */
  children?: ReactNode;
  /** 이름과 양으로 칼로리와 영양소를 추정한다. refresh 면 저장해 둔 값을 쓰지 않는다. */
  onEstimate: (target: EstimateTarget, refresh: boolean) => Promise<EstimateResult>;
  /** source 는 이 화면에서 추정한 값을 넣었을 때만 준다. undoMenu 는 메뉴에서 뺀 것을 되돌린다. */
  onSubmit: (food: Food, source: MealItem['source'] | null, info: SubmitInfo, undoMenu: () => void) => void;
};

const FIELDS: { key: Nutrient; label: string; unit: string }[][] = [
  [
    { key: 'kcal', label: '칼로리', unit: 'kcal' },
    { key: 'proteinG', label: '단백질', unit: 'g' },
  ],
  [
    { key: 'carbsG', label: '탄수화물', unit: 'g' },
    { key: 'fatG', label: '지방', unit: 'g' },
  ],
];

/** 이만큼 더 적지 않으면 입력을 마친 것으로 보고 한 번만 추정한다. */
const SETTLE_MS = 1000;
/** 중량이 없으면 이름을 다 적은 것인지 알기 어려워 조금 더 기다린다. */
const NAME_SETTLE_MS = 1500;

const noop = () => {};

/** 음식 이름과 양. 칼로리와 영양소는 몰라도 된다. 새로 적을 때는 이름만 보이고, 고칠 때는 값도 펼쳐 둔다. */
export function FoodForm({ initial, estimated, guess, filling, unknown = false, submitLabel, children, onEstimate, onSubmit }: Props) {
  const [draft, setDraft] = useState(() => startDraft(initial, { estimated, guess, filling }));
  // 글자를 키우면 한 줄에 똑같이 나누는 대신 다음 줄로 넘긴다.
  const { fontScale } = useWindowDimensions();
  /** 고치는 음식과 이름이 같은 메뉴 */
  const [saved] = useState(() => (initial ? (listSavedFoods().find((f) => f.name === initial.name) ?? null) : null));
  /** 메뉴에 넣을지 직접 골랐을 때만. 고르지 않으면 메뉴를 그대로 둔다. */
  const [menuPick, setMenuPick] = useState<boolean | null>(null);
  const toMenu = menuPick ?? saved !== null;
  /** 서버가 모르는 이름. 이름을 고치기 전에는 다시 묻지 않는다. */
  const [unknownName, setUnknownName] = useState(unknown && initial ? initial.name : null);
  const isUnknown = draft.name.trim() === unknownName;
  const { data: connection } = useQuery(connectionQuery);
  /** '자세히'를 직접 여닫았을 때만. 계산할 수 없으면 직접 적어야 하므로 펼쳐 둔다. */
  const [opened, setOpened] = useState<boolean | null>(null);
  const open = opened ?? (!initial && (isUnknown || connection === null || !!connection?.revoked));
  const estimate = async (target: EstimateTarget, refresh: boolean) => {
    const result = await onEstimate(target, refresh);
    if ('unknown' in result && result.unknown) {
      setUnknownName(target.name);
      if (!initial) setOpened(true);
    }
    return result;
  };
  const {
    asking,
    notice: failed,
    ask,
  } = useEstimate(estimateTarget(draft), estimatesItself(draft) && !isUnknown, estimate, (target, found, redo) => setDraft((d) => fillEstimate(d, target, found, redo)));
  const notice = isUnknown ? ESTIMATE_TEXTS.failures.UNKNOWN_FOOD! : failed;

  const food = toFood(draft);
  const servings = servingChoices(initial);
  const wrong = rangeNotice(draft);
  const isBlank = (key: Nutrient) => draft[key].text.trim() === '';
  const loading = (key: Nutrient) => asking !== null && (asking.includes(key) || (isBlank(key) && draft[key].by === 'NONE'));
  /** 이름을 바꿨는데 직접 적은 값이 남아 있으면, 그 값도 바꿀지 묻는다. */
  const own = asksAgain(draft, initial?.name ?? null);
  const redo = cellsToRedo(draft, own);
  const canRedo = !wrong && !asking && !isUnknown && estimateTarget(draft) !== null && redo.length > 0 && (own || notice !== null || !estimatesItself(draft));
  const basis = draft.guess && !asking ? describeBasis(amountLabel(draft.serving), draft.guess) : null;
  const warning = wrong ?? (own && !asking ? ESTIMATE_TEXTS.askAgain : null);

  const guessed = estimatedCells(draft);
  /** 키보드가 네 칸을 가리므로 추정한 값은 이름 아래에도 적는다. */
  const found = food && guessed.length > 0 ? describeNutrition(food) : null;
  const mark = guessed.length === NUTRIENTS.filter((key) => !isBlank(key)).length ? ESTIMATE_TEXTS.mark : ESTIMATE_TEXTS.partMark;
  // 네 칸이 접혀 있으면 저장할 수 없는 까닭도 여기에 적는다.
  const progress = (initial || open ? null : wrong) ?? (asking ? ESTIMATE_TEXTS.asking : notice);
  /** 값은 진하게, 무엇으로 알아들었는지와 근거는 그 아래에 흐리게 */
  const help = progress ?? (found ? [basis, mark].filter(Boolean).join(' · ') : initial ? null : ESTIMATE_TEXTS.nameHelp);

  const submit = () => {
    if (!food) return;
    const info = { toFill: cellsToFill(draft), estimated: estimatedCells(draft), guess: draft.guess, error: isUnknown ? 'UNKNOWN_FOOD' : null };
    if (menuPick) saveFood(food, { wanted: info.toFill, estimated: info.estimated, error: info.error, ...info.guess });
    const removed = menuPick === false ? saved : null;
    if (removed) setSavedFoodDeleted(removed.id, true);
    onSubmit(food, sourceOf(draft), info, removed ? () => setSavedFoodDeleted(removed.id, false) : noop);
  };

  const amountFields = (
    <View>
      <TextField
        label="중량 (선택)"
        unit="g"
        keyboardType="number-pad"
        maxLength={4}
        value={draft.gramsText}
        onChange={(t) => setDraft((d) => setGrams(d, t))}
      />
      {asksServing(draft) ? (
        <>
          <Txt className="mb-2 mt-3 text-sm text-muted">중량을 모르면</Txt>
          <View className="flex-row flex-wrap gap-2">
            {servings.map((a) => (
              <Button
                key={a}
                label={amountLabel(a)}
                variant="line"
                selected={a === draft.serving}
                className={servings.length > 4 || fontScale > 1.2 ? '' : 'flex-1'}
                onPress={() => setDraft((d) => setServing(d, a))}
              />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );

  const nutrientFields = (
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
                  placeholder={isUnknown ? undefined : loading(key) ? ESTIMATE_TEXTS.loading : ESTIMATE_TEXTS.placeholder}
                  loading={loading(key)}
                  onChange={(t) => setDraft((d) => setNutrient(d, key, t))}
                />
              </View>
            ))}
          </View>
        ))}
      </View>
      {warning ? <Txt className="mt-2 text-sm text-muted">{warning}</Txt> : null}
      {canRedo ? (
        <Button
          label={notice === null && !own && redo.every(isBlank) ? ESTIMATE_TEXTS.fillBlanks : ESTIMATE_TEXTS.again}
          variant="line"
          className="mt-4 self-start"
          onPress={() => ask(redo)}
        />
      ) : null}
    </View>
  );

  const more = <Button label={open ? '접기' : '자세히'} accessibilityState={{ expanded: open }} className="-ml-3 self-start" onPress={() => setOpened(!open)} />;
  const menu = (
    <Button
      label="자주 먹는 메뉴에 넣기"
      accessibilityRole="switch"
      accessibilityState={{ checked: toMenu }}
      variant="line"
      selected={toMenu}
      className="self-start"
      onPress={() => setMenuPick(!toMenu)}
    />
  );

  return (
    <View className="flex-1">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View>
          <TextField label="음식 이름" value={draft.name} autoFocus={!initial} maxLength={100} onChange={(t) => setDraft((d) => setName(d, t))} />
          {found && !progress ? <Txt className="mt-2 font-semibold">{found}</Txt> : null}
          {help ? (
            <Txt accessibilityLiveRegion="polite" className={`text-sm text-muted ${found && !progress ? 'mt-1' : 'mt-2'}`}>
              {help}
            </Txt>
          ) : null}
        </View>
        {initial ? (
          <>
            {amountFields}
            {nutrientFields}
            {more}
            {open ? menu : null}
            {open ? children : null}
          </>
        ) : (
          <>
            {more}
            {open ? amountFields : null}
            {open ? nutrientFields : null}
            {open ? menu : null}
          </>
        )}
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
function useEstimate(
  target: EstimateTarget | null,
  auto: boolean,
  onEstimate: Props['onEstimate'],
  onFill: (target: EstimateTarget, estimate: Estimate, redo: readonly Nutrient[]) => void,
) {
  /** 마지막으로 물은 것. redo 는 값이 있어도 바꿀 칸이고, notice 가 없으면 답을 기다리는 중 */
  const [state, setState] = useState<{ key: string; redo: readonly Nutrient[]; notice: string | null } | null>(null);
  const latest = useRef({ onEstimate, onFill });
  /** 물은 것과 받은 값. 받지 못했으면 null */
  const asked = useRef(new Map<string, Estimate | null>());
  useEffect(() => {
    latest.current = { onEstimate, onFill };
  });

  const ask = async (key: string, food: EstimateTarget, redo: readonly Nutrient[]) => {
    asked.current.set(key, null);
    const mine = { key, redo, notice: null };
    setState(mine);
    // 사용자가 다시 시켰으면 저장해 둔 값을 되풀이하지 않는다.
    const result = await latest.current.onEstimate(food, redo.length > 0);
    if ('estimate' in result) {
      asked.current.set(key, result.estimate);
      latest.current.onFill(food, result.estimate, redo);
    }
    setState((s) => (s !== mine ? s : 'estimate' in result ? null : { ...mine, notice: result.notice }));
  };
  const askRef = useRef(ask);

  const name = target?.name;
  const amount = target?.amount;
  const key = target ? `${name}|${amount}` : null;
  useEffect(() => {
    if (!auto || !key || !name || !amount) return;
    const known = asked.current.get(key);
    if (known === null) return;
    const timer = known
      ? setTimeout(() => latest.current.onFill({ name, amount }, known, []), 0)
      : setTimeout(() => void askRef.current(key, { name, amount }, []), amount.endsWith('g') ? SETTLE_MS : NAME_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [auto, key, name, amount]);

  const current = state && state.key === key ? state : null;
  return {
    asking: current && current.notice === null ? current.redo : null,
    notice: current?.notice ?? null,
    ask: (redo: readonly Nutrient[]) => {
      if (key && target) void ask(key, target, redo);
    },
  };
}
