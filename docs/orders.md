# Заказ с телефона — концепция

Nov 15, 2026 · @Albert

## Общая схема

Три статические страницы и Supabase: меню гостя, админка официанта и экран кухни читают и пишут одну таблицу `orders`. Заказ двигается по статусам, и каждая страница показывает свой срез.

&#91;embedded content: статусы заказа · 4 статуса, 3 перехода\]

На кухню заказ пускает только официант, повар лишь отмечает готовность. Дозаказ — это новый заказ с тем же `session_id`, он проходит тот же путь. Оплата — отдельный флажок paid поверх статуса, его ставит и снимает официант.

## Меню гостя (index.html)

Гость сканирует QR, набирает блюда, жмёт «Заказать» и дальше следит за статусом во вкладке «Мой заказ».

1. **Стол.** QR ведёт на `menu.site/?t=5`. Номер сохраняется в localStorage и показан в корзине (выпадающий список, там же его можно сменить). Если зашли без номера, стол выбирается в корзине перед отправкой. Если гость ошибся с номером, официант поправит его при подтверждении.
2. **Выбор блюд.** У каждого блюда кнопка «Добавить», после нажатия на её месте счётчик «− 2 +». Внизу плавающая панель «Корзина · 3 · Rp 145 000».
3. **Корзина.** Позиции, количество, примечание к блюду («без острого»), общее примечание, итог, стол. Кнопка «Заказать».
4. **Отправка.** UUID заказа создаётся вместе с корзиной, и при повторной попытке уходит тот же самый. Кнопка блокируется до ответа. Если ответ «ок» или «дубль» (код 23505), корзина очищается и открывается «Мой заказ».
5. **Мой заказ.** Все заказы сессии: время, блюда, статус («Ждёт официанта» → «Готовится» → «Готово» или «Отклонён») и сумма подтверждённых. Оплаченные заказы помечены «Оплачено». Пока есть незавершённые заказы, страница раз в 10–15 секунд опрашивает `my_orders`.
6. **Дозаказ.** Кнопка «Дозаказать» возвращает в меню, и новый заказ уходит с тем же `session_id`.

**Сессия:** `session_id` (UUID) хранится в localStorage 6 часов, кнопка «Начать заново» сбрасывает её.

**Данные меню:** у блюда есть `id`, `price` и названия на всех языках, включая индонезийский для кухни. В заказ уходят только `id`, количество и примечание, цены не отправляются.

## Админка официанта (admin.html)

Официант видит ленту новых заказов и делает одно действие: подходит к столу и подтверждает или отклоняет заказ.

- **Вход.** Email и пароль один раз (Supabase Auth), дальше сессия запоминается. Страницу можно добавить на главный экран планшета или телефона.
- **Новые заказы.** Приходят через realtime, со звуком. В карточке: стол, время, блюда на языке персонала, примечания и метка «дозаказ», если заказ с этим `session_id` сегодня уже подтверждали.
- **Карточка заказа (модалка).** Тап по заказу в любом списке открывает панель снизу (`<dialog>`), список за ней продолжает обновляться. Внутри стол (выпадающий список), время, метка «дозаказ», позиции крупно (количество × название из меню на языке персонала, примечание под каждой), общее примечание и сумма. По ней официант вбивает заказ в кассу. У нового заказа здесь же кнопки «Подтвердить» и «Отклонить».
- **Действия.** «Подтвердить» ставит `confirmed`: заказ появляется на кухне, а у гостя становится «Готовится». «Отклонить» ставит `rejected`. Если номер стола не тот (гость ошибся или пересел), официант меняет его в выпадающем списке перед подтверждением. Других правок заказа в MVP нет: отклонить и попросить гостя отправить заново.
- **Готово на кухне.** Заказы в статусе `ready` подсвечены: пора забрать и отнести.
- **Сегодня по столам.** Подтверждённые и готовые заказы за сегодня, сгруппированные по столам, свежие сверху, с суммой у каждого. По умолчанию оплаченные скрыты, и список показывает открытые счета. Флажок «Показывать оплаченные» возвращает их, приглушёнными и с меткой «Оплачен».
- **Оплачен.** Это отдельный флажок `paid`, а не статус: на путь заказа и экран кухни он не влияет. Официант ставит его в карточке заказа и может снять, если ошибся. Кнопка «Оплачено всё у этого гостя» отмечает сразу все его подтверждённые заказы (с тем же `session_id`). Отметить оплаченным можно только подтверждённый или готовый заказ.

## Кухня (kitchen.html)

Статус «Готово» делать стоит: с экрана кухни всё равно надо убирать сделанное, и тот же тап сообщает о готовности официанту и гостю.

- **Вход.** Отдельный аккаунт кухни. Экран можно держать на планшете или ТВ.
- **Что видно.** Только заказы в статусе `confirmed`, старые сверху, на индонезийском, с номером стола, временем и примечаниями. Новые приходят через realtime, со звуком.
- **Кнопка «Готово»** (крупная) ставит `ready`: заказ уходит с экрана кухни, у официанта подсвечивается, у гостя пишется «Готово».
- Без этой кнопки экран кухни превратится в бесконечную ленту, а гость не узнает, что его заказ сделан.

