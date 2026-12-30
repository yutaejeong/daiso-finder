# 사용자 여정 계측 (Google Analytics 4)

"어떻게 들어와서(유입) → 뭘 하다가(퍼널) → 어디서 나갔는지(이탈)" 를 GA4 에서
재구성할 수 있도록 심어둔 이벤트 정리. 구현은 아래 네 파일에 모여 있다.

| 파일 | 역할 |
| --- | --- |
| `src/lib/gtag.ts` | dataLayer 부트스트랩, `trackEvent`, 기본 파라미터 설정 |
| `src/lib/journey.ts` | 유입 분류, 퍼널 단계 정의, 여정 상태(sessionStorage) |
| `src/hooks/useJourneyTracking.ts` | 페이지뷰·체류·스크롤·외부 링크·이탈 감지 |
| `src/components/JourneyEvent.tsx` | 서버 컴포넌트에서 이벤트 한 번 남기기 |

측정 ID 는 `NEXT_PUBLIC_GA_ID` 로 주입하며, 값이 없으면 모든 계측이 조용히
비활성화된다(로컬 개발에서 데이터가 섞이지 않는다).

## 1. 유입 — 어떻게 들어왔나

세션이 시작될 때 한 번 `app_entry` 를 보내고, 핵심 값은 **이후 모든 이벤트에
함께 실어 보낸다**. 그래서 어떤 이벤트를 보든 그 사람이 어디서 들어온 사람이고
지금 어느 단계에 있는지 함께 보인다.

모든 이벤트에 붙는 7개:

| 파라미터 | 설명 |
| --- | --- |
| `journey_id` | 세션 단위 여정 식별자 (sessionStorage) |
| `entry_path` | 처음 도착한 경로 (`/`, `/branch/11199` 등) |
| `entry_channel` | `direct` \| `organic_search` \| `social` \| `ai_assistant` \| `referral` \| `internal` \| UTM medium |
| `display_mode` | `browser` \| `standalone` \| `minimal-ui` \| `fullscreen` (PWA 실행 여부) |
| `visitor_type` | `new` \| `returning` \| `unknown` (localStorage 기준) |
| `journey_step` | 이벤트 발생 시점의 퍼널 단계 |
| `journey_max_step_index` | 그때까지 가장 멀리 간 단계 순번 |

`app_entry` 만 추가로 싣는 것(세션당 한 번이면 충분하다):
`entry_source`(UTM source, 없으면 리퍼러 호스트), `entry_medium`,
`entry_campaign`, `entry_referrer_host`, `entry_query`.

> **`gtag('set', …)` 로는 안 된다.** GA4 태그는 `set` 으로 넘긴 커스텀
> 파라미터를 후속 이벤트에 붙여주지 않아서 실제 전송 payload 에서 통째로
> 빠진다(dataLayer 큐에는 남아 있어서 눈에 잘 띄지 않는다). 그래서
> `src/lib/gtag.ts` 가 기본 파라미터를 직접 들고 있다가 이벤트마다 병합한다.
> 이벤트당 파라미터 25개 한도가 있어 기본 파라미터는 7개로 묶어 두었다
> (가장 무거운 `funnel_step(product_located)` 이 21개).

`entry_channel` 분류는 `classifyChannel()` 이 담당한다. 네이버 블로그·카페는
검색 도메인을 공유하지만 `social` 로, `gemini.google.com` 은 구글 도메인이지만
`ai_assistant` 로 갈라 놓았다. 이 서비스는 AI 에이전트 유입을 따로 보는 것이
의미 있어서 어시스턴트를 별도 채널로 둔다.

ChatGPT 는 답변 속 링크에 리퍼러 없이 `utm_source=chatgpt.com` 만 붙인다.
UTM 규칙이 먼저 적용되던 때(2026-10-18 이전)에는 이 유입이 전부 `campaign` 으로
잡혔다 — 28일 기준 약 1,100명, 전체의 4분의 1. 지금은 어시스턴트 호스트를
가리키는 `utm_source` 를 UTM 규칙보다 먼저 `ai_assistant` 로 가른다. 그 이전
기간을 볼 때는 `campaign` 을 사실상 AI 유입으로 읽으면 된다.

