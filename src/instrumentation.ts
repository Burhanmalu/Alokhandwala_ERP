export function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Vercel serverless containers freeze immediately after returning an HTTP response.
    // Running un-awaited background DB transactions or setInterval timers in serverless
    // leaves PostgreSQL transactions in `idle in transaction`, blocking FOR UPDATE locks.
    if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
      return;
    }

    const globalForReminders = globalThis as unknown as {
      __alokhandwalaReminderInitialized?: boolean;
      __alokhandwalaReminderTimer?: ReturnType<typeof setInterval>;
    };

    if (globalForReminders.__alokhandwalaReminderInitialized) {
      return;
    }
    globalForReminders.__alokhandwalaReminderInitialized = true;

    import('@/lib/services/reminder-service')
      .then(({ ReminderService }) => {
        const runStartupSync = async (attempt = 1) => {
          try {
            await ReminderService.syncAllAndProcessDueReminders();
          } catch (err: any) {
            console.error(`[ReminderScheduler] Startup sync error (attempt ${attempt}):`, err?.message || err);
            if (attempt < 2) {
              const retryTimer = setTimeout(() => void runStartupSync(attempt + 1), 4_000);
              if (typeof retryTimer.unref === 'function') retryTimer.unref();
            }
          }
        };

        // Delay startup sync so initial user page loads & DB pool warm up without contention
        const initTimer = setTimeout(() => void runStartupSync(1), 20_000);
        if (typeof initTimer.unref === 'function') initTimer.unref();

        if (!globalForReminders.__alokhandwalaReminderTimer) {
          globalForReminders.__alokhandwalaReminderTimer = setInterval(() => {
            ReminderService.syncAllAndProcessDueReminders().catch((err) => {
              console.error('[ReminderScheduler] Interval check error:', err?.message || err);
            });
          }, 5 * 60_000);

          if (typeof globalForReminders.__alokhandwalaReminderTimer.unref === 'function') {
            globalForReminders.__alokhandwalaReminderTimer.unref();
          }
        }
      })
      .catch((err) => {
        globalForReminders.__alokhandwalaReminderInitialized = false;
        console.error('[ReminderScheduler] Failed to load ReminderService:', err);
      });
  }
}
