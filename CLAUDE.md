# Svaadh Kitchen — AI Assistant Brief (READ FIRST)

LIVE production system with REAL MONEY. Vegetarian cloud kitchen — main site serves Hadapsar, Pune; second storefront "Liviano-Serio" serves Ganga Serio, Kharadi; third corporate B2B storefront "IntentAmplify" (IA).
Google Apps Script backend (clasp) + GitHub Pages frontend (docs/, www.svaadhkitchen.in).

## Deploy workflow — git push alone does NOT deploy the backend
- Backend: `clasp push -f` (updates HEAD, validates syntax) → bump CODE_VERSION in 00_Config.gs with a changelog comment → `clasp push -f` AGAIN (the bump must be in the pushed code) → `clasp deploy -i AKfycbz-wwECc_mSh949babtRt8OAvFbnJJzH5X9JS_PsN-f-IMHeYkQMj54fwXRs6PevK0W -d "msg"` → verify: GET `<exec>?action=version`.
- ⚠️ **clasp deploy pins a VERSION SNAPSHOT.** Pushing after deploying does NOT change a live deployment — re-run `clasp deploy` after every emergency push (2026-08-24 incident: ~10 min outage).
- ⚠️ **NEVER leave scratch .js files at repo root** — clasp pushes them and GAS executes .js globally (`require()` crash = total outage). Keep scratch in `scratch/` (gitignored + claspignored).
- Frontend: bump APP_VERSION (and any visible version text/tags) in ANY modified HTML file (docs/order.html, docs/Liviano-Serio.html, docs/Admin/vault_admin.html, kitchen.html, driver.html, recovery.html, etc.) → git commit + push (GitHub Pages serves docs/ from main).
- ⚠️ **Version format: `vYYYY.MM.DD.xx`** (e.g. `v26.09.08.01`) — date-based, NOT semantic. `xx` = bump counter for that day (01, 02, 03…). Only bump pages actually modified in the round.
- 🤖 **CRITICAL DIRECTIVE FOR AI MODELS (Claude, Gemini, GPT):**
  Whenever you edit ANY file in this repository, you MUST bump the corresponding version identifiers BEFORE proposing or committing changes:
  1. **Frontend HTML edits (`docs/*.html`, `docs/Admin/*.html`):** Admin & customer portals employ silent cache-busting auto-refresh mechanisms. If you change frontend code without bumping version identifiers, clients stay trapped on stale cached versions! **ALL version references in the edited file must be bumped in lockstep:**
     - `docs/order.html`: `const APP_VERSION = "..."` + visible version text in footer.
     - `docs/Liviano-Serio.html`: `const APP_VERSION = "..."` + visible version text.
     - `docs/Admin/vault_admin.html`: `<meta name="app-version" content="...">` + `const ADMIN_VERSION = "..."`.
     - `docs/Admin/kitchen.html`: `<meta name="app-version" content="...">` + `const APP_VERSION = "..."` + `const KITCHEN_VERSION = "..."` + visible `#loginVerBadge` / `#kitchenVerBadge` (bump in lockstep).
     - `docs/Admin/driver.html`: `<meta name="app-version" content="...">` + `const DRIVER_VERSION = "..."` + visible `#loginVerBadge` / `#appVerBadge` (bump in lockstep).
     - `docs/Admin/recovery.html`: `<meta name="app-version" content="...">` + `const RECOVERY_VERSION = "..."` + `<div class="ver-badge">` header badge (bump all three).
  2. **Backend Apps Script edits (`*.gs`):**
     - Increment `CODE_VERSION` in `00_Config.gs` (e.g. `35.45` → `35.46`) and add a bullet to the comment block above it.
     - Run `clasp push -f`
     - Run `clasp deploy -i AKfycbz-wwECc_mSh949babtRt8OAvFbnJJzH5X9JS_PsN-f-IMHeYkQMj54fwXRs6PevK0W -d "<description>"`
     - Verify live with `GET https://script.google.com/macros/s/AKfycbz-wwECc_mSh949babtRt8OAvFbnJJzH5X9JS_PsN-f-IMHeYkQMj54fwXRs6PevK0W/exec?action=version`.
- ALWAYS commit to git after deploying (live and git must never diverge).
- Deploys take ~10s+ to propagate — re-check `?action=version` before concluding a fix "didn't work". Each deploy resets GAS caches/instances → the site is SLOW for a few minutes after every deploy (cold starts). Avoid deploying during business hours; batch changes.

## File map — go straight to the right file, never explore the whole folder