## 2. 퍼널 — 뭘 했나

목적(원하는 상품의 매장 내 위치 확인)까지의 9단계. 단계를 밟을 때마다
`funnel_step` 이벤트 하나가 나가고, `step_index` 가 곧 퍼널 순번이다.

| # | `step_name` | 언제 |
| --- | --- | --- |
| 1 | `landing` | 세션 첫 페이지 도착 |
| 2 | `branch_search` | 매장 검색(키워드/현재 위치) 실행 |
| 3 | `branch_results` | 매장 검색 결과 도착 |
| 4 | `branch_view` | 매장 상세 도달 (클릭이든 검색엔진 직행이든) |
| 5 | `product_search` | 상품 검색 실행 |
| 6 | `product_results` | 상품 검색 결과 도착 |
| 7 | `product_view` | 상품 상세 도달 |
| 8 | `product_located` | 재고·진열 위치 확인 — **목적 달성** |
| 9 | `directions` | 카카오맵 길찾기 클릭 — 매장 방문 의사 |

`funnel_step` 공통 파라미터:

- `step_name`, `step_index`, `previous_step`, `previous_step_index`
- `is_step_forward` — 뒤로 돌아갔으면 `false`. 재검색·재시도 신호다.
- `is_step_repeat` — 같은 단계를 다시 밟았는지
- `seconds_since_entry`, `seconds_since_previous_step` — 어디서 오래 막혔는지
- 단계별 추가 값: `keyword`, `branch_code`, `result_count`, `stock`,
  `has_location`, `is_out_of_stock`, `search_mode`, `is_restored` 등

단계는 한 세션에서 여러 번 나올 수 있다(재검색, 뒤로가기). 퍼널 보고서에서는
`journey_id` 별 `journey_max_step_index` 로 "가장 멀리 간 지점" 을 보면 된다.

### 목적 달성 — `product_found`

상품 검색 결과 카드는 이미 층·구역을 보여준다. 그래서 상세 화면의
`product_located` 단계만 목적 달성으로 세면 성공 대부분이 빠진다(28일 기준
결과를 받은 사람 2,372명 중 상세까지 간 사람은 612명). 목적 달성은 별도
이벤트 `product_found` 로 센다.

| `found_via` | 언제 |
| --- | --- |
| `list` | 상품 검색 결과가 1건 이상 도착 (`result_count`, `keyword`, `branch_code`, `is_restored`) |
| `detail` | 상품 상세에서 위치를 받았고 품절이 아님 (`branch_code`, `product_id`) |

`funnel_step` 은 단계 이름이 파라미터라서 GA4 의 주요 이벤트로 표시할 수가
없다. 주요 이벤트는 이벤트 이름 단위로만 고를 수 있으므로 이름을 따로 둔다.
`is_restored = true` 는 상세를 보고 돌아와 캐시된 목록을 다시 본 경우다.

## 3. 이탈 — 어디서 나갔나

GA4 는 이탈 지점을 직접 알려주지 않으므로, 나가기 직전 상태를 직접 남긴다.

| 이벤트 | 언제 | 핵심 파라미터 |
| --- | --- | --- |
| `page_exit` | 화면이 가려지거나(`hidden`) 문서가 닫힐 때(`pagehide`) | `exit_path`, `reached_step`, `max_step_index`, `engaged_seconds`, `max_scroll_percent`, `exit_intent`, `exit_reason`, `hidden_count`, `pending_search`, `pending_search_seconds`, `last_search_empty`, `empty_streak` |
| `page_engagement` | 사이트 안에서 다른 페이지로 이동할 때 | `page_path`, `to_path`, `engaged_seconds`, `max_scroll_percent` |
| `outbound_click` | 외부 도메인 링크 클릭 | `link_domain`, `link_url`, `link_text` |
| `scroll_depth` | 25/50/75/90% 도달 | `percent_scrolled` |

세션의 **마지막 `page_exit`** 가 곧 이탈 지점이다. `exit_intent` 는 직전 2초
안의 클릭으로 추정한 경로(`outbound` = 외부 링크로 나감, `internal`, `unknown`
= 그냥 닫음)이고, 탭 전환으로 잠깐 가려진 경우와 구분하려면 `hidden_count` 가
큰 마지막 이벤트를 보면 된다. 체류 시간(`engaged_seconds`)은 화면이 실제로
보이는 동안만 누적한다.

