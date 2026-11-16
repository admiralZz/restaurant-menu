# Заказ с телефона — антиспам и очистка БД

Nov 15, 2026 · @Albert

Дополнение к основной концепции. Оба блока запускаются в SQL Editor после основного скрипта, в dev и в prod.

## Антиспам

Триггер ограничивает число неподтверждённых заказов: не больше 20 на весь ресторан за 30 минут и не больше 3 на одного гостя.

```sql
create or replace function orders_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from orders
      where status = 'new' and created_at > now() - interval '30 minutes') >= 20 then
    raise exception 'too many pending orders' using errcode = 'P0001';
  end if;
  if (select count(*) from orders
      where session_id = new.session_id and status = 'new') >= 3 then
    raise exception 'too many pending orders for this guest' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger orders_rate_limit before insert on orders
  for each row execute function orders_rate_limit();

create index on orders (status, created_at);
create index on orders (session_id);
```

- `security definer` обязателен: гость (anon) не читает таблицу, а триггеру нужно считать.
- Общий лимит держит атаку: не больше примерно 40 мусорных заказов в час. Лимит на гостя спамер обходит новыми `session_id`, он ловит только случайные повторы.
- **Фронт:** на ошибку `P0001` показать «Сейчас много заказов, позовите официанта», корзину не очищать.
- **Админка:** кнопка «Отклонить все новые» с подтверждением, чтобы убрать спам разом.

## Очистка БД

Раз в сутки, в 04:00 по Бали, pg\_cron удаляет отклонённые заказы старше суток и все заказы старше 30 дней.

```sql
create extension if not exists pg_cron;

select cron.schedule('orders-cleanup', '0 20 * * *', $$
  delete from orders
  where (status = 'rejected' and created_at < now() - interval '1 day')
     or created_at < now() - interval '30 days';
$$);
```

- Расширение включается и через панель: Integrations → Cron или Database → Extensions → `pg_cron`.
- Расписание задаётся в UTC: 20:00 UTC = 04:00 WITA.
- Объёмы: заказ занимает примерно 1 КБ, лимит бесплатного плана 500 МБ. За 30 дней при 200 заказах в день накапливается около 6 МБ.
- Место от удалённых строк база переиспользует сама, размер перестаёт расти.
- Проверить, что задача заведена: `select * from cron.job;`. История запусков: `select * from cron.job_run_details order by start_time desc limit 5;`.
