# EXPIM — Commerce Intelligence: архитектура

Статус разделов: **[РЕАЛИЗОВАНО]** — есть в коде прототипа и покрыто тестами; **[ПРОЕКТ]** — только проектное решение, кода нет.

## 1. Системная архитектура (модульный монолит)

```mermaid
flowchart LR
  subgraph Browser["Браузер (React, Tailwind)"]
    UI["Страницы: Обзор / Товары / Поступления / Продажи / Остатки"]
  end
  subgraph Next["Next.js (один процесс)"]
    Pages["Server Components (SSR отчётов)"]
    API["Route Handlers /api/*<br/>zod-валидация, ошибки 422"]
    subgraph Domain["src/lib — доменные модули"]
      INV["inventory.ts<br/>addReceipt / addSale<br/>транзакция + пересчёт"]
      FIFO["fifo.ts<br/>чистый FIFO-движок"]
      REP["reports.ts<br/>SQL-отчёты, остатки"]
      MONEY["money.ts / dates.ts"]
    end
    DB[("SQLite (better-sqlite3)<br/>data/expim.db")]
  end
  subgraph Future["[ПРОЕКТ] Интеграции"]
    AD["Adapters Ozon / WB"] --> RAW[("raw_payloads")] --> NORM["Нормализация"] --> INV
  end
  UI --> API
  UI --> Pages
  Pages --> REP
  API --> INV
  API --> REP
  INV --> FIFO
  INV --> DB
  REP --> DB
```

Слои и ответственность:

| Слой | Файлы | Ответственность |
|---|---|---|
| БД | `db/schema.sql`, `src/lib/db.ts` | Схема, ограничения, подключение (FK включены) |
| Инвентарь / FIFO | `src/lib/fifo.ts`, `src/lib/inventory.ts` | Чистый алгоритм; транзакционные мутации и пересчёт |
| Финансы / отчёты | `src/lib/reports.ts` | SQL-отчёты, остатки на дату, детализация продажи |
| Контракты интеграций | раздел 6 (проект) | Интерфейсы адаптеров |
| API | `src/app/api/*` | Валидация, преобразование ₽ → копейки, HTTP-ошибки |
| UI | `src/app/*`, `src/components/*` | Русскоязычный интерфейс |

## 2. ER-диаграмма

```mermaid
erDiagram
  products ||--o{ marketplace_listings : "имеет"
  marketplaces ||--o{ marketplace_listings : "содержит"
  products ||--o{ purchase_lots : "закупается партиями"
  products ||--o{ sales : "продаётся"
  marketplaces ||--o{ sales : "канал"
  marketplace_listings ||--o{ sales : "листинг (опц.)"
  sales ||--o{ fifo_allocations : "списывается из"
  purchase_lots ||--o{ fifo_allocations : "расходуется"
  sales ||--o{ sale_expenses : "расходы"
  expense_types ||--o{ sale_expenses : "тип"
  sales ||--o{ returns : "возврат (проект)"
  returns ||--o{ return_restocks : "возвращает в партию (проект)"
  purchase_lots ||--o{ return_restocks : "исходная партия"

  products {
    text id PK "канонический ID"
    text name UK
  }
  marketplaces {
    int id PK
    text code UK
    text name
  }
  marketplace_listings {
    int id PK
    text product_id FK
    int marketplace_id FK
    text external_id "UK с marketplace"
  }
  purchase_lots {
    int id PK
    text product_id FK
    text received_on
    int quantity
    int unit_cost_kop
    text source_ref UK
  }
  sales {
    int id PK
    text product_id FK
    int marketplace_id FK
    text sold_on
    int quantity
    int unit_price_kop
    text source_ref "UK с marketplace"
  }
  fifo_allocations {
    int id PK
    int sale_id FK
    int lot_id FK
    int quantity
    int unit_cost_kop
  }
  expense_types {
    text code PK
    text name
  }
  sale_expenses {
    int id PK
    int sale_id FK
    text expense_type FK
    int amount_kop
  }
  returns {
    int id PK
    int sale_id FK
    text returned_on
    int quantity
    int refund_kop
  }
  return_restocks {
    int id PK
    int return_id FK
    int lot_id FK
    int quantity
  }
```

Полная исполняемая схема — [`db/schema.sql`](../db/schema.sql) (идемпотентна, применяется при каждом открытии БД и командой `npm run db:setup`).

Ключевые решения по модели:

- **Деньги — целые копейки** (`INTEGER`), `CHECK (>= 0)`. Никаких float в хранилище и в суммах отчётов. Единственный float — процент маржи, вычисляется на выходе.
- **Канонический `products.id`** общий для всех маркетплейсов; идентификаторы Ozon/WB лежат в `marketplace_listings.external_id` (`UNIQUE(marketplace_id, external_id)`, `UNIQUE(product_id, marketplace_id)`). В тестовых данных внешних ID нет, поэтому они `NULL` — ничего не выдумано.
- **Партии** (`purchase_lots`) — слои FIFO; у товара их может быть сколько угодно с разными ценами.
- **`fifo_allocations`** — полностью производная таблица: хранит `quantity` и снимок `unit_cost_kop` для каждой пары (продажа, партия). Перестраивается целиком по товару. `UNIQUE(sale_id, lot_id)`.
- **Расходы** — строки `sale_expenses` на *всю* продажу (не на единицу), `UNIQUE(sale_id, expense_type)`; новые типы расходов добавляются строкой в `expense_types`, без изменения схемы.
- **Идемпотентность**: `source_ref` у партий и `UNIQUE(marketplace_id, source_ref)` у продаж. Сид использует это: повторный запуск ничего не дублирует.
- **Даты** — ISO `YYYY-MM-DD` в `TEXT` с `CHECK GLOB`; сортируются лексикографически. Год 2026 — **допущение** (в исходных данных только день и месяц).
- **Возвраты** (`returns`, `return_restocks`) — **[ПРОЕКТ]**: таблицы созданы, логики нет. Возврат возвращает единицы в *исходную* партию, из которой они были списаны (по `fifo_allocations`), т.е. восстанавливает исходную себестоимость.

## 3. FIFO-движок [РЕАЛИЗОВАНО]

`computeFifo(lots, sales)` — чистая функция без I/O (`src/lib/fifo.ts`).

1. События сортируются по **(дата, тип, id)**: сначала дата; в один день **поступления раньше продаж** (допущение: товар, принятый в течение дня, доступен для продажи в тот же день); затем по `id` (порядок ввода) — результат детерминирован.
2. Очередь партий пополняется по мере обработки событий, поэтому **продажа никогда не получает товар, поступивший позже**.
3. Продажа списывает из начала очереди, может затронуть несколько партий; каждая запись — (продажа, партия, количество, цена партии).
4. Нехватка остатка → `InsufficientStockError`, отрицательных остатков быть не может.
5. Единый пул остатков на все маркетплейсы (допущение прототипа). В production: пул per склад (`warehouse_id`) — см. §7.

Мутация (`addReceipt`, `addSale`) выполняется в одной транзакции `better-sqlite3`: валидация → вставка → `recalculateProduct` (полный пересчёт аллокаций товара по всей истории → удаление старых → вставка новых). Любое исключение откатывает всё, включая добавленную строку. Поэтому:

- ретроактивная продажа, из-за которой более поздняя продажа осталась бы без товара, **отклоняется** с понятным сообщением, состояние не меняется;
- ретроактивное поступление корректно пересчитывает последующие продажи.

Фильтр дат **не перезапускает FIFO**: аллокации всегда строятся по полной истории, период лишь выбирает продажи для отчёта.

## 4. Финансовые формулы [РЕАЛИЗОВАНО]

| Метрика | Формула |
|---|---|
| Выручка | `quantity × unit_price` |
| Себестоимость (COGS) | `Σ allocation.quantity × allocation.unit_cost` |
| Расходы маркетплейсов | комиссия + логистика + реклама |
| Прибыль | выручка − себестоимость − расходы маркетплейсов |
| Маржа | `прибыль / выручка × 100`; при нулевой выручке `null` (в UI «—»; прибыль — до налогов и общехозяйственных расходов) |
| Остаток (на дату D) | `Σ (lot.quantity − аллокации продаж с sold_on ≤ D) × lot.unit_cost`, партии с `received_on ≤ D` |

Остаток — метрика «на дату» (конец выбранного периода), а не оборот за период; в UI подписана отдельно.

## 5. SQL-отчёт [РЕАЛИЗОВАНО]

Источник: `REPORT_SQL` в `src/lib/reports.ts`. Параметры передаются только через `@from`/`@to` (named parameters).
Группировка: `overall`, `product`, `marketplace` (и `sale` для детализации).

```sql
WITH alloc AS (               -- 1 строка на продажу
  SELECT sale_id, SUM(quantity * unit_cost_kop) AS cogs_kop
    FROM fifo_allocations GROUP BY sale_id
),
exp AS (                      -- 1 строка на продажу
  SELECT sale_id,
         SUM(CASE WHEN expense_type = 'commission'  THEN amount_kop ELSE 0 END) AS commission_kop,
         SUM(CASE WHEN expense_type = 'logistics'   THEN amount_kop ELSE 0 END) AS logistics_kop,
         SUM(CASE WHEN expense_type = 'advertising' THEN amount_kop ELSE 0 END) AS advertising_kop
    FROM sale_expenses GROUP BY sale_id
),
facts AS (
  SELECT s.id AS sale_id, s.product_id, s.marketplace_id, s.sold_on, s.quantity,
         s.quantity * s.unit_price_kop AS revenue_kop,
         COALESCE(alloc.cogs_kop, 0) AS cogs_kop, COALESCE(exp.commission_kop, 0) AS commission_kop,
         COALESCE(exp.logistics_kop, 0) AS logistics_kop, COALESCE(exp.advertising_kop, 0) AS advertising_kop
    FROM sales s
    LEFT JOIN alloc ON alloc.sale_id = s.id
    LEFT JOIN exp   ON exp.sale_id   = s.id
   WHERE s.sold_on BETWEEN @from AND @to
)
-- вариант «по товару»:
SELECT p.id, p.name, SUM(f.revenue_kop), SUM(f.cogs_kop), SUM(f.commission_kop), ...
  FROM products p LEFT JOIN facts f ON f.product_id = p.id GROUP BY p.id, p.name;
```