`pending_search` 는 나가는 순간 응답을 기다리던 검색(`branch` | `product` |
`none`)이고, `pending_search_seconds` 는 그때까지 기다린 시간이다. 상품 검색은
매장 재고를 훑느라 수 초씩 걸려서, `reached_step = product_search` 로 끝난
이탈이 "결과가 늦어서 포기" 인지 이 값으로 가른다. 검색을 시작한 화면을 벗어난
뒤에는 대기 상태를 이탈에 싣지 않는다.

이탈 **원인**을 가르는 이벤트도 따로 있다.

| 이벤트 | 의미 |
| --- | --- |
| `search_result` (`is_empty`, `result_count`, `duration_ms`, `scanned_count`, `empty_reason`, `query_kind`, `prev_keyword_relation`, `empty_streak`, `relaxed_step`) | 검색 결과 0건 — 이 서비스에서 가장 흔한 이탈 원인 |
| `search_error` (`error_kind`, `message`, `duration_ms`) | 검색 실패(네트워크·업스트림 오류, 위치 권한 거부) |
| `product_detail_error` | 상세 재고 조회 실패 |
| `error_modal_view` | 전역 오류 모달 노출 |
| `app_error` | 화면이 통째로 깨짐 (`src/app/error.tsx`) |
| `page_not_found` | 없는 주소로 진입 |

검색 이벤트의 추가 값:

- `duration_ms` — 요청을 보내고 결과·오류가 오기까지 걸린 시간. 캐시에서 바로
  꺼낸 결과(뒤로 가기)에는 없다.
- `empty_reason` — 0건일 때만. 상품 검색은 `no_match`(그런 상품이 아예 없다는
  뜻 — 오타, 합성어, 취급하지 않는 브랜드 등)와 `not_in_store`(상품은 있는데 이
  매장에 재고가 없다)로 가른다. 근거는 `scanned_count`(첫 페이지를 채우느라 훑어본
  카탈로그 상품 수)로, `/api/products` 스트림의 마지막 진행률에서 받는다.
  가맹·입점 매장(`directlyOperated: false`)이면 둘 다 아니고 `no_stock_data`
  (2026-11-30~) — 재고가 공개되지 않는 매장이라 검색어와 무관하다.
  매장 검색은 검색어를 고쳐서 다시 찾은 뒤에도 비었을 때 `no_match`.
- `error_kind` — 사람이 읽는 `message` 대신 묶어 보는 짧은 값.

| `error_kind` | 뜻 |
| --- | --- |
| `upstream_error` 등 | API 가 돌려준 오류 코드 (`src/lib/apiError.ts`) |
| `http_<status>` | 코드 없이 실패한 HTTP 응답 |
| `stream_error` | 상품 검색 스트림이 오류 줄을 보냄 |
| `stream_incomplete` | 상품 검색 스트림이 결과 없이 끊김 — 서버 함수 실행 시간 한도 의심 |
| `network` | 응답을 받기 전에 `fetch` 실패 |
| `location_denied` / `location_unavailable` / `location_timeout` / `location_unsupported` / `location_error` | 현재 위치 검색 실패 |
| `aborted`, `unknown` | 취소, 그 밖 |

#### 0건 분석용 파라미터 (2026-11-11 추가)

검색 로그 분석(`docs/reports/zero-result-analysis-2026-11-11.html`)에서 시트만으로는
알 수 없던 것들 — 어떤 모양의 입력이 0건이 되나, 0건 뒤에 어떻게 고쳐 쓰나, 몇 번 연속
0건을 겪나 — 을 GA4 에서 바로 보려고 `search_result` 에 싣는다. 계산은 모두
`src/lib/searchQuery.ts` 의 순수 함수(`describeSearch`)가 하고, 직전 검색은 탭 세션
(`sessionStorage`)에만 남는다. 방문자를 식별하는 값은 아니다.

