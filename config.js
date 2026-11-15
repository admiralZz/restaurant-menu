// config.js — единственное место с настройками окружения.
// Publishable key публичный, его можно коммитить.
(function () {
  const ENV = {
    dev:  { url: 'https://bkfidwrckzgbjrtyhzrt.supabase.co', key: 'sb_publishable_gCkuUY5sMxKD6yyNzdUwFg_jC6cxaRD' },
    prod: { url: 'https://PROD_REF.supabase.co',             key: 'sb_publishable_PROD' },
  };

  const host = location.hostname;
  const isDev = host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.');
  const env = isDev ? ENV.dev : ENV.prod;

  window.APP_CONFIG = {
    ...env,
    env: isDev ? 'dev' : 'prod',
    // Пока prod-проект не создан, заказы на проде выключены, меню работает как раньше
    ordersEnabled: !env.url.includes('PROD_REF') && !env.key.endsWith('_PROD'),
    tableCount: 30,          // должно совпадать с check (table_no between 1 and 30)
    sessionTtlHours: 6,
  };
})();