**Нет fan-out**: аллокации и расходы агрегируются *раздельно* до уровня продажи, и только затем соединяются с `sales`. Если бы `sales` соединялась напрямую с обеими таблицами, расходы продажи №1 (две партии) учитывались бы дважды (1840 вместо 1290 ₽) — это проверяется тестом.

Остатки на дату: `INVENTORY_SQL` — партии `received_on <= @asOf`, минус агрегат аллокаций продаж с `sold_on <= @asOf`.

## 6. Интеграции с Ozon и Wildberries [ПРОЕКТ — не реализовано]

Реальных вызовов API и URL эндпоинтов в прототипе нет; конкретные методы определяются по актуальной документации площадок при реализации.

```mermaid
flowchart LR
  S["Scheduler"] --> A["MarketplaceAdapter (Ozon / WB)"]
  A -->|"страницы, retry, rate-limit"| RAW[("raw_payloads<br/>сырой JSON + hash + revision")]
  RAW --> N["Normalizer → канонические DTO"]
  N --> U["Upsert по (marketplace, source_ref)"]
  U --> R["Пересчёт FIFO затронутых товаров"]
  R --> C["Reconciliation и проверка полноты"]
```

- **Интерфейс адаптера**: `fetchSales(since, until, cursor)`, `fetchExpenses(...)`, `fetchReturns(...)` → страница сырых записей; `normalize(raw) → CanonicalSale | CanonicalExpense | CanonicalReturn` (внутренние `product_id` через `marketplace_listings`, суммы в копейках, UTC-даты). Ядро ничего не знает о форматах площадок — новая площадка = новый адаптер + строка в `marketplaces`.
- **Идентификаторы и идемпотентность**: ID операции площадки → `source_ref`; `UNIQUE(marketplace_id, source_ref)` делает повторную загрузку безопасной (в прототипе уже работает для продаж и партий).
- **Сырые данные и ревизии**: таблица `raw_payloads(marketplace_id, source_ref, revision, payload_json, payload_hash, fetched_at)`; новая ревизия создаётся только при изменении хэша. Нормализованные данные всегда можно перестроить из сырых.
- **Инкрементальная синхронизация**: курсор `sync_state(marketplace, stream, watermark)`; окно запроса = `watermark − lookback` (перекрытие, напр. несколько суток) — поздние корректировки площадок подхватываются, дубликаты отсекаются идемпотентностью.
- **Ретро-изменения**: изменившаяся операция → новая ревизия → upsert → `recalculateProduct` для затронутых товаров (механизм уже есть); закрытые периоды — см. «закрытие периода» в roadmap.
- **Полнота и сверка**: сравнение количества/сумм по периоду с итогами из отчётов площадки, учёт расхождений в `reconciliation_results`, алерты при расхождении выше порога; пропущенные интервалы синхронизации фиксируются в `sync_runs`.

## 7. Расширяемость на ту же модель [ПРОЕКТ]

- **Закупки**: `purchase_orders`/`po_lines` → при приёмке порождают `purchase_lots` (`source_ref` = номер приёмки).
- **Склады**: `warehouse_id` в `purchase_lots`, `sales`, ключ пула FIFO = (product, warehouse); перемещения = пара операций списание/поступление с переносом себестоимости партии.
- **Бухгалтерия**: журнал проводок строится из `fifo_allocations` (дебет себестоимость / кредит товары) и `sale_expenses`; налоги — новые `expense_types`/отдельная таблица ставок.
- **Новые маркетплейсы**: строки в `marketplaces`, `marketplace_listings`, адаптер.
- **AI-ассистенты**: работают поверх тех же отчётных SQL-представлений (read-only), числа берутся из БД, а не генерируются моделью; каждое утверждение ссылается на запрос/строки-источники.

## 8. Обоснование решений

- **Модульный монолит + SQLite**: один процесс, ноль внешних зависимостей, транзакции «мутация + пересчёт» тривиальны; SQLite заменяется на Postgres без смены модели (SQL стандартный).
- **better-sqlite3**: синхронный, быстрый, поддерживает транзакции с откатом по исключению; prebuilt-бинарники под актуальный Node.
- **Полный пересчёт товара вместо инкрементального**: проще и корректнее для ретро-операций; стоимость O(события товара). Оптимизации — в roadmap.
- **Деньги в копейках**: исключает ошибки округления; проценты считаются только на выводе.
- **Server Components для отчётов + Route Handlers для мутаций**: минимум клиентского кода.