| 파라미터 | 값 | 쓰임 |
| --- | --- | --- |
| `query_kind` | `single_word` · `multi_word` · `long` · `brand`(‘다이소’ 포함) · `latin`(한글 없음) · `digits` · `product_number`(7자리) · `jamo` · `location` · `empty` | 입력 모양별 0건률. 분석에서 0건률이 갈린 경계(공백 97%, ‘다이소’ 100%, 영문 98%)를 그대로 썼다 |
| `query_length` | 정수 | 상품 검색은 길수록 0건(1~2자 33% → 10자 이상 85%) |
| `prev_keyword_relation` | `none` · `other_type`(매장↔상품) · `restored`(뒤로 가기) · `same` · `shorter` · `longer` · `prefix` · `different` | 직전 검색(30분 안)과의 관계. 0건 뒤에 줄이면(`shorter`) 56% 가 성공했다 |
| `seconds_since_prev_search` | 초 | 이어진 시도 사이의 간격 |
| `empty_streak` | 정수 | 이 검색까지 연속으로 0건이 이어진 횟수(매장·상품 구분 없이). 결과가 있으면 0 |
| `relaxed_step` | `none` · `strip_brand` · `join_spaces` · `token` | 매장 검색어를 서버가 고쳐서 찾았는지(아래) |
| `relaxed_keyword` | 문자열 | 실제로 검색해 결과가 나온 검색어 |

- `is_empty` 는 **고친 뒤의 결과** 기준이다. 원래 검색어가 0건이었던 비율은
  `is_empty = true` 이거나 `relaxed_step != none` 인 이벤트로 센다.
- 캐시에서 꺼낸 결과(`duration_ms` 없음)는 `prev_keyword_relation = restored` 로 보내고
  연속 횟수를 올리지 않는다.
- 이벤트당 파라미터는 최대 23개(기본 7개 포함), `page_exit` 는 22개다. 25개 한도
  안이므로 더 얹기 전에 세어 본다.

`page_exit` 에는 `last_search_empty`(마지막 검색이 0건이었나)와 `empty_streak` 이
붙는다. 세션의 마지막 `page_exit` 에서 `last_search_empty = true` 이면 0건을 보고
나간 것이다.

#### 상품 검색어 대문자 재검색 · 가맹점 안내 (2026-11-30)

GA 로 본 11/13~11/29 상품 검색 0건 2,529건 중 22% 는 4로 시작하는 가맹점(113곳,
상품 결과가 한 번도 없었다), 19% 는 7로 시작하는 입점 매장에서 나왔다. 다이소 매장
데이터의 `directYn` 이 이 둘은 전부 `N`, 직영점(1로 시작)은 전부 `Y` 다. 또 다이소
상품 검색은 영문 대소문자를 가려서 `usb`·`hdmi`·`led` 는 0건, `USB`·`HDMI`·`LED` 는
결과가 나온다.

- `/api/products` 는 첫 페이지가 비고 검색어에 영문 소문자가 있으면 대문자로 한 번 더
  찾는다(`productRelaxCandidates`). 응답의 `relaxed` 가 실제 검색어이고, 화면은 다음
  페이지를 그 검색어로 받는다. `search_result` 의 `relaxed_step = uppercase`.
- 매장 응답에 `directlyOperated` 를 실었다. 가맹점 화면에는 처음부터 안내가 붙고,
  0건이면 "검색 결과가 없습니다" 대신 같은 검색어로 가까운 직영점 3곳(좌표 검색)을
  보여 준다. 누르면 `franchise_nearby_click`(`branch_code`, `to_branch_code`,
  `keyword`, `result_position`, `result_count`). 홈 매장 목록에는 "재고 정보 없음" 표시.
- 효과는 `empty_reason = no_stock_data` 인 `search_result` 뒤에 `franchise_nearby_click`
  → 직영점 `product_found` 로 이어지는지로 본다.

#### 직영점 0건에도 가까운 직영점 (2026-12-13)

`docs/reports/ga-insight-2026-12-13.html` 에서 상품 검색 0건률이 여전히 42% 였고,
손난로(0건 75%)·충전기(62%)·넥타이(78%) 같은 겨울 수요 상품은 직영점에서도 자주
비었다. 같은 주 `franchise_nearby_click` 은 하루 8.4 → 16.6회로 늘었다. 그래서 직영점의
0건에도 같은 카드를 띄운다(`EmptyResultNearbyStores`, 이유는 `emptyNearbyReason()`).