## Бэкенд (Supabase)

Вся серверная часть — это одна таблица, одна функция и два аккаунта персонала. Три страницы лежат статикой на GitHub Pages, Cloudflare Pages или Netlify.

| Кто | Как заходит | Что может |
| --- | --- | --- |
| Гость | без входа, ключ `anon` | создать заказ со статусом `new`; читать только свои заказы через `my_orders(session_id)` |
| Официант | email + пароль, аккаунт staff | читать все заказы, менять `status, table_no и paid` |
| Повар | email + пароль, аккаунт kitchen | то же самое |

Аккаунты создаются вручную в Supabase → Authentication → Add user. В MVP права официанта и повара одинаковые; если понадобится разделить, роль кладётся в `app_metadata` и проверяется в политиках.

```sql
-- проект создан с выключенным «Automatically expose new tables»:
-- права выдаём явно, только нужные

-- структура items: массив 1..30 объектов, dish — строка до 64, qty — целое 1..99,
-- note (если есть) — строка до 100. Защищает админку и кухню от мусора в заказе.
create function valid_items(j jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(j) = 'array'
     and jsonb_array_length(j) between 1 and 30
     and not exists (
       select 1 from jsonb_array_elements(j) e
       where jsonb_typeof(e) <> 'object'
          or coalesce(jsonb_typeof(e->'dish'), '') <> 'string'
          or char_length(e->>'dish') > 64
          or coalesce(jsonb_typeof(e->'qty'), '') <> 'number'
          or (e->>'qty')::numeric not between 1 and 99
          or (e->>'qty')::numeric % 1 <> 0
          or (e ? 'note' and (coalesce(jsonb_typeof(e->'note'), '') <> 'string'
                              or char_length(e->>'note') > 100))
     )
$$;
grant execute on function valid_items(jsonb) to anon, authenticated;  -- вызывается в check при вставке

create table orders (
  id         uuid primary key,          -- генерит фронт, защита от дублей
  session_id uuid not null,             -- сессия гостя из localStorage
  table_no   smallint not null check (table_no between 1 and 30),
  items      jsonb not null check (valid_items(items)),
             -- [{"dish":"nasi_goreng","qty":2,"note":"без острого"}]
  note       text check (char_length(note) <= 300),
  lang       text check (lang in ('id','en','ru','zh','ja')),
  status     text not null default 'new'
             check (status in ('new','confirmed','ready','rejected')),
  paid       boolean not null default false,  -- оплата: отдельно от статуса, можно снять
  created_at timestamptz not null default now(),
  check (not paid or status in ('confirmed','ready'))
);

alter table orders enable row level security;

-- права на таблицу
-- гость: только создать и только эти колонки; status, paid, created_at — всегда по умолчанию
grant insert (id, session_id, table_no, items, note, lang) on orders to anon;
grant select on orders to authenticated;             -- персонал: читать
grant update (status, table_no, paid) on orders to authenticated;  -- персонал: статус, стол, оплата

-- политики RLS
create policy guest_insert on orders for insert to anon
  with check (status = 'new');
create policy staff_select on orders for select to authenticated using (true);
create policy staff_update on orders for update to authenticated using (true);

-- гость читает свои заказы по неугадываемому UUID сессии
create function my_orders(p_session uuid) returns setof orders
language sql security definer set search_path = public as $$
  select * from orders where session_id = p_session order by created_at;
$$;
revoke execute on function my_orders(uuid) from public;
grant execute on function my_orders(uuid) to anon, authenticated;
```

- **Realtime** включается для `orders` (Database → Publications). На него подписываются админка и кухня, а гость опрашивает `my_orders`.
- **Вставка с фронта** — `insert` без `.select()`: права на чтение у anon нет, и так и должно быть.
- **Старые заказы** удаляет pg_cron раз в сутки, а админка показывает только сегодняшние. Антиспам и очистка описаны в [antispam_and_cleanup.md](antispam_and_cleanup.md).

## Конфигурация (для фронта и Claude Code)

В код попадают два значения на каждое окружение: Project URL и publishable key. Логины персонала вводятся на экране входа, а всё остальное фронту не нужно.

| Что | Dev | Prod | Где взять | Куда идёт |
| --- | --- | --- | --- | --- |
| Project URL | `https://bkfidwrckzgbjrtyhzrt.supabase.co` | `https://vilqllcgqfyevkxujpwi.supabase.co` | Project Settings → Data API | `config.js` |
| Publishable key | `sb_publishable_gCkuUY5sMxKD6yyNzdUwFg_jC6cxaRD` | `sb_publishable_iLcVTuDzp4OL8rNluIEkIw_zVt2b5ml` | Project Settings → API Keys | `config.js` |
| Логины персонала (staff, kitchen) | созданы | созданы | Authentication → Users | вводятся на экране входа, в код и репозиторий не кладутся |
| Secret key | — | — | — | никуда: обходит RLS, сервера у нас нет |
| Database password | — | — | — | не нужен, только для прямого подключения к БД |

