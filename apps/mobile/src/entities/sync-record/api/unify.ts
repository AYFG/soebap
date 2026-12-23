import { eq, inArray, isNotNull, or, sql } from 'drizzle-orm';

import { DEFAULT_EXERCISES } from '@/entities/exercise/@x/sync-record';
import { db, schema, updateRow } from '@/shared/db';
import { nameKey } from '@/shared/lib/name';

const {
  bodyGoal,
  bodyWeight,
  localWorkoutState,
  nutritionSavedFood,
  workoutExercise,
  workoutRoutine,
  workoutRoutineExercise,
  workoutSession,
  workoutSessionExercise,
} = schema;

type Options = {
  /** 이번에 받은 기록의 id */
  incoming: ReadonlySet<string>;
  /** 서버에 이미 있을 수 있는 줄인지. 그런 줄은 없애지 않고 지웠다고 적어 올린다. */
  onServer: (row: { uploadedRevision: number }) => boolean;
};

/**
 * 따로 만들어 id 는 다르지만 같은 것인 기록을 하나로 만든다. 합친 다음에 부른다.
 * 이미 하나인 것은 건드리지 않으므로 여러 번 불러도 같다.
 */
export function unify(options: Options): void {
  unifyExercises(options);
  keepLatest(bodyWeight, (r) => r.date);
  keepLatest(bodyGoal, (r) => r.startDate);
  keepLatest(nutritionSavedFood, (r) => r.name);
  separateRoutines(options.incoming);
  removeFinishedStates();
}

function groupBy<T>(rows: readonly T[], key: (row: T) => string | number): T[][] {
  const groups = new Map<string | number, T[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return [...groups.values()].filter((g) => g.length > 1);
}

/** 참인 쪽을 앞에 둔다. */
const first = (a: boolean, b: boolean) => Number(b) - Number(a);

/** 이름이 같은 종목은 쓰고 있는 것 하나로 모으고, 나머지를 가리키던 루틴과 운동을 그쪽으로 옮긴다. */
function unifyExercises({ incoming, onServer }: Options): void {
  const used = new Set(
    [workoutRoutineExercise, workoutSessionExercise].flatMap((t) => db.selectDistinct({ id: t.exerciseId }).from(t).all().map((r) => r.id)),
  );
  for (const group of groupBy(db.select().from(workoutExercise).all(), (e) => nameKey(e.name))) {
    const [kept, ...others] = group.sort(
      (a, b) =>
        first(used.has(a.id), used.has(b.id)) || first(incoming.has(a.id), incoming.has(b.id)) || first(!a.deleted, !b.deleted) || (a.id < b.id ? -1 : 1),
    );
    let hidden = kept!.deleted;
    for (const other of others) {
      if (used.has(other.id)) {
        // 기구가 다르면 적은 무게의 뜻이 달라 옮기지 않는다.
        if (other.equipment !== kept!.equipment) continue;
        for (const table of [workoutRoutineExercise, workoutSessionExercise]) {
          db.update(table)
            .set({ exerciseId: kept!.id, revision: sql`${table.revision} + 1` })
            .where(eq(table.exerciseId, other.id))
            .run();
        }
        hidden &&= other.deleted;
      } else if (!other.deleted && !incoming.has(other.id) && !onServer(other)) {
        // 앱이 처음 켜질 때 스스로 넣은 종목이다.
        db.delete(workoutExercise).where(eq(workoutExercise.id, other.id)).run();
        continue;
      }
      if (!other.deleted) updateRow(workoutExercise, other.id, { deleted: true });
    }
    if (hidden !== kept!.deleted) updateRow(workoutExercise, kept!.id, { deleted: hidden });
  }
  removeSpareDefaults(used, { incoming, onServer });
}

/**
 * 받은 기록에 그쪽 앱의 기본 종목이 다 있으면, 이 휴대폰이 스스로 넣고 손대지 않은 기본 종목은 필요 없다.
 * 이름이 같은 것은 앞에서 모았으므로, 그쪽에서 이름을 바꾼 종목의 원래 이름만 남아 있다.
 */
function removeSpareDefaults(used: ReadonlySet<string>, { incoming, onServer }: Options): void {
  const rows = db.select().from(workoutExercise).all();
  // 종목은 숨겨도 줄이 남으므로, 앱이 내보낸 것이면 기본 종목 수보다 적을 수 없다.
  if (rows.filter((e) => incoming.has(e.id)).length < DEFAULT_EXERCISES.length) return;
  const isDefault = (e: (typeof rows)[number]) =>
    DEFAULT_EXERCISES.some(([bodyPart, equipment, name]) => e.name === name && e.bodyPart === bodyPart && e.equipment === equipment);
  for (const e of rows) {
    if (incoming.has(e.id) || used.has(e.id) || e.deleted || e.revision > 1 || !isDefault(e)) continue;
    if (onServer(e)) updateRow(workoutExercise, e.id, { deleted: true });
    else db.delete(workoutExercise).where(eq(workoutExercise.id, e.id)).run();
  }
}

/** 하나만 있어야 하는 기록이 겹치면 나중에 만든 것을 남긴다. 화면에 보이던 것과 같다. */
function keepLatest<T extends typeof bodyWeight | typeof bodyGoal | typeof nutritionSavedFood>(
  table: T,
  key: (row: T['$inferSelect']) => string,
): void {
  const rows = db.select().from(table as typeof bodyWeight).where(eq(table.deleted, false)).orderBy(table.id).all() as T['$inferSelect'][];
  for (const group of groupBy(rows, key)) for (const { id } of group.slice(0, -1)) updateRow(table as typeof bodyWeight, id, { deleted: true });
}

/** 자리가 겹치면 차례가 한쪽으로만 돌아가므로, 이 휴대폰의 루틴을 아무도 쓰지 않은 맨 뒤 자리로 옮긴다. */
function separateRoutines(incoming: ReadonlySet<string>): void {
  const rows = db.select().from(workoutRoutine).orderBy(workoutRoutine.id).all();
  let last = Math.max(-1, ...rows.map((r) => r.position));
  for (const group of groupBy(rows, (r) => r.position)) {
    const [, ...others] = group.sort((a, b) => first(incoming.has(a.id), incoming.has(b.id)) || first(!a.deleted, !b.deleted) || (a.id < b.id ? -1 : 1));
    for (const { id } of others) updateRow(workoutRoutine, id, { position: ++last });
  }
}

/** 진행 중이던 운동이 끝났거나 지워진 채로 들어오면 진행 상태를 없앤다. 남기면 지난 기록에 보이지 않는다. */
function removeFinishedStates(): void {
  const finished = db
    .select({ id: workoutSession.id })
    .from(workoutSession)
    .where(or(isNotNull(workoutSession.endedAt), eq(workoutSession.deleted, true)));
  db.delete(localWorkoutState).where(inArray(localWorkoutState.sessionId, finished)).run();
}