- 띄우는 조건: 가맹·입점 매장이면 늘(`no_stock_data`). 직영점은 `scanned_count > 0`
  (`not_in_store` — 상품은 있는데 이 매장 재고가 없다)이거나, 상세를 보고 돌아와 훑은
  수를 모를 때(`unknown`). 훑은 상품이 0개면(`no_match`) 다른 매장도 0건이라 띄우지
  않고 "검색 결과가 없습니다" 그대로다.
- 근처 매장은 가맹점과 똑같이 좌표 검색(`/api/branches/search?curLttd=&curLitd=`)으로만
  찾는다. 키워드 검색은 검색어 로그 시트에 사람이 친 검색처럼 남는다.
- 직영점에서 누르면 `empty_nearby_click`(`branch_code`, `to_branch_code`, `keyword`,
  `result_position`, `result_count`, `empty_reason` = `not_in_store` | `unknown`).
  기본 7개를 더해 13개. 가맹점은 추세가 끊기지 않게 `franchise_nearby_click` 그대로다.
- `scanned_count` 는 이제 첫 페이지 시도들 중 가장 큰 값이다. 원래 검색어가 0건이라
  서버가 대문자로 다시 찾으면 훑은 수를 0부터 다시 세기 때문이다.
- 효과는 `empty_reason = not_in_store` 인 `search_result` 뒤에 `empty_nearby_click`
  → 옮겨 간 직영점의 `product_found` 로 이어지는지로 본다. 이벤트 수는 등록 없이
  보이지만, 어느 매장으로 옮겨 갔는지(`to_branch_code`)나 `empty_reason` 으로 나눠 보는 건
  맞춤 측정기준 등록 뒤 데이터부터다(5장, 2026-12-15 등록. 가맹점 이벤트도 같이 쓴다).

#### 재고가 없으면 다이소몰로 (2026-12-14)

가까운 직영점까지 가기 어려운 사람에게 온라인 주문 길을 열어 둔다. 다이소몰 주소는
`src/lib/daisoMall.ts` 에 있고, 버튼(`DaisoMallLink`)은 새 탭으로 연다.

- 상품 상세에서 이 매장 재고가 0이면 재고·위치 카드 아래에 "다이소몰에서 이 상품 보기"
  (`/pd/pdr/SCR_PDR_0001?pdNo=`).
- 상품 검색 0건 카드(`EmptyResultNearbyStores`)의 직영점 목록 아래에 "다이소몰에서 ‘…’ 찾기"
  (`/ds/dst/SCR_DST_0015?searchTerm=`). 카드를 띄우지 않는 `no_match` 에는 없다 — 다이소몰
  카탈로그에도 없는 검색어라서다.
- 누르면 `daisomall_click`(`source` = `product_detail` | `empty_search`, `branch_code`,
  상세는 `product_id`, 검색은 `keyword` · `empty_reason`). 외부 링크라 `outbound_click`
  (`link_domain = www.daisomall.co.kr`)도 같이 남는다.
- 매장 이동(`empty_nearby_click` · `franchise_nearby_click`)과 나눠 먹는지 함께 본다.
  다이소몰로 나간 세션은 사이트 안에서 `product_found` 가 없으니, 목표 달성률이 떨어져
  보이면 `daisomall_click` 을 빼고 비교한다.

#### 장바구니 · 즐겨찾는 매장 (2026-12-28)

둘 다 브라우저(localStorage)에만 있어서 얼마나 쓰는지는 이 이벤트로만 보인다. 퍼널
단계(`JOURNEY_STEPS`)에는 넣지 않았다.