### Backend (.gs at repo root — ONE global scope, 00_Config loads first)
- `00_Config.gs` — CODE_VERSION (changelog in its comment!), all constants: tab names (SK_*/LS_*), ORDERS_HEADERS (60-col canonical schema), ITEM_COL_MAP, DEFAULT_ORDER_CAPS/CUTOFFS, CAP_DELIVERY_BYPASS_MIN, menu cycle constants (MENU_BASE_START="2026-04-13", MENU_CYCLE_DAYS=154, MENU_CYCLE_START="2026-09-14"), LS constants (TAB_LS_ORDERS/LS_CUSTOMERS/LS_WALLET, LS_ORDER_PAGE_URL, LS_SOCIETY_NAME, LS_FREE_DELIVERY, LS_PICKUP_ADDRESS), HDFC config (Script Properties refs), BUSINESS_CONTEXT (main-site chatbot brain).
- `Code.gs` — doGet/doPost ROUTERS (every action; LS storefront passed via `p.storefront`/`_lsStorefront(body)` into identity/wallet actions), HDFC return-redirect routing (order_id prefix: IA→intentamplify, LS→Liviano-Serio.html, else order.html), shared utils: `getSpreadsheet`, `headerIndex`, `getAllRows`, `getRecentRows`, `generateSubmissionID(prefix)` ("SK-"/"LS-"), `getISTDate/Timestamp`, `_effectiveOrderCaps`, `_stripItemSuffix`, `itemsJsonKey`, `countOrderedUnits`, `_calculateWalletBalance(phone, preloadedRows, storefront)`, `_appendWalletTransaction(..., storefront)`.
- `02_Orders_Menu.gs` — THE ORDER ENGINE. `submitOrder`→`_submitOrderInternal` (lock, idempotency, cap/stock pre-flights, LS rules, pricing, wallet deduct, dedup layers, row write, `_missedOrderSafetyNet(..., tabName)`, F&F server-enforcement & cap bypass `_isFnFOrderW`); menu cycle fallback (`getCycleSourceDate`, `_findMenuRowOrCycle` modulo-154); breakfast master price mapping (`_masterPriceByName` dynamically overrides daily JSON prices using live `SK_Master_Breakfast` rows); `getCustomer(phone, storefront)`, `verifyLogin(phone, pin, storefront)` (returns `isFnF` in profile; LS skips SK-archive + login notices), `_upsertCustomer(ss, profile, storefront)`, `getCustomerOrders(phone, storefront)`, `verifyOrderPlaced` (storefront-routed), `getDayTotalsForDates(..., storefront)`, `_calculateLoyaltyStreak(..., storefront)`, `getWalletTransactions(phone, storefront)`, `deleteOrder`→`_deleteOrderInternal` (per-row `_wsOf/_hOf` cross-tab writes, clawbacks with cell re-read fix), PIN-reset OTP trio (storefront-routed), `markOnAccount`, cutoff/cap helpers (`_effectiveCutoffsForDate`, `_getDefaultOrderCaps`), `_kitchenClosedSet/_isMealKitchenClosed`, society alias system (`_normSocietyKey`, Amanora Tower dictionary rules `seedAmanoraTowerAliases`).
- `03_Admin_Kitchen.gs` — `getAdminData`→`_getAdminDataUncached` (LS rows merged: prep counts INCLUDE, delivery-cap slots EXCLUDE), menu CRUD (`saveMenu`, `setKitchenClosed` per-meal: auto-reschedules bulk orders to next non-order working day, auto-cancels & refunds standard orders), menu cycle tools (`populateMenuCycle` for strict menu copying, `cleanCycleDefaults` defaults reset, `checkUpcomingMenuGaps` gap scanner), breakfast standardization tools (`standardizeBreakfastJson` combo expansion, `syncBreakfastMenuToMaster` atomic batch sync), `getKitchenSummary` (Items_JSON merge: owner-flipped Meal_Types + blank-BF-slot rows now count in prep; cross-meal BF-slot block guarded against column double-count) / `getDriverOrders` / `getLabelOrders` (type-agnostic fields — BF slots + L/D cols + Items_JSON on EVERY row; kitchen notes NOT printed on labels per owner; `.concat(ls_rowsAsSK())` IA-pattern), `markRefunded` (wallet credit routed by order's tab), `getOrderSummary` (rows carry `ls:true` → [LS] badge), areas CRUD, packaging, `saveLabels`.
- `04_Reports_Misc.gs` — chatbot (`handleChat`, BUSINESS_CONTEXT prompt), `markOrdersStatus` (cross-tab, per-row `_wsOf/_hOf`, cell re-read fix), `getOrderHistory` (ls flag), `getCustomerList/History` (main-site customers only), `_analyticsCore`/`getAnalytics`/forecast (via `getOrdersInRangeWithArchive` which includes LS; `getAnalytics` returns `pendingCustomers` list with itemized unpaid orders for admin review & bulk settlement), `archiveMonth` (manual whole-month tool; Date-preserving rebuild — see incident 2026-08-25), **`archiveDueOrders(dryRun)` + `_archiveSliceDueDate` = THE scheduled archiver** (due-slice policy: days 1-10→due 18th, 11-20→due 28th, 21-end→due next-month 8th; terminal rows only; Pending/On-Account stay live until settled then archive into THEIR month's existing file; daily ~22:30 IST trigger via `runScheduledArchive`/`setupMonthlyArchiveTrigger`/`stopMonthlyArchiveTrigger`; preview `?action=archiveDueDryRun&pin=…`; archives SK_Orders + LS_Orders + IA_Orders), `cleanupOrderLog` (daily 22:30 IST log cleanup), `recoverFromOrderLog` (auto-recovery in 10-min `liveLostOrderAudit` trigger), `getOrdersInRangeWithArchive` (unions LS live rows, tagged `_lsTab`), `markOrderPacked` (cross-tab), inventory CRUD, expense tracking/analytics, staff attendance/payroll drill-down.
- `05_Customer_Archive.gs` — `updateCustomerLastOrder(phone, storefront)`, `archiveIdleCustomers` (SK_Customers only), `_findArchivedCustomer/_restoreArchivedCustomer` (SK archives; LS never archived).
- `06_Bulk_Orders.gs` — bulk engine: `_bulkFeeCtx(phone, profile, storefront)` (ctx.lsFree), `_bulkPriceFromWindows` (LS free delivery), `_bulkComputeBatch`, `submitBulkOrder` (storefront-routed tab + wallet, LOCKED), `submitBulkDirect` (wallet/on-account), `hdfc_finalizeBulkOrder` (stash→routed write), `postponeBulkOrder`/`getBulkPostponeInfo` (cross-tab row lookup, `_isCustomerBulkPostponed` quota protection for admin-closure shifts), `backfillBulkPlan`.
- `07_Labels_Auto.gs` — auto label PDFs at cutoff+5 (Slides API, anti-drift). Reads via getLabelOrders (includes LS). `_lblItemSummary` renders Items_JSON-FIRST (source of truth regardless of Meal_Type) with BF-slot/L-D-col/Curd fallbacks — fixes blank-BF-slot breakfast labels + owner-flipped Meal_Types. LBL_MR/EN cover the full breakfast menu (Devanagari + transliterated codes).
- `10_Hdfc_Gateway.gs` — HDFC SmartGateway: `hdfc_createSession` (authoritative amount via `_computeAuthoritativeTotal(savedOrders, phone, storefront)` / `_bulkAuthoritativeTotal(..., storefront)`, split-wallet balance read routed), `hdfc_savePendingOrder` (stash carries `storefront`; captures cart into `SK_Order_Log`), `hdfc_markOrderPaid/markOrderFailed` (scan BOTH order tabs), `_hdfcAmountMismatch`, `hdfc_createWalletRechargeSession` (LS ids "LS…W", stash storefront) / `hdfc_finalizeWalletRecharge` (credits routed wallet), on-account session/settle.
- `11_Hdfc_Reconciler.gs` — self-healing: `_reconcileSingleEntry` (per-order lock; recharge regex `/^(SK|LS)\d{6}W/`; dedup scans both tabs; `_buildSubmitBodyFromPending` passes storefront through), `hdfc_reconcileOrderFromStash`, `reconcilePendingOrders` sweep (1-min trigger), `reconcilePendingIAOrders`, `retryQueuedRefunds`.
- `12_Payout_Reconciler.gs` — automated payout & bank settlement reconciliation (`reconcilePayout`).
- `13_LivianoSerio.gs` — **LS STOREFRONT MODULE** (read this first for LS work): `_lsStorefront(body)`, `_lsDeliveryFree(sf)`, `_lsOrdersWs(ss, sf)` (lazy LS_Orders, SK schema minus LS_DROP_COLUMNS=[Maps_Link, Landmark]), `_customersTabFor(ss, sf)` (lazy LS_Customers), `_walletTabFor(ss, sf)` (lazy LS_Wallet), `_lsPickupLabel(sf)`, `ls_rowsAsSK()`, `lsTrimSchema(commit)` (dry-run default; admin GET `?action=lsTrimSchema&pin=…&commit=1`). NOTE: `_getAllOrdersBothTabs*` helpers are LEGACY (pre-separate-bases) — identity reads are now own-tab only.
- `IntentAmplify.gs` — corporate channel (IA_*, [IA] name prefix, manual UPI default, corporate admin console).
- `Analyze_AOV.gs` — Average Order Value analysis script.

### Frontend (docs/ — GitHub Pages)
- `docs/order.html` — MAIN customer app (APP_VERSION marker; Hadapsar; B/L/D; gateway+wallet). DO NOT touch for LS changes.
- `docs/Liviano-Serio.html` — LS storefront clone. LS-specific: `STOREFRONT="LS"` injected into every POST by `apiPost`; LS-prefixed gateway ids; `_lsApplyAddressLocks`-era helpers `_lsSocietyForWing/_lsSyncSociety/_lsPinSocietyInputs` (area=Kharadi locked, wing dropdown A–G2, society auto Liviano/Serio); free-delivery UI; Breakfast removed; LS texts in guide/FAQ/JSON-LD; `&storefront=LS` on all GET identity/order/wallet calls.
- `docs/order-chat.js` — help-chat widget (shared). `IS_LS` gates chips/greeting; Gemini messages prefixed with LS_CONTEXT; main-page behavior unchanged.
- `docs/Admin/vault_admin.html` — master admin panel ([LS] badge via `c.ls`/`o.ls`; APP_VERSION marker; Analytics tab clickable Pending KPI card + pending customers & orders drilldown modal with individual and bulk "Mark as Paid"; inventory, expense tracking, staff payroll).
- `docs/Admin/recovery.html` — mobile-friendly order recovery tool (admin PIN protected, multi-stage JSON healing for Google Sheets doubled quotes, full line-item & bulk plan preview, Gateway_Order_ID replay guard, silent auto-refresh on version bump).
- `docs/Admin/kitchen.html` — ops surfaces (LS rows included server-side). 5-min auto-refresh without intrusive reload on tab switch. Label tab `getBulkItemSummary` mirrors backend `_lblItemSummary` (Items_JSON-first); LABEL_MR/EN extended (full breakfast menu, Devanagari + codes). Kitchen notes intentionally not on labels. Automatic silent version refresh.
- `docs/Admin/driver.html` — ops surface (LS rows included server-side; WhatsApp SVG + native SMS buttons).
- `docs/intentamplify.html` + `docs/Admin/ia_admin.html` — IA corporate channel storefront and admin.
- `docs/index.html` — SEO home (keep FAQ in sync with BUSINESS_CONTEXT when facts change).
- `docs/modals-svaadh.js` + `docs/modals-svaadh.css` — shared UI modal dialog system (`sAlert`, `sConfirm`, `sLoading`).

### Data tabs (master Google Sheet)
SK_Orders · SK_Customers · SK_Wallet · SK_Daily_Menu · SK_Areas · SK_Refunds · SK_Webhook_Log · SK_Missed_Orders · SK_Order_Log · SK_Default_Cutoffs/Caps · SK_Master_Breakfast/Sabjis · SK_Login_Notices · SK_Deliveries · IA_* · **LS_Orders** (SK schema minus Maps_Link/Landmark) · **LS_Customers** · **LS_Wallet** (all lazily created by 13_LivianoSerio.gs helpers).

## 4-Layer Order Safety Net & Self-Healing Architecture
1. **Layer 1 (Instant Return / Webhook)**: `hdfc_handleWebhook` / return URL JS redirect writes/updates the order immediately upon successful gateway payment.
2. **Layer 2 (1-Minute Active Reconciler)**: `reconcilePendingOrders` (1-min trigger via `setupReconcileTrigger`): polls HDFC order status for entries in `PENDING_ORDER_ROWS`, verifies charges, writes orders with per-order script locks, handles recharges `/^(SK|LS)\d{6}W/`.
3. **Layer 3 (10-Minute Deep Audit & Auto-Recovery)**: `liveLostOrderAudit` (10-min trigger via `setupLostOrderAuditTrigger`):
   - `auditLostGatewayOrders(0)`: Scans live webhooks against live orders.
   - `reconcileMissedOrdersLog()`: Closes loop on flagged missing orders.
   - `recoverFromOrderLog()`: Last-resort sweep of `SK_Order_Log` stash (10–60 min window) to auto-place charged orders and alert admin. Uses 3 confirmation sources: HDFC API, Webhook Log, and `SK_Missed_Orders` fallback.
4. **Layer 4 (Daily Scheduled Archiver & Log Cleanup at 22:30 IST)**: `runScheduledArchive` (daily ~22:30 IST trigger via `setupMonthlyArchiveTrigger`):
   - Executes `archiveDueOrders(false)` (due-slice archiving across `SK_Orders`, `LS_Orders`, `IA_Orders`).
   - Executes `cleanupOrderLog()` (deletes yesterday's and older `SK_Order_Log` stash rows).
   - Executes `archiveMissedOrders()` (keeps last 3 days of `SK_Missed_Orders`, moves older into year-wise `Archive_Missed_Orders_YYYY` tabs).

## SEPARATE BASES rule (owner decision 2026-08-25) — LS architecture
- LS is a fully independent customer base: same phone on both pages = TWO independent accounts (own PIN, profile, wallet, loyalty). NO cross-page dedupe, NO cross-page streak, NO shared wallet.
- Every identity/wallet/order read+write routes by `storefront` ("LS" | ""). Main-site behavior must stay byte-identical when absent.
- LS order rules: delivery caps NEVER apply & LS counts 0 slots; item stock never blocks LS (but LS consumption depletes shared stock display); **delivery FREE** (`LS_FREE_DELIVERY` Script Property, default ON — set "false" to restore ₹11 rules); small-order fee ₹11 (<₹53) still applies; society auto-set from wing (A–D=Liviano, E1–G2=Serio); area locked "Kharadi"; pickup handover "G2 804, Ganga Serio, Kharadi" (`_lsPickupLabel`); gateway ids prefixed "LS" (orders AND recharges); kitchen prep counts INCLUDE LS; admin shows [LS] badge.
- LS page: unlisted (noindex), Lunch & Dinner only, bulk plans enabled, HDFC gateway + LS_Wallet.

## Money rules — violating these has cost real money before
1. The gateway ALWAYS recomputes the authoritative total server-side (`_computeAuthoritativeTotal`, `_bulkAuthoritativeTotal`, `_computeOnAccountDue`). NEVER trust client-sent amounts. Reconcile gaps by over-collecting + refunding to wallet.
2. Charge == storage: what HDFC charges must equal the sum of written rows. Pricing rules are mirrored in N places (frontend cart, submitOrder, `_computeAuthoritativeTotal`, bulk engines) — change ALL together.
3. Loyalty 6-day streak engines must agree: frontend (order.html / LS page calculateLoyaltyStreak + bill), submitOrder, gateway recompute. Each storefront's streak reads ITS OWN orders tab only (separate bases). Partial-close rule: check for a valid order on a day BEFORE treating the day as closed/Sunday.
4. Discount tiers (5%≥358 / 7.5%≥534 / 10%≥825) hardcoded across backend and frontends — change all or charge≠cart.
5. Delivery: main site ₹11/meal, free at ₹106/159/190, free areas Bhosale Nagar+Triveni Nagar+pickup/porter. LS: always free. Cap bypass ≥₹200 (breakfast ₹100). **Cap Counting:** unique customer name OR exact identical address (wing+flat+society) per meal = 1 slot; **Magarpatta Cybercity Towers 1–12:** all orders at the same tower collapse to 1 slot via `towerKey = "mpt|N"` (regex `tower\s*(\d{1,2})` on Society+Wing+Flat+Area, Amanora excluded); VIPs (Fee_Exempt) = 0 slots; Enkin/IA collapse to 1; Shree Laxmi Vihar, Momstory Hospital (desk drop) & Metapercept = 0 slots; LS = 0 slots, never blocked.
6. Wallet: `_calculateWalletBalance` classifies Txn_Type KEYWORDS (credit keywords win first; never name a debit type with them). Wallet is NEVER archived; only safe shrink is `?action=compactWalletLedger` (dry-run default). LS wallet is LS_Wallet — route by storefront, refunds credit the ORDER's wallet.
7. On-account status: `_isOnAccountDueStatus` only. Kitchen-closed: `_closedMealsObj`/`_isMealKitchenClosed` (per-meal).
8. Stock keys: Items_JSON names are suffix-stripped; join via `itemsJsonKey`/`_stripItemSuffix`.
9. HDFC refund API: cancelled gateway orders auto-refund via `hdfc_initiateRefund` (when `refundAmt > 0`). If HDFC returns 401 "Merchant disabled for refund", orders queue as manual UPI refunds; run `retryQueuedRefunds()` once enabled. Test transport: `?action=hdfcRefundTransportTest`. **₹0 Refund Rule:** If bulk commitment clawback or same-day fee clawback absorbs the entire meal price, `refundAmt === 0`. Payment gateways reject ₹0 refunds, so `hdfc_initiateRefund` is skipped. Do NOT treat skipped ₹0 refunds as gateway failures, and never queue ₹0 rows as pending UPI refunds.
10. **SK_Orders/LS_Orders lock rule:** EVERY writer to an orders tab MUST hold `LockService.getScriptLock()` (try/finally). Unlocked writers get silent appendRow drops = missing orders. Locked writers: submitOrder(30s), submitBulkOrder(30s), submitBulkDirect(20s), deleteOrder(15s), markOrdersStatus(8s), _reconcileSingleEntry(15s), hdfc_markOrderPaid(10s), hdfc_markOrderFailed(10s), submitManualOrder(10s), archiveMonth(30m), _appendWalletTransaction(10s, re-entrant).
11. Bulk duplicate race: submitBulkOrder holds the lock across its whole write path (finalize + webhook reconcile can race).
12. Kitchen count roundoff: `_customKitchenRound` (≥0.35 rounds up).
13. Negative wallet → forced Debt Recovery Recharge on next order (both storefronts, own wallet).
14. Clawback writes must RE-READ stored Net_Total before adding deltas — the over-discount and fee-clawback blocks can both fire on the same row; stale in-memory values silently drop the discount restore (fixed 2026-08-25, was a live under-refund bug).
15. When editing any function, check its callers for NEW required params (storefront pattern) — node --check does NOT catch undefined-variable runtime throws.
16. **Items_JSON is the source of truth for kitchen/label rendering** — never gate item rendering by Meal_Type (owner flips types in-sheet). Sources are MIRRORS of one cart: first source wins per item, never sum across sources (double-count).
17. **Never stringify Dates when rewriting sheet rows** (archiver incident 2026-08-25: Date→string sanitize blanked the live Order_Date column). getValues→setValues round-trips Date objects safely — preserve them.
18. **Breakfast minimum food order value (₹40)**: Breakfast can ONLY be ordered if a minimum food value of ₹40 is met per day (`MIN_BREAKFAST_ORDER_VALUE = 40`) for regular delivery areas (Amanora, Hadapsar, Magarpatta, etc.), irrespective of whether 2 or 3 meals meet multi-meal free delivery criteria. **Exemption**: Waived for Free Delivery areas (Bhosale Nagar, Triveni Nagar) and Self Pickup. Enforced server-side in `_submitOrderInternal` and `hdfc_savePendingOrder`, and client-side across step transitions (`goNext`), bill screen, order placement (`placeOrder`), and gateway checkout (`hdfc_initiatePayment`). Lunch and Dinner have NO such minimum food value requirement.

## Testing rituals (these produced the quality — keep them)
- Money/logic change in .gs: EXTRACT the real function text (brace-matched, mind CRLF) and eval in a Node script with stubbed globals (FakeSheet emulator pattern in scratch/test_ls_e2e.js) — assert realistic scenarios BEFORE deploying. eval'd `const` doesn't leak — extract RHS and assign.
- Harnesses (scratch/, gitignored): `test_ls_e2e.js` (43+ assertions, full submitOrder/deleteOrder path on fake sheets — THE gate before any deploy), `test_ls_differential.js` (2,000 assertions: new pricing engines vs `git show HEAD` old code + independent oracle), `test_ls_storefront.js`, `test_ls_safetynet.js`.
- Frontend change: drive the real page in a browser; verify APP_VERSION marker live.
- Admin data ops: dry-run-by-default endpoints (`&commit=1`), run dry-run live first.
- After every backend deploy: `?action=version` + `?action=health` + read-only smoke (getMenu/getConfig/getAreas/getRateCard/getBulkWindow).

## Admin GET diagnostics (append &pin=<ADMIN PIN — ask the owner, never commit it>)
`version` · `health` · `getPendingRefunds` · `listRecentRefunds&n=20` · `hdfcRefundTransportTest` · `auditOnAccountDrift` · `listSocieties` · `auditAmanoraTowers` · `backfillBulkPlan` · `seedAmanoraTowerAliases` · `compactWalletLedger` · `lsTrimSchema` (dry-run; `&commit=1` executes) · `getForecastedMonthlySales` · `getDefaultCutoffs` · `getDefaultOrderCaps` · `archiveRunNow` · `archiveDueDryRun` · `cleanupOrderLog` · `recoverFromOrderLog` · `setupMonthlyArchiveTrigger` · `setupLostOrderAuditTrigger` · `setupReconcileTrigger` · `setupKeepAliveTrigger` · `checkMenuGaps` · `populateMenuCycle&cycle=2` · `cleanCycleDefaults` · `syncBreakfastMenu` · `removeLabelAutoTrigger`
Base: `https://script.google.com/macros/s/AKfycbz-wwECc_mSh949babtRt8OAvFbnJJzH5X9JS_PsN-f-IMHeYkQMj54fwXRs6PevK0W/exec`

## Facts that get answered wrong from stale data
- PRICING_V2 LIVE: Chapati 10 (8"), WO-Chapati 9 (8"), Phulka 8 (5–5.5"), Ghee Phulka 11 (5–5.5"), Bhakri 22 (10"), Sabji Mini 24 [100ml] / Full 48 [250ml], Dal 24 [200ml], Dal Fry 40 [200ml], Rice 13 [100g], Salad 8 [40g], Curd 13 [50g]. No market surcharge (Inflation_Surcharge = loyalty accrual only).
- Cutoffs (verify live): B 7:00 / L 9:00 / D 16:00 (4:00 PM). Sundays closed. Caps: B 11 / L 24 / D 23.
- Bulk plans PUBLIC: Week 6d 5% / 15-Day 13d 7.5% / Month 26d 10%; postpone 2+2 / 4+4 within 30 days; cancel forfeits that meal's bulk discount.
- LS storefront: Ganga Serio Kharadi, wings A–G2 (A–D=Liviano, E1–G2=Serio), Lunch & Dinner only, free delivery, pickup at G2 804, unlisted page.
- Archive policy: due-slice (1-10→18th, 11-20→28th, 21-end→next-month 8th), terminal rows only (Paid/Cancelled/Refunded), Pending/On-Account stay live, per-month existing files appended, daily ~22:30 IST trigger, preview `archiveDueDryRun`.
- Contact: WhatsApp +91 93222 46765; calls 9930748908 / 9819969682. Keep BUSINESS_CONTEXT, Backend/business.json, index.html FAQ/JSON-LD, order.html FAQ/GUIDES in sync when facts change.

- **MyGate Frequent Pass, Expiry, Manage Orders Chip & Driver Reminder (CODE_VERSION 36.28 / APP_VERSION & DRIVER_VERSION v26.12.08.03)**
  - Added `MyGate_Code`, `MyGate_Code_Type`, and `MyGate_Valid_Until` to `CUSTOMERS_HEADERS` (`00_Config.gs`) with self-healing column creation (`_ensureCustomerMyGateCols`), expiry-aware pass resolution (`_getActiveCustomerMyGatePass`), login/customer/orders payload hydration, and auto-attach in both `submitOrder` (`02_Orders_Menu.gs`) and `submitBulkOrder` (`06_Bulk_Orders.gs`) only on MyGate-eligible residential deliveries.
  - Upgraded `updateMyGateCode` (`02_Orders_Menu.gs`) to support `save_frequent`, `clear_frequent`, `valid_until` (+30d IST default or batch end), and targeted `row_ids` updates while backfilling blank eligible upcoming orders when saving a Frequent Pass.
  - Upgraded `docs/order.html` and ported the full MyGate module to `docs/Liviano-Serio.html` with dark mode support: separate `Allow Frequently` (Bulk/multi-day) vs `Allow Once` instructions, active Frequent Pass auto-skip, expiry re-prompting, Profile Drawer pass manager (`#pdMyGateItem` / `openFrequentMyGateModal`), and Manage Orders `Pre-Approve Code` chips (`openManageOrderMyGateModal`).
  - Expanded residential society detection across backend & frontends (including Kharadi / Ganga Serio / Amanora / Magarpatta / Hadapsar residential societies without substring false positives) and added a 1-tap WhatsApp MyGate pre-approval request banner on missing-code residential cards in `docs/Admin/driver.html` (`getDriverOrders` also isolates `LS_Customers` vs `SK_Customers` and hides expired fallback codes).

- **Batch-Aware Cancellation Preview & Refund Fix (CODE_VERSION 36.27 / APP_VERSION v26.12.08.02)**
  - Added `deleteOrdersBatch` and `previewCancellationBatch` endpoints in `Code.gs` and `02_Orders_Menu.gs` with `excludeIds` filtering, pre-batch day snapshots, and in-memory state updates during both `dryRun` preview and live execution inside one lock so cancelling multiple or all meals on a day/plan computes exact refunds (e.g. full refund when all meals are cancelled, single clawback once when dropping below free-delivery/bulk/loyalty thresholds) without falsely mutating `Pending` orders on dry-run. Updated `docs/order.html` and `docs/Liviano-Serio.html` (`Manage Orders` batch & multi-row card cancel flows) to use the batch endpoints and display per-meal breakdowns plus total refund.

- **Rename Customer-Facing 'Delete' to 'Cancel' (CODE_VERSION 36.26 / APP_VERSION v26.12.08.01)**
  - Changed the Manage Orders action button (`❌ Cancel`, `❌ Cancel Selected`, `❌ Cancel this day instead`), confirmation icons, customer FAQs, Guide steps, rotating tips, `i18n.js` keys, chatbot system prompt instructions (`04_Reports_Misc.gs`), and `_deleteOrderInternal` user-facing strings (`02_Orders_Menu.gs`) from `Delete`/`delete` to `Cancel`/`cancel` across `docs/order.html`, `docs/Liviano-Serio.html`, `docs/index.html`, `docs/i18n.js`, `04_Reports_Misc.gs`, and `02_Orders_Menu.gs` (preserving internal API action `deleteOrder`).

- **Record & Display Delivery Timestamps in `Delivered` Column (CODE_VERSION 36.25 / DRIVER_VERSION v26.11.30.01)**
  - Added `_isOrderDelivered`, `_deliveredAtValue`, and `_formatDeliveredSheetTimestamp` helpers in `Code.gs` to handle IST timestamp strings (`yyyy-MM-dd HH:mm:ss`), Sheets `Date` objects, UTC ISO strings, and legacy `true` booleans uniformly.
  - Updated `markDelivered` and `batchMarkDelivered` (`04_Reports_Misc.gs`) to record the IST delivery timestamp (`yyyy-MM-dd HH:mm:ss`) directly in the Master Orders `'Delivered'` column; `autoMarkDeliveredDaily` and `autoMarkDeliveredByMeal_` use `_isOrderDelivered` so recorded timestamps are never overwritten.
  - Updated `getDriverOrders` & `buildDeliveryRoute` (`03_Admin_Kitchen.gs`) and `getCustomerOrders` (`02_Orders_Menu.gs`) to return/consume normalized ISO `deliveredAt` timestamps.
  - Updated `docs/Admin/driver.html` (`fmtTime`, offline queue sync tag, and timestamp sorts) and bumped `DRIVER_VERSION` to `v26.11.30.01` so delivered cards display `✅ HH:mm` / `✅ Delivered at HH:mm` across initial loads, refreshes, polls, and offline syncs.

- **Safe Removal of SK_Deliveries Sheet (CODE_VERSION 36.24)**
  - Audited all codebase files for `SK_Deliveries` references.
  - Replaced `getOrCreateTab(ss, "SK_Deliveries", ...)` in `buildDeliveryRoute` (`03_Admin_Kitchen.gs`) with `ss.getSheetByName("SK_Deliveries")`.
  - Safely falls back to `r.Delivered` in order rows, ensuring that deleting `SK_Deliveries` will never recreate the sheet or cause errors during route learning.

- **Direct 'Delivered' Column in Orders & Deprecation of SK_Deliveries (CODE_VERSION 36.23 / DRIVER_VERSION v26.11.23.01)**
  - Added `Delivered` column (boolean `true`/`""`) to `ORDERS_HEADERS` (64th column) in `00_Config.gs`, `02_Orders_Menu.gs`, and `06_Bulk_Orders.gs`.
  - Updated `markDelivered`, `batchMarkDelivered`, `unmarkDelivered`, and auto-delivery daily/meal helpers in `04_Reports_Misc.gs` to update order rows directly.
  - Cached en route timestamps in Script Properties (`ENROUTE_<date>_<meal>`) via `batchMarkEnRoute`.
  - Updated `getCustomerOrders` (`02_Orders_Menu.gs`) and `getDriverData` (`03_Admin_Kitchen.gs`) to read delivery status directly from order rows, eliminating 12,000+ row sheet reads.
  - Backfilled all historical orders $\le$ 2026-11-23 with `Delivered = true` (539 rows in `Orders`, 1 row in `LS_Orders`) and kept orders $\ge$ 2026-11-24 blank.
  - Updated `driver.html` `fmtTime` to cleanly support boolean `"true"`.

- **Orders Tab Slot Attribution & Live Sync for Freed Bhosale/Triveni Slots (CODE_VERSION 35.98 / APP_VERSION v26.10.17.02)**
  - **Orders Tab (`03_Admin_Kitchen.gs` `getOrderSummary` & `docs/Admin/vault_admin.html`):**
    - `getOrderSummary(date)` reads `Orders_Closed` for the date. When `isFreeBT` is active for a meal, orders from Bhosale Nagar and Triveni Nagar (supporting both `triveni` and `triverni` spellings across all address/society/area fields) are marked `slotType = 'exempt'` with `slotReason = 'BT Freed'`, without incrementing the meal's delivery slot count (`st.slotCount`).
    - Subsequent non-BT delivery orders receive sequential slot numbers without skipping (`Slot #1`, `Slot #2`...).
    - `renderOrderSummary()` displays a distinct highlighted badge `🆓 BT Freed` on exempt order cards.
    - Meal header displays consumed delivery slots vs cap (e.g. `☀️ Lunch (13 / 24 delivery • 20 orders · 🆓 4 BT freed)`).
    - Added 1-click `🆓 Free BT Slots: ON/OFF` toggle button directly inside the Orders tab meal header, updating the date's slot status without switching tabs.
  - **Daily Menu Real-Time Sync (`docs/Admin/vault_admin.html`):**
    - Implemented `syncOrdersClosedQuick()`: toggling or changing the dropdown to `free_bt` immediately persists the configuration to the backend, updates local `S.orderCounts` (e.g. `13 / 24 delivery (default)`), updates `S.btExemptCounts`, and silently refreshes the Orders tab in real-time.
  - **Backend Hardening (`02_Orders_Menu.gs` & `03_Admin_Kitchen.gs`):**
    - Expanded BT detection to include `triverni` spelling in `_countActiveMealOrders`, `_submitOrderInternal`, `_getAdminDataUncached`, and `saveMenu`.
    - `saveMenu` uses `getOrdersInRangeWithArchive(dateStr, dateStr)` to guarantee 100% accurate count calculation.
- **Free Up Bhosale Nagar & Triveni Nagar Delivery Slots (CODE_VERSION 35.97 / APP_VERSION v26.10.17.01)**
  - **Feature:** Added per-meal, per-day independent toggle in the Admin Daily Menu panel to free up delivery slots in Bhosale Nagar and Triveni Nagar (`"free_bt"`).
  - **Purpose:** Orders in home-turf areas (Bhosale Nagar & Triveni Nagar) can now be decoupled from the daily delivery cap for high-demand meals. When selected, those orders won't hog any allocated delivery slots, freeing them up to accommodate orders from other societies/areas.
  - **Admin UI (`docs/Admin/vault_admin.html`):**
    - Updated per-meal dropdown under Daily Menu to include `🆓 Free Bhosale/Triveni Slots` alongside `🟢 Open`, `🟡 Except Bhosale/Triveni`, and `🔴 Closed Completely`.
    - Added dedicated 1-click toggle button `🆓 Free BT Slots: ON/OFF` for fast control.
    - Added live indicator in delivery count: displays `X BT orders freed` (e.g. `5 / 11 delivery · 3 BT orders freed`).
    - Synchronized with `saveCurrentMenu()` to immediately update local counts from server response without page reload.
  - **Backend (`02_Orders_Menu.gs` & `03_Admin_Kitchen.gs`):**
    - Updated `_countActiveMealOrders(rows, dateStr, ordersClosedObj)`: when `ordersClosedObj[mt] === "free_bt"`, skips counting rows where Area, Society, or Full Address matches Bhosale Nagar or Triveni Nagar, tracking freed count in `_btExempt`.
    - `getMenu(dateStr)` passes `ordersClosed` and returns `bt_exempt_counts`.
    - `_submitOrderInternal` passes `_ordersClosedW` so `_capCountsW` accurately excludes freed BT orders, allowing standard delivery areas to order up to the full cap limit.
    - `_getAdminDataUncached` in `03_Admin_Kitchen.gs` indexes `ordersClosedByDate` and excludes BT orders when `"free_bt"` is active, returning `bt_exempt_counts` for each menu entry.
    - `saveMenu` computes and returns refreshed `order_counts` and `bt_exempt_counts`.
  - **Storefronts (`docs/Liviano-Serio.html` & `docs/order.html`):**
    - Ensured `orders_closed[meal] === true` is explicitly checked so `"free_bt"` is treated as completely Open for all customers.
- **Waive Breakfast ₹40 Minimum for Exact Flat Address Delivery Match (CODE_VERSION 35.96 / APP_VERSION v26.10.14.03)**
  - **Operational Exemption:** If an active delivery is ALREADY scheduled to the exact same address for Breakfast on that date (e.g. Wing P, Flat 601, Laburnum Park), our delivery rider is already traveling to that doorstep anyway. In this case, incoming breakfast orders to the same flat are allowed without meeting the ₹40 breakfast minimum order value.
  - **Address Normalization (`_makeAddrKey`):** Canonical flat-level address key generator standardizing Society (`_normSocietyKey`), Wing (alphanumeric cleaning + prefix stripping + fallback extraction from flat string), and Flat (strict numeric extraction). Collapses variations like "601", "P-601", "Wing P 601" identically while preserving building/wing distinction across complexes.
  - **Backend (`02_Orders_Menu.gs` & `10_Hdfc_Gateway.gs`):**
    - `_activeDeliveryIndex` builds `addr[ak] = true` index for all active non-cancelled delivery rows on that date.
    - `checkDeliveryReachable` endpoint accepts `{ date, meal, society, wing, flat }` and returns `{ exactMatch: boolean }`. Exposed via both `doGet` and `doPost`.
    - `_submitOrderInternal` and `hdfc_savePendingOrder` waive the ₹40 check when `_isExactStop` / `hasExactStop` is true.
  - **Frontend (`docs/order.html`):**
    - `checkActiveBreakfastStops()` queries `checkDeliveryReachable` for selected dates and caches results in `S.activeBfStops[date]`.
    - `isBreakfastMinExempt(date)` and `getBreakfastMinExemptReason(date)` check if flat has an active delivery and render `✅ No minimum (Flat has active delivery)`.
    - `validateBreakfastMinimums(date)`, `goNext()`, `placeOrder()`, and `hdfc_initiatePayment()` check active stops and permit low-value breakfast items without blocking.
    - Updated Delivery Guide modal, FAQs, and bill screen notice.
  - **Sync:** Synchronized `00_Config.gs`, `02_Orders_Menu.gs`, `10_Hdfc_Gateway.gs`, `Code.gs`, `docs/order.html`, `Backend/business.json`, `docs/order-chat.js`, and `CLAUDE.md`.
- **Exempt Free Delivery Areas & Pickup from Breakfast ₹40 Minimum (CODE_VERSION 35.95 / APP_VERSION v26.10.14.02)**
  - **Refinement:** Waived the ₹40 breakfast minimum food order value for Free Delivery areas (Bhosale Nagar, Triveni Nagar) and Self Pickup.
  - **Enforcement:** The ₹40 condition continues to apply strictly to all standard delivery areas (Amanora, Hadapsar, Magarpatta, etc.) regardless of whether other meals are ordered or multi-meal free delivery threshold is reached.
  - **Sync:** Synchronized `_submitOrderInternal` (02_Orders_Menu.gs), `hdfc_savePendingOrder` (10_Hdfc_Gateway.gs), `docs/order.html` (`isBreakfastMinExempt()`), `Backend/business.json`, `docs/order-chat.js`, and `CLAUDE.md`.
- **Enforce ₹40 Minimum Breakfast Food Order Value (CODE_VERSION 35.94 / APP_VERSION v26.10.14.01)**
  - **Context:** Customer placed 3-meal order where breakfast was 2x Idli = ₹16. Because multi-meal combined food total crossed the ₹209 free delivery threshold, the ₹16 breakfast was delivered with ₹0 delivery charge.
  - **Rule:** Breakfast can ONLY be ordered if a minimum food value of ₹40 is met per day (`MIN_BREAKFAST_ORDER_VALUE = 40`), regardless of multi-meal free delivery thresholds. Lunch and Dinner have NO such minimum food value requirement.
  - **Frontend (`docs/order.html`):** Real-time badge progress towards ₹40 (`#bf_min_status_${date}`), warning note inside breakfast section, blocking alert with auto-focus in `goNext()` (Step 3 -> 4), warning notice on bill screen, and blocking validation in `placeOrder()` and `hdfc_initiatePayment()`. Added Delivery Guide section and FAQ entry.
  - **Backend (`00_Config.gs`, `02_Orders_Menu.gs`, `10_Hdfc_Gateway.gs`):** Server-side pre-flight check in `_submitOrderInternal` and order stashing validation in `hdfc_savePendingOrder` reject breakfast orders with food value < ₹40.
  - **Chatbot & Sync (`Backend/business.json`, `docs/order-chat.js`):** Updated business context and FAQ answers to reflect ₹40 breakfast minimum order value.
- **Porter Courier Highlight on Driver Delivery Page (CODE_VERSION 35.93 / DRIVER_VERSION v26.10.12.02)**
  - **Driver Page Highlight (`docs/Admin/driver.html`):** Highlighted Porter courier orders similar to Self Pickup so the rider/kitchen is immediately aware the food is picked up at the kitchen by a 3rd-party courier (Porter/Borzo) and not loaded for road delivery:
    - Distinct amber highlight badge (`🛵 PORTER PICKUP`), warm background (`#fffcf5`), and 5px amber left-border (`border-left: 5px solid #f59e0b`).
    - Prominent address box header and clear operational instructions (`Customer booked third-party courier (Porter/Borzo). Package picked up directly from kitchen — DO NOT load for delivery route!`).
    - Dedicated customer drop address verification section showing customer destination and landmark for courier handover verification.
    - Protected `displayArea` and `displayAddr` so saved customer profile addresses in `mealAddresses` never overwrite temporary Porter (or Self Pickup) overrides.
    - Disabled Maps button labeled `🛵 Porter Pickup` and suppressed coordinate warnings in favor of `Handover to courier at kitchen — excluded from delivery navigation`.
    - Handover-tailored WhatsApp confirmation message and `⬜ Handed Over to Porter Courier` / `✅ Handed to Courier at HH:MM` delivery buttons.
    - Ranked Porter at Rank 0 (top of the list with Self Pickup) so kitchen/driver deals with kitchen collections first.
  - **Route Learning Exclusion (`03_Admin_Kitchen.gs`):** Excluded Porter and Self Pickup from route learning in `buildDeliveryRoute()` so kitchen courier collections do not distort the learned road delivery sequence.
- **Default Dinner Cutoff Moved to 4:00 PM (CODE_VERSION 35.92 / APP_VERSION v26.10.12.02 / ADMIN_VERSION v26.10.12.04 / KITCHEN_VERSION v26.10.12.01)**
  - **Site-Wide Default Cutoff Shift:** Updated default Dinner cutoff from 4:30 PM (16.5 / 16.25) to 4:00 PM (16.0) across all pages, live database (`SK_Default_Cutoffs`), and backend code.
  - **Live Sheet:** Updated `SK_Default_Cutoffs` Dinner default to 16 via `setDefaultCutoffs` API action.
  - **Backend (`00_Config.gs`, `02_Orders_Menu.gs`, `03_Admin_Kitchen.gs`, `04_Reports_Misc.gs`):** Updated fallback dinner cutoffs and `BUSINESS_CONTEXT` prompt strings to 4:00 PM; bumped `CODE_VERSION` to `35.92`.
  - **Storefronts & FAQs (`order.html`, `Liviano-Serio.html`, `index.html`, `refund.html`, `shipping.html`, `terms.html`, `order-chat.js`, `business.json`):** Synchronized English and Marathi strings (४:०० पूर्वी), JSON-LD schemas, guide modals, canned chatbot responses, and rotating tips.
  - **Admin & Operations (`vault_admin.html`, `kitchen.html`):** Synchronized admin default labels and kitchen cutoff countdown fallback.
- **Pricing Notice Condition Tightening: 30-Day Activity & 17th Oct Expiry (CODE_VERSION 35.88 / APP_VERSION v26.10.11.03)**
  - **30-Day Order Activity Verification (`02_Orders_Menu.gs`):** `verifyLogin` evaluates whether the customer has placed an order within the last 30 days (`ordered_last_30_days`, `last_order_at`), checking both `SK_Customers` (`Last_Order_At`) and live order tab (`SK_Orders`). `getCustomerOrders` also returns `ordered_last_30_days`.
  - **Client-Side Targeting & Cutoff (`docs/order.html`):**
    - The price & quality update notice modal is shown strictly to returning existing customers who have ordered within the past 30 days (evaluating `S.profile.ordered_last_30_days`, `S.profile.last_order_at`, upcoming orders `S.existingOrders`, and recent past orders `S.pastOrders`/`S.streakRows`).
    - The notice modal strictly expires after 17th October 2026 (`todayISO > "2026-10-17"` returns immediately), ensuring it is never displayed to anyone after that date.
    - Permanently suppressed for all new customers upon registration and still shown at most once per eligible customer (`sk_pricing_notice_20261012`).
- **Kitchen Weekly Menu Past 30 Days & Coming 30 Days (CODE_VERSION 35.87 / KITCHEN_VERSION v26.10.11.02)**
  - **30-Day Past & Coming Menu in Backend (`02_Orders_Menu.gs`):** `getWeeklyMenu()` now extracts both coming 30 days (`days`) and past 30 days (`pastDays`) from `SK_Daily_Menu`. Filtered strictly within `[today - 30d, today - 1d]` for past and `[today, today + 30d]` for future. Returns `{ success: true, days, pastDays, count, pastCount }`. Customer storefronts (`order.html`, `Liviano-Serio.html`, `intentamplify.html`) consume `days` with 100% backward compatibility.
  - **Cache Key & Invalidation (`02_Orders_Menu.gs`, `03_Admin_Kitchen.gs`):** Updated cache key to `weekly_menu_v2_<todayStr>` with 900s TTL. `_invalidateWeeklyMenuCache()` flushes both `weekly_menu_1m_` and `weekly_menu_v2_` keys on menu edits and kitchen closures.
  - **Kitchen Modal Redesign (`docs/Admin/kitchen.html`):** The "📋 आठवड्याचा मेन्यू (Weekly Menu)" button opens an upgraded responsive modal featuring:
    - Segmented tabs: "🔮 पुढील ३० दिवस (Coming 30 Days)" (count badge), "⏪ मागील ३० दिवस (Past 30 Days)" (count badge), and "📋 सर्व (All)".
    - Day badges: "✨ आज (Today)", "🌟 उद्या (Tomorrow)", and "⏪ काल (Yesterday)".
    - Newest-first default ordering for past menus with an interactive sort toggle button (Newest ⇄ Oldest).
    - Backdrop click dismiss and smooth scroll behavior.
- **Breakfast Rates Refinement (CODE_VERSION 35.86 / APP_VERSION v26.10.11.01 / ADMIN_VERSION v26.10.11.01)**
  - **Refined Breakfast Items Rates:**
    - Sabudana Khichdi [200g]: ₹48 (was ₹50, originally ₹43).
    - Palak Paratha (2 pcs): ₹45 (was ₹48, originally ₹43).
    - Methi Paratha (2 pcs): ₹45 (was ₹48, originally ₹43).
    - Coconut Chutney [100ml]: ₹24 (was ₹25, originally ₹22).
    - Coriander Chutney [100ml]: ₹17 (was ₹18, originally ₹15).
    - 1 x Tikhi Puri: ₹11 (was ₹12, originally ₹10).
  - Synchronized `SK_Master_Breakfast` and all upcoming menu rows from 2026-10-12 onwards via `updateMasterBreakfastPrices(commit=1)`.
  - Synchronized `00_Config.gs`, `03_Admin_Kitchen.gs`, `Backend/business.json`, `docs/index.html`, and bumped frontend versions to `v26.10.11.01`.
- **Menu Price Increase, Delivery Adjustment & Customer Quality Notice (CODE_VERSION 35.85 / APP_VERSION v26.10.10.03 / ADMIN_VERSION v26.10.10.03)**
  - **Menu Rate Updates (Effective Monday, 12/10/2026):**
    - Breads: Chapati ₹11 (was ₹10), Without Oil Chapati ₹10 (was ₹9), Phulka ₹9 (was ₹8), Ghee Phulka ₹13 (was ₹11), Jowar Bhakri ₹25 (was ₹22), Bajra Bhakri ₹22 (kept ₹22).
    - Sabjis: Dry Sabji Mini [100ml] ₹26 (was ₹24), Dry Sabji Full [250ml] ₹52 (was ₹48), Curry Sabji Mini [100ml] ₹26 (was ₹24), Curry Sabji Full [250ml] ₹52 (was ₹48).
    - Basics: Dal [200ml] ₹26 (was ₹24), Dal Fry [200ml] ₹42 (was ₹40), Rice [100g] ₹15 (was ₹13), Salad [40g] ₹9 (was ₹8), Curd [50g] ₹14 (was ₹13).
    - Breakfast Items: Kanda Poha [175g] ₹40 (was ₹38), Ghee Upma [200g] ₹45 (was ₹43), Sabudana Khichdi [200g] ₹48 (was ₹43), Ghee Sheera [200g] ₹55 (was ₹53), Thalipeeth ₹55 (was ₹53), Aloo Paratha ₹55 (was ₹53), Paneer Paratha ₹85 (was ₹80), Palak Paratha (2 pcs) ₹45 (was ₹43), Methi Paratha (2 pcs) ₹45 (was ₹43), Coconut Chutney [100ml] ₹24 (was ₹22), Coriander Chutney [100ml] ₹17 (was ₹15), 1 x Idli ₹8 (was ₹7), 1 x Tikhi Puri ₹11 (was ₹10). Breakfast Curd (B_CURD) is ₹14.
  - **Delivery & Cart Adjustments:**
    - Delivery Charge: ₹12 per meal (was ₹11). Always free for Bhosale Nagar, Triveni Nagar, and Self Pickup.
    - Small Cart Fee: ₹12 (was ₹11).
    - Small Cart Threshold: ₹59 (was ₹53) for Lunch/Dinner.
    - Free Delivery Multi-Meal Tiers: 1 Meal: ₹117 (was ₹106), 2 Meals: ₹175 (was ₹159), 3 Meals: ₹209 (was ₹190).
  - **One-Time Customer Notice Modal:** Added popup modal on `docs/order.html` explaining ingredient inflation (Whole wheat, rice, jowar, pure cow ghee, curd, dals, poha, sabudana, groundnut & sunflower oils, paneer, coconut, certified food-grade packaging) and commitment to purity without cutting corners; shown strictly once per customer, restricted to returning/existing customers only upon login, and suppressed permanently for new customers via `localStorage.getItem("sk_pricing_notice_20261012")`.
  - **Backend & Gateway Synchronization:**
    - `00_Config.gs`: Bumped `CODE_VERSION = 35.85`. Updated `BUSINESS_CONTEXT` with all new rates, delivery ₹12, small cart fee ₹12/₹59, and tiers ₹117/₹175/₹209.
    - `02_Orders_Menu.gs`: Updated delivery charge to 12, tiers to 117/175/209, small cart fee threshold to 59 and fee to 12. Updated cancellation clawbacks and refund breakdown strings.
    - `06_Bulk_Orders.gs`: Updated `BULK_DELIVERY = 12`, `BULK_LD_PRICE` with authoritative prices, `smallTh = 59`, `freeThreshold = 117/175/209`, `smallFee = 12`.
    - `10_Hdfc_Gateway.gs`: Updated `LD_PRICE` with authoritative prices, `DELIVERY = 12`, `dynamicFreeThreshold = 117/175/209`, `combinedMealSub < 59` and `smallOrderFee = 12`.
    - `04_Reports_Misc.gs`: Updated AI prompt rates, meal cost ≈ ₹115, delivery rules, and clawback helpers (`_scThr`, `scDeliveryOwed`, `scSmallFeeOwed`).
    - `03_Admin_Kitchen.gs` & `Code.gs`: Added `updateMasterBreakfastPrices` endpoint to update `SK_Master_Breakfast` and trigger `syncBreakfastMenuToMaster`.
    - `Backend/business.json`: Updated all menu rates, delivery charge, and cart thresholds.
  - **Frontend Pages Synchronized:**
    - `docs/index.html`: Updated JSON-LD and visible FAQ with delivery charge ₹12, small cart fee ₹12/₹59, tiers ₹117/₹175/₹209, meal item rates, and meal cost ₹115.
    - `docs/order.html`: Bumped `APP_VERSION = "v26.10.10.03"`, meta tags, JSON-LD, info text, guide, FAQ, `FIXED_MEAL_ITEMS`, `getPrice`, `DELIVERY_CHARGE = 12`, small fee 12, threshold 59, tiers 117/175/209, and injected one-time quality notice modal.
    - `docs/Liviano-Serio.html`: Bumped `APP_VERSION = "v26.10.10.03"`, synchronized `FIXED_MEAL_ITEMS`, `getPrice`, and rotating tips.
    - `docs/Admin/vault_admin.html`: Bumped meta app-version, `APP_VERSION`, and `ADMIN_VERSION` to `v26.10.10.03`.
    - `docs/order-chat.js`: Updated canned answers for delivery and item prices.
    - `docs/i18n.js` & `docs/shipping.html`: Updated step tip and shipping thresholds.
- **Diwali Break Notice & Full-Day Closure Extension (CODE_VERSION 35.84 / APP_VERSION v26.10.10.02 / ADMIN_VERSION v26.10.10.02)**
  - **Final Diwali Break Schedule (7th Nov Dinner through 12th Nov):** Kitchen is operational till 7th Nov Lunch. Closed from 7th Nov Dinner through 12th Nov (full day closed 9th–12th Nov with "Diwali Break", 7th Nov Dinner closed). Regular kitchen service resumes on 13th Nov morning (Breakfast).
  - **Live Database Synchronized:** Executed `setKitchenClosed` API for `2026-11-12` setting full day closed (`isClosed: true`, `reason: "Diwali Break"` across Breakfast, Lunch, and Dinner). Verified in live `closedDates` list (`['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12']`).
  - **Notice Banner Text Updated:** Customer banner text across `docs/order.html` and `docs/Liviano-Serio.html` updated to: *"Wishing you a Happy Diwali! Kitchen service pauses after 7th Nov Lunch and resumes on 13th Nov morning (closed 7th Nov Dinner through 12th Nov)."*
  - **Calendar & Fallback Guards Updated:** Closed date cell fallbacks extended to include 12th Nov (`ds >= '2026-11-09' && ds <= '2026-11-12'`). Meal card and countdown timer fallbacks updated to: `((date === '2026-11-07' && meal === 'Dinner') || (date >= '2026-11-08' && date <= '2026-11-12') ? 'Diwali Break' : '')`.
  - **Backend & AI Brain Sync:** Updated `BUSINESS_CONTEXT.holiday_notice` in `00_Config.gs`, bumped `CODE_VERSION` to `35.84`, pushed via `clasp push -f` and deployed live to snapshot `@688`.
  - **Frontend Versions Bumped:** Bumped `docs/order.html`, `docs/Liviano-Serio.html`, and `docs/Admin/vault_admin.html` to `v26.10.10.02`.
- **Diwali Break Notice & Per-Meal Schedule Adjustment (CODE_VERSION 35.83 / APP_VERSION v26.10.10.01 / ADMIN_VERSION v26.10.10.01)**
  - **Diwali Break Schedule (7th Nov Dinner to 12th Nov Lunch):** Kitchen is closed starting from Saturday 7th Nov Dinner through Thursday 12th Nov Lunch. Kitchen is operational till 7th Nov Lunch and regular service resumes from 12th Nov Dinner.
  - **Live Database Verified:** Live `SK_Daily_Menu` synchronized via `setKitchenClosed`: `2026-11-07` open for Breakfast & Lunch and closed for Dinner; `2026-11-09`, `2026-11-10`, `2026-11-11` closed full day; `2026-11-12` closed for Breakfast & Lunch and open for Dinner.
  - **Notice Banner Text:** Updated notice banners across customer storefronts (`docs/order.html` and `docs/Liviano-Serio.html`) to: *"Kitchen will remain closed from 7th Nov Dinner to 12th Nov Lunch. Kitchen is operational till 7th Nov Lunch and resumes from 12th Nov Dinner."*
  - **Calendar & Fallback Guards:** Updated safety net fallbacks across `docs/order.html` and `docs/Liviano-Serio.html` for calendar banner display (`2026-11-07..2026-11-12`), closed date cell badges (`2026-11-09..2026-11-11`), toast notifications, locked meal cards, and cutoff countdown timers with per-meal condition (`(date === '2026-11-07' && meal === 'Dinner') || (date >= '2026-11-08' && date <= '2026-11-11') || (date === '2026-11-12' && meal !== 'Dinner')`).
  - **Backend & AI Brain Sync:** Updated `BUSINESS_CONTEXT.holiday_notice` in `00_Config.gs`, bumped `CODE_VERSION` to `35.83`, pushed via `clasp push -f` and deployed live to snapshot `@687`.
  - **Version Bumps:** Bumped `docs/order.html`, `docs/Liviano-Serio.html`, and `docs/Admin/vault_admin.html` to `v26.10.10.01`.
- **Model Directive Comment Across All Code Files & Global Version Bump (CODE_VERSION 35.82 / APP_VERSION v26.10.07.03 / ADMIN_VERSION v26.10.07.03 / KITCHEN_VERSION v26.10.07.03 / RECOVERY_VERSION v26.10.07.03)**
  - **Authoritative Model Comment Added:** Embedded the directive comment `Read claude.md and bump version number for pages with changes` across all 48 code files (Apps Script backend `.gs`, frontend `.html`, `.js`, `.css`, and Python scripts) at line 1, as well as directly above `APP_VERSION`, `ADMIN_VERSION`, `KITCHEN_VERSION`, `RECOVERY_VERSION`, and `<meta name="app-version">` tags. This ensures any AI model immediately sees and follows the version bump protocol upon inspecting any file.
  - **Lockstep Version Bump:** Bumped frontend versions to `v26.10.07.03` across `order.html`, `Liviano-Serio.html`, `vault_admin.html`, `kitchen.html`, `driver.html`, `recovery.html`, and `intentamplify.html`.
  - **Backend Code Version:** Bumped `00_Config.gs` to `CODE_VERSION = 35.82`, pushed via clasp, and deployed to live production.
- **Diwali Break Schedule Adjustment (CODE_VERSION 35.81 / APP_VERSION v26.10.07.02 / ADMIN_VERSION v26.10.07.02)**
  - **Kitchen Open Till 7th Nov:** Re-opened kitchen for 6th Nov (Friday) and 7th Nov (Saturday) (`isClosed: false`).
  - **Diwali Break Dates (9th–12th Nov):** Kitchen closed for full days from Monday, 9th Nov to Thursday, 12th Nov (`isClosed: true`, `reason: "Diwali Break"` across all 3 meals). Regular kitchen service resumes on Friday, 13th Nov 2026.
  - **Live SK_Daily_Menu Database Updated:** Synchronized live `SK_Daily_Menu` sheet via `setKitchenClosed` API for `2026-11-06`, `2026-11-07`, and `2026-11-12`.
  - **Backend & Chatbot Brain Sync:** Updated `00_Config.gs` `BUSINESS_CONTEXT.holiday_notice` to 9th–12th Nov break (service till 7th Nov, resumes 13th Nov) and deployed backend `CODE_VERSION 35.81`.
  - **Storefront & Admin Version Lockstep (`docs/order.html`, `docs/Liviano-Serio.html`, `docs/Admin/vault_admin.html`):** Updated announcement banner notice text to 9th–12th Nov (resumes 13th Nov), adjusted calendar safety-net fallback ranges from `2026-11-06..2026-11-11` to `2026-11-09..2026-11-12`, and bumped frontend versions to `v26.10.07.02` across customer storefronts and admin portal in lockstep.
- **Friends & Family Discount Adjusted from 20% to 10% (CODE_VERSION 35.80 / APP_VERSION v26.10.07.01 / ADMIN_VERSION v26.10.07.01)**
  - **F&F Discount Rate Updated (20% -> 10%):** Reduced the privileged Friends & Family discount from 20% to 10% on food subtotals (`🌟 Exclusive Privilege (10% off)`).
  - **Server-Side Pricing Parity:** Updated `02_Orders_Menu.gs` (`discRate = 0.10` in `_submitOrderInternal`), `06_Bulk_Orders.gs` (`rate = 0.10` in `_bulkComputeBatch`), and `10_Hdfc_Gateway.gs` (`discRate = 0.10` in `_computeAuthoritativeTotal`).
  - **Chatbot & Business Context Sync:** Updated `BUSINESS_CONTEXT.discounts.fnf_privilege` (`00_Config.gs`) and `buildSystemPrompt` (`04_Reports_Misc.gs`) to reflect the 10% rate and `🌟 Exclusive Privilege (10% off)` label.
  - **Admin Panel (`docs/Admin/vault_admin.html`):** Updated `toggleFnF` confirmation modal text to 10%, customer detail badge to `🎉 F&F - 10% Off & Cap Bypass`, and action button to `🎉 Make Friends & Family (10% Off)`.
  - **Frontend Customer Storefronts (`docs/order.html` & `docs/Liviano-Serio.html`):** Updated FAQ item answer to 10%, checkout bill discount calculation (`discRate = 0.10`), bulk plan info card (`10% (Friends & Family) off`), bulk checkout review summary (`Friends & Family discount (10%)`), and savings text (`with your 10% Friends & Family discount`).
  - **Delivery Cap Bypass & Loyalty Retained:** Friends & Family accounts continue to bypass kitchen delivery slot caps and have streak/tier upsells suppressed to preserve their flat privilege discount.
- **Per-Meal and Full-Day Custom Kitchen Closure Reasons (CODE_VERSION 35.79 / APP_VERSION v26.10.06.02)**
  - Added support for admin to specify custom closure message when closing kitchen for any individual meal (Breakfast/Lunch/Dinner) or full day, stored in `Closure_Reason` in `SK_Daily_Menu` (plain string or JSON map `{"Breakfast":"...","Lunch":"..."}`). Live reflection across calendar tooltips, toasts, locked meal cards, countdown timers, and checkout rejection dialogs.
- **Diwali Break Closure & Custom Closure Reason (CODE_VERSION 35.78)**
  - Closed kitchen for full days from 2026-11-06 to 2026-11-11 with custom holiday message 'Diwali Break'.
- **Monthly On-Account Payment Deadline Moved to 5th (CODE_VERSION 35.75 / APP_VERSION v26.10.01.01)**
  - **Payment Deadline Updated (10th -> 5th):** Changed the monthly on-account customer payment deadline from the 10th of next month to the 5th of next month.
  - **Backend Hard-Block Guard:** Updated `getOnAccountBill` (`04_Reports_Misc.gs`) to set `isOverdue = true` on or after the 5th of the month (`now.getDate() >= 5`). Both `submitOrder` (`02_Orders_Menu.gs`) and `submitBulkOrder` (`06_Bulk_Orders.gs`) continue to verify `billInfo.isOverdue` and hard-block overdue monthly customers.
  - **Frontend Parity:** Updated comments and bumped `APP_VERSION` to `v26.10.01.01` in `docs/order.html` and `docs/Liviano-Serio.html`.

## Recent Changes (September 2026)
- **Food Clarity & Nutrition Transparency System (APP_VERSION v26.09.16.07)**
  - **Full Catalog Transparency Across Both Storefronts (`docs/order.html` & `docs/Liviano-Serio.html`):**
    - Integrated interactive micro-chips on item cards (e.g. `🥣 175g · ~245 kcal ⓘ`, `📏 8" · 🔥 104 kcal ⓘ`) that launch a mobile-optimized Food Clarity modal with 5 structured transparent sections: Physical Specs (Size/Dimension, Net Weight, Texture), Nutrition & Macros (Calories, Protein, Carbs, Fat, Fiber), Ingredients & Kitchen Notes, Packaging, and Disclaimer. Fully supports native light and dark theme styling.
  - **Complete 45+ Item Catalog Covered:**
    - **Breakfast (12 Items):** Kanda Poha [175g], Ghee Upma [200g], Sabudana Khichdi [200g], Ghee Sheera [200g], Thalipeeth (10", ~310 kcal), Paneer Paratha (8", 13g Pro), Aloo Paratha (8"), Methi Paratha (2 pcs), Palak Paratha (2 pcs), Tikhi Puri (1 pc) & Coriander Chutney (100ml), Steamed Idli (1 pc) & Coconut Chutney (100ml), Fresh Curd [50g].
    - **Roti & Bhakri (6 Items):** Chapati (8", ~38g, 104 kcal, sunflower oil), Without Oil Chapati (8", ~35g, 85 kcal, zero oil), Phulka (5–5.5", ~28g, 72 kcal, flame puffed, zero oil), Ghee Phulka (5–5.5", ~31g, 102 kcal, flame puffed, pure cow ghee brushed), Jowar Bhakri (10", ~80g, 195 kcal, GF, 80% Jowar + 20% Rice), Bajra Bhakri (10", ~80g, 210 kcal, GF, 80% Bajra + 20% Rice).
    - **12 Master Dry Sabjis:** Cabbage (Patta Gobhi), Sukha Aloo (Aloo Kanda / Kachre), Dal Kanda, Bhindi, Mix Veg, Matki Masala, Sev Tomato, Kanda Besan (Pithla / Zunka), French Beans, Cauliflower, Shimla Besan, Green Moong Masala. Standardized with Filtered Groundnut Oil, dual volume sizing (Mini 100ml & Full 250ml), and zero grams displayed in weight fields.
    - **15 Master Curry Sabjis:** Shev Bhaji, Rajma, Chhole, Akha Masoor, Kofta Curry (dudhi/lauki dumplings pan-fried in sunflower oil, gravy in filtered groundnut oil with fresh curd/dahi), Palak Corn, Matki Usal / Rassa, Green Moong Curry, Chowli (Lobia), Kala Chana, Gavari, Aloo (Homestyle Aloo Rassa), Mix Veg Curry, Soyabean, Masoor. Standardized with Filtered Groundnut Oil and volume sizing.
    - **Dal, Rice & Extras (5 Items):** Dal [200ml] (homestyle toor/moong tadka dal, 200ml container volume), Dal Fry [200ml] (pure cow ghee double-tempered, 200ml container volume), Rice [100g] (broken Basmati Mogra, steamed fluffy, zero oil), Salad [40g] (fresh diced cucumber, carrot, beetroot), Curd [50g] (fresh set probiotic dahi).
  - **Dynamic Menu Cycle Resolution in `itemRow`:**
    - Automated dynamic lookup in `itemRow` for Lunch & Dinner items: maps generic `Dry Sabji Mini [100ml]`, `Dry Sabji Full [250ml]`, `Curry Sabji Mini [100ml]`, and `Curry Sabji Full [250ml]` directly to that day's scheduled sabji from the 22-week menu cycle (`menu.lunch_dry`, `menu.lunch_curry`, `menu.dinner_dry`, `menu.dinner_curry`).
    - Built-in disambiguation rules:
      - `"Aloo"` on Curry maps to `Aloo (Homestyle Aloo Rassa)` (distinct from Dry Sukha Aloo).
      - `"Mix Veg"` on Curry maps to `Mix Veg Curry` (distinct from Dry Mix Veg).
      - `"Green Moong"` on Curry maps to `Green Moong Curry` (distinct from Dry Green Moong Masala).
      - Case-insensitive fallback and comprehensive alias matching across both storefronts.
  - **Volume vs. Weight Customer Clarification Note:**
    - Standardized formal clarification note embedded within the **Size & Portion** card to resolve customer confusion between liquid volume capacity (ml) and food weight (grams):
      - **100ml Portions:** *Portioned in a standard 100ml food-grade container (calibrated by 100ml water volume capacity). Please note that volume (ml) and net weight (grams) are not identical — actual weight in grams naturally varies across sabjis based on vegetable density and moisture.*
      - **200ml Portions (Dal & Dal Fry):** *Portioned in a standard 200ml food-grade container (calibrated by 200ml water volume capacity). Please note that volume (ml) and net weight (grams) are not identical — actual weight in grams naturally varies based on lentil consistency and tempering.*
      - **250ml Portions:** *Portioned in a standard 250ml food-grade container (calibrated by 250ml water volume capacity). Please note that volume (ml) and net weight (grams) are not identical — actual weight in grams naturally varies across sabjis based on vegetable density and gravy consistency.*
  - **Universal Homestyle Disclaimer:**
    - Every modal card includes the honest variation notice: *"We strive to provide transparent and accurate nutritional & ingredient details. As our food is prepared homestyle with fresh seasonal produce, slight natural variations in portions, weights, and values may occur."*
  - **Cooking Oil & Ingredient Standards:**
    - Sabjis & Gravies: Filtered Groundnut Oil exclusively.
    - Chapatis, Parathas & Kofta Pan-Frying: Refined Sunflower Oil.
    - Pure Cow Ghee: Ghee Upma, Sabudana Khichdi, Ghee Sheera, Ghee Phulka, Dal Fry.
    - Zero Oil: Without Oil Chapati, Phulka, Jowar Bhakri, Bajra Bhakri, Steamed Idli, Rice.
    - Local Marathi/Hindi Terminology used throughout (*kanda, tamatar, adrak-lasun, jeera, mohri, kadi patta, kothimbir, danyacha koot, vatan, rassa, dudhi/lauki*).
  - **Bug Fix in LS `itemRow`:** Added missing `isLowStock` declaration in `Liviano-Serio.html` `itemRow` that previously threw a `ReferenceError`.
- **Breakfast Combo Expansion & Dynamic Master Price Synchronization (CODE_VERSION 35.67)**
  - **Obsolete Combo Expansion (`03_Admin_Kitchen.gs` & `02_Orders_Menu.gs`):**
    - `standardizeBreakfastJson(rawJson, masterPriceMap)` expands historical combo plates into individual item pieces:
      - `"Tikhi Puri"` / `"Tikhi Pudi"` / `"5 x Tikhi..."` → `"Coriander Chutney"` (₹15) + `"1 x Tikhi Puri"` (₹10).
      - `"4 x Idli and 100ml Chutney"` / `"Idli Chutney"` → `"Coconut Chutney"` (₹22) + `"1 x Idli"` (₹7).
    - Cleared obsolete combo entries out of `NAME_MAP` in `02_Orders_Menu.gs`.
  - **Single Source of Truth (`SK_Master_Breakfast`):**
    - `_masterPriceByName` in `02_Orders_Menu.gs` indexes both raw names (`Kanda Poha`) and mapped display names (`Kanda Poha [175g]`).
    - `_getMenuUncached` dynamically overrides daily menu JSON prices with live prices from `SK_Master_Breakfast`, ensuring the website menu, customer cart, and HDFC SmartGateway authoritative recompute always bill live master prices immediately when updated in the sheet.
  - **Batch Synchronizer (`syncBreakfastMenuToMaster`):**
    - Added `syncBreakfastMenuToMaster(dryRun, fromDateStr)` in `03_Admin_Kitchen.gs` with admin endpoints `syncBreakfastMenu` in `doGet` and `doPost`.
    - Executed batch sync on production across `SK_Daily_Menu` (from `2026-04-13` through `2027-02-13`), standardizing and updating prices across 128 sheet rows with zero pending drift.
  - **Future Cycle Integration:**
    - `populateMenuCycle` and runtime fallback `_findMenuRowOrCycle` automatically standardize combos and apply live `SK_Master_Breakfast` prices to all generated and virtual future cycle dates.
- **Strict Menu-Only Cycle Copying & Operational Defaults Purge (CODE_VERSION 35.66)**
  - **Pure Menu Replication in `populateMenuCycle` (`03_Admin_Kitchen.gs`):**
    - Cycle population now strictly copies ONLY the 5 menu columns (`Breakfast_JSON`, `Lunch_Dry`, `Lunch_Curry`, `Dinner_Dry`, `Dinner_Curry`).
    - All operational fields are strictly forced to site-wide defaults: `Cutoff_Breakfast`, `Cutoff_Lunch`, `Cutoff_Dinner` to `""`, and `Order_Cap_JSON`, `Cap_Alt_JSON`, `Orders_Closed`, `Stock_JSON` to `"{}"`.
  - **Batch Cleanup Tool (`cleanCycleDefaults`):**
    - Added `cleanCycleDefaults(dryRun)` in `03_Admin_Kitchen.gs` and admin endpoint `cleanCycleDefaults` in `doGet`/`doPost`.
    - Batch-purged old cutoff overrides and slot caps across 86 rows in Cycle 2 (`SK_Daily_Menu`), ensuring all future cycle dates inherit live site-wide default cutoffs and caps.
- **Endless 22-Week Menu Cycling & Modulo-154 Dynamic Fallback (CODE_VERSION 35.65)**
  - **Base Cycle Architecture (`00_Config.gs`):**
    - Defined `MENU_BASE_START = "2026-04-13"` (Monday, Day 0 of 22-week base cycle).
    - Defined `MENU_CYCLE_DAYS = 154` (22 weeks × 7 days; exact multiple of 7 guarantees 0 weekday drift across all future cycles).
    - Defined `MENU_CYCLE_START = "2026-09-14"` (Monday, start of Cycle 2).
  - **Mathematical Modulo-154 Fallback (`02_Orders_Menu.gs`):**
    - Added `getCycleSourceDate(targetDateStr)`: calculates source date in base cycle via `(target - 2026-04-13) % 154`. Verified across 1,000 future days with zero day-of-week drift.
    - Added `_findMenuRowOrCycle(menuRows, dateStr)`: returns physical row if present; if absent and $\ge$ `2026-09-14`, resolves virtual menu row with fresh operational fields (`Orders_Closed = {}`, `Stock_JSON = {}`, `Kitchen_Closed = false`).
    - Wired into `_getMenuUncached(dateStr)`, `submitOrder`, and order preflights.
  - **Base Cycle Gap Resolution for Saturday 2026-08-08:**
    - Repetition distance and ingredient clash analysis performed across 18 days surrounding 2026-08-08.
    - Patched dinner sabjis for `2026-08-08`: **Dry:** `French Beans` (4d before, 5d after), **Curry:** `Palak corn` (8d before, 5d after).
    - Added `patch20260808Menu` endpoint to execute the fix in `SK_Daily_Menu`.
  - **Cycle Populator & Gap Audit Tools (`03_Admin_Kitchen.gs` & `Code.gs`):**
    - `populateMenuCycle(cycleNum, dryRun)`: appends 132 working days (Mon–Sat) for any cycle into `SK_Daily_Menu`. Successfully populated Cycle 2 (`2026-09-14` to `2027-02-13`).
    - `checkUpcomingMenuGaps(daysAhead, startDateStr)`: scans upcoming working days for missing sabjis, missing breakfast items, or unintended closures. 154-day scan confirmed 0 gaps.
- **Stopped Auto-Generating Labels at T+5 for Lunch and Dinner (CODE_VERSION 35.64)**
  - **Server-side (07_Labels_Auto.gs & Code.gs):**
    - Set `LBL_AUTO_MEALS = []` and made `labelAutoTick()` exit immediately.
    - Added `removeLabelAutoTrigger()` helper and administrative route `action === "removeLabelAutoTrigger"` to delete the 1-minute clock trigger from Google Apps Script. Executed on production, reducing live triggers from 16 to 15.
  - **Kitchen View Client-side (docs/Admin/kitchen.html):**
    - Set `AUTO_LABEL_MEALS = []`.
    - Updated `scheduleAutoLabels()` and `autoFireLabel()` to clear any timers and immediately return without scheduling or firing automatic label generation.
    - Manual label generation remains 100% functional via the Kitchen "Labels" tab (staff can still select date/meal, click "⚡ Generate Labels", and click "💾 Save PDF to Drive").
- **Unmark Delivered Feature & Driver Page Address Standardization Parity (CODE_VERSION 35.63)**
  - **Unmark Delivered Feature (docs/Admin/driver.html & 04_Reports_Misc.gs):**
    - Added `unmarkDelivered(body)` endpoint in `04_Reports_Misc.gs` supporting single `submissionId` or batch `submissionIds` (for Enkin consolidated cards). Clears `Delivered_At` in `SK_Deliveries` while keeping `EnRoute_At` intact.
    - Added route `action === "unmarkDelivered"` in `Code.gs` with strict `isStaff` authentication.
    - Driver UI (`driver.html`): On each delivered order card, renders an undo action button: `<button class="btn-unmark">↩️ Marked by mistake? Tap to Unmark</button>`.
    - Safety Confirmation & UX: Prompts driver via `sConfirm`, optimistically updates UI (card state, badge, un-greying deliver button, progress counters, re-positioning above delivered cards).
    - Offline Robustness: If an order is unmarked, pending offline queue delivery entries in `localStorage` (`sk_driver_offline_queue`) are immediately purged so they won't re-deliver on reconnect. If the unmark network request fails, it queues `item.type === "unmark"` in the offline queue and `_flushOfflineQueue` retries it when back online.
    - Multi-Device Sync: `silentPoll` automatically detects remote unmarks and synchronizes card button states and counters.
    - Button Rename: Renamed legacy `↻ Restart Delivery` to `🔓 Activate Mark Delivered (${lockedCount})` so drivers immediately understand that tapping it activates any disabled `"Mark Delivered"` buttons without resetting completed deliveries.
  - **Driver Page Address Display Parity:**
    - Standardized addresses from `SK_Orders` (`Full_Address`) and `SK_Customers` (`Meal_Addresses`) now display with full parity on the driver delivery page (`docs/Admin/driver.html`).
    - When `mealAddresses` JSON is present, `renderCard` prefers `full_address` / `fullAddress` from the standardized record. When assembling from address parts, it avoids duplicate prefixes (`Wing Wing`, `Flat Flat`, `Flat Office`, `Floor Floor`) and suppresses redundant area badges when already part of the address line.
- **Delivery Area 'Mandai' Standardized to 'Hadapsar Mandai' (CODE_VERSION 35.62)**
  - **Database Migration:** Renamed area primary key in `SK_Areas` from `"Mandai"` to `"Hadapsar Mandai"`, and updated all occurrences across `SK_Customers` (`Area` column, `Full_Address`, and `Meal_Addresses` JSON blob), `SK_Customers_Archive`, and active orders in `SK_Orders` with automated backup sheet `SK_Customers_MandaiBackup_<ts>`.
  - **Area Dropdowns & Autocomplete:** Synced `DEFAULT_AREAS` in `03_Admin_Kitchen.gs`, `loadAreas()` in `docs/order.html` and `docs/Liviano-Serio.html` to display and submit `"Hadapsar Mandai"` for all future orders and customer profile updates.
  - **Backward-Compatible Profile Normalization:** Added auto-normalization in `_upsertCustomer` and `submitOrder` (`02_Orders_Menu.gs`) as well as frontend login profile loading to seamlessly convert any legacy `"Mandai"` inputs to `"Hadapsar Mandai"`.
  - **SEO & Information Surfaces:** Updated `BUSINESS_CONTEXT` (`00_Config.gs`), `Backend/business.json`, system prompt in `04_Reports_Misc.gs`, and FAQ/JSON-LD schemas in `docs/index.html`, `docs/order.html`, and `docs/Liviano-Serio.html`.
- **Daily On-Account Payment Reminders & 7-Day Overdue Hard-Block (CODE_VERSION 35.61)**
  - **Daily On-Account Parity:** Extended `getOnAccountBill` (`04_Reports_Misc.gs`) to support Daily On-Account customers (`Billing_Cycle === "Daily"` or default) alongside Monthly accounts.
  - **7-Day "Remind Me Later" Grace Period:**
    - If all unpaid on-account orders are within 7 days ($\le 7$ days from the oldest unpaid order date), a payment reminder modal is shown with a "Remind me later" button. Clicking it dismisses the prompt for that browser session, allowing orders to be placed freely.
  - **Mandatory Hard-Block (> 7 Days Overdue):**
    - If any unpaid order is older than 7 days ($> 7$ days, e.g., on Aug 28 an unpaid order from Aug 20 is 8 days old), `isOverdue` flips to `true`.
    - Modal becomes unskippable: "Remind me later" is disabled and replaced by *"Please clear pending dues to continue"* with friendly reminder copy. Backdrop clicking is blocked.
    - Full outstanding dues till date must be cleared before the customer can proceed.
  - **Authoritative Backend Guard:** Hardened `submitOrder` (`02_Orders_Menu.gs`) and `submitBulkOrder` (`06_Bulk_Orders.gs`) to verify `getOnAccountBill` for both monthly (>= 5th) and daily (> 7 days) on-account customers, rejecting order placement with a descriptive error if overdue.
  - **Settlement Parity:** HDFC Gateway one-tap payment automatically passes `scope: "all"` for daily accounts (and `"monthly"` for monthly accounts) in `docs/order.html` and `docs/Liviano-Serio.html`, settling all outstanding dues up to date.
- **22 Approved Address Groups Standardization & Automated Backup (CODE_VERSION 35.60)**
  - **Comprehensive Multi-Account & Duplicate Address Standardization:** Processed 22 owner-approved address duplicate clusters covering 54 customer profiles in `SK_Customers` and 18 active orders in `SK_Orders` to consolidate physical delivery locations into shared delivery slots (`slotType: "shared"`).
  - **Automated Backup Safeguard:** Added `standardizeApprovedAddressGroups(commit)` in `04_Reports_Misc.gs` which creates a timestamped backup sheet `SK_Customers_AddrBackup_<yyyyMMdd_HHmm>` before applying changes (`SK_Customers_AddrBackup_20260910_1051`).
  - **Covered Clusters (All 22 Groups):**
    - Commercial Offices: Marvel Fuego #2120 (6 profiles), Cosmopolis #803 (4 profiles), City Centre #302 (2 profiles), Konark Icon #505 (2 profiles), Cybercity Tower 11 (3 profiles), Gandharv Capital #201 (Venkatakrishnan dvk).
    - Residential Flats / Roommates / Families: Amanora Elevate T47 #1702 (2 profiles), Amanora Future T52 #4 (2 profiles), Amanora Gold T44 #1408 (2 profiles), Laburnum Park B-503 (3 profiles), Laburnum Park P-701 (3 profiles), Laburnum Park C-701 (2 profiles), Laburnum Park A-403 (2 profiles), Cosmos K-103 (4 profiles), Brick Castle A-602 (Virata Bhabal & Atul Raju - wing/flat swap resolved, 2 profiles), Kumar Paradise A1A-303 (2 profiles), Trillium C-404 (2 profiles), Imperial Heights B-204 (2 profiles), Heliconia 1 P-304 (2 profiles).
    - Duplicate Customer Profiles: Simil Aggarwal (Kumar Prospera A1-1602, 2 profiles), Manjush Tupe (Laxman Villa B-202, 2 profiles), Ranjita Patgar (Laburnum Park P-1002, 2 profiles).
  - **Meal_Addresses Sync:** Both top-level address fields (`Flat`, `Wing`, `Floor`, `Society`, `Area`, `Landmark`, `Full_Address`) and nested per-meal JSON addresses (`Meal_Addresses`) are synchronized across breakfast, lunch, and dinner.
  - **Typo Normalization Guard:** Reinforced `_normSocietyKey` (`02_Orders_Menu.gs`) with `base.indexOf("serenity") === -1` guard to guarantee Gandharv Capital normalization rules never collide with Gandharva Serenity in Handewadi.
- **Gandharv Capital Shared Slot Consolidation & Address Standardization (CODE_VERSION 35.59)**
  - **Shared Slot Grouping:** Consolidated customer profiles and active orders for Aniket Belhekar (`9730157106`), Nitupriya Ekorge (`8411824400`), and Supriya Ekorge (`8411827977`) at Office 201 Gandharv Capital (Bhosale Nagar) into a single shared delivery slot (Primary Slot #22, others `slotType: "shared"`, reducing stop consumption from 3 slots to 1 slot).
  - **Unified Address Profile:** `Flat: 201`, `Wing: ""` (cleared to avoid wing mismatch in single-building complexes), `Floor: 2`, `Society: Gandharv Capital`, `Area: Bhosale Nagar`, `Landmark: Opp Bhosale Garden`, `Full_Address: Office 201, 2nd Floor, Gandharv Capital, Opp Bhosale Garden, Bhosale Nagar`.
  - **Society Typo Normalization:** Added typo and spelling variation mappings in `_normSocietyKey` (`02_Orders_Menu.gs`) mapping `gandharv`, `gandharva`, `gamdharv`, and `gandharav` to `gandharvcapital`, and added canonical display name to `DISPLAY_TITLES`.
  - **Wing-Society Auto-Collapse Guard:** Synchronized in both `_countActiveMealOrders` (`02_Orders_Menu.gs`) and `_getAdminDataUncached` / `getOrderSummary` (`03_Admin_Kitchen.gs`): if a user enters the building or society name into the `Wing` input (e.g. `w === "gandharvcapital"`), `w` auto-normalizes to `""` so orders never split into separate delivery slots.
  - **Alias Seeding:** Seeded `SK_Society_Aliases` tab with `Gandharv Capital`, `*gandharv capital`, `*gandharva capital`, `*gamdharv capital`, `*gandharav`, `*ucon pt gandharva`.
- **Bulk Order Auto-Rescheduling on Kitchen Closure (CODE_VERSION 35.57)**
  - **Involuntary Kitchen Closure Reschedule:** When the admin closes a kitchen date/meal via `setKitchenClosed` (`03_Admin_Kitchen.gs`), active bulk orders (`Source === "Bulk"`, `Batch_ID`, or `Bulk_Plan`) are **no longer cancelled or refunded**.
  - **Next Available Non-Order Working Day:** Each affected bulk meal is automatically rescheduled to the customer's next available working day (`_findNextNonOrderWorkingDay`), strictly skipping Sundays, admin-closed dates for that meal, and dates where the customer already has an active order for that meal.
  - **Cascading Date Allocation:** If multiple bulk meals are affected for a customer (or on full-day closure), each cascades into consecutive open working days without date collisions.
  - **Quota Protection:** Administrative shifts are recorded in `Bulk_Postponed` as `"Kitchen Close: shifted from <date> to <nextDate> @ <ts>"`. Helpers `_isCustomerBulkPostponed` in `06_Bulk_Orders.gs` and `02_Orders_Menu.gs` ensure administrative shifts do NOT consume the customer's self-service postpone quota (`BULK_POSTPONE_CAP`).
  - **Standard Orders Handled Normally:** Regular single orders continue to be automatically cancelled and refunded (wallet, manual UPI queue, or On-Account adjustment).
  - **Admin UI Confirmation:** `docs/Admin/vault_admin.html` clearly displays the breakdown of standard orders (to cancel & refund) vs bulk orders (to reschedule).
- **Missed Orders 3-Day Retention & Direct Reconciler Auto-Recovery (CODE_VERSION 35.56)**
  - **3-Day Retention Window:** `archiveMissedOrders()` in `04_Reports_Misc.gs` retains the last 3 days in `SK_Missed_Orders` (shortened from 7 days), archiving older rows to `Archive_Missed_Orders_YYYY` with resilient multi-field date fallback parsing (`Detected_At`, `Order_Date`, `Timestamp`, regex extractor).
  - **Zero-Loss Flow for Confirmed Charges:** Checkout sessions that are confirmed paid but missing from `SK_Orders` are flagged and recovered directly from `SK_Order_Log` stash into `SK_Orders`. Unconfirmed/unpaid checkout sessions (`status: "NEW"`) are safely ignored.
- **Manual Emergency Missed Order Recovery Endpoint (CODE_VERSION 35.55)**
  - Added `placeMissedOrderManual` endpoint to manually place emergency missed orders into `SK_Orders` and `SK_Missed_Orders` from `SK_Order_Log` with full verification.
- **Area-Scoped Society Autocomplete Filtering (APP_VERSION v26.09.08.06)**
  - **Dynamic Area-Based Society Filtering:** Society suggestions are now dynamically scoped to the customer's selected Delivery Area:
    - `Amanora`: Restricts suggestions strictly to Amanora Towers (Future, Adreno, Gold, Metro, Desire, Gateway, Neo, Elevate, Sweet Water Villas, Trendy, Aspire) + `Vrindavan Heights` (removed invalid Citizen Towers).
    - `Magarpatta`: Restricts suggestions to Magarpatta residential societies (Jasminium, Cosmos, Laburnum Park, Heliconia 1/2, Sylvania, Trillium, Roystonea, Zinnia), Cybercity & Towers 1–12, Destination Centre, Kumar Prospera, and Marvel Fuego (City Centre & Mega Centre excluded).
    - `Kirtane Baug`: Konark Icon, Kumar Paradise.
    - `DP Road`: 47 East.
    - `Bhosale Nagar`: Amar Ornate.
    - Unselected / Other Areas: Falls back to full canonical search pool.
- **Cybercity Towers 1–12 Dropdown & Alias Support (CODE_VERSION 35.50 / APP_VERSION v26.09.08.04)**
  - **All 12 Cybercity Towers in Autocomplete:** Added `Cybercity Tower 1` through `Cybercity Tower 12` explicitly to `CANONICAL_SOCIETIES` in `docs/order.html`.
  - **Backend Tower Preservation:** Updated `_normSocietyKey` in `02_Orders_Menu.gs` to preserve the specific tower key (`cybercitytower1`..`cybercitytower12`) before falling into the generic `*cybercity` contains rule, and added all 12 tower display titles to `DISPLAY_TITLES`.
  - **Alias Seeder:** Added all 12 towers to `seedCanonicalSocietyAliases`.
- **Customer Address Standardization & Society Autocomplete (CODE_VERSION 35.49 / APP_VERSION v26.09.08.03)**
  - **Type 2+ Letters Society Autocomplete Dropdown:** Replaced native browser datalist (which aggressively popped open all 25 options on empty click with unstyled OS box) with a sleek custom autocomplete dropdown (`initSocietyAutocomplete` in `docs/order.html`). Requires users to type at least 2 characters before suggesting, highlights matching letters in bold brand orange (`#c2410c`), prioritizes prefix matches, and fully supports arrow key navigation, click/tap selection, and auto-closing on blur or click-outside.
  - **Auto-Canonicalization on Upsert:** `_upsertCustomer` automatically canonicalizes customer `profile.society` and `Meal_Addresses` JSON blob using `_getCanonicalSocietyDisplay`.
  - **Canonical Alias Seeder & Standardization Tool:** Added `seedCanonicalSocietyAliases(commit)` in `02_Orders_Menu.gs` to populate alias rules (including `Heliconia 1` vs `Heliconia 2` phase mapping and typo variants). Added `standardizeCustomerAddresses(commit)` in `04_Reports_Misc.gs` to extract embedded flat/wing/floor numbers from society, canonicalize names, update `Meal_Addresses`, and create automated backup tab `SK_Customers_AddrBackup_<ts>`.
- **Flat Normalization Parity Across Dashboard & Delivery Engine (CODE_VERSION 35.48)**
  - Synchronized aggressive numeric flat extraction in `_getAdminDataUncached` (`03_Admin_Kitchen.gs`) with `_countActiveMealOrders` (`02_Orders_Menu.gs`) so trailing wing letters in Flat (e.g. "601,P" -> 601) collapse identically in admin dashboard.
- **Society Typo Normalization + Magarpatta Tower Grouping (CODE_VERSION 35.47)**
  - **Typo-Resilient Society Aliases:** Added built-in fallback rules in `_normSocietyKey` (`02_Orders_Menu.gs`) for persistent customer misspellings: `labrunum`/`labranum`/`luburnum`/`lumburnum`/`labournam` → `laburnumpark`; exact `cosmo` → `cosmos`. These bypass the alias sheet's `*laburnum` contains rule which fails on character transpositions.
  - **Magarpatta Cybercity Tower 1–12 Grouping:** All orders at the same physical tower building now collapse to ONE delivery slot (driver delivers to one gate). Regex `/tower\s*(\d{1,2})(?!\d)/i` extracts tower number from combined Society+Wing+Flat+Area fields. Amanora township excluded (towers 18+). Applied in both `_countActiveMealOrders` (`02_Orders_Menu.gs`) and `_getAdminDataUncached` (`03_Admin_Kitchen.gs`). Key format: `mpt|N`.
- **Momstory Hospital Delivery Slot Exemption (CODE_VERSION 35.46 / APP_VERSION v26.09.08.01)**
  - **Zero Delivery Slot Consumption:** Orders for Sahyadri Momstory Hospital (`"momstory"` in address, flat, society, or landmark) are dropped at the basement desk of the adjacent building, requiring 0 delivery transit effort.
  - **Cap Exemption & Non-Blocking:** Synchronized across backend (`_countActiveMealOrders`, `_submitOrderInternal` cap guard in `02_Orders_Menu.gs`), admin dashboard stats (`_getAdminDataUncached` in `03_Admin_Kitchen.gs`), and customer frontend (`_mealKeepsDeliveryAtCap` in `docs/order.html` & `docs/Liviano-Serio.html`).
  - **Kitchen Prep Retained:** Items and food quantities continue to count normally toward kitchen prep totals, labels, and driver packaging.
- **Recovery Tool Hardening & Router Dispatch Support (CODE_VERSION 35.45)**
  - **Dual Action Detection (`_action` & `action`):** `doPost` in `Code.gs` now parses `body._action || body.action || ""` ensuring seamless routing for payloads using either naming convention.
  - **Explicit Payload Validation:** Replaced generic "Unknown action" fall-through with explicit error descriptions (e.g. *"No orders found in payload for submitOrder"*) and informative guidance if called via GET.
  - **Bulk Plan Recovery Support:** Added full support for recovering weekly, 15-day, and monthly bulk plans from `SK_Order_Log` stash rows (`stash.bulk`) via `submitBulkOrder`.
  - **Instant PIN Verification:** Switched admin gate on `recovery.html` to lightweight `verifyAdminPin` endpoint and attaches verified `pin` directly to recovery payloads.
- **Delivery Slot Status & Attribution on Admin Orders Tab (CODE_VERSION 35.51 / ADMIN_VERSION v26.09.08.08)**
  - **Authoritative Slot Attribution in `getOrderSummary`:** Enriched backend order summary with real-time delivery slot attribution matching `_countActiveMealOrders`: identifies whether each order takes a primary delivery slot (`slotType: "slot"`), piggybacks on an existing stop (`slotType: "shared"`), or is slot-exempt (`slotType: "exempt"`).
  - **Shared Slot Context:** Identifies exact sharing reasons (e.g. `Same Flat w/ Ankit Bansal`, `Cybercity Tower 11 w/ Nitin Jadhav`, `Same Customer`, `Enkin Batch`, `IA Corporate`).
  - **Exempt Reasons:** Identifies exact exemption reasons (`Self Pickup`, `Porter Courier`, `Metapercept`, `Momstory Desk Drop`, `Shree Laxmi Vihar Home Base`, `VIP Customer`, `Liviano-Serio`).
  - **Admin Orders Tab UI:** Displayed in `docs/Admin/vault_admin.html` with color-coded badges next to the Area chip (`🟢 Slot #N`, `🔄 Shared`, `⚪ Exempt`), delivery slot totals in meal headers (e.g., `🌅 Breakfast (9 delivery slots • 11 orders)`), and instant search filtering via search input.
- **Admin Wallet Debit & Negative Balance Provision (CODE_VERSION 35.74 / APP_VERSION v26.09.25.01 / ADMIN_VERSION v26.09.25.01)**
  - **Negative Balance & Wallet Debit Support:** `adminCreditWallet()` in `04_Reports_Misc.gs` now accepts negative numbers (e.g. `-234`) to debit a customer's wallet. It logs the transaction as `Txn_Type: "Admin Debit"` with absolute amount, deducts the amount from wallet balance, skips `_autoSettlePendingOrders` (debits never auto-settle pending orders), and returns an informative confirmation message (`₹234 debited from <phone>. New balance: ₹<bal>`).
  - **Ledger & Balance Math Hardening:** `_calculateWalletBalance()` in `02_Orders_Menu.gs` now includes `rType.includes("debit")` in deduction branches using `Math.abs(rAmt)`. `getWalletTransactions()` returns `direction: "debit"` when `rAmt < 0` or debit type, preventing broken `+₹-138` displays on historical negative rows.
  - **Admin Panel UI (`docs/Admin/vault_admin.html`):** Removed `min="1"` limitation from `#wcAmount`, added `step="any"` and hint `(use - to debit)`, updated validation in `adminAddWalletCredit()` to allow any non-zero amount, and updated status indicators to show debit vs credit styling.
  - **Frontend Transaction Modal Sync:** Added `"admin debit"` (`🔻`) to `TYPE_LABEL` in `docs/order.html` and `docs/Liviano-Serio.html`.
- **Delivery Route Ranking Optimization (CODE_VERSION 35.73 / APP_VERSION v26.09.24.02)**
  - **Confidence-Weighted Ranking:** `buildDeliveryRoute()` in `03_Admin_Kitchen.gs` now uses a blended position formula: `blended = confidence × median + (1 − confidence) × 0.5` where `confidence = min(samples / CONFIDENCE_THRESHOLD, 1.0)` and `CONFIDENCE_THRESHOLD = 5`. Societies with few data points regress toward mid-route instead of dominating top/bottom positions (fixes e.g. Advocate Jadhav with 1 sample at position 0 being ranked #3).
  - **Canonical Society Display Names:** Route tab society names now resolve through `_getCanonicalSocietyDisplay()` → `DISPLAY_TITLES` map first, merging duplicates like "Grevillea"/"Grevillia" into a single canonical row. Falls back to most-used raw spelling only for unmapped societies.
  - **Self-Pickup Exclusion:** Filters out `selfpickup` / `self pickup` entries from route tabs since they are not delivery stops.
  - **Applies to All Meals:** Changes apply to Breakfast, Lunch, and Dinner route tabs via the existing `ROUTE_MEALS.forEach()` loop.
- **Metapercept Slot-Free Exemption (CODE_VERSION 35.72 / APP_VERSION v26.09.24.01)**
  - **Zero Delivery Slot Consumption:** Orders for Metapercept (Phone `7517913755`, customer name `Metapercept`, or address containing `metapercept`) are slot-free, consuming 0 delivery slots towards the daily kitchen delivery cap.
  - **Admin Orders Tab Attribution:** `getOrderSummary` in `03_Admin_Kitchen.gs` attributes `slotType: "exempt"` with `slotReason: "Metapercept"`, rendering as `⚪ Metapercept` badge instead of `🟢 Slot #N`.
  - **Cap Exemption & Non-Blocking:** Synchronized across backend (`_countActiveMealOrders` and `_submitOrderInternal` cap guard in `02_Orders_Menu.gs`), admin dashboard stats (`_getAdminDataUncached` in `03_Admin_Kitchen.gs`), and customer frontend (`_mealKeepsDeliveryAtCap` in `docs/order.html` & `docs/Liviano-Serio.html`).
  - **Kitchen Prep Retained:** Items and food quantities continue to count normally toward kitchen prep totals, labels, and driver packaging.
- **Admin Customer Order Placement Rates Synchronized with v35.85/v35.86 Schedule (ADMIN_VERSION v26.10.12.02)**
  - **Flat Rate Schedule Alignment:** Updated `GLOBAL_STAPLE_PRICES` and `staplePriceV2` in `docs/Admin/vault_admin.html` to official post-surcharge flat rates: Chapati ₹11, Without Oil Chapati ₹10, Phulka ₹9, Ghee Phulka ₹13, Jowar Bhakri ₹25, Bajra Bhakri ₹22, Dry Sabji Mini ₹26, Dry Sabji Full ₹52, Curry Sabji Mini ₹26, Curry Sabji Full ₹52, Dal ₹26, Dal Fry ₹42, Rice ₹15, Salad ₹9, Curd ₹14.
  - **Breakfast & Legacy Key Rates Covered:** Added all breakfast items (Kanda Poha ₹40, Ghee Upma ₹45, Sabudana Khichdi ₹48, Sheera ₹55, Thalipeeth ₹55, Aloo Paratha ₹55, Paneer Paratha ₹85, Palak/Methi Paratha ₹45, Chutneys ₹24/₹17, Idli ₹8, Tikhi Puri ₹11) and legacy column codes (`L_CHAPATI`, `D_CHAPATI`, `L_DAL`, `L_DRY_MINI`, `B_CURD`, etc.) directly into `GLOBAL_STAPLE_PRICES`.
  - **Unified `_getItemPrice(key)` Helper:** Implemented `_getItemPrice` across all order placement surfaces, resolving price lookups sequentially via `GLOBAL_STAPLE_PRICES`, `S.bfMaster`/`S.sabjiMaster`, and `_fallbackSabjiV2` (₹52 Full / ₹26 Mini).
  - **Transparent UI & Calculation:** `_calcSubtotal`, `_getAvailableItemsForMeal`, `sQuickEditModal` item rows & dropdown, and `renderBulkMealPanels` item rows & Add Item dropdowns now display accurate `(₹X each)` rates and compute correct subtotals for both single and bulk admin placements.
- **Admin Order Placement for 0-Order Customers, Direct B/L/D Orders & 7/15/30-Day Bulk Presets (CODE_VERSION 35.89 / ADMIN_VERSION v26.10.12.01)**
  - **0-Order Customers Visibility & Management:** `getCustomerList` in `04_Reports_Misc.gs` now surfaces all registered customers from `SK_Customers` regardless of their order count (even with 0 previous orders), retaining full address profiles (Wing, Flat, Floor, Society, Area, Landmark, Delivery Point, Maps). `getCustomerHistory` safely falls back to `SK_Customers` profile when orders array is empty. Added `adminAddCustomer` endpoint in `Code.gs` (accessible via GET/POST with admin PIN) to register new accounts directly from the admin panel.
  - **Quick Add Customer UI in Admin:** Added `➕ New Customer` modal in `docs/Admin/vault_admin.html` with full name, phone, area, society, wing, flat, landmark, and On-Account authorization. Search bar automatically displays a 1-click shortcut button (`➕ Add New Customer (phone)`) when no matching customer is found for a 10-digit number.
  - **Direct Single Order Placement (No Favorite Required):** In customer detail view, added direct 1-tap order placement buttons (`🍳 Place Breakfast`, `🍲 Place Lunch`, `🍛 Place Dinner`) that open an enhanced `sQuickEditModal` allowing date selection, item customization with live rates, payment method selection (`On Account`, `Wallet`, `Paid`, `Pending`), and an optional checkbox to save the configuration as a customer favorite.
  - **Upgraded Bulk Order Tool with 7/15/30-Day Presets:** Overhauled the bulk placement interface with quick working-day duration presets (`📅 Next 7 Working Days`, `📅 Next 15 Working Days`, `📅 Next 30 Working Days`, `🧹 Clear Dates`) that intelligently skip Sundays and kitchen-closed dates. Built-in interactive meal panels allow direct configuration of Breakfast, Lunch, and Dinner items independent of saved favorites (with an optional helper to load from existing favorites). Supports custom payment method selection and 1-tap bulk order submission with canonical `orders` payload structure.
  - **Zero-Order Customer State:** Clean fallback state in order history when viewing 0-order accounts, replacing empty tables with helpful quick-order instructions.
- **Admin Bulk Order Presets & Discount Parity with Customer Order Page (CODE_VERSION 35.90 / ADMIN_VERSION v26.10.12.03)**
  - **Working Days Calculation (Excluding Sundays & Kitchen Closures):**
    - 7 Days preset selects **6 working days** (1 week, Sundays excluded).
    - 15 Days preset selects **13 working days** (~2 weeks, Sundays excluded).
    - 30 Days preset selects **26 working days** (~1 month, Sundays excluded).
    - Presets honor any dates marked as kitchen-closed in admin and skip them automatically.
  - **Bulk Discount Parity:**
    - Standard customer order page bulk discount structure is now strictly mirrored in the admin Bulk Order Multi-Placement tool:
      - 6 to 12 working days: **5% off**
      - 13 to 25 working days: **7.5% off**
      - 26+ working days: **10% off**
    - Live summary strip displays gross food subtotal, strikethrough price, discount amount saved in a green badge, and discounted net payable.
    - Added an optional manual bulk discount override select (`Auto (by working days)`, `7.5% (15-day equivalent)`, `5% (7-day equivalent)`, `10% (30-day equivalent)`, `No bulk discount (0%)`).
  - **Backend Accounting & Storage (`submitOrder` in `02_Orders_Menu.gs`):**
    - `submitOrder` now respects `meal.discount` and `body.bulk_rate` overrides via `explicitDisc = Math.round(Number(meal.discount))`.
    - Correctly calculates `discAmt = Math.max(explicitDisc, getDisc(sub))` and `Net_Total = Food_Subtotal - discAmt`.
    - Stamps `Bulk_Plan`, `Bulk_Clawback` (the discount amount for clawback protection), and `Source = "Bulk"` into `SK_Orders`.
- **Food Clarity, Nutrition Transparency, Volume vs Weight & Oils (CODE_VERSION 35.71 / APP_VERSION v26.09.16.08)**
  - **1-Tap Food Clarity Across 45+ Catalog Items:** Interactive nutritional and ingredient modal deployed across all 45+ items (Breakfast, Breads, Dry Sabjis, Curry Sabjis, Dal, Rice, Extras) on `docs/order.html` and `docs/Liviano-Serio.html`. Displays approximate calories, protein, carbs, fats, fiber, complete ingredient list, chef kitchen notes, and dietary tags.
  - **Portion & Container Sizing Clarity (Volume vs Weight):** Explicitly calibrated that 100ml (Mini) and 250ml (Full) sabji portions and 200ml dal portions represent food-grade container liquid volumetric capacity (water equivalent); physical weight in grams fluctuates naturally depending on vegetable density and gravy style. Phulka and Ghee Phulka dimensions standardized to 5–5.5 inches diameter.
  - **Cooking Standards & Oil Transparency:** Refined Groundnut Oil for sabjis, Sunflower Oil for chapatis/parathas/frying, Pure Cow Ghee for ghee phulkas and breakfast, Zero Oil for diet items.
  - **Omnichannel Sync:** Synced across `Backend/business.json`, `BUSINESS_CONTEXT` (`00_Config.gs`), `buildSystemPrompt` (`04_Reports_Misc.gs`), `docs/order-chat.js`, Guides & FAQs in `docs/order.html` and `docs/Liviano-Serio.html`, and FAQ accordion + JSON-LD structured data in `docs/index.html`.
- **Revert Payment to Default Popup Window (APP_VERSION v26.10.27.03)**
  - Reverted payment flow across `hdfc_initiatePayment`, `_hdfcGatewayTopup`, and `bulk_pay` in `docs/order.html` and `docs/Liviano-Serio.html` back to the default popup window (`window.open('about:blank', ...)` with `svaadh_hdfc_popup_active` relay listener). Preserved battle-tested Android / desktop popup behavior.
- **iOS Safari & Mobile Optimization: Server Timeout & Button Loading Fixes (APP_VERSION v26.10.27.02 / v26.10.27.03, SW svaadh-cache-v4)**
  - **1. 'Safari could not open the page because server stopped responding' Fix:**
    - In `docs/sw.js`, stopped intercepting HTML page navigation requests (`if (event.request.mode === 'navigate') return;`). Intercepting navigations in WebKit previously caused fatal connection aborts whenever redirected (HTTP -> HTTPS, non-www -> www) or on slow cellular data. Browsers now navigate natively using standard HTTP/ETag revalidation.
    - Bumped Service Worker cache to `svaadh-cache-v4`, evicting older caches, and added `reg.update()` on page load to force immediate worker update across Safari browsers.
  - **3. Buttons Don't Load / Unresponsive Next Button Fix:**
    - **Safe Area Insets & GPU Compositing:** Added `viewport-fit=cover` to `<meta name="viewport">` and updated `.bottom-nav` with `padding-bottom: max(12px, calc(12px + env(safe-area-inset-bottom)))` and GPU compositing (`transform: translateZ(0)`). This prevents the iOS Safari bottom floating URL bar and Home Indicator bar from covering or intercepting taps on `btnNext`, and prevents fixed-bar repaint disappearing glitches after keyboard dismissal.
    - **Tap Response:** Added `touch-action: manipulation` and `-webkit-tap-highlight-color: transparent` to `.btn` to remove the 300ms iOS Safari tap delay.
    - **Cleaned Corrupted Block in `lookupCustomer`:** Removed duplicate review badge code and dangling syntax error (`} "grayscale(100%)";`) in `docs/order.html`.
    - **DOM Attribute Cleanup:** Ensured `delete btn.dataset.locked; btn.removeAttribute('data-locked');` cleanly clears disabled styling and lock state.
    - **Safari Private Browsing Resilience:** Wrapped bare `localStorage.setItem` and `sessionStorage.setItem` calls in try/catch across `docs/order.html` and `docs/Liviano-Serio.html` to eliminate unhandled `QuotaExceededError` crashes.
    - Applied identically to both main storefront (`docs/order.html`) and Liviano-Serio storefront (`docs/Liviano-Serio.html`).
- **Monthly On-Account Payment Deadline Moved to 3rd of the Month (CODE_VERSION 36.14, APP_VERSION v26.10.27.01)**
  - **Payment Deadline Shift:**
    - Shifted the monthly on-account billing payment deadline from the 5th to the 3rd of the month (`now.getDate() >= 3` in `getOnAccountBill` in `04_Reports_Misc.gs`).
    - **1st & 2nd of Month:** Bill is presented with a polite, skippable reminder ("Remind me later"), allowing customers to place orders.
    - **3rd of Month & Onwards:** Becomes a mandatory hard block (`isOverdue = true`). The "Remind me later" option is removed, and order submission (`submitOrder` & `submitBulkOrder`) strictly blocks until previous month's dues are settled via gateway or marked paid by admin.
    - Synchronized across backend `04_Reports_Misc.gs`, `02_Orders_Menu.gs`, `06_Bulk_Orders.gs`, and frontend `docs/order.html` and `docs/Liviano-Serio.html`.
- **Kitchen Page Revert 5-Min Silent Reload & Label Generation Fix (KITCHEN_VERSION v26.10.27.01)**
  - **Reverted 5-Minute Silent Auto-Refresh:**
    - Returned startAutoRefresh() to calling standard loadKitchen() with active loading feedback (sLoading), ensuring kitchen staff clearly sees refresh status and is never stuck on silent network drops.
    - Removed sk_kitchen_cache warm start from auto-login (verifyPin) and added boot cache eviction to prevent stale order counts on shift transitions.
  - **Fixed Bulk Label Generation (generateBulkLabels):**
    - Removed flawed in-memory shortcut that read raw _lastData.orders (which caused 'undefined' customer names and blank meal item summaries).
    - Restored direct call to getLabelOrders endpoint, ensuring all labels correctly render customer name (o.name), delivery area (o.area), kitchen special notes (o.notes), and complete bilingual item summaries (getBulkItemSummary).
- **Vault Admin Customer Tab & Customer Detail Ultra-Fast Speed Optimization (CODE_VERSION 36.13, ADMIN_VERSION v26.10.26.02)**
  - **Core Problem Solved:**
    - Previously, opening the Customers tab (getCustomerList) and clicking individual customer cards (getCustomerHistory) both called getOrdersInRangeWithArchive('2024-01-01', today).
    - This crawled Google Drive and sequentially opened 34 archive spreadsheets via SpreadsheetApp.openById(...), taking > 60 seconds and causing HTTP timeouts (504 Gateway / read operation timed out).
  - **Backend Optimizations (04_Reports_Misc.gs & Code.gs):**
    - **Chunked CacheService (_putChunkedCache, _getChunkedCache, _clearChunkedCache):** Chunks data into 90KB segments to safely work within Google Apps Script's 100KB per-key limit.
    - **Fast getCustomerList(force):** Directly queries active live sheets (SK_Orders + LS_Orders in master spreadsheet) and SK_Customers in ~1.5s (down from >60s!). Caches customer list in chunked cache for 15 minutes, serving repeat requests in ~30ms.
    - **Fast getCustomerHistory(phone, force):** Scans live SK_Orders and LS_Orders directly (~0.8s), only searching recent archives if customer's registration date strictly predates live orders window, bounded to at most 3 latest archive files (_readArchivedOrdersForPhone). Caches per-customer history in script cache for 10 minutes.
    - **Cache Invalidation:** Automatically invalidates admin_cust_list and cust_hist_<phone> when mutating customer profiles via toggleFnF, toggleFeeExempt, and adminAddCustomer.
  - **Frontend Instant Load & Optimistic Preview (docs/Admin/vault_admin.html):**
    - **0ms Warm Start on Frame 1:** loadCustomers() synchronously reads localStorage key sk_admin_cust_cache on cold start, rendering customer list immediately on frame 1 without a blocking spinner, while silently synchronizing fresh updates in the background.
    - **Hover Prefetch (prefetchCustomerDetail):** Tying onmouseenter='prefetchCustomerDetail(phone)' to customer cards initiates background fetch during the natural ~200-400ms mouse hover before clicking, enabling instant 0ms card expansion.
    - **Optimistic Detail Preview:** When a customer card is clicked, renders an instant 0ms optimistic header with Name, Phone, Area, VIP chips, and spent stats directly from _custData while order history loads.
    - **1-Click Force Refresh:** Refined top Refresh button to pass force=true, bypassing all local and server caches when real-time sheet sync is desired.
- **Liviano-Serio (LS) Performance Parity & Amazon-Style Direct Landing (CODE_VERSION 36.12, APP_VERSION v26.10.26.02)**
  - **Zero-Latency Direct Landing on Step 3 (Calendar / Page 3 in `docs/Liviano-Serio.html`):**
    - Returning logged-in customers with saved credentials and address land directly on Select Dates (Page 3) on frame 1 in 0ms via synchronous local profile restore (`sk_profile_ls` / `sk_profile`), completely bypassing Phone (Page 1) and Address (Page 2) with zero flashing or blocking spinners.
    - Background session verification runs silently (`lookupCustomer({ silent: true })`) without intrusive loaders, keeping wallet balance and server notices up-to-date.
    - Step 1 address saves immediately update local cache, and `logoutCustomer()` cleanly removes cached credentials and profiles.
  - **1A: Speculative Menu Prefetch on Calendar Date Tap (`toggleDate` in `docs/Liviano-Serio.html`):**
    - Tapping/selecting any date on Step 3 immediately fires `_prefetchMenuForDate(ds)` with `{ silent: true }` and `&storefront=LS`.
    - Tracks in-flight promises via `_menuPrefetchInFlight[ds]` so that Step 4 (Meals) opens in 0ms with zero wait.
  - **1B: Fast Meal Screen Loading (`loadMealScreen` in `docs/Liviano-Serio.html`):**
    - Pre-initializes `S.orders[date]` and awaits any in-flight speculative prefetches before rendering meal content.
  - **1C: Background Prefetch of Combined Day Totals (`_prefetchDayTotals` in `docs/Liviano-Serio.html`):**
    - Prefetches `getDayTotalsForDates` in the background with a 60s TTL during meal customization and cart modifications (`recalcSubtotal`).
    - When customer taps "Review Order", `buildBillScreen()` consumes `_dayTotalsCache` directly in 0ms, eliminating the "Building your summary…" spinner delay.
  - **Success Screen '🏠 Go Back to Home' CTA:**
    - Cleanly wired to `resetForAnotherOrder()`, resetting cart state and returning customers directly to Page 3 (Select Dates), while properly redirecting to `Liviano-Serio.html` if returning from payment gateways.
- **Success Page 'Go Back to Home' CTA (CODE_VERSION 36.11, APP_VERSION v26.10.26.07 / v26.10.26.01)**
  - **Clarity & Friction Reduction (`docs/order.html` & `docs/Liviano-Serio.html`):**
    - Replaced confusing `+ Place Another Order` button on the order confirmation screen with a clear, welcoming `🏠 Go Back to Home` action.
    - Prevents customer hesitation or doubt about whether their initial order went through successfully.
  - **Subtle Visual Highlighting:**
    - Upgraded from a plain white outlined button to a soft, refined mint-green gradient background (`linear-gradient(135deg, #f0fdf4, #dcfce7)`), crisp emerald border (`1.5px solid #16a34a`), deep forest-green typography (`#15803d`), gentle drop shadow (`box-shadow: 0 3px 12px rgba(22,163,74,0.16)`), and interactive hover elevation.
  - **Direct Page 3 Return:**
    - Clicking smoothly wipes placed cart state (`_clearCart()`) and returns customers straight to Page 3 (Calendar / Select Dates, `S.step = 2`), matching the standard Amazon-style home view for logged-in users.
- **Operations Portals Speed Boost: Kitchen, Driver & Admin (CODE_VERSION 36.10, ADMIN_VERSION v26.10.26.01, KITCHEN_VERSION v26.10.26.01, DRIVER_VERSION v26.10.26.01)**
  - **Kitchen Operations Portal (`docs/Admin/kitchen.html`):**
    - Silent background 5-minute auto-refresh: replaced blocking full-screen `sLoading` overlay with silent in-place DOM updates (`loadKitchen(true)`), eliminating tablet screen freezes while cooks and packers work.
    - 0ms Warm Start on Auto-login: cached last loaded kitchen summary in `localStorage` (`sk_kitchen_cache`) to render daily prep counts on frame 1 in 0ms, verifying and updating silently in the background.
    - Fast In-Memory Label Generation: `generateBulkLabels()` immediately renders label preview from in-memory orders if already loaded for that date, bypassing redundant network roundtrips.
  - **Driver Delivery Portal (`docs/Admin/driver.html`):**
    - 0ms Warm Start on Auto-login: cached today's delivery drops in `localStorage` (`sk_driver_orders_cache`) to immediately surface the driver's drop list upon opening on mobile.
    - Route Caching (12-hour TTL): cached learned route (`_deliveryRoute`) in `localStorage` (`sk_driver_route_cache`), eliminating redundant network calls for `getDeliveryRoute` on every date change or refresh.
    - Optimistic UI Delivery Actions: visual completion on delivery tap in 0ms without UI stalls in spotty mobile signal areas.
  - **Vault Admin Portal (`docs/Admin/vault_admin.html`):**
    - Boot Deduplication: reused `S.defaultCaps` from the `getAdminData` login payload in `loadDefaultCaps()`, eliminating a duplicate network request, and parallelized cutoffs and caps initialization via `Promise.all`.
    - Staggered Background Preloading: sequenced background preloading tasks (Orders -> Payments -> Customers -> Packaging -> Reviews) with staggered delays, preventing Google Apps Script execution thread contention at startup.
    - In-Memory Customer Detail Cache: added `_custDetailCache[phone]` (5m TTL) in `loadCustomerDetail()`, opening previously inspected customer records in 0ms without spinners.
    - In-Memory Orders Date Cache: added `_orderSummaryCache[date]` (60s TTL) in `loadOrderSummary()`, enabling instant 0ms flipping between Today, Yesterday, and Tomorrow.
    - In-Memory Analytics Range Cache: added `_analyticsCache[from_to]` (5m TTL) in `loadAnalytics()`, making date preset switches (7 Days, 14 Days, This Month) instant (0ms).
    - Session PIN Restore: persisted verified PIN in `sessionStorage` (`sk-admin-pin`), preventing lockouts and re-typing on browser refresh.
- **Order Flow Speed Boost: Speculative Prefetch & Concurrency (CODE_VERSION 36.09, APP_VERSION v26.10.26.06)**
  - **1A: Speculative Menu Prefetch on Calendar Date Tap (`toggleDate` in `docs/order.html`):**
    - When a customer selects or toggles any date on Step 3 (Calendar), `_prefetchMenuForDate(ds)` immediately fires in the background with `{ silent: true }`.
    - Tracks in-flight promises via `_menuPrefetchInFlight[ds]` to eliminate duplicate calls while customer browses the calendar.
    - By the time the customer taps "Continue", the menu for the selected date(s) is already cached in `S.menuCache`, opening Step 4 (Meals) in 0ms.
  - **1B: Parallelize `getMenuBatch` and `checkActiveBreakfastStops` (`loadMealScreen` in `docs/order.html`):**
    - Instead of sequentially awaiting `getMenuBatch` followed by `checkActiveBreakfastStops()`, both are parallelized concurrently via `Promise.all([menuLoadPromise, bfCheckPromise])`.
    - Pre-initializes `S.orders[date]` first so meal addresses are ready for flat reachability verification immediately.
    - Cuts Step 4 load latency by 1.5s - 2s in cold conditions, and resolves in 0ms when prefetched.
  - **1C: Background Prefetch of Combined Day Totals (`_prefetchDayTotals` in `docs/order.html`):**
    - As soon as the customer lands on Step 4 (Meals), `_prefetchDayTotals()` speculatively requests `getDayTotalsForDates` in the background for all selected dates.
    - Subsequent item quantity modifications keep the prefetch warm in memory (`_dayTotalsCache`).
    - When the customer taps "Review Order", `buildBillScreen()` immediately renders Step 5 (Bill & Pay) in 0ms without any loading spinner.
- **Amazon-Style Instant Auto-Login & Preload Directly to Calendar (CODE_VERSION 36.08, APP_VERSION v26.10.26.05)**
  - **Zero-Latency Direct Landing on Step 3 (Calendar):** Returning customers with saved login credentials and profile address bypass Phone (Page 1) and Details (Page 2) entirely. On `DOMContentLoaded`, the cached profile (`sk_profile`) is restored synchronously, setting `S.step = 2` on frame 1 in 0ms without screen flashing or blocking loaders.
  - **Silent Background Verification:** `lookupCustomer({ silent: true })` checks PIN validity and syncs live wallet balance and notices quietly in the background without interrupting the customer.
  - **Cache Parity on Edit & Logout:** Step 1 address saves update `sk_profile` immediately, while `logoutCustomer()` cleanly removes cached credentials and profile to ensure safe session separation.
- **Streamlined Delivery Cap & Charge Nullification on Restricted Meals (CODE_VERSION 36.07, APP_VERSION v26.10.26.04)**
  - **Clean Header & Unmodified Cart Display:** Removed premature `Delivery full (Pickup/Porter only)` subtitle from the meal card in `docs/order.html`. The meal header displays the standard order cutoff timer (e.g. `⏰ Order by 4:00 PM`), and the cart shows standard charges for the entered address as usual.
  - **Accurate Checkout Modal & Charge Nullification:** When the customer taps Pay / Review & Pay, the standard delivery cap overflow dialog (`_deliveryFullDialog`) appears. Choosing `[ 📦 Self Pickup (Free) ]` or `[ 🛵 Order & book Porter myself ]` immediately nullifies both the Delivery Charge and Small Order Fee, updating the bill to reflect only the food items before confirming payment.
- **Unified 'Except Bhosale/Triveni' with Standard Delivery Cap Overflow (CODE_VERSION 36.06, APP_VERSION v26.10.26.03)**
  - **Identical Behavior to Normal Delivery Cap (`getMealAvailability`, `renderMealContent`, `_soldOutDeliveryMealsInCart` in `docs/order.html`):** Removed the inline locked meal card so meal selection remains completely open on Step 4. Distant delivery areas show `Delivery full (Pickup/Porter only)` in red in the meal header.
  - **Seamless Checkout Modal (`_deliveryFullDialog` in `docs/order.html`):** At checkout, distant delivery orders trigger the standard `_deliveryFullDialog` modal offering `[ 📦 Self Pickup (Free) ]` and `[ 🛵 Order & book Porter myself ]`. Automatically switches fulfillment mode, waives delivery charges, updates the bill, and permits checkout without requiring the user to manually change addresses on Step 1.
  - **Local Area Protection:** Customers in Bhosale Nagar and Triveni Nagar (and existing Pickup / Porter selections) continue to receive standard doorstep delivery unaffected.
- **Accessible Today Calendar on Restricted Meals & Delivery Limit Reached UI (CODE_VERSION 36.05, APP_VERSION v26.10.26.01)**
  - **Unblocked Today on Calendar for Restricted Meals (`renderCalendar` & `getMealAvailability` in `docs/order.html`):** Setting a meal to "Except Bhosale/Triveni" (`orders_closed: "restricted"`) combined with past Breakfast/Lunch cutoffs previously caused `allCutoffPassed` to falsely evaluate to `true` on today's date for customers with profile addresses outside Bhosale/Triveni. Calendar `allCutoffPassed` now strictly checks time cutoffs (`avail.timeAvail`), ensuring today remains 100% accessible whenever any meal's cutoff time is open.
  - **Delivery Limit Reached Messaging:** Replaced generic `🔒 Not Accepting Orders` / `Orders for [Meal] are not available on this date` with clear, informative messaging: `🚚🚫 Delivery Limit Reached — [Meal] delivery order is closed as the delivery limit has been reached for your area`.
  - **Live Header Status & 1-Tap Self Pickup Switch:** Live countdown under the meal header now prominently displays `Delivery limit reached` in red (`#c0392b`), highlights that Self Pickup / Porter / Bhosale Nagar / Triveni Nagar remain open, and provides a direct 1-tap `Change to Self Pickup 📦` button to immediately unlock the meal.
- **Robust Flat & Wing Address Parsing for Delivery Slots (CODE_VERSION 36.04)**
  - **Embedded Wing & Flat Extraction (`_parseWingAndFlat` in `02_Orders_Menu.gs`):** Introduced a centralized, robust address parsing function that extracts wing prefixes embedded inside flat strings (e.g. `G1-403` -> Wing `g1`, Flat `403`; `F1 201` -> Wing `f1`, Flat `201`; `A-502` -> Wing `a`, Flat `502`; `601, P` -> Wing `p`, Flat `601`).
  - **Redundant Society Strip:** Cleanly removes society names repeated in the wing field (e.g. `Jasminium Socity` vs `Jasminium`) without stripping valid 1-letter wings or suffixes (e.g. `Cosmos M` -> `m`).
  - **Eliminated False Slot Merging:** Fixed critical bug where naive `match(/\d+/)` regex extracted the first number in `G1-403` and `F1 201` as `1`, causing different customers in different wings and flats (e.g. Nitin Jadhav in G1-403 and Vaishnavi Dalvi in F1-201 at Jasminium) to share `addr||1|jasminium` and falsely merge into a single delivery slot (`Shared: Flat 1 with Nitin Jadhav`).
  - **Synchronized Across System:** Replaced naive regex across `_makeAddrKey`, `_countActiveMealOrders` (`02_Orders_Menu.gs`), `_getAdminDataUncached`, and `getOrderSummary` (`03_Admin_Kitchen.gs`).
- **Safe Cancellation of Nitin Jadhav Duplicate Orders (CODE_VERSION 36.03)**
  - **Duplicate Order Cancellation & Refund (`cancelSpecificOrdersAdmin` in `11_Hdfc_Reconciler.gs`, `Code.gs`):** Nitin Jadhav placed an 8-order duplicate booking tonight (`SK261020GDQIT31DPF`, ₹914) believing his earlier booking was cancelled. Safely cancelled and refunded all 8 duplicate orders back to original payment method without touching his 11 active retrieved orders (`SK-20261018-*`), which remain securely marked `"Paid"`.
- **Forensic Cancelled Orders Audit (CODE_VERSION 36.02)**
  - **Comprehensive Forensic Audit (`auditAllCancelledOrdersDetailed` in `11_Hdfc_Reconciler.gs`):** Deep scan of every single cancelled order in `SK_Orders` and `LS_Orders`. Verified 100% of the 73 cancelled orders across the database: 39 legitimate `SK_Refunds` records, 7 owner-confirmed cancellations for 2026-10-20 Dinner, 23 customer wallet refunds, 3 on-account cancellations, and 1 UPI pending cancellation. Guaranteed 0 unexplained anomalies remain.
- **Comprehensive Refund Audit & Spurious Sibling Order Restoration (CODE_VERSION 36.01)**
  - **Comprehensive Audit across All Customers (`revertSpuriousRefundStatuses` in `11_Hdfc_Reconciler.gs`):** Scanned every row in `SK_Orders` and `LS_Orders`. Whitelisted user-confirmed cancelled orders (Simil, Nitin, Rutuja, Ankit, Shivam, Gargi, Anuj) and legitimate `SK_Refunds` entries. Detected and restored all 89 erroneously marked multi-order sibling bookings across 6 customers (Simil Aggarwal: 53 bulk orders, Manish Awwsthi: 7 orders, Ritik Gangwar: 12 orders, Rutuja Deshmukh: 5 orders, Shivam Lal: 11 orders, Anuj Agrawal: 1 order) back to `"Paid"`. Verified Harshita Toshniwal (8554039700) all 14 orders safe and intact.
- **Strict Per-Order Submission_ID Refund Matching & Revert Spurious Statuses (CODE_VERSION 36.00)**
  - **Single-Order Match Parity (`_markOrderRefundedInOrders` in `10_Hdfc_Gateway.gs`):** In multi-meal / multi-day checkouts, multiple order rows share the same `Gateway_Order_ID`. Strict matching enforces that when `submissionId` is provided, `_markOrderRefundedInOrders` and `updateOrderStatus` match ONLY by `Submission_ID` (`rowSid === submissionId`), never updating sibling orders that share the gateway ID. Added multi-match protection guard refusing to update if an empty submission ID matches multiple gateway rows.
  - **Revert Spurious Statuses Endpoint (`revertSpuriousRefundStatuses` in `11_Hdfc_Reconciler.gs` & `Code.gs`):** Scans `SK_Orders` and `LS_Orders` for rows where `Payment_Status` was mistakenly set to `Cancelled – Refunded at ...` during reconciler sweeps without an underlying refund request in `SK_Refunds`. Reverts these sibling rows back to `Paid` while preserving legitimate single-order refunds with correct timestamps.
- **Refund Settlement Timestamp Sync to Orders & Customer View (CODE_VERSION 35.99 / APP_VERSION v26.10.20.01)**
  - **Orders Sheet Status Parity (`_markOrderRefundedInOrders` in `10_Hdfc_Gateway.gs`):** When refunds settle via gateway webhook (`REFUND_SUCCEEDED` / `ORDER_REFUNDED`), reconciler sweep (`reconcilePendingRefunds`), bulk retry (`retryQueuedRefunds`), or admin manual approvals (`markRefunded`), matching order rows in `SK_Orders` and `LS_Orders` are updated to `Cancelled – Refunded at YYYY-MM-DD HH:mm` (or `Cancelled – Refunded to Wallet at YYYY-MM-DD HH:mm`), preserving the `Cancelled` prefix for kitchen count exclusion.
  - **Automatic Reconciler Sync Pass:** In `reconcilePendingRefunds()`, added a sync pass over already-settled rows in `SK_Refunds` to update any matching order rows in `SK_Orders` and `LS_Orders` that were previously left in `Cancelled – UPI Refund Pending` or `Cancelled`.
  - **Customer Manage Orders Timestamp Display:** In `docs/order.html` and `docs/Liviano-Serio.html`, updated the Cancelled Orders card in the Manage Orders tab. It now parses the settlement timestamp and displays a human-readable confirmation (e.g., `Refund processed on Tue, 20 Oct 2026 at 1:40 PM (to your original payment method) ✅` or `Refund credited to your Svaadh Wallet on Tue, 20 Oct 2026 at 1:40 PM ✅`).
  - **On-Demand Admin Reconcile Endpoint:** Added `reconcilePendingRefunds` action to `doGet` / `doPost` in `Code.gs` for instant reconciler sweeps and settlement sync.
- **Upcoming Menu 1-Month Window, Server Caching & Mobile Gestures (CODE_VERSION 35.70 / APP_VERSION v26.09.15.02)**
  - **1-Month Window:** `getWeeklyMenu()` in `02_Orders_Menu.gs` now bounds future dates to a 30-day window (`today <= date <= today + 30d`) instead of 131 days, reducing payload size by >75%.
  - **Server-Side Cache with Invalidation:** Added `_cachedData("weekly_menu_1m_" + todayStr, 900, ...)` caching responses in Apps Script CacheService (TTL 15 min). Invalidated on `saveMenu` and `setKitchenClosed` in `03_Admin_Kitchen.gs`.
  - **Zero-Latency Client-Side Prefetch & Session Caching:** `order.html`, `Liviano-Serio.html`, and `intentamplify.html` prefetch the weekly menu 3s after boot and cache in `sessionStorage` (`svaadh_wm_1m_<ISO>`), allowing instant 0ms opens on tap.
  - **Mobile Touch Swipe Gestures & Responsive Polish:** Added touch swiping on `.wm-body` (swipe left for next day, swipe right for previous day with vertical-scroll guard) and compact mobile styles under `@media (max-width: 480px)`.
- **Upcoming Tentative Menu Modal Navigation & Knowledge Base Sync (CODE_VERSION 35.69 / APP_VERSION v26.09.15.01)**
  - **Upcoming Menu Modal Left/Right Navigation:** Users can preview up to 131 upcoming days from the 22-week perpetual cycle in `docs/order.html`, `docs/Liviano-Serio.html`, and `docs/intentamplify.html`. Added bidirectional arrow buttons (`‹` / `›`), active date tab auto-centering via `scrollIntoView`, desktop drag-to-scroll, wheel-tilt translation, and header/footer day steppers (`‹ Prev Day` / `Next Day ›`).
  - **F&F Discount Label Renamed:** Updated label from "🎉 20% Friends & Family Discount" to "🌟 Exclusive Privilege" (originally 20% off, reduced to 10% off in v35.80).
  - **Knowledge Base, Guides & FAQ Sync:** Updated `BUSINESS_CONTEXT` in `00_Config.gs` and `buildSystemPrompt` in `04_Reports_Misc.gs` to inform the AI chatbot about the 22-week cycle navigation, F&F privilege rules, and Liviano Serio storefront. Updated Guides & FAQs in `docs/order.html`, `docs/Liviano-Serio.html`, and `docs/index.html` (including Curd 50g add-on ₹13 pricing and upcoming menu preview tips).
- **Live Address Preview on Order Form (`docs/order.html` APP_VERSION v26.09.08.07)**
  - **Instant Real-Time Address Preview:** Renders an interactive live address preview card as customers type their address fields (Wing, Flat, Floor, Society, Area, Landmark, Handover instructions) in both single-address mode and per-meal mode.
  - **Natural Address Formatting:** Dropped explicit `"Wing"` and `"Flat"` labels so addresses format cleanly (e.g., `A 104, Jasminium, Magarpatta` or `3, KanchanJunga, Tupe Patil Road` or `Office 5, Cybercity Tower 12, Magarpatta`).
  - **Secondary Parameters Meta Chips:** Floor (e.g. `1st Floor`), Handover instructions (`Handover at Doorstep`), and Landmark are cleanly displayed in secondary badge chips.
  - **Reactive State Updates:** Automatically re-renders on every keystroke (`input`), dropdown change (`change`), society autocomplete suggestion selection, address mode toggle, and saved customer profile restore. Automatically hidden during Self Pickup.
- **Order Audit Hardening & Spam Prevention (CODE_VERSION 35.43 & 35.44)**
  - **36-Hour Operational Live Window:** `auditLostGatewayOrders` 10-minute live audit (`monthsBack === 0`) now checks only the last 36 hours of webhooks instead of 7 days, eliminating recurring false-positive alerts on older unrecoverable webhooks. The nightly deep audit (`monthsBack === 1`) retains the 7-day lookback.
  - **Fuzzy Header Matching & Deep Cell Scans:** Normalized header detection (`norm === "gatewayorderid" || norm === "gatewayid"`) across `ordHeader` and `missH`, plus fallback regex scanning (`/^(SK|LS)\d{6}[A-Za-z0-9]+/`) across `SK_Missed_Orders` and `Archive_Missed_Orders_YYYY` so logged/archived orders are never reported as missing.
  - **24-Hour CacheService Alert Deduplication:** Alert emails are throttled by `missed_alert_<OID>` cache key (86400s TTL), ensuring any single order ID sends at most one email alert per 24 hours even during edge-case sync delays.
  - **Authoritative Gateway Replay Guard:** Added pre-flight check in `_submitOrderInternal` (submitOrder) verifying `Gateway_Order_ID`. If active non-cancelled rows already exist for that gateway ID, returns `{ success: false, duplicate_detected: true }` and halts without writing duplicate rows.
- **Mobile-Friendly Order Recovery Tool (`docs/Admin/recovery.html`)**
  - Web UI for mobile browsers (www.svaadhkitchen.in/Admin/recovery.html) to recover missed orders from `SK_Order_Log` stash rows without Google Colab, Python, or a laptop.
  - Features: Admin PIN unlock, robust JSON healing (strips wrapping quotes, fixes `""` doubled quotes from Google Sheets exports, safely handles nested `meal_addresses`), full line-item preview, and double-run replay protection.
- **Dal Fry Admin Quick-Edit Pricing Parity (`docs/Admin/vault_admin.html` v26.09.07.01)**
  - Added Dal Fry to `GLOBAL_STAPLE_PRICES` (base ₹37, V2 = ₹40) and mapped `L_DAL_FRY`/`D_DAL_FRY` in `colKeyToDisplayName` to fix manual quick-edit fallback mispricing (was falling back to ₹24 as a generic mini sabji).
- **Society Pre-Approval Code System (MyGate / NoBrokerHood) (CODE_VERSION 35.41 / APP_VERSION v26.09.03.14)**
  - **Order-Bound Storage Architecture:** Added `MyGate_Code` as the **last column** in `SK_Orders` (`ORDERS_HEADERS` in `00_Config.gs`, index 60, col 61). Preserves 100% backward compatibility with existing sheet positions. PINs are strictly order-bound (not stored in `SK_Customers`) since gate approvals vary per order and validity dates.
  - **Batch Expansion:** `updateMyGateCode` in `02_Orders_Menu.gs` maps the PIN to all rows of the checkout session (matching by `Submission_ID`, `Gateway_Order_ID`, `Batch_ID`, or sibling rows submitted within 2 minutes for the same phone).
  - **Dynamic Time & Date Suggestions:** Pre-approval modal dynamically parses the checkout cart (`BK.cart` or `S.orders`/`S.date`) and recommends exact dates & meal intervals (e.g., *"Pre-approve From 4 Sept to 8 Sept (Breakfast, Lunch)"*).
  - **Conditional UI:** Automatically skipped if the customer did not enter a society name or ordered Self Pickup. Prominent skip button provided at the top for non-gated society residents.
  - **Driver Surface:** `docs/Admin/driver.html` via `getDriverOrders` in `03_Admin_Kitchen.gs` displays the order-specific `MyGate_Code` badge for delivery drivers.
  - **Fulfillment Detection Fix:** Fixed false-positive "Self Pickup" completion states caused by stale `S.profile.area` cache when ordering delivery in multi-address mode.
- **Stop Accepting Orders - Restricted Area Toggle (CODE_VERSION 35.22 / APP_VERSION v26.09.02.06)**
  - Added a new 3-way select dropdown in the admin dashboard under "Stop Accepting Orders".
  - States: "Open", "Closed Completely", and "Except Bhosale/Triveni".
  - When restricted, only customers with delivery addresses in Bhosale Nagar or Triveni Nagar (or who choose Self Pickup / Porter) are allowed to order. Everyone else sees the meal as "Not Accepting Orders".
  - Implemented client-side filtering in `docs/order.html` and authoritative backend validation in `02_Orders_Menu.gs` (`_ordersClosedW`).
- **Gateway Partial Refund Over-Allocation Guard (HDFC/Juspay):**
  - Clarified and verified cancellation refund constraints: HDFC/Juspay rejects refunds exceeding `total_charged - prior_refunds` with `400 Invalid request params`.
  - Same-day multi-meal cancellations across shared gateway payments must respect cumulative balance caps to avoid over-refunding beyond the transaction total.
- **Bug Fixes:**
  - Fixed live verification modal transition where an out-of-scope variable reference prevented the completion modal from rendering.
  - Removed restrictive validKeys filter in submitOrder that caused empty Items_JSON and blank item columns for Gateway (HDFC) breakfast/lunch/dinner orders (v35.21).
  - Hid Past Dues Recovery UI for On-Account customers since they do not pay upfront.
- **Features:**
  - **Friends & Family Discount (F&F):** Added a flat discount on food subtotal for privileged customers (originally 20%, updated to 10% in v35.80), controlled via an admin toggle (toggleFnF). F&F customers bypass delivery caps and do not accrue 6th-day loyalty rewards.
  - **Billing:** Hard-blocked overdue On-Account monthly users from the 5th of the month.
  - **Reporting:** Added daily End-Of-Day email report summarizing new customers and daily metrics.

## Where the deep documentation lives
- `git log` — every commit message is a full incident/design writeup. Start any investigation with `git log --oneline -15`.
- CODE_VERSION comment in 00_Config.gs — reverse-chronological changelog of every backend release.

### Duplicate Order Handling & Gateway Reconciler (CODE_VERSION 36.15 / APP_VERSION v26.10.27.04)
- **Paid Gateway & Confirmed Duplicate Order Allowance:**
  - Fixed critical bug where an intentional second identical order (same customer, date, meal, and items) paid via HDFC SmartGateway or confirmed manually was rejected or silently dropped by the duplicate guards.
  - **Backend Layer 4 Pre-flight:** In `02_Orders_Menu.gs`, exempts verified paid gateway transactions (`body.gateway_order_id && (body.payment_status === "Paid" || body.gateway_status === "CHARGED" || body.gateway_paid === true)`) and `body.confirm_duplicate === true` from pre-flight rejection.
  - **Backend In-Loop Dedup (Layers 1-3):** Namespaces `_dupKey` by `gateway_order_id` (and `request_id` for confirmed duplicates) so separate payment sessions never collide in CacheService, and restricts `_dupRow` matching so distinct gateway payments and confirmed duplicates are never skipped.
  - **Reconciler & Webhook Auto-Write:** In `11_Hdfc_Reconciler.gs` (`_buildSubmitBodyFromPending`), explicitly passes `confirm_duplicate: true` and `gateway_paid: true` when writing paid orders from the stash.
  - **Frontend:** In `docs/order.html` and `docs/Liviano-Serio.html`, passes `confirm_duplicate: true` in `hdfc_submitVerifiedOrder`. Added a clean tip above Pay buttons instructing users to tap "Allow" / "Open" if prompted by their browser for pop-ups.

### Billing & On-Account
- **Monthly Dues:** Monthly On-Account users are hard-blocked from placing new orders if it is the 3rd of the month (or later) and they have unpaid dues from previous month(s). UI shows an unskippable mandatory payment prompt.
### FAQ, Content & AI Knowledge Base Synchronization (CODE_VERSION 36.16 / APP_VERSION v26.10.28.01)
- **Monthly On-Account Settlement Deadline:** Updated from the 5th to the **3rd of the following month** across `Backend/business.json`, `docs/index.html` (FAQ and Schema), `docs/order.html` (FAQ), `docs/Liviano-Serio.html` (FAQ), `00_Config.gs` (`BUSINESS_CONTEXT`), and `04_Reports_Misc.gs` (`buildSystemPrompt`). 1st & 2nd serve as review reminders; hard-block activates on the 3rd.
- **Breakfast ₹40 Minimum Food Value:** Added ₹40 minimum food value requirement and waiver conditions (Free Delivery areas Bhosale Nagar & Triveni Nagar, Self Pickup, or if an active breakfast delivery is already scheduled to that exact flat address) to `Backend/business.json`, `docs/index.html` schema and FAQ, and `docs/order.html`.
- **Pricing & Menu Corrections:**
  - `docs/index.html`: Hero card updated to `(₹40–₹85)` and Curd `₹14` (was `(₹35–₹70)` and `₹13`). Typical meal calculation corrected to `₹115` (was `₹105`).
  - `docs/Liviano-Serio.html`: Corrected staple prices in FAQ item 6 to current rates (Chapati ₹11, Phulka ₹9, Jowar ₹25, Bajra ₹22, Sabji Mini ₹26 / Full ₹52, Dal ₹26, Dal Fry ₹42, Rice ₹15, Salad ₹9, Curd ₹14). Updated pickup location to G2 804 Ganga Serio Kharadi.
  - `04_Reports_Misc.gs`: Updated `_formatMenuForPrompt` staples to current prices (₹26/₹52 sabji, ₹11/₹9/₹25/₹22 breads, ₹26 dal, ₹42 dal fry, ₹15 rice, ₹9 salad, ₹14 curd).
- **Payment Guidance & Legacy Cleanup:**
  - Replaced obsolete 'Already Paid' instructions in `docs/order.html` and `docs/Liviano-Serio.html` FAQs with guidance to wait up to 10 minutes for the automated reconciler to retrieve the order.
  - Added bank-account UPI preference and browser pop-up window permission tips across prompts, business context, and FAQs.
- **Legal & Policy Pages Synchronization (`docs/terms.html`, `docs/privacy.html`, `docs/refund.html`, `docs/shipping.html`):**
  - Updated "Last updated" to 28 October 2026 and stamped `v26.10.28.01` app-version tags.
  - Aligned terms and shipping with current ₹12 delivery fee, ₹59 small order threshold (₹12 fee), ₹117/₹175/₹209 free delivery tiers, Breakfast ₹40 minimum (with Bhosale/Triveni/Pickup/Address waivers), and Ganga Serio Kharadi storefront.
  - Aligned on-account policy with 3rd of the following month settlement deadline (hard-block from 3rd onwards).
  - Aligned refunds policy with instant wallet credits vs 1–2 days bank source refunds, bulk postpone rules (2 lunch + 2 dinner days on 15-day; 4 lunch + 4 dinner days on month plan), bulk clawback on cancellation, and kitchen closure auto-rescheduling for bulk plans vs full refund for standard orders.

### Diwali Break Notice Cleanup (CODE_VERSION 36.17 / APP_VERSION v26.11.12.01)
- **Removed Expired Notice Banner & Fallbacks:** Removed the Diwali Break announcement banner (`#kitchenClosureBanner`), November 2026 display trigger, and hardcoded fallback strings across `docs/order.html` and `docs/Liviano-Serio.html`. Also removed the stale `holiday_notice` from `Backend/business.json` and `00_Config.gs` (`BUSINESS_CONTEXT`) as regular service resumes on 13th Nov.

### Mobile Profile Drawer & MyGate PIN UX Optimization (APP_VERSION v26.11.16.01)
- **Profile Drawer Mobile Scrolling Fix (`docs/order.html`, `docs/Liviano-Serio.html`):**
  - Replaced rigid `height: 100vh` on `#profileDrawer` with `top: 0; bottom: 0; right: 0; height: 100%; height: 100dvh; max-height: 100dvh;`.
  - Fixes mobile browser bug where expanded URL/navigation bars pushed drawer bottom 60–80px off-screen, causing `nav` to calculate `scrollHeight <= clientHeight` and become completely unscrollable until the user scrolled the page down to collapse browser bars.
  - Added `flex: 1 1 auto; min-height: 0; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; touch-action: pan-y;` to `#profileDrawerNav`, reset `nav.scrollTop = 0` on open, and added `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` safe area paddings.
- **MyGate Modal Mobile Skip & Layout Fix (`docs/order.html`):**
  - Added prominent `✕` skip/close button (`btnCloseMyGateX`) at the top right of the modal card.
  - Enabled backdrop click-to-dismiss (`closeAndNext`) on the overlay.
  - Added `overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain;` to `overlay` and flex-column layout with `margin: auto; max-height: calc(100dvh - 32px)` on the card.
  - Placed Skip button into a fixed card footer (`flex-shrink: 0`) styled as a clean button (`Skip for now →`), ensuring it is always visible on all mobile screen sizes.
  - Suppressed auto-focusing inputs on touch devices so the virtual keyboard does not automatically pop up and obscure the modal upon order confirmation. Added instant 6-digit paste support.

### MyGate Society & Tower Segregation Filter (APP_VERSION v26.11.16.02)
- **Intelligent Gate Pass Modal Suppression (`docs/order.html`):**
  - Restricted the post-order MyGate / NoBroker pre-approval passcode modal strictly to gated residential societies and residential towers where gate security passes are actually required.
  - **Suppressed for Non-Gate Locations:**
    - Corporate & Tech Parks: Cybercity Towers 1–12, Gandharv Capital, Metapercept, Marvel Fuego, Destination Centre, Mega Centre, City Centre, Sahyadri Momstory Hospital, clinics, banks, and general office spaces.
    - PGs & Hostels: Boys/Girls PGs, Paying Guest accommodations, student hostels, and co-living brands (Zolo, Stanza Living, Boston Living, Youthville, Flock).
    - Commercial, Independent & Pickup: Standalone bungalows, row houses, chawls, local street drops, and Self Pickup / Porter orders.
  - **Whitelisted Gated Residential Communities:**
    - Amanora Park Town (Future, Adreno, Gold, Metro, Desire, Gateway, Neo, Elevate, Trendy, Aspire, Sweet Water Villas, Vrindavan Heights).
    - Magarpatta City Residential (Jasminium, Cosmos, Laburnum, Heliconia, Sylvania, Trillium, Roystonea, Zinnia, Grevillea, Iris, Daffodils, Erica, Mulberry, Acacia, Royal Palms).
    - Hadapsar / Kirtane Baug / DP Road / Bhosale Nagar (Kumar Prospera, Kumar Paradise, Konark Icon, 47 East, Amar Ornate, Shree Laxmi Vihar, Marvel Diva, Ganga Village, Ganga Florentina, Bimbisara, Kumar Pebble Park, Green City).
    - Generic fallback for unlisted societies matching `society`, `towers`, `heights`, `enclave`, `apartments`, `residency`, `vihar` without negative office/PG keywords.
  - **Multi-Meal Address Sensitivity:** Inspects destination addresses of the specific meals placed in the current session (`S.justPlaced` / `S.orders` / `BK.cart` via `getMealAddr`). If any delivered meal is going to a gated society, the modal is shown; if all meals are office/PG/pickup, it is completely skipped with zero interruption.

### Mandatory Overdue On-Account Barrier Hardening (CODE_VERSION 36.18 / APP_VERSION v26.11.16.03)
- **Root Cause & Fix for Unsettled Defaulters Ordering:**
  - **Backend Authority Fix (`02_Orders_Menu.gs`):** `_submitOrderInternal` previously checked `body.profile.onAccount`, which was omitted by the frontend `placeOrder` payload. Replaced with direct authoritative lookup `getOnAccountBill(pStr)` from `SK_Customers`. Any overdue bill (e.g. Monthly >= 3rd of month with previous month unpaid, or Daily > 7 days) now hard-rejects the order with `{ error, isOverdue: true }`.
  - **Bulk & Gateway Guards (`06_Bulk_Orders.gs`, `10_Hdfc_Gateway.gs`):** Added the same `getOnAccountBill` guard to `submitBulkOrder` and `hdfc_createSession`, preventing overdue customers from bypassing via bulk orders or gateway checkout.
  - **Frontend Instant Enforcement on Refresh & Silent Preload (`docs/order.html`, `docs/Liviano-Serio.html`):**
    - `handleLoginSuccess` was previously skipping `maybeShowOnAccountBill()` when `isSilentPreload` was true (returning customers landing on calendar). Now fires `maybeShowOnAccountBill()` unconditionally on boot, refresh, and silent preload.
    - Added fallback for `On_Account` / `Billing_Cycle` casing from server responses.
    - Added synchronous overdue checks in `goNext()` (step transitions) and `placeOrder()` (order submit), ensuring the unclosable modal immediately locks the screen if bills are overdue.
    - Included `onAccount` and `billingCycle` in `payload.profile` for `placeOrder()`.

### Admin Exemption from Overdue On-Account Dues Block (CODE_VERSION 36.19 / ADMIN_VERSION v26.11.22.01)
- **Problem Statement:**
  - On customer order pages (`docs/order.html` and `docs/Liviano-Serio.html`), monthly on-account customers must clear their previous month's bill by the 3rd of the next month, or they are hard-blocked from ordering.
  - However, the business needs administrators to be able to place orders on behalf of any customer (irrespective of whether previous dues are cleared, pending, or overdue) directly from the Admin Portal (`docs/Admin/vault_admin.html`).
- **Fix & Implementation:**
  - **Backend Router Authentication (`Code.gs`):** In `doPost(e)` for `processOrder`, `submitOrder`, `submitBulkOrder`, `submitBulkDirect`, and default order submission, automatically stamped `body.is_admin = true` whenever the request carries a verified `ADMIN_PIN`. Enforced strict admin PIN verification for `processOrder`.
  - **Order Submission Exemption (`02_Orders_Menu.gs`):** Hoisted `_isAdminSubmit` to the top of `_submitOrderInternal` verifying `body.is_admin === true` or valid `ADMIN_PIN`. Added `!_isAdminSubmit` condition to the `getOnAccountBill(pStr)` overdue check so administrators placing orders on behalf of customers are never blocked by past unpaid bills. Also reused `_isAdminSubmit` for ordering-window violation bypass.
  - **Bulk Order Exemption (`06_Bulk_Orders.gs`):** Added `!_isAdminBulkSubmit` check in `submitBulkOrder(body)` ensuring admin bulk order placement is likewise exempt from customer overdue blocks.
  - **Admin Interface (`docs/Admin/vault_admin.html`):** Verified all admin order submission pathways (`openDirectOrderModal`, `quickOrderStandard`, `sQuickBulkModal`, `submitManualEntry`) pass `pin: S.sessionPin`, allowing seamless order creation for any customer. Bumped `ADMIN_VERSION` to `v26.11.22.01`.

### Security Hardening: Enforce On-File Email Only for PIN Reset (CODE_VERSION 36.21 / APP_VERSION v26.11.22.02)
- **Security Vulnerability Prevented:**
  - Allowing arbitrary email entry during PIN reset on accounts without an email address posed an account takeover risk (an attacker knowing a customer's phone number could provide their own email, receive the OTP, reset the victim's PIN, and access the account/wallet balance).
- **Hardening & Fix:**
  - **Removed Client-Side Email Input (`docs/order.html`, `docs/Liviano-Serio.html`):** Removed `showEmailInput()`. When `reason === "no_email"`, the modal strictly displays: *"We don't have an email on your account yet, so we can't send a code. Please reset via WhatsApp — and next time you're logged in, add your email so you can do this yourself."* with the direct WhatsApp support link.
  - **Backend Strict Verification (`02_Orders_Menu.gs`, `Code.gs`):** `requestPinResetOtp(phone, storefront)` strictly requires an existing on-file email (`!info.email` immediately returns `{ ok: false, reason: "no_email" }`). Removed any caller-supplied `email` parameter to bind an OTP or update customer email during PIN reset. Storefront-aware lookup (`_customersTabFor`) and `_setPinAfterOtp` are retained safely.
  - **Retained Fast Login (`docs/Liviano-Serio.html`):** Kept `&storefront=LS` parameter in `verifyLogin` for seamless login post-reset.

### Sabji Swap Functionality with Strict Size Parity (CODE_VERSION 36.22 / APP_VERSION v26.11.23.01)
- **Feature & Objective:**
  - Users with active upcoming orders can swap their Sabji before meal cutoff (especially beneficial for multi-day bulk order customers who pre-booked meals and want to change their sabji choice based on the announced daily menu vegetable, but available to all daily and bulk users).
- **Strict Business & Size Rules:**
  - **Sabji Only:** Only sabjis can be swapped (no chapatis, dal, rice, curd, breakfast, or other items).
  - **Strict Size Parity:** 250ml $\leftrightarrow$ 250ml only (`Dry_Sabji_Full` $\leftrightarrow$ `Curry_Sabji_Full`), and 100ml $\leftrightarrow$ 100ml only (`Dry_Sabji_Mini` $\leftrightarrow$ `Curry_Sabji_Mini`). No size upgrades or downgrades.
  - **Before Cutoff Only:** Permitted strictly before the cutoff for that meal on that order date (e.g. before Lunch cutoff for Lunch; before Dinner cutoff for Dinner). Past orders and post-cutoff meals are hard-blocked.
  - **Financial Neutrality:** Dry and Curry sabjis of the same size share identical pricing (₹52 for 250ml, ₹26 for 100ml), so total bill, payments, and wallet balances remain 100% unchanged.
- **Backend Architecture (`02_Orders_Menu.gs`, `Code.gs`):**
  - Added `swapOrderSabji(body)` with `LockService.getScriptLock()` (15s timeout).
  - Validates customer phone authentication, exact order row lookup via `_getAllOrdersBothTabsIfPresent`, active status check (rejects cancelled or delivered orders), order date and dynamic cutoff evaluation via `_effectiveCutoffsForDate`.
  - Enforces strict size pair validation and checks existing portion quantity.
  - Atomically updates target sheet columns (`Dry_Sabji_Full`, `Curry_Sabji_Full`, etc.) and recalculates `Items_JSON`.
  - Updated `getCustomerOrders` upcoming mapping to return `dry_sabji_mini`, `dry_sabji_full`, `curry_sabji_mini`, `curry_sabji_full`.
  - Exposed `swapOrderSabji` action in `Code.gs` doPost router.
- **Frontend UI & Customer Experience (`docs/order.html`, `docs/Liviano-Serio.html`):**
  - In upcoming orders list under "My Orders", renders `⇄ Swap Sabji` button for orders with eligible sabjis before cutoff.
  - Interactive swap modal displays current vs target sabji with daily menu vegetable names (from `S.menuCache`) if available, quantity selector (if Qty > 1), and size parity clarity note.
  - Calls `_action: "swapOrderSabji"` and refreshes orders via `loadExistingOrders(S.phone)` upon success.

### Direct 'Delivered' Column in Orders & Deprecated SK_Deliveries (CODE_VERSION 36.23 / DRIVER_VERSION v26.11.23.01)
- **Problem Solved:**
  - `SK_Deliveries` sheet had accumulated 12,000+ rows, severely slowing down delivery marking and customer/driver order fetching (multi-second timeouts from `getAllRows` on 12,000 rows).
- **Architecture & Implementation:**
  - **Delivered Column in Orders Schema (`00_Config.gs`, `02_Orders_Menu.gs`, `06_Bulk_Orders.gs`):**
    - Added `"Delivered"` column to `ORDERS_HEADERS` (column 64), matching the existing `"Packed"` pattern.
    - Added automatic self-healing for `"Delivered"` across `Orders` and `LS_Orders` on write.
  - **Atomic Marking Directly on Order Rows (`04_Reports_Misc.gs`):**
    - `markDelivered`, `batchMarkDelivered`, and `unmarkDelivered` directly find and update the order row(s) in `Orders` / `LS_Orders` (`Delivered = true` or `Delivered = ""`).
    - `autoMarkDeliveredDaily` and `autoMarkDeliveredByMeal_` update past orders directly in `Orders` / `LS_Orders`.
    - `batchMarkEnRoute` caches en route state in Script Properties (`ENROUTE_<date>_<meal>`) without bloating sheets.
  - **Zero-Overhead Delivery Reads (`02_Orders_Menu.gs`, `03_Admin_Kitchen.gs`):**
    - `getCustomerOrders` and `getDriverData` read `r.Delivered` directly from active order rows, eliminating slow reads of the 12,000-row `SK_Deliveries` sheet.
  - **Pre-Nov 24 Orders Backfill Endpoint (`04_Reports_Misc.gs`, `Code.gs`):**
    - Added `backfillDeliveredStatus(commit)` admin endpoint to batch-mark all orders with `Order_Date <= 2026-11-23` as `Delivered = true`, while keeping future orders (`>= 2026-11-24`) blank.
  - **Delivery App Update (`docs/Admin/driver.html`):**
    - Updated `fmtTime` to safely handle boolean `"true"`, cleanly rendering `✅ Delivered` for backfilled rows and `✅ Delivered at HH:mm` for freshly marked rows.
    - Bumped `DRIVER_VERSION` to `v26.11.23.01`.


