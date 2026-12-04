// story: e01s04 — логика демо «UI до / после»: чистые функции без DOM, набор задач не мутируется и не копируется.
export function toggleView(current) {
  return current === 'before' ? 'after' : 'before';
}

export function layoutTasks(tasks, view) {
  if (tasks.length === 0) return [];
  if (view === 'before') return [{ status: null, tasks }];
  const groups = new Map();
  for (const task of tasks) {
    if (!groups.has(task.status)) groups.set(task.status, { status: task.status, tasks: [] });
    groups.get(task.status).tasks.push(task);
  }
  return [...groups.values()];
}
