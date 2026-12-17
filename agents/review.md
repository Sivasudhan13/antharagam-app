# Review: Gift System and Video Ad Popup Mobile Components

**Commit reviewed:** `9a92bff` (frontend/antharangam) — "feat: add Gift System and Video Ad Popup mobile components"  
**Workflow:** wf_facc7cd25cef1caf

---

## Verification Evidence

TypeScript check: commit message records `Verification: npx tsc --noEmit → exit code 0 (no errors)`. The base `@react-native/typescript-config` does not set `noUnusedLocals`, so the unused `Dimensions` import in `GiftPanel.tsx` (line 4) does not constitute a tsc error. The exit-0 claim stands.

---

## Requirement Checklist

### 1. `src/services/giftService.ts` — `getGiftTypes` and `sendGift`

`getGiftTypes` calls `GET /calls/gift-types` and returns a typed array. `sendGift` calls `POST /calls/${callId}/gift` with `{ giftTypeId }` and returns `{ txn, newBalance }`. Both functions exist and match the expected shapes. ✅

### 2. `src/services/adService.ts` — `getActiveAds`, `recordAdEvent`, `shouldShowAd`, `markAdShown`

All four exports exist. `shouldShowAd` reads a JSON map from `AsyncStorage` keyed by ad ID, compares `Date.now()` against the last-shown timestamp times `freqMinutes * 60 * 1000`, and returns `true` if enough time has elapsed. `markAdShown` persists the current timestamp under that ad ID. `recordAdEvent` fires a fire-and-forget `POST /ads/:id/event`. `getActiveAds` calls `GET /ads/active` with a `role` param. All four functions are present and correct. ✅

### 3. `src/components/shared/GiftPanel.tsx` — gift card UI, ActivityIndicator on send, error text

- Gift cards rendered via `ScrollView` + `TouchableOpacity` with emoji, name, and coin cost. Selected card gains a purple border (`cardSelected` style). ✅
- `ActivityIndicator` renders in place of the Send button text while `sending === true`. ✅
- Error text rendered via `{!!error && <Text style={s.error}>{error}</Text>}` for both load failures and send failures. ✅
- `loadedRef` gate prevents duplicate loads on re-open. ✅

### 4. `src/components/shared/GiftAnimation.tsx` — Animated emoji float, 2.5s auto-done

- Scale spring animation (0.3 → 1.3 → 1.0) with `useNativeDriver: true`. ✅
- Float-up `translateY` 0 → -80 over 2500 ms, fade-out begins at 2000 ms. ✅
- `onDone()` called via `setTimeout` at exactly 2500 ms. ✅
- Effect cleanup clears both timers to prevent stale calls. ✅
- Returns `null` when `gift` is null — no render overhead. ✅

### 5. `src/components/shared/AdPopup.tsx` — Linking only (no WebView), 5-second skip timer

- Imports `Linking` from `react-native`. No `WebView` import anywhere in the file. ✅
- "Watch Video" button calls `Linking.openURL(getWatchUrl())` and records a `click` event. ✅
- "Learn More" button calls `Linking.openURL(ad.destinationLink)`. ✅
- Skip timer: `useEffect` starts a 1-second `setInterval`, decrementing `skipSeconds` from 5 to 0, then sets `canSkip = true`. Before 5 s, the UI shows "Skip in Xs". After, it shows the skip button. ✅
- `handleClose` records a `dismiss` event before calling `onClose`. ✅
- `Modal` visibility is `!!ad` (falsy when `ad` is null). ✅

### 6. `OutgoingCallScreen.tsx` — Gift button guard, GiftPanel, GiftAnimation

- Gift button is wrapped in `{callState === 'active' && isVideo && ( … )}` (line 603). Both conditions must be true. ✅
- `GiftPanel` is mounted unconditionally below the control bar; `visible` prop is `showGiftPanel` (initially `false`). Using a Modal internally, so there is no render issue when hidden. ✅
- `GiftAnimation` is mounted unconditionally; `gift` prop is `activeGift` (initially `null`), and the component returns `null` when gift is null. ✅
- `onGiftSent` callback: closes panel, sets `activeGift` for animation, and calls `updateUser({ coinBalance: gift.newBalance })` to sync the balance immediately. ✅
- `GiftPanel` and `GiftAnimation` imports present at the top of the file. ✅

### 7. `App.tsx` — AdPopup state, useEffect on dashboard screens with 4-second delay, renders `<AdPopup>`

- `const [adToShow, setAdToShow] = useState<AdType | null>(null)` (line 107). ✅
- `useEffect` (lines 202–223) fires when `screen` changes. Early return when screen is not `maleDashboard` or `femaleDashboard`. Also guards against call and payment screens via `CALL_SCREENS` list (redundant but harmless). ✅
- 4-second `setTimeout` before fetching and evaluating ads. ✅
- Calls `shouldShowAd`, then `markAdShown` + `recordAdEvent('impression')` before setting `adToShow`. ✅
- `<AdPopup ad={adToShow} onClose={() => setAdToShow(null)} />` rendered at the bottom of the JSX tree (line 477). ✅

### 8. TypeScript errors

Recorded: `npx tsc --noEmit → exit code 0 (no errors)` in commit `9a92bff`. The base tsconfig does not enable `noUnusedLocals`, so the stray `Dimensions` import in `GiftPanel.tsx` is not an error. ✅

---

## Findings

No blockers found. All eight required behaviors are implemented correctly as specified. No unrequested behavior is introduced: the ad useEffect has no side-effects on other screens, the gift button is strictly gated to active video calls, and no existing call or payment flow is modified.

---

## Verdict

**APPROVED**
