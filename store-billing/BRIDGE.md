# Phone app ↔ page: in-app subscriptions (2026-12-16)

One contract for every app shell. The page calls the shell; the shell answers by calling
`window.__storeEvent(event)`. The page then sends each purchase to the `storeVerify` function.

## Page → app

| Call | What the app does |
|---|---|
| `storeProducts(idsJson)` | Load the plans, e.g. `["swim.host.yearly","swim.host.monthly"]`. Answer `products`. |
| `storeBuy(productId, accountHash, accountUuid)` | Start the store's purchase sheet. Android: `setObfuscatedAccountId(accountHash)`. iPhone: `.appAccountToken(UUID(uuidString: accountUuid))`. Answer `purchase`, `cancel` or `error`. |
| `storeRestore()` | Current subscriptions (Android `queryPurchasesAsync`; iPhone `AppStore.sync()` then `Transaction.currentEntitlements`). Answer `restored`. |
| `storeManage(productId)` | Open the store's own subscriptions page (Android Play link; iPhone `AppStore.showManageSubscriptions(in:)`). |

## App → page: `window.__storeEvent({...})`

- `{type:"products", products:[{id, price, period}]}` (price already formatted in the phone's currency)
- `{type:"purchase", purchases:[{productId, token}]}` Android, `token` = purchase token
- `{type:"purchase", purchases:[{productId, jws}]}` iPhone, `jws` = `VerificationResult.jwsRepresentation`
- `{type:"restored", purchases:[...]}` same shapes
- `{type:"cancel"}` · `{type:"error", message}`

Also send a `purchase` event for transactions that arrive by themselves (iPhone `Transaction.updates`, Android pending purchases that complete), so renewals on a new phone unlock too.
Don't acknowledge (Android) or `finish()` (iPhone) before the page has called `storeVerify`: the server acknowledges Play purchases; on iPhone `finish()` after posting the event is fine.

## Where each shell stands

- **Swim Meet Studio Android** (`meet-a-thon/android`, branch `claude/project-thread-7ax5o0`): done, on `window.SwimmeetAndroid` (Play Billing 8.0.0).
- **Swim Meet Studio iPhone** (`meet-a-thon/ios`, iPhone thread's branch): add the four calls to the object it injects as `window.SwimmeetIOS` (StoreKit 2, in-app purchase capability on).
- **Timeathon iPhone** (Capacitor, `TMViewController` `tmNative` handler): add `{k:"storeProducts"|"storeBuy"|"storeRestore"|"storeManage", ...}` messages, answer with `webView.evaluateJavaScript("window.__storeEvent(...)")`.
- **Timeathon Android** (TWA): no bridge. The page uses the Digital Goods API (`getDigitalGoodsService("https://play.google.com/billing")` + `PaymentRequest`). The TWA needs Bubblewrap's Play Billing turned on (androidbrowserhelper `billing` + `PaymentActivity`/`PaymentService` in the manifest), and `firebase.json` must allow `payment=(self)` (it has `payment=()` today). A TWA purchase carries no account key, so the first signed-in account to check it in keeps it.