| 이벤트 | 언제 | 파라미터 |
| --- | --- | --- |
| `cart_add` | 담기 | `branch_code`, `product_id`, `product_name`, `source` = `list`(검색 결과) \| `detail`, `result_position`(목록만) |
| `cart_remove` | 빼기 | 위와 같고 `source` 에 `cart`(장바구니 화면) 추가 |
| `cart_open` | 장바구니 링크 클릭 | `source` = `header` \| `toast`(담은 직후 알림), `count`(header 만) |
| `cart_view_change` | 매장별 ↔ 전체 | `view` = `branch` \| `all` |
| `cart_item_click` | 장바구니에서 상품 상세로 | `branch_code`, `product_id` |
| `cart_clear` | 비우기 확인 | `scope` = `branch` \| `all`, `branch_code` |
| `favorite_branch_add` / `favorite_branch_remove` | 별 누르기 | `branch_code`, `branch_name`, `source` = `home` \| `branch` \| `cart` |
| `favorite_branch_click` | 홈의 즐겨찾기 칩 클릭 | `branch_code`, `branch_name` |
| `mall_cart_load` | 다이소몰 장바구니에서 복사해 붙여 넣은 내용에서 상품 번호를 읽음(2026-12-29). 2026-12-30 에 북마크 방식을 없애면서 `method`(`bookmark` \| `paste`)도 뺐다 | `item_count` |
| `mall_cart_check` | 고른 매장의 재고 조회가 끝남 | `branch_code`, `item_count`, `result_count`(재고 있는 상품 수) |
| `mall_cart_add` | 가져온 상품을 담음 | `branch_code`, `item_count` |

- `source` 는 맞춤 측정기준 "다이소몰 진입 위치" 로 이미 등록돼 있어 그대로 나눠 볼 수
  있다. `view`, `scope` 는 등록하지 않았다.
- 즐겨찾는 매장은 "최근" 칩에서 빠지므로 `recent_branch_click` 이 줄 수 있다. 재방문
  추세는 `favorite_branch_click` 과 더해서 본다.

#### 매장 검색어 자동 완화

점포명은 `부산양정점` 처럼 붙어 있고 `다이소` 가 없어서 말하듯 쓴 검색어가 0건이
되기 쉽다. `/api/branches/search` 는 첫 페이지가 비면 `다이소` 제거 → 띄어쓰기 제거 →
단어 하나(최대 2개) 순으로 다시 찾는다(`branchRelaxCandidates`, 추가 호출 최대 4회).
화면은 "‘…’ 결과가 없어 “…” 검색 결과를 보여드려요" 를 띄우고, `branch_click` 에
`relaxed_step` 을 실어 고쳐서 찾은 결과를 실제로 고르는지 본다. 목표는 매장 검색
0건률 49% → 38% 이하다.

## 4. 기존 클릭 이벤트

퍼널 계층과 별개로 세부 클릭 이벤트는 그대로 둔다(`branch_search`,
`branch_click`, `branches_load_more`, `recent_branch_click`,
`recent_branch_remove`, `popular_branch_click`, `popular_product_click`
(첫 화면·매장 화면의 인기 목록에서 누른 것, `result_position` / `result_count` 포함),
`product_search`, `product_number_jump`(상품 검색창에 7자리 상품 번호를 넣어 상세로
바로 이동, `branch_code` / `product_id`), `product_detail_view`,
`product_load_more`, `other_branch_click`, `daisomall_click`, `branch_address_click`,
`branch_address_copy`, `branch_directions_click`, `pwa_*`).

설치 안내는 2026-11-30 부터 화면 하단 배너가 아니라 푸터의 `/install` 페이지에만 있다
(28일 기준 배너 노출 3,366명 → 설치 30명). 그래서 `pwa_install_banner_*`,
`pwa_install_*_modal_view` 는 그날로 끊기고, 대신 `/install` 의 `page_view` 와
`pwa_install_page_click`(`platform`: `ios-safari`·`ios-other`·`android`·`desktop`,
`method`: `prompt` 브라우저 설치 창 · `instructions` 설치 방법으로 이동)을 본다.
`pwa_install_prompt_result`(`outcome`), `pwa_installed` 는 그대로다.
`branch_click` 과 `product_detail_view` 에는 `result_position` / `result_count`
가 붙어서 결과 목록의 몇 번째를 고르는지 볼 수 있다. `branch_click` 에는
`relaxed_step` 도 붙는다(위 "매장 검색어 자동 완화").

## 5. GA4 콘솔 등록 현황

