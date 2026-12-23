import { queryOptions } from '@tanstack/react-query';
import { asc, eq } from 'drizzle-orm';

import { db, schema, transact } from '@/shared/db';
import { uuidv7 } from '@/shared/lib';

const table = schema.localQuestion;

export type Question = typeof table.$inferSelect;
export type MealSuggestion = schema.MealSuggestion;
export type SuggestedFood = schema.SuggestedFood;
/** title 은 첫 질문 */
export type Conversation = { id: string; title: string; lastAskedAt: number };

export const getQuestion = (id: string): Question | null => db.select().from(table).where(eq(table.id, id)).get() ?? null;

/** 대화 하나의 질문. 오래된 것부터 */
export const listQuestions = (conversationId: string): Question[] =>
  db.select().from(table).where(eq(table.conversationId, conversationId)).orderBy(asc(table.askedAt), asc(table.id)).all();

/** 최근에 물은 대화부터 */
export function listConversations(): Conversation[] {
  const byId = new Map<string, Conversation>();
  for (const q of db.select().from(table).orderBy(asc(table.askedAt), asc(table.id)).all()) {
    const found = byId.get(q.conversationId);
    if (found) found.lastAskedAt = q.askedAt;
    else byId.set(q.conversationId, { id: q.conversationId, title: q.question, lastAskedAt: q.askedAt });
  }
  return [...byId.values()].sort((a, b) => b.lastAskedAt - a.lastAskedAt);
}

/** 질문을 적어 둔다. conversationId 가 null 이면 새 대화를 시작한다. */
export function insertQuestion(question: string, conversationId: string | null, askedAt = Date.now()): Question {
  const row: Question = { id: uuidv7(), conversationId: conversationId ?? uuidv7(), question, answer: null, error: null, mealSuggestions: null, askedAt };
  db.insert(table).values(row).run();
  return row;
}

export function updateQuestion(id: string, values: Partial<Pick<Question, 'answer' | 'error' | 'mealSuggestions'>>): void {
  db.update(table).set(values).where(eq(table.id, id)).run();
}

/** 그 답의 index 번째 식단 제안을 고친다. */
export function updateSuggestion(id: string, index: number, values: Partial<schema.MealSuggestion>): void {
  transact(() => {
    const all = getQuestion(id)?.mealSuggestions;
    if (all?.[index]) updateQuestion(id, { mealSuggestions: all.map((s, i) => (i === index ? { ...s, ...values } : s)) });
  });
}

export const deleteQuestions = (conversationId: string): void =>
  void db.delete(table).where(eq(table.conversationId, conversationId)).run();

export const conversationsQuery = queryOptions({
  queryKey: ['conversations'],
  queryFn: () => listConversations(),
  meta: { tables: ['local_question'] },
});

export const questionQuery = (id: string) =>
  queryOptions({
    queryKey: ['question', id],
    queryFn: () => getQuestion(id),
    meta: { tables: ['local_question'] },
  });

export const conversationQuery = (id: string) =>
  queryOptions({
    queryKey: ['conversation', id],
    queryFn: () => listQuestions(id),
    meta: { tables: ['local_question'] },
  });