Один общий `config.js` подключается в три страницы и сам выбирает окружение по адресу страницы:

```js
// config.js — единственное место с настройками окружения
const ENV = {
  dev:  { url: 'https://bkfidwrckzgbjrtyhzrt.supabase.co', key: 'sb_publishable_gCkuUY5sMxKD6yyNzdUwFg_jC6cxaRD' },
  prod: { url: 'https://vilqllcgqfyevkxujpwi.supabase.co', key: 'sb_publishable_iLcVTuDzp4OL8rNluIEkIw_zVt2b5ml' },
};

const host = location.hostname;
const isDev = host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.');
const env = isDev ? ENV.dev : ENV.prod;

window.APP_CONFIG = {
  ...env,
  env: isDev ? 'dev' : 'prod',
  tableCount: 30,          // должно совпадать с check (table_no between 1 and 30)
  sessionTtlHours: 6,
};
```

```html
<script src="menu.js"></script>
<script src="config.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js"></script>
<script src="common.js"></script>  <!-- APP.client() создаёт Supabase-клиент -->
```

- Publishable key публичный, его можно коммитить вместе с `config.js`.
- В dev страницы показывают плашку «DEV», чтобы не перепутать окружения.
- Локально страницы открываются через `python -m http.server 8000` или `npx serve`, а не как файл. С телефона — по адресу вида `http://192.168.x.x:8000/?t=5`.

## Безопасность

Главная защита — официант: на кухню попадает только то, что он подтвердил у стола. Всё остальное — страховка.

| Угроза | Что делаем |
| --- | --- |
| Заказ из дома или на чужой стол | Официант видит, что стол пустой, и жмёт «Отклонить» |
| Двойное нажатие, повтор при плохой сети | UUID от фронта + primary key; ошибка 23505 считается успехом |
| Подмена цены | Цен в заказе нет, сумма считается по меню |
| Мусор в заказе (999 штук, несуществующее блюдо, длинный текст, `null` вместо позиции) | check-ограничения в таблице, `valid_items` проверяет структуру `items`; фронт дополнительно отбрасывает битые позиции при выводе, чтобы экран не падал; неизвестный `dish` или большое `qty` админка подсвечивает |
| Подделка времени или статуса заказа | anon может вставить только `id, session_id, table_no, items, note, lang`; `created_at`, `status` и `paid` всегда по умолчанию |
| XSS через примечания | Весь текст гостя выводится через экранирование `esc()`, ссылка «Перевести» собирается через `encodeURIComponent` |
| Чтение чужих заказов | RLS: anon не читает таблицу; `my_orders` отдаёт заказы только по UUID сессии |
| Гость меняет статус | У anon нет update; персонал может менять только `status, table_no и paid` |
| Утечка ключа | Во фронте только `anon`; ключ `service_role` никогда не кладём в код |
| Потеряли планшет персонала | Сменить пароль аккаунта в Supabase → Authentication |
| Спам заказами | Триггер `orders_rate_limit`: не больше 20 заказов `new` за 30 минут на ресторан и 3 на гостя; в админке «Отклонить все» ([antispam_and_cleanup.md](antispam_and_cleanup.md)) |

**Обязательно:** в Supabase → Authentication выключить «Allow new users to sign up». Иначе любой, у кого есть ключ `anon` из кода меню, сможет зарегистрироваться, стать `authenticated` и получить права персонала. Аккаунты staff и kitchen создаются только вручную в панели, с галочкой Auto Confirm.

## Релиз на прод

Ключи прода уже в `config.js`: как только он попадёт на GitHub Pages, кнопки заказа появятся у всех гостей. Поэтому сначала готовится база, потом пушится код.

1. **SQL Editor** прод-проекта: скрипт из раздела «Бэкенд», затем оба блока из [antispam_and_cleanup.md](antispam_and_cleanup.md).
2. **Realtime:** Database → Publications → `supabase_realtime`, включить таблицу `orders`. Без этого админка и кухня узнают о заказах только при перезагрузке раз в минуту.
3. **Регистрация:** Authentication → Sign In / Providers, выключить «Allow new users to sign up».
4. **Проверка базы:** `select * from cron.job;` показывает `orders-cleanup`.
5. **Пуш** ветки в `main`, дождаться деплоя GitHub Pages.
6. **Прогон на проде:** плашки DEV нет; войти в admin.html и kitchen.html; с телефона отправить заказ → подтвердить → «Selesai» на кухне → «Отнёс» → «Оплачено». Тестовый заказ потом отклонить или удалить в Table Editor.
7. **Планшеты:** админка и кухня открыты, звук разблокирован тапом, на устройствах включено автоматическое время и пояс WITA.

## Откат

Откатываем код через `git revert` коммита с релизом и пуш в `main`, базу не трогаем.

Выключить приём заказов в БД, если понадобится:

```sql
revoke insert on orders from anon;
```

Включить обратно:

```sql
grant insert (id, session_id, table_no, items, note, lang) on orders to anon;
```
