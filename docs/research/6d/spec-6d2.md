# 6d-2 명세 — 사람 선수 NECTAR 자동 투입

계획·결정·공식 근거는 `plan-6d2.md`다(어긋나면 그쪽이 이긴다). 구현 뒤의 값·위치·한계는 `docs/reference/human-player-6d2.md`에 있다. 표기: `[확인]` 공식 문서, `[가정]` 출처 없음(`docs/assumptions.md` 6d-2 표에도 적음), `[결정]` 설계.

## 0. 바뀌는 것과 바뀌지 않는 것

바뀌는 것: 시즌 데이터 `FieldElements.humanPlayer`, 세계 설명 판 9와 묶음 `humanPlayer`, `ElementWorld.setHumanEntries`, 일정 계산 `HumanPlayer`, 메인 세션 연결, 개인 설정 둘, 알림 둘, 열셋째 기준 해시.

바뀌지 않는 것: 사이드카(Java)·프로토콜 4, `PROJECT_VERSION` 14, 메시 캐시, 센서 카탈로그·입력 키, 경기 점수 규칙, 기준 해시 1~12. 묶음 `humanPlayer`가 없는 세계는 새 코드가 돌지 않는다.

## 1. 시즌 데이터

- `FieldElements.humanPlayer?: { alliance, kind, count }[]`. 얼라이언스마다 하나까지이고 배열 순서가 공 번호 순서다. BIOBUZZ는 빨강 `nectarRed` 5, 파랑 `nectarBlue` 5 `[확인: CM 10.3.1]`.
- `checkFieldSpec`이 겹침(얼라이언스·종류), 모르는 종류, 양의 정수 개수, 그 얼라이언스의 LOADING ZONE이 있는지, 180° 짝을 확인한다. 시작 배치(`layout`)에는 이 묶음을 둘 수 없다.

## 2. 세계 설명과 대기 공

- `WORLD_SPEC_VERSION` 9. `elements.groups`에 `humanPlayer`를 받는다. 모양은 8과 같고 공 수 한도(`MAX_WORLD_ELEMENTS` 64)에 사람 선수의 공도 센다.
- `elementSpawns`는 배치 → 프리로드 → 사람 선수 순서로 낸다. 사람 선수의 공은 `out: true`이고 물리·표시·센서·점수에 없다. 자리는 LOADING ZONE 벽 바깥 한 점이며 뜻은 "아직 필드에 없음"뿐이다.
- `setHumanEntries(번호들)`: 부를 때마다 앞의 요청을 바꾼다. 다음 틱 경계에 순서대로 그 종류의 LOADING ZONE 첫 빈 자리에 속도 0·깨어 있는 상태로 놓는다. 빈 자리가 없으면 요청이 남아 있는 동안 틱마다 다시 본다. 없는 번호, 사람 선수가 넣지 않는 종류, 이미 필드 안인 공은 무시한다.
- 자리와 빈 자리 판정은 6a의 POLLEN 다시 넣기와 같은 함수다: 벽 앞 칸을 가운데부터, 로봇 외곽·충돌체·다른 공과 `SLOT_GAP` 0.5 mm 넘게 떨어진 칸.
- 알림: 처음 넣은 공은 `humanPlayerEntry { alliance, entered, left }`, 나갔다 돌아온 공은 `elementReentered`, 자리가 없으면 `humanPlayerBlocked { alliance }`. 같은 code·params는 실행마다 한 번이다.

## 3. 투입 일정 `HumanPlayer`

`plan(tNanos, startNanos, view)`는 틱마다 한 번 불리고 지금 넣으려는 공 번호를 돌려준다. 순수·결정적이다.

- 첫 호출에서 필드 밖인 NECTAR가 사람 선수가 든 공이다.
- **허락:** START 뒤에 자기 색 HIVE의 넘어간 횟수가 늘면 그만큼 허락 수가 는다 `[확인: G426 A]`. TeleOp에서 START 뒤 60초(= 120 − 60)부터는 남은 공 모두가 허락된다 `[확인: G426 B]`.
- **한 번에 하나:** 넣을 공이 생긴 때부터 지연을 세고, 지나면 그 공을 요청한다. 다음 공의 지연은 앞 공이 필드에 들어간 것을 본 뒤부터 센다 `[가정]`.
- 기다리던 공이 있을 때 60초가 되어도 준비하던 시간은 그대로 잇는다.
- **나간 공:** 필드에 있던 NECTAR가 밖으로 나가면 `REENTRY_DELAY_NANOS`(3초) 뒤 요청한다. 허락 수에 세지 않는다 `[확인: 10.8.2]`, 시간은 `[가정]`.
- START 전에는 아무것도 요청하지 않는다.
- 상수: `DEFAULT_HUMAN_PLAYER_DELAY` 3, `MAX_HUMAN_PLAYER_DELAY` 30.

## 4. 메인 세션

- `PlayInitRequest.humanPlayer?: { delaySeconds }`(0–30, 다른 키·범위 밖이면 요청을 거절).
- `createSessionHumanPlayer`는 설정·묶음·세계 접근자가 모두 있을 때만 만든다. 점수 설정은 보지 않는다.
- 틱마다 `world.step` 뒤 경기 관측 다음에 `plan` → `setHumanEntries`. 그래서 투입은 요청한 틱의 다음 틱 경계에 일어난다.
- STOP이 적용된 틱, STOP 없이 끝난 실행, 예외에서 요청을 비우고 접는다. 정지 대기 동안에도 넣지 않는다. 예외는 `worldError`로 한 번 알리고 실행은 이어 간다.

## 5. 렌더러

- 개인 실행 설정 `humanPlayer`(기본 켬)·`humanPlayerDelay`(기본 3, 0–30으로 자름). 환경 설정 › 시뮬레이션과 Field 인스펙터 '경기 요소'에 같은 칸이 있다. 경기 요소를 끄면 쓰지 않는다.
- `withElements`는 설정이 켜졌고 시즌에 사람 선수가 있을 때만 묶음을 더한다. 편집 중 씬 뷰와 센서의 공 층에는 넣지 않는다.
- 알림 둘은 Console 안내(info)이고 얼라이언스마다 문구가 있다.

## 6. 받아들이는 기준

기준 해시 1~12 그대로, 열셋째 추가. 일정 단위 시험, 월드 투입 시험, 진짜 세션 + 월드 시험, 렌더러 설정·문구·첫 틱 시험, 실제 앱에서 투입 시각 확인.
