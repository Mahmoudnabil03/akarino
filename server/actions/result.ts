export type ActionResult = { ok: boolean; message: string; id?: string };

export function actionError(error: unknown): ActionResult {
  return { ok: false, message: error instanceof Error ? error.message : "تعذر تنفيذ الإجراء. حاول مرة أخرى." };
}

export function actionOk(message: string, id?: string): ActionResult {
  return { ok: true, message, id };
}