맞춤 파라미터는 맞춤 측정기준/측정항목으로 등록해야 탐색 보고서에서 쓸 수 있다.
`daiso-finder` 속성(측정 ID `G-RK7N4R9G3G`)에 아래 45개가 **등록 완료**돼 있다
(2026-12-15 에 10-18·11-11·11-30·12-13·12-14 계측분 19개를 추가 등록).
위치: 관리 → 데이터 표시 → 맞춤 정의. 범위는 전부 `이벤트`.

### 맞춤 측정기준 32개

| 보고서에 보이는 이름 | 파라미터 |
| --- | --- |
| 유입 채널 | `entry_channel` |
| 유입 페이지 | `entry_path` |
| 유입 소스 | `entry_source` |
| 유입 리퍼러 호스트 | `entry_referrer_host` |
| 실행 모드 | `display_mode` |
| 방문자 유형 | `visitor_type` |
| 현재 여정 단계 | `journey_step` |
| 퍼널 단계 | `step_name` |
| 이전 단계 | `previous_step` |
| 단계 진행 여부 | `is_step_forward` |
| 이탈 페이지 | `exit_path` |
| 이탈 시 도달 단계 | `reached_step` |
| 이탈 방식 | `exit_intent` |
| 이탈 트리거 | `exit_reason` |
| 검색 유형 | `search_type` |
| 검색어 | `keyword` |
| 검색 결과 없음 | `is_empty` |
| 매장 코드 | `branch_code` |
| 검색어 모양 | `query_kind` |
| 직전 검색과의 관계 | `prev_keyword_relation` |
| 검색어 완화 방식 | `relaxed_step` |
| 마지막 검색 0건 | `last_search_empty` |
| 연속 0건 횟수 | `empty_streak` |
| 빈 결과 원인 | `empty_reason` |
| 목적 달성 경로 | `found_via` |
| 검색 오류 유형 | `error_kind` |
| 이탈 시 대기 검색 | `pending_search` |
| 이동한 매장 코드 | `to_branch_code` |
| 설치 플랫폼 | `platform` |
| 설치 방법 | `method` |
| 설치 창 결과 | `outcome` |
| 다이소몰 진입 위치 | `source` |

### 맞춤 측정항목 13개

| 이름 | 파라미터 | 단위 |
| --- | --- | --- |
| 퍼널 단계 번호 | `step_index` | 일반 |
| 최대 도달 단계 | `max_step_index` | 일반 |
| 검색 결과 수 | `result_count` | 일반 |
| 결과 내 순번 | `result_position` | 일반 |
| 최대 스크롤 비율 | `max_scroll_percent` | 일반 |
| 재고 수량 | `stock` | 일반 |
| 체류 시간 | `engaged_seconds` | 초 |
| 진입 후 경과 시간 | `seconds_since_entry` | 초 |
| 검색어 길이 | `query_length` | 일반 |
| 직전 검색과의 간격 | `seconds_since_prev_search` | 초 |
| 검색 소요 시간 | `duration_ms` | 밀리초 |
| 이탈 시 대기 시간 | `pending_search_seconds` | 초 |
| 훑어본 상품 수 | `scanned_count` | 일반 |

`journey_id` 는 세션마다 값이 달라 카디널리티가 높으므로 측정기준으로 등록하지
않았다. 세션 단위 집계는 GA4 기본 `세션` 측정항목을 쓰면 된다. 나머지 파라미터
(`is_restored`, `hidden_count`, `link_domain`, `percent_scrolled` 등)도 필요해질
때 같은 방법으로 추가하면 된다. 할당량은 측정기준 32/50, 측정항목 13/50.

`empty_streak` 은 처음엔 측정항목으로 적어 두었지만, 1·2·3회 같은 분포를 나눠 보려고
측정기준으로 등록했다. 자유 입력값인 `relaxed_keyword` 는 값 종류가 너무 많아
등록하지 않았다. 등록 전에 보낸 값은 소급되지 않는다.

탐색에 쓰는 예: `query_kind` × `is_empty`(0건률) · `prev_keyword_relation` ×
`is_empty`(0건 뒤 고쳐 쓰기의 성공률) · `page_exit` 의 `last_search_empty`(0건을 보고 나간
비율).

