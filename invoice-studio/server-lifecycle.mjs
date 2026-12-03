export async function drainServer({
  server,
  timers,
  backgroundTasks,
  stopComponents,
  closeDatabase,
  graceMs,
}) {
  for (const timer of timers) clearInterval(timer);

  const serverClosed = new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  const componentTasks = [];
  for (const stop of stopComponents) {
    try {
      componentTasks.push(Promise.resolve(stop()));
    } catch (error) {
      componentTasks.push(Promise.reject(error));
    }
  }

  const backgroundWorkDrained = (async () => {
    while (backgroundTasks.size) {
      const pending = [...backgroundTasks];
      await Promise.allSettled(pending);
      for (const task of pending) backgroundTasks.delete(task);
    }
    await Promise.all(componentTasks);
  })();

  let timeout;
  const deadline = new Promise((resolve) => {
    timeout = setTimeout(() => {
      server.closeAllConnections?.();
      resolve(false);
    }, graceMs);
  });

  try {
    const drained = await Promise.race([
      Promise.all([serverClosed, backgroundWorkDrained]).then(() => true),
      deadline,
    ]);
    if (!drained) return false;
    closeDatabase();
    return true;
  } finally {
    clearTimeout(timeout);
  }
}