주요 이벤트(관리 → 데이터 표시 → 이벤트에서 별표)로 표시할 이벤트:
`product_found`(목적 달성), `branch_directions_click`(매장 방문 의사),
`pwa_installed`. `product_located` 는 이벤트 이름이 아니라 `funnel_step` 의
`step_name` 값이라 주요 이벤트로 고를 수 없다. 2026-10-18 기준 주요 이벤트는
기본값 `purchase` 하나뿐이었고, 2026-11-30 에 `product_found` 를 추가했다(집계는
기본값인 이벤트마다. 소급되지 않으므로 그 전 기간은 이벤트 수로 본다).

### 탐색 대시보드 — "다이소 파인더 대시보드"

탐색 → `다이소 파인더 대시보드`(자유 형식, 기간 지난 28일). 탭 하나가 질문 하나다.

| 탭 | 행 × 열 · 값 · 필터 | 보는 것 |
| --- | --- | --- |
| 1. 퍼널 단계 | `step_name` · 이벤트 수/총 사용자/세션수 | 단계별 도달 인원 |
| 2. 유입 채널 × 퍼널 | `entry_channel` × `step_name` · 총 사용자 | 채널별 전환 차이 |
| 3. 이탈 지점 | `reached_step` × `exit_intent` · 이벤트 수 · `page_exit` | 어디서 나갔나 |
| 4. 검색어·빈 결과 | `search_type`, `keyword` × `is_empty` · 이벤트 수/총 사용자 · `search_result` | 결과 0건 검색어 |
| 5. 검색 오류 | `search_type`, `keyword` · 이벤트 수/총 사용자 · `search_error` | 실패한 검색 |
| 6. 매장별 퍼널 | `branch_code` × `step_name` · 총 사용자 | 수요가 몰리는 매장 |
| 7. PWA·재방문 | `display_mode`, `visitor_type` × `step_name` · 총 사용자 | 설치·재방문 효과 |

탐색은 맞춤 측정기준을 20개까지만 가져올 수 있어서 `entry_source`,
`entry_referrer_host` 는 빼 두었다. 2026-12-15 추가 등록분으로
탭 5 의 행을 `error_kind` 로, 탭 4 에 `empty_reason` 을 열로 넣을 수 있다.

### 향상된 측정의 페이지 변경 추적 — 꺼져 있음

데이터 스트림 → 향상된 측정 → 페이지 조회 → 고급 설정의
**"브라우저 방문 기록 이벤트를 토대로 한 페이지 변경사항"** 은 2026-10-18 에
꺼져 있음을 확인했다. 이 앱은 `page_view` 를 직접 보내고(`src/lib/journey.ts`),
검색 조건도 `history.pushState` 로 URL 에 넣기 때문에 이 설정을 켜면
① SPA 이동마다 `page_view` 가 두 번 기록되고 ② 검색할 때마다 페이지뷰가
하나씩 더 붙는다. 켜지 않는다.

같은 화면의 나머지 향상된 측정(스크롤, 이탈 클릭, 사이트 검색, 양식 상호작용)은
켜져 있어 직접 보내는 이벤트와 겹친다: `scroll` ↔ `scroll_depth`,
`click` ↔ `outbound_click`, `view_search_results` ↔ `search_result`,
`form_start` ↔ `branch_search`/`product_search`. 보고서에서는 직접 보내는
쪽을 쓴다.

## 6. 계측을 추가할 때

- 단계를 늘리려면 `JOURNEY_STEPS` 배열에 넣는다. 순번이 바뀌면 과거 데이터의
  `step_index` 와 어긋나므로, 중간 삽입보다 뒤에 붙이는 편이 안전하다.
- 개인정보는 보내지 않는다. 검색어(`keyword`)는 상품·지점명이라 남기지만,
  위치 검색은 좌표 대신 `(location)` 으로만 기록한다.
- 파라미터 값은 100자, 이벤트당 파라미터는 25개가 GA4 한도다. 긴 문자열은
  `slice(0, 100)` 해서 보낸다.
- 이벤트 이름을 새로 만들기 전에 기존 이름 + 파라미터로 표현할 수 있는지 본다
  (GA4 이벤트 이름은 속성당 500개 한도).
- `funnel_step` 은 `trackJourneyStep()` 으로만 보낸다. 상태(마지막 단계,
  최대 단계)를 함께 갱신해야 이탈 이벤트의 `reached_step` 이 맞는다.
