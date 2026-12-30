# 점수·경기 시계·규칙 알림(6d-1) 기준 문서

이 문서는 SandBot 시뮬레이터의 6d-1 단계(경기 관측기가 월드의 읽기 전용 상태에서 경기 단계 시계·얼라이언스별 예상 점수·사건을 세는 것, 메인 프로세스 세션의 `match` 이벤트·STOP 뒤 정지 대기·TeleOp 2:00 자동 정지, 렌더러의 경기 탭·툴바 단계 배지·Console 사건·개인 설정, 열두째 기준 해시)가 쓰는 규칙·상수·수식·결정사항을 한곳에 적는다. 6d-1의 명세와 계획(`docs/research/6d/spec-6d1.md`(영어 계약), `docs/research/6d/plan-6d1.md`(한국어, 어긋나면 이쪽이 이긴다))은 저장소에 있다. 그 밑의 구현 보고·적대적 리뷰 보고는 저장소에 없다(11절). 그래서 코드(`src/shared/sim/match/`·`seasons/fieldSpec.ts`·`seasons/biobuzz.ts`·`world.ts`·`elements/elementWorld.ts`, `src/shared/play.ts`, `src/main/sidecar/session.ts`·`match.ts`·`failSafe.ts`·`launch.ts`, `src/renderer/src/play/matchState.ts`·`matchModel.ts`·`matchOptions.ts`·`playStore.ts`·`playSettings.ts`·`playActions.ts`·`consoleModel.ts`, `play/ui/MatchView.tsx`·`MatchBadge.tsx`·`SimulationPreferences.tsx`, `editor/field/FieldMatchSection.tsx`)와 CLAUDE.md, `docs/assumptions.md`의 "6d-1" 표가 곧 원본이다. 각 값은 값 · 단위 · 위치(파일·상수·함수 이름, 줄 번호 없음) · 상태(`[확인: …]`, `[가정: …]`, `[결정: …]`, 표시 없는 코드 값)와 근거를 적었다. 수식은 코드의 변수 이름을 그대로 써서 다시 구현할 수 있게 했다. 단위는 내부 SI(미터·라디안·정수 나노초)다. 공 물리는 `docs/reference/balls-6a.md`가, HIVE·CELL·FLOWER 부품은 `docs/reference/hive-flower-6b.md`가, 공 층(`BallRays`)은 `docs/reference/ball-rays-6c.md`가 맡는다. 여기서는 6d-1이 더하거나 바꾼 것만 적는다.

## 목차

0. 읽는 법
1. 범위와 설계 결정
2. 시즌 데이터 `FieldScoring`
3. 월드 읽기 접근자(`matchView`·`atRest`)
4. 관측기(`MatchObserver`)
5. 메인 프로세스(세션)
6. 렌더러
7. 버전과 기준 해시 열두째
8. 성능
9. 시험이 지키는 성질
10. 알려진 한계·남은 일(6d-2·6d-3 이음새 포함)
11. 원본 조사 자료 상태

---

## 0. 읽는 법

### 0.1 상태 표기

코드 주석의 표기를 그대로 쓴다.

| 표기        | 뜻                                                                                                          |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| `[확인: …]` | 공식 문서(BIOBUZZ Competition Manual TU12)·공식 필드 CAD·코드에서 출처를 주석이 적은 값                     |
| `[가정: …]` | 출처 없이 정한 값. 공식 규정이 수치를 말하지 않는 곳의 어림이고, 실측·공식 판정으로 바꿀 대상               |
| `[결정: …]` | 설계로 정한 값(이유가 주석에 있음). `사용자 결정`은 사용자와 합의한 값, `6d-1 리뷰`는 적대적 리뷰가 고친 값 |
| 표시 없음   | 수치·안정화 상수이거나 다른 상수에서 계산한 값                                                              |
| 계산값      | 이 문서를 쓰며 코드를 돌려 얻거나 환산한 값(시험이 단언하는 값은 "시험"이라 적음)                           |

공식 출처(CM = Competition Manual, 2026-12-06에 TU12까지 다시 읽음): 10.1·10.4(경기 구간), Table 10-2(점수), Table 10-4(페널티), 10.5(득점 판정 A–E, 10.5.1 HIVE·CELL, 10.5.2 FLOWER, 10.5.3 GARDEN, 10.5.4 LEAVE·PARK), G410, 9.11, 용어집. TU12가 바꾼 것은 G411 문구 하나뿐이다(10.4·10.5·G403·G407·G410은 TU11과 같다). FIRST Q&A 1–66 가운데 49·53·54·55·59·60·64·66은 답이 없다(그 가운데 54 "멈춤", 59 "TIP·CELL의 얼라이언스"가 6d-1의 `[가정]`에 걸린다).

### 0.2 단위·좌표·기호

| 항목        | 규약                                                                                                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 단위        | 길이 m, 각 rad, 시간은 정수 나노초(`tNanos`)이고 경기 시계·사건의 `seconds`만 초(실수)다. 표의 mm·in·ms는 환산                                                                                   |
| 좌표        | 필드 좌표(원점 중앙 타일 윗면, +X 관중석 벽, +Y 파랑 벽, Z 위, 반시계 +). 로봇 외곽은 로봇 좌표(`spec.robot.footprint`, 반시계가 아니면 방향 부호로 바로잡음)에서 요(yaw)만큼 돌려 자세에 더한다 |
| 얼라이언스  | `'red'`·`'blue'`. HIVE의 색은 `hive.key` `'hiveRed'`·`'hiveBlue'`, 공의 색은 종류(`nectarRed`·`nectarBlue`, POLLEN은 색 없음), 구역의 색은 `zone.alliance`                                       |
| START 시각  | `startNanos`: START가 적용된 틱의 가상 시간(아직이면 null). 경기 시간 `elapsed = max(0, tNanos − startNanos)`                                                                                    |
| 구조물 번호 | FLOWER는 `FieldSpec.structures`의 9(−X 벽)·10(+X 벽)·11(빨강 벽)·12(파랑 벽). 축은 위 고리 부품(`flowerRingTop`)의 중심이고 시험 도구 `FLOWER_AXES`가 값을 고정한다                              |
| 위치 열     | `src/shared/sim/` 아래 파일은 폴더를 생략했다. 메인은 `src/main/sidecar/`, 렌더러는 `src/renderer/src/`부터 적었다                                                                               |

### 0.3 파일 지도

| 파일                                                                                                                                      | 역할                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `match/types.ts`                                                                                                                          | 타입 `MatchFlavor`·`MatchPhase`·`MatchClock`·`AllianceScore`·`MatchScore`·`MatchEvent`·`MatchRule`·`MatchView`·`MatchHiveView`·`MatchOptions`, `emptyAllianceScore`·`emptyMatchScore`                           |
| `match/matchObserver.ts`                                                                                                                  | `MatchObserver`(시계·점수·사건), 상수 `MAX_MATCH_EVENTS`·`MAX_RULE_EVENTS`·`CONTROL_MIN_BALLS`·`CONTROL_MIN_NANOS`                                                                                              |
| `seasons/fieldSpec.ts`·`seasons/biobuzz.ts`                                                                                               | `FieldScoring`·`FieldSpec.scoring?`·`checkScoring`, `BIOBUZZ_SCORING`('none'은 null)                                                                                                                            |
| `world.ts`                                                                                                                                | `PhysicsWorld.matchView()`·`atRest()`, 상수 `AT_REST_PLANAR_SPEED`·`AT_REST_YAW_RATE`·`AT_REST_JOINT_SPEED`                                                                                                     |
| `elements/elementWorld.ts`                                                                                                                | 읽기 전용 접근자 `robotTouchCount()`·`hiveKeyAt`·`hiveAngleAt`·`hiveTipsAt`·`hiveAsleepAt`·`allAtRest()`와 쓰기 전용 세기 `restTimer`                                                                           |
| `src/shared/play.ts`                                                                                                                      | `PlayMatchOptions`, `PlayInitRequest.match?`, `PlayEvent`의 `match` 변형(`judging?`·`final?`)                                                                                                                   |
| `src/main/sidecar/match.ts`                                                                                                               | `createSessionMatch`(관측기·`SessionMatch`를 실행마다 만듦)                                                                                                                                                     |
| `src/main/sidecar/session.ts`                                                                                                             | `SessionMatch`·`MatchObserverLike`, 관측 호출, `match` 이벤트(`sendMatch`), 정지 대기(`beginRest`·`restBatch`), TeleOp 2:00 정지, 상수 `MATCH_INTERVAL_MS`·`REST_WAIT_NANOS`·`REST_BATCH_TICKS`·`REST_BATCH_MS` |
| `src/main/sidecar/failSafe.ts`                                                                                                            | `failSafeOutputs`(정지 대기가 쓰는 fail safe 출력)                                                                                                                                                              |
| `src/main/sidecar/launch.ts`·`controller.ts`·`index.ts`·`world.ts`                                                                        | `parseMatchOptions`(검증), 팩토리 연결(`deps.match`), `SimWorld.matchView?`·`atRest?`                                                                                                                           |
| `play/matchState.ts`·`matchModel.ts`·`matchOptions.ts`                                                                                    | 경기 조각(`MatchData`·`applyMatchEvent`·`matchBadgeKey`), 경기 탭 모델(`matchRows`·`matchLogLines`·`formatMatchTime`), INIT 요청(`matchRequestFor`·`seasonHasScoring`)                                          |
| `play/playStore.ts`·`playSettings.ts`·`playActions.ts`·`consoleModel.ts`                                                                  | `match` 조각·`match` 이벤트 처리, 개인 설정 `alliance`·`matchScore`·`autoStopTeleop`·`DOCK_TABS`, INIT, Console 본문 `matchTip`·`matchFoul`·`matchRule`·`matchFinal`                                            |
| `play/ui/MatchView.tsx`·`MatchBadge.tsx`·`SimulationPreferences.tsx`·`PlayDock.tsx`, `editor/field/FieldMatchSection.tsx`, `i18n/locales` | 경기 탭, 툴바 단계 배지, 환경 설정 칸, 도크 탭, Field 인스펙터 얼라이언스 칸, 문구(`match.*`·`preferences.simulation.*`·`field.inspector.match.*`)                                                              |
| 시험                                                                                                                                      | 9절                                                                                                                                                                                                             |

### 0.4 데이터 흐름

1. 월드(`PhysicsWorld`)는 경기를 모른다. 틱마다 `world.step` 뒤에 세션이 읽기 전용 `matchView()`(로봇 자세·공 층·HIVE 상태·로봇에 닿은 공 수)를 읽는다.
2. 세션(메인 프로세스)이 `MatchObserver.observe(tNanos, startNanos, view)`를 부른다. 관측기는 순수·결정적 TS이고 월드에 아무것도 쓰지 않는다. 시계·점수·사건이 나온다.
3. 세션이 새 `match` PlayEvent로 렌더러에 보낸다(단계가 바뀌거나 사건이 있으면 바로, 아니면 100 ms 간격). STOP이 적용되면 관측기에 `stop`을 부르고, 세계를 마지막 출력으로 "모두 멈춤"(`atRest()`)까지 최대 10 s(가상) 더 돌린 뒤(`judging`) `finish`로 마지막 평가(`final`)를 보낸다.
4. 렌더러가 `playStore`의 `match` 조각에 반영하고 경기 탭·툴바 배지·Console이 그것을 보인다. 개인 설정(얼라이언스·점수 켜기·TeleOp 자동 정지)은 INIT의 `PlayInitRequest.match`로만 메인에 간다.
5. 프로젝트 파일·세계 설명·사이드카 프로토콜·센서 카탈로그는 바뀌지 않았다. 사이드카(Java)는 경기를 모른다.

---

## 1. 범위와 설계 결정

### 1.1 6d의 분할과 6d-1의 범위

6단계(공)의 마지막 하위 단계 6d를 사용자 결정(2026-12-06)으로 셋으로 나눴다. 병합은 사용자가 말할 때만 한다.

| 6d-1에 있는 것                                                                                                   | 6d-1에 없는 것(결정·뒤 단계)                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 경기 단계 시계(AUTO 30 s·전환 8 s·TELEOP 2:00, START 기준)와 마지막 1분 표시                                     | 사람 선수 NECTAR(6d-2에서 구현됨: `human-player-6d2.md`)                                                                     |
| 얼라이언스별 예상 점수(Table 10-2: LEAVE·PARK·HIVE TIP·CELL·FLOWER·Bottom NECTAR·GARDEN)                         | AUTO→TELEOP 이어 가기(6d-3: 1단계, 유효하면 기본 켬)                                                                         |
| 점수가 붙는 반칙은 G410(MAJOR FOUL 20점은 상대 몫)뿐. G407 CONTROL 근사는 알림만(점수 없음)                      | G402–G404·G409·G411·G417–G421 등 의도·두 번째 로봇·심판 판단이 필요한 규칙, MINOR FOUL                                       |
| STOP 뒤 정지 대기(최대 10 s 가상)와 "판정 중", 마지막 평가 `final`                                               | RP(SWARM·POLLINATOR·WIN·TIE). 로봇 하나라 SWARM 16 불가·상대 점수 없음                                                       |
| 새 `match` PlayEvent, 경기 탭·툴바 단계 배지·Console 사건                                                        | 프로젝트 파일·세계 설명·사이드카 프로토콜·센서 카탈로그 변경, 사이드카 쪽 변경                                               |
| 개인 실행 설정 `alliance`(기본 빨강)·`matchScore`(기본 켬)·`autoStopTeleop`(기본 끔), TeleOp 2:00 자동 정지      | 득점 얼라이언스를 정하는 공식 답(Q&A 59)·FLOWER 득점 부피 공식 치수(CAD Reference 10-4)·"멈춤"의 수치(Q&A 54): 모두 `[가정]` |
| 시즌 데이터 `FieldSpec.scoring`(BIOBUZZ만, `'none'`·모르는 시즌은 null이라 관측기·점수가 없음), 열두째 기준 해시 |                                                                                                                              |

### 1.2 사용자 결정(2026-12-06, `plan-6d1.md`)

| 질문                  | 결정                                                                                                                                                                                                                                                                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6d를 어떻게 나누나    | **세 단계, PR 셋.** 6d-1 점수·경기 시계·규칙 알림 → 6d-2 사람 선수 NECTAR → 6d-3 AUTO→TELEOP 이어 가기                                                                                                                                                                                                                                                      |
| 로봇의 얼라이언스     | **개인 실행 설정**(빨강/파랑, 기본 빨강). 프로젝트 파일·`PROJECT_VERSION` 변화 없음                                                                                                                                                                                                                                                                         |
| 사람 선수 (6d-2)      | 자동 일정(같은 색 HIVE가 넘어간 뒤 지연 후 1개, 남은 60초 이하에 나머지 전부). 6d-1은 손대지 않는다                                                                                                                                                                                                                                                         |
| 이어 가기 (6d-3)      | 1단계, 유효하면 기본 켬. 6d-1은 손대지 않는다                                                                                                                                                                                                                                                                                                               |
| TeleOp 2:00 자동 정지 | 개인 설정이고 **기본 끔**(기존 동작 보존). 점수·경기 시계(`matchScore`)가 켜져 있고 시즌에 득점표가 있을 때만 동작한다(호스트가 그때만 관측기를 만든다)                                                                                                                                                                                                     |
| 기본안(이의 없이 둠)  | 점수는 공식 Table 10-2의 값이고 "예상 점수"로 보인다. 해석이 갈리는 곳은 모두 `[가정]`이다. CELL·GARDEN·FLOWER는 공 하나당 점수, TIP과 CELL은 그 HIVE 색 얼라이언스 몫, GARDEN은 그 GARDEN의 색, FLOWER는 가장 위 NECTAR 색이 소유, Bottom NECTAR는 FLOWER마다 전체에서 가장 아래 NECTAR의 색. 페널티는 G410만 점수에 넣고 "상대에게 준 점수"로 따로 보인다 |

### 1.3 설계 결정

| 결정                                           | 내용                                                                                                                                                                                                                                                                                                                                      | 상태                            |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 월드는 경기를 모른다                           | `PhysicsWorld`는 읽기 접근자 `matchView()`·`atRest()`(와 `ElementWorld`의 읽기 전용 값)만 더한다. 관측기는 메인 세션이 월드 밖에서 돌린다. 기준 해시 1–11은 바이트 그대로이고 접근자는 몇 번을 불러도 `step` 결과를 바꾸지 않는다(차분 시험)                                                                                              | 설계                            |
| 관측기는 순수·결정적                           | 벽시계·난수·`Map` 순서에 기대지 않고, 틱마다 불리므로 할당을 줄였다(작업 칸 재사용). 초월 함수는 로봇 요와 HIVE 각의 `cos`·`sin`뿐(월드가 이미 쓰는 같은 함수)이고 나머지는 사칙연산·`sqrt`·비교다                                                                                                                                        | 설계                            |
| 점수는 "예상"이다                              | 화면 이름이 "예상 점수"이고 도움말에 "공식 판정은 사람이 한다(CM 10.5)"가 있다. 해석이 갈리는 곳은 모두 `[가정]`이다                                                                                                                                                                                                                      | `[결정: plan-6d1]`              |
| OpMode 종류가 점수 열을 정한다                 | Autonomous OpMode = AUTO 열(LEAVE·PARK `parkAuto`·TIP `tipAuto`), TeleOp OpMode = TELEOP 열(PARK `parkTeleop`·TIP `tipTeleop`·CELL·FLOWER·Bottom NECTAR·GARDEN, LEAVE는 0). 시계의 구간은 사건의 이름표일 뿐 열을 바꾸지 않는다. Autonomous에서 TELEOP 열 항목은 **개수만** 세고 0점이다(Table 10-2가 TELEOP 열에만 둔다)                 | `[결정]` + `[확인: Table 10-2]` |
| 점수는 매 관측 상태에서 다시 센다              | 누적 오차가 없다. 사건에서 오는 항목(TIP·반칙)만 누적한다. START 전에는 모든 값이 0이다(경기 전에 놓인 공은 점수가 아니다)                                                                                                                                                                                                                | 설계                            |
| `match`는 새 append-only 채널                  | `simNotice`는 실행마다 한 번·64개 한도라 되풀이되는 벌점을 나르지 못한다. `match` 이벤트는 `runId`가 붙고 사건을 빠뜨리지 않으며(throttle이 사건을 버리지 않는다) 관측기가 없으면 하나도 오지 않는다                                                                                                                                      | `[결정: plan-6d1]`              |
| 경기 시계는 STOP 틱에 멈춘다                   | `clock()`의 `seconds`·`periodRemaining`·`finalMinute`는 STOP이 적용된 틱(`stopElapsed`)에 얼린다. 사건(`tip`·`foul`·`rule`)과 `final`의 `seconds`는 실제로 흐른 시간 그대로다(정지 대기 중 TIP은 그때의 시각을 갖고, `final.seconds`는 얼린 시계보다 늦다)                                                                                | `[결정: 6d-1 리뷰]`             |
| START 전에 끝난 실행은 경기가 아니다           | INIT 뒤 START 없이 STOP·충돌로 끝나면 세션 `matchStop`이 일찍 돌아가 `observer.stop`·정지 대기·`judging`·`final`이 없고 시계는 `pre`에 머문다. 이미 쌓인 사건만 `final` 없는 `match` 이벤트로 비운다                                                                                                                                      | `[결정: 6d-1 리뷰]`             |
| 정지 대기 묶음은 틱 수와 실제 시간 둘로 끊는다 | 한 묶음은 `REST_BATCH_TICKS` 100틱, 그리고 실제 시간 `REST_BATCH_MS` 10 ms를 넘으면 끊고 이벤트 루프에 양보한다(틱 하나의 비용이 장면마다 약 100배 다르다: 공이 엉킨 장면에서 100틱이 0.8–1.1 s 메인을 막았다). 가짜 시계(`now()`가 늘 같음)는 틱 수 한도만 본다                                                                          | `[결정: 6d-1 리뷰]`             |
| 정지 대기의 fail safe 출력                     | 사이드카가 fail safe를 걸지 못하고 끝나면(충돌·프로토콜 오류·stall 종료, 마지막 받은 틱의 `phase !== 'stopping'`) 마지막 구동 출력 대신 `failSafeOutputs`(모터 `enabled:false`·`power:0`·`apiPower:0`·`velocity:null`, 서보 `pwm:false`, 나머지 그대로)를 세계에 준다. 정상 STOP·OpMode 반환은 늘 `stopping` 틱이라 그 출력을 그대로 쓴다 | `[결정: 6d-1 리뷰]`             |
| G410 사건에 NECTAR 색                          | `foul` 사건의 `params`가 `{ structure, nectar, color }`이고 `color`는 `'red'`·`'blue'`(그 NECTAR의 색)다. 공 번호는 화면 어디에도 없어 사람이 어느 공인지 알아보는 길이다. Console은 "빨강/파랑 NECTAR"로 보인다                                                                                                                          | `[결정: 6d-1 리뷰]`             |
| 정지 대기가 보는 "쉼"은 속도만 본다            | `allAtRest()`는 6a의 `sleepTimer`(로봇 섬·이력 스프링 되찾기 때문에 잠들지 못하는 공이 있다)가 아니라 속도만 보는 새 `restTimer`(쓰기 전용, 물리에 쓰지 않음)로 같은 문턱(`SLEEP_SPEED` 5 mm/s·`SLEEP_TIME` 0.5 s)을 쓴다. 서 있는 로봇이 쥔 공이나 FLOWER 기둥 위의 NECTAR 때문에 대기가 늘 상한까지 가지 않게 한다                      | `[결정: 6d-1]`                  |
| GARDEN 겹침은 실제 원판–사각형 거리다          | 명세는 "사각형을 반지름만큼 넓힌 것"이었지만 코드는 점에서 사각형까지의 실제 거리 제곱 ≤ r²(둥근 모서리)다                                                                                                                                                                                                                                | `[결정: 6d-1 A]`                |
| FLOWER 축은 위 고리 부품 중심                  | 6b가 위 고리를 로봇용 볼록 기둥 하나와 공용 22.5° 조각 16개로 갈라 같은 이름 부품이 여럿이라, `checkScoring`은 "하나 이상이고 모두 같은 (x, y) 중심"을 요구한다(명세는 "정확히 하나")                                                                                                                                                     | `[결정: 6d-1 A]`                |
| 관측기가 던지면 경기 이벤트만 접는다           | 세션 `matchGuard`가 던진 관측기를 한 번 `worldError`로 알리고 그 실행의 경기 이벤트를 끊는다. 실행은 계속된다                                                                                                                                                                                                                             | 설계                            |
| START 틱은 두 번 관측한다                      | START 명령이 큐에 들어가기 전에 그 틱은 `startNanos` null로 이미 한 번 관측되었으므로, 답을 보낼 때 같은 `tNanos`·`startNanos = tick.tNanos`로 한 번 더 관측한다(관측기가 첫 non-null `startNanos`로 시작하는 쪽과 호환, 같은 `tNanos` 중복은 무해)                                                                                       | `[결정: 6d-1 B]`                |

### 1.4 Unity 대응과 임시 편차

6d-1은 Unity에 대응이 없는 경기 규칙 층이다. 도크의 "경기" 탭은 Console·Inspector 탭 구조를 따르고, 툴바의 단계 배지는 Unity Play 모드 단추 옆의 상태 표시 자리다. 새 임시 편차는 없다.

### 1.5 명세(spec-6d1)와 구현이 다른 곳

문서가 아니라 코드가 원본이다. 아래는 코드를 읽으며 본 차이다.

| 항목                    | 명세·계획                                                                                 | 코드                                                                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `atRest()`의 공 항      | 모든 공이 잠들었거나 필드 밖                                                              | 속도만 보는 `restTimer`(1.3절). 로봇에 닿은 공은 6a 규칙으로 잠들지 못하고 모양을 되찾는 공은 `sleepTimer`가 0이라, 잠들기만 보면 대기가 늘 상한까지 갔다                                          |
| GARDEN 겹침             | 사각형을 반지름만큼 넓힘                                                                  | 실제 원판–사각형 거리 ≤ r(둥근 모서리)                                                                                                                                                             |
| FLOWER 위 고리 부품     | 구조물마다 `flowerRingTop` 정확히 하나                                                    | 하나 이상, 모두 같은 (x, y) 중심(6b 부품 구성)                                                                                                                                                     |
| 구역 검사               | 없음                                                                                      | `checkScoring`이 LOADING ZONE·GARDEN이 얼라이언스마다 정확히 하나여야 한다고 확인(빠지거나 겹치면 PARK·GARDEN 점수가 조용히 0이거나 엉뚱한 쪽이 된다, 6d-1 리뷰)                                   |
| 열두째 해시 장면        | 한 장면(`hiveTip()` + 떨어뜨린 NECTAR + 구역에 선 로봇 + GARDEN 공)                       | 두 장면의 해시를 이은 것(1000틱 `matchScene()` + 240틱 `parkScene()`): `hiveTip()`의 로봇은 벽에 닿거나 LOADING ZONE에 갈 수 없어 LEAVE·PARK는 둘째 장면이 만든다. G407은 해시에 없다(단위 시험만) |
| `match` 이벤트 간격     | 100 ms(명세 §5.2)                                                                         | 100 ms(`MATCH_INTERVAL_MS`). `src/shared/play.ts`의 이벤트 주석도 "최대 약 10 Hz"로 고쳤다                                                                                                         |
| 검증 위치               | `controller.ts`의 `parseCommand`(§5.1)                                                    | `launch.ts`의 `validateRequest`→`parseMatchOptions`(정확히 세 키, 틀리면 `bad('match')`). `controller.ts`는 팩토리 연결만 한다                                                                     |
| INIT 요청을 보내는 조건 | "세계 설명에 로봇이 있고 `gameElements`가 켜졌거나 시즌에 득점표가 있을 때"(§6)           | 로봇이 있는 세계 설명이 있고 그 실행의 시즌에 득점표가 있을 때. `gameElements` 설정은 관계없다(공을 끄면 LEAVE·PARK만 센다). 점수를 꺼도 키는 보내고 `scoring:false`다                             |
| STOP 뒤 시계            | 명세 없음                                                                                 | 시계는 STOP 틱에 얼고 사건·`final`만 실제 시각을 갖는다(리뷰). START 전에 끝난 실행은 경기가 아니다(리뷰). 정지 대기 묶음이 실제 10 ms로도 끊긴다(리뷰). fail safe 출력(리뷰)                      |
| G410 `params`           | `{ structure, nectar }`                                                                   | `{ structure, nectar, color }`(리뷰)                                                                                                                                                               |
| 득점표 데이터 검사      | `periods` 양수, `finalSeconds` < teleop, 부피·공간 순서, `scoring` null ⇔ `elements` null | 같다. 거기에 얼라이언스마다 LOADING ZONE·GARDEN 정확히 하나, 위 고리 부품 축(위 행)                                                                                                                |
| 관측 호출 시점          | "월드 한 틱 뒤, 틱 답을 만들기 전"                                                        | 같다. 거기에 START 틱 이중 관측(1.3절)과 정지 대기·settle 틱의 관측이 있다                                                                                                                         |

---

## 2. 시즌 데이터 `FieldScoring`

`FieldSpec.scoring?: FieldScoring | null`(`seasons/fieldSpec.ts`)이고 BIOBUZZ만 `BIOBUZZ_SCORING`(`seasons/biobuzz.ts`)을 둔다. `'none'`과 모르는 시즌은 null이라 호스트가 관측기를 만들지 않는다(점수 없음, `PlayInitRequest.match`도 렌더러가 보내지 않음). 시즌 데이터 한곳 규칙에 따라 시즌을 더해도 `PROJECT_VERSION`을 올리지 않는다.

### 2.1 값

| 항목                             | 값                                                                                                          | 단위 | 위치                                                                                                                 | 상태·근거                                                                                                                                                                                                                                                                                                                              |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 구간 길이 `periods`              | auto 30, transition 8, teleop 120                                                                           | s    | `BIOBUZZ_SCORING.periods`                                                                                            | `[확인: CM 10.1·10.4, Table 9-1]`                                                                                                                                                                                                                                                                                                      |
| 마지막 구간 `finalSeconds`       | 60                                                                                                          | s    | `BIOBUZZ_SCORING.finalSeconds`                                                                                       | `[확인: CM G410, 9.11 "60 seconds left"]`: TELEOP 시계 기준 남은 시간이 이 값 이하                                                                                                                                                                                                                                                     |
| 점수 `points`                    | leave 3, parkAuto 5, parkTeleop 5, tipAuto 20, tipTeleop 20, cell 2, flower 2, bottomNectar 5, garden 1     | 점   | `BIOBUZZ_SCORING.points`                                                                                             | `[확인: CM Table 10-2]`. cell·flower·bottomNectar·garden은 TELEOP 열에만 있다                                                                                                                                                                                                                                                          |
| 페널티 `fouls`                   | minor 5, major 20                                                                                           | 점   | `BIOBUZZ_SCORING.fouls`                                                                                              | `[확인: CM Table 10-4]`. 상대 얼라이언스가 받는다. minor는 6d-1이 쓰지 않는다                                                                                                                                                                                                                                                          |
| FLOWER 득점 부피 `flowerVolume`  | zLow 0.133452, zHigh 0.514452, radius 0.0507                                                                | m    | `BIOBUZZ_SCORING.flowerVolume`(= `FLOWER_RING_MIDDLE_W[1]`·`FLOWER_RING_TOP_W[0]`·`FLOWER_RING_TOP_HOLE`)            | `[가정]`: CM 10.5.2는 부피를 "위 고리와 가운데 고리 사이"라 하고 공식 치수는 CAD Reference 10-4(Onshape, 로그인 필요)라 읽지 못했다. z = 가운데 고리 윗면부터 위 고리 아랫면(계산값 5.254 in–20.254 in), 반지름 = 위 고리 구멍(지름 약 3.99 in). Q&A 30의 질문자가 "4.03 in 원기둥"을 말했지만 답이 없다(반지름으로 환산하면 0.0512 m) |
| CELL 공간 `cellCavity`           | xBack 0.239725, xMouth 0.544982, yHalf 0.256007, zFloor −0.037287, zApex 0.327137, roofSlope 0.6389(무차원) | m    | `BIOBUZZ_SCORING.cellCavity`(= `CELL_X_BACK`·`CELL_X_MOUTH`·`CELL_Y`·`CELL_Z_FLOOR`·`CELL_Z_APEX`·`CELL_ROOF_SLOPE`) | `[확인: 공식 필드 CAD, 6b 트레이 값을 다시 적지 않고 그대로 참조(같은 double)]` `[가정: 공 중심이 이 오각형 단면 공간 안이면 CELL에 남았다고 본다. CM 10.5.1 "left in an upward-facing CELL"에 수치가 없다]`                                                                                                                           |
| LEAVE 접촉 허용 `leaveClearance` | 0.001                                                                                                       | m    | `BIOBUZZ_SCORING.leaveClearance`                                                                                     | `[가정: CM 10.5.4 LEAVE "no longer contacting the perimeter wall"에 접촉 허용 오차가 없다. 벽 안쪽 면에서 1 mm 안이면 닿은 것으로 본다]`                                                                                                                                                                                               |

새 `Math.sin`·`cos`를 시즌 데이터에 넣지 않는다(위 6b 상수를 참조만 한다).

### 2.2 관측기가 시즌에서 만드는 표

`MatchObserver` 생성자가 한 번 만든다(시즌 배열 순서 그대로).

| 표          | 내용                                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FLOWER 축   | `structures`에서 `key === 'flower'`이고 `carrier === 'field'`인 것(BIOBUZZ 9–12). 축 (x, y) = `flowerRingTop` 부품 `shape.center`, 부품이 없으면 봉투 상자 `shape.center` |
| GARDEN 구역 | `zones`의 `key === 'garden'`(빨강 `[1.74206, −1.79286, 1.79286, −1.1939]` = [xMin, yMin, xMax, yMax], 파랑은 Rz(π) 짝). 배열 순서가 공이 센 구역의 우선순위다             |
| PARK 구역   | 로봇 얼라이언스(`options.alliance`)의 `key === 'loadingZone'` 구역(빨강 `[−1.1939, −1.79286, −0.59695, −1.51346]`). 없으면 PARK는 늘 0                                    |
| HIVE 피벗   | `hives[k].pivot`(x, y, z)와 `key`(CELL 공간 틀의 원점)                                                                                                                    |
| 로봇 외곽   | `spec.robot.footprint`(CAD 외곽의 로봇 좌표 꼭짓점). 충돌체가 아니라 CAD 외곽이다. 부호 `footprintSign`(면적 < 0이면 −1)                                                  |

### 2.3 데이터 검사 `checkScoring`(`checkFieldSpec`이 부름)

- 득점표와 경기 요소는 같이 있거나 같이 없다(`scoring` null ⇔ `elements` null).
- `periods` 셋이 양수, `finalSeconds`는 (0, `periods.teleop`), 점수·페널티는 유한하고 0 이상.
- `flowerVolume`: `zLow` 유한하고 `zLow < zHigh`, `radius > 0`. `cellCavity`: `xBack > 0`, `xBack < xMouth`, `yHalf > 0`, `zFloor < zApex`, `roofSlope > 0`. `leaveClearance`는 유한하고 0 이상.
- LOADING ZONE·GARDEN 구역이 얼라이언스마다 **정확히 하나**(6d-1 리뷰).
- 부품이 있는 FLOWER 구조물은 `flowerRingTop` 부품이 하나 이상이고 모두 같은 (x, y) 중심.

시험(`seasons/scoring.test.ts`)은 값이 공식 값인지, CELL 공간이 6b 트레이 부품의 안쪽 면과 같은 CAD 값인지, FLOWER 부피가 가운데 고리 윗면과 위 고리 아랫면 사이·반지름이 위 고리 구멍인지, FLOWER 축이 시험 도구 좌표와 같은지, GARDEN·LOADING ZONE이 벽에 붙은 띠인지, 틀린 득점표를 `checkFieldSpec`이 잡는지 확인한다.

---

## 3. 월드 읽기 접근자(`matchView`·`atRest`)

`SimWorld`(메인 `world.ts`)에 선택 멤버 `matchView?(): MatchView | null`·`atRest?(): boolean`이 있다(`EMPTY_WORLD`에는 없다). `PhysicsWorld`가 구현한다. 둘 다 순수 읽기다: 몇 번을 불러도 `step`의 입력·자세·`elementSnapshot()`·`hiveSnapshot()`·`gameState()` 바이트가 같고(차분 시험: HIVE 넘어감 장면과 바퀴 로봇이 GARDEN 공을 미는 장면, 틱마다 여러 번 호출), 두 번 돌려도 같다(결정성).

### 3.1 `matchView()`

같은 객체를 다시 채워 돌려준다(`rayLayer()`처럼 틱을 넘어 쥐지 않는다). HIVE 항목 객체도 처음 부를 때 한 번 만들어 다시 채운다.

| 필드            | 값                                                                                                                                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pose`          | 같은 틱 `pose()`의 로봇 자세(월드에 로봇이 없으면 null)                                                                                                                                                        |
| `balls`         | `elements.rayLayer()`(6c 공 층: `count`·`centers`·`radii`·`kinds`·`flags`, 비트 1 잠듦·비트 2 필드 밖). 경기 요소가 없거나 공이 하나도 없으면 null                                                             |
| `hives`         | `FieldSpec.hives` 순서의 `{ key, angle, tips, asleep }`(`hiveKeyAt`·`hiveAngleAt`(`theta + 0`)·`hiveTipsAt`·`hiveAsleepAt`). 움직이는 HIVE가 없으면 빈 배열                                                    |
| `robotTouching` | 마지막 하위 단계에서 움직이는 로봇 몸체(바퀴가 있는 섀시·관절 몸체)에 닿은 **서로 다른** 공 수(`ElementWorld.robotTouchCount()`, 같은 공의 여러 접촉은 하나). 바퀴·관절이 없는 고정 기저 로봇은 세지 않는다(0) |

`robotTouching`은 `ElementWorld`가 이미 하위 단계마다 구하던 `robotTouch` 표시를 세는 카운터 하나뿐이라 어떤 계산·해시 바이트도 바꾸지 않는다.

### 3.2 `atRest()`

모두 참일 때 참이다(`world.ts`):

1. `elements.allAtRest()`: 필드 안의 모든 공이 잠들었거나, 속도만 본 `restTimer`가 `SLEEP_TIME`(0.5 s) 이상이고(`|v| < SLEEP_SPEED`(5 mm/s) 그리고 `|ω|·r < SLEEP_SPEED`가 이어진 시간), 움직이는 모든 HIVE가 잠들었거나 `hiveTimer ≥ SLEEP_TIME`.
2. 로봇 평면 속력 `√(vx² + vy²) < AT_REST_PLANAR_SPEED`(0.005 m/s), `|ω| < AT_REST_YAW_RATE`(0.01 rad/s). 기저가 없는 세계(`articulation` null)는 참이다.
3. 관절이 있으면 모든 관절 `|q̇| < AT_REST_JOINT_SPEED`(0.01, rad/s 또는 m/s).

공·HIVE가 없는 세계는 로봇 항만 본다.

| 상수                   | 값                                   | 단위      | 위치                                    | 상태                                                                                                                                    |
| ---------------------- | ------------------------------------ | --------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `AT_REST_PLANAR_SPEED` | 0.005                                | m/s       | `world.ts`                              | `[가정: "at rest"의 수치 정의가 없다(CM 10.5 A·C·D·E, Q&A 54 미답). 공 잠들기 문턱(5 mm/s)과 같은 자릿수]`                              |
| `AT_REST_YAW_RATE`     | 0.01                                 | rad/s     | `world.ts`                              | 같다                                                                                                                                    |
| `AT_REST_JOINT_SPEED`  | 0.01                                 | rad/s·m/s | `world.ts`                              | 같다                                                                                                                                    |
| `restTimer` 문턱       | `SLEEP_SPEED` 5e-3, `SLEEP_TIME` 0.5 | m/s·s     | `elements/elementData.ts`(6a 값 재사용) | `[결정: 6d-1]`. `restTimer`는 `sleepStep`이 속도만으로 갱신하는 쓰기 전용 세기(깨우기·필드 밖 처리 때 0으로)이고 물리에 되먹이지 않는다 |

**한 표본 창(알려진 한계)**: 로봇 항(2·3)은 한 틱의 순간값이다. 공·HIVE 항은 0.5 s 연속 느림이 필요하지만 로봇이 잠깐 멈춘 틱에 `atRest()`가 참이 될 수 있다. 세션은 첫 참 틱에서 정지 대기를 끝낸다. 리뷰가 settle 틱 바로 뒤 첫 대기 틱(d = 1)에서만 거짓 "쉼"을 재현했고 그 뒤에는 56번 중 0번이었다. 6d-1에서 바꾸지 않았다(10절).

---

## 4. 관측기(`MatchObserver`)

생성자 `(field: FieldSpec, spec: WorldSpec, options: MatchOptions)`. `options` = `{ alliance, flavor, stopAtEnd }`이고 `stopAtEnd`는 관측기가 알기만 한다(정지는 세션이 한다). 득점표가 없으면(`field.scoring` null) 모든 메서드가 아무것도 하지 않는다(시계 `pre`, 점수 0).

### 4.1 API와 호출 순서

| 메서드                                      | 부르는 때                                                                                                                                                                                |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `observe(tNanos, startNanos \| null, view)` | 틱마다(START 전 포함). 첫 호출이 기준(HIVE `tips`, 이미 FLOWER 부피 안인 공, 로봇의 벽 접촉)을 적는다. `finish` 뒤 호출은 무시                                                           |
| `stop(tNanos, startNanos, view)`            | STOP이 적용된 틱에 한 번(사용자 STOP·Autonomous 30 s 자동 정지·TeleOp 2:00 자동 정지). 아직 평가하지 않은 구간 끝 항목(LEAVE·PARK)을 지금 상태로 정하고 `ended`로 간다. 두 번째부터 무시 |
| `finish(tNanos, startNanos, view)`          | 정지 대기를 마친 뒤 한 번. 마지막 `update`를 하고(STOP이 없었으면 지금 멈춘 것으로 본다) `final` 사건을 낸다. 그 뒤 모든 호출은 무시                                                     |
| `clock()`·`score()`·`drainEvents()`         | 읽기. `score()`는 사본, `drainEvents()`는 쌓인 사건을 돌려주고 비운다                                                                                                                    |

한 관측(`update`)의 순서: 요의 `cos`·`sin` → 첫 관측 표시 → START 틱이면 `touchedAtStart` 기록 → 경기 시간 `elapsed` → 시간으로 정한 구간(`setPhase`) → TIP 감지(`detectTips`) → 공 훑기(`scanBalls`: FLOWER·G410) → G407 감지(`detectControl`) → 구간 끝 항목 확정(LEAVE·PARK) → `stopping`이면 `stopElapsed` 기록·`ended` → 살아 있는 값 다시 세기(`recompute`).

### 4.2 경기 시계·구간 `[확인: CM 10.1·10.4]`

`elapsed = max(0, tNanos − startNanos)`(START 전 0). 시간으로 정한 구간(`phaseAt`):

| OpMode 종류  | 구간                                                              |
| ------------ | ----------------------------------------------------------------- |
| `autonomous` | `pre` → `auto`(`elapsed` < 30 s) → `transition`(< 38 s) → `ended` |
| `teleop`     | `pre` → `teleop`(< 120 s) → `ended`                               |

`stop()`이 있으면 구간 끝 전이라도 바로 `ended`다. Autonomous의 자동 30 s 정지는 그 틱에 `auto → transition → ended` 사건이 같은 틱에 이어진다(`phaseAt`이 먼저 `transition`을 내고 `stopping`이 `ended`로 간다). `phase` 사건은 변할 때마다 하나 난다(START 때 `pre` → 첫 구간).

`clock()`:

- START 전이거나 득점표가 없으면 `{ phase, seconds: 0, periodRemaining: null, finalMinute: false }`.
- `shown` = STOP 뒤엔 `stopElapsed`(그 틱에 얼림), 아니면 `elapsed`. `seconds = shown/1e9`.
- `periodRemaining` = 지금 구간 끝 − `shown`(`auto`: 30 s, `transition`: 38 s, `teleop`: 120 s), `ended`·STOP 뒤는 null.
- `finalMinute` = `teleop` 종류이고 `shown ≥ (teleop − finalSeconds)·1e9`(60 s부터, `ended`에서도 참). Autonomous는 늘 거짓.

TeleOp OpMode가 120 s를 넘어도 STOP이 없으면(자동 정지를 끈 경우) 시계의 단계만 `ended`가 되고 OpMode는 계속 돈다(PARK는 그 시각에 확정되고, TIP은 계속 센다).

### 4.3 점수 열 `[결정]` + `[확인: Table 10-2]`

`AllianceScore`: `leave`·`park`는 점수(0 또는 3·5), 나머지는 개수(`tipsAuto`·`tipsTeleop`·`cellCount`·`flowersOwned`·`flowerCount`·`bottomNectar`·`gardenCount`)와 점수(`tipPoints`·`cellPoints`·`flowerPoints`·`bottomNectarPoints`·`gardenPoints`), `foulPoints`는 이 얼라이언스가 **받은** 점수, `total = leave + park + tipPoints + cellPoints + flowerPoints + bottomNectarPoints + gardenPoints + foulPoints`.

| 항목                             | Autonomous OpMode                | TeleOp OpMode                       |
| -------------------------------- | -------------------------------- | ----------------------------------- |
| LEAVE                            | 3 (로봇 얼라이언스만)            | 0 (AUTO 열에만 있다)                |
| PARK                             | `parkAuto` 5 (로봇 얼라이언스만) | `parkTeleop` 5 (로봇 얼라이언스만)  |
| HIVE TIP                         | `tipAuto` 20, `tipsAuto`에 센다  | `tipTeleop` 20, `tipsTeleop`에 센다 |
| CELL·FLOWER·Bottom NECTAR·GARDEN | **개수만, 점수 0**               | 공 하나당 2·2·5(FLOWER마다)·1       |
| 받은 페널티 `foulPoints`         | 두 OpMode 모두(G410)             | 같다                                |

LEAVE·PARK는 로봇의 얼라이언스(`options.alliance`)에만 붙는다. 점수 표의 값은 매 관측마다 상태에서 다시 센다. TIP·반칙만 사건으로 누적한다.

### 4.4 항목별 규칙

모든 기하는 필드 좌표(m)다. `flags & 2`(필드 밖) 공은 어디서나 무시한다. 비유한 좌표·각·접촉 수는 양수 검사로 거른다(좌표가 NaN인 공은 어느 CELL에도 들지 않고, 비유한 HIVE 각은 그 CELL을 세지 않고, 비유한 `robotTouching`은 닿지 않은 것으로 본다).

| 항목                     | 규칙                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 상태                                                                                                                                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HIVE TIP                 | HIVE의 `tips`가 앞 관측보다 크면 늘어난 만큼 TIP이다(한 틱에 둘이면 둘). START 전이면 기준만 바꾼다(START 전에 넘어간 것은 세지 않는다). HIVE 색 얼라이언스가 `tipAuto`/`tipTeleop`(OpMode 종류)을 받고 `tip` 사건(`hive`·`phase`·`points`·`seconds`)을 낸다. 경기가 끝난 뒤(`ended`, 정지 대기)에도 `finish`까지 센다(사건의 `phase`는 `ended`). 전환 구간의 TIP은 AUTO 열이다(Autonomous 종류의 열 규칙에서 저절로)                                                                                                                                                                                       | 센 시점 `[확인: CM 10.5 A·B]`, 받는 쪽 `[가정: CM 10.5.1이 어느 얼라이언스 몫인지 말하지 않는다, Q&A 59 미답]`                                               |
| LEAVE (Autonomous만)     | START 틱의 로봇 외곽이 둘레 벽에 닿았는지(`touchesWall`: 외곽 꼭짓점 하나라도 `innerHalf − max(\|x\|, \|y\|) ≤ leaveClearance`)를 `touchedAtStart`로 기록한다. `elapsed ≥ periods.auto`인 첫 관측(또는 `stop()`)에서 한 번 확정한다: `touchedAtStart`이고 지금 벽에 닿아 있지 않으면 `points.leave`. 확정 전에는 같은 식의 지금 값이 미리보기(`score().leave`)다. 처음부터 벽에서 떨어져 있었으면 늘 0                                                                                                                                                                                                      | `[확인: CM 10.5.4 "no longer contacting"]` `[가정: 허용 오차 1 mm, START 때 닿아 있어야 한다]`                                                               |
| PARK                     | 로봇 외곽 다각형이 로봇 얼라이언스의 LOADING ZONE 사각형과 **넓이가 있게** 겹치면(분리축 검사: 사각형 두 축 + 외곽 변 법선, 닿기만 하면 겹치지 않음, 높이 제한 없는 2D) 점수. Autonomous는 LEAVE와 같은 시각에(`parkAuto`), TeleOp은 `elapsed ≥ periods.teleop` 첫 관측 또는 `stop()`에서(`parkTeleop`) 확정하고 그 전에는 지금 값이 미리보기다. 확정 뒤 로봇이 떠나도 그대로                                                                                                                                                                                                                               | `[확인: CM 10.5.4]` `[확인: 자기 얼라이언스의 LOADING ZONE, TU14(2026-12-17) 10.5.4]` `[가정: 일부라도 겹침, 2D]`                                            |
| CELL 안 공 (TELEOP 점수) | HIVE마다 각 θ ≠ 0일 때 **위로 향한** CELL만 센다: θ > 0이면 몸체 틀의 −x 쪽(`side = −1`), θ < 0이면 +x 쪽(`side = +1`). 공 중심 c를 몸체 틀로 옮긴다: dx = c.x − pivot.x, dz = c.z − pivot.z, `xb = side·(cosθ·dx − sinθ·dz)`, `zb = sinθ·dx + cosθ·dz`, `                                                                                                                                                                                                                                                                                                                                                  | dy                                                                                                                                                           | =   | c.y − pivot.y | `. 안: ` | dy  | ≤ yHalf`, `xBack ≤ xb ≤ xMouth`, `zFloor ≤ zb ≤ zApex − roofSlope· | dy  | `. 그 HIVE 색 얼라이언스 몫(`cellCount`), TELEOP 점수는 `points.cell`(2)·개수. 상태에서 다시 세므로 `finish`의 값이 쉰 뒤의 값(쏟아진 뒤 0)이다. 공 종류는 가리지 않는다 | 공간 `[확인: 6b CAD]` `[가정: 공 중심이 안, 득점 얼라이언스 = HIVE 색(CM 10.5.1 "that ALLIANCE", Q&A 59 미답)]` |
| GARDEN (TELEOP 점수)     | 공의 수평 원판(중심 (x, y), 반지름 r)이 GARDEN 사각형과 겹치면(점에서 사각형까지의 실제 거리 제곱 ≤ r²) 센다. 누가 넣었든 그 GARDEN 색 얼라이언스 몫이고 높이 제한이 없다. 공은 `FieldSpec.zones` 순서의 첫 GARDEN에만 센다. `points.garden`(1)·개수                                                                                                                                                                                                                                                                                                                                                        | `[확인: CM 10.5.3 색 규칙]` `[가정: "infinitely tall volume" = 높이 제한 없음]` `[결정: 둥근 모서리]`                                                        |
| FLOWER (TELEOP 점수)     | FLOWER마다 득점 부피(수직 원기둥)에 걸친 공: `z + r ≥ zLow`이고 `z − r ≤ zHigh`이고 `(x − ax)² + (y − ay)² ≤ (radius + r)²`. 한 공은 첫 FLOWER에만 센다. 부피 안 NECTAR 가운데 **중심 z가 가장 큰** 것(같으면 낮은 공 번호)의 색이 그 FLOWER의 소유자이고(`flowersOwned`), 소유한 FLOWER는 부피 안 **모든** 공(POLLEN·NECTAR, 색 무관)마다 `points.flower`(2)를 소유자에게 준다(`flowerCount`). NECTAR가 없으면 소유자가 없어 0점이다. Bottom NECTAR: 같은 부피 안 NECTAR 가운데 **중심 z가 가장 작은** 것(같으면 낮은 번호)의 색 얼라이언스가 FLOWER마다 `points.bottomNectar`(5)를 받는다(`bottomNectar`) | 소유 `[확인: CM 10.5.2]`, 부피 `[가정]`, Bottom NECTAR는 전체에서 가장 아래 `[가정: CM Figure 10-5가 시사, 문장은 색별로도 읽힌다]`, 동률 낮은 번호 `[결정]` |

### 4.5 반칙과 규칙 알림

| 규칙                       | 판정                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 상태                                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| G410 (점수 있음)           | NECTAR가 FLOWER 득점 부피 **안으로 들어오는** 순간(지금 안, 앞 관측에는 밖, 첫 관측에서 이미 안인 공은 진입이 아님)이고 경기가 `running`(auto·transition·teleop)이며 마지막 1분이 아닐 때. 마지막 1분 면제 `exempt` = TeleOp 종류이고 `elapsed ≥ (teleop − finalSeconds)·1e9`(경계 포함). Autonomous 종류는 면제가 없다(AUTO·전환 구간 안의 진입은 늘 반칙). NECTAR마다 한 번(`charged`, 나갔다 다시 들어와도 다시 내지 않음), POLLEN은 반칙이 아니다, 경기가 끝난 뒤(`ended`)의 진입은 반칙이 아니다. 위반자는 시뮬레이션하는 로봇의 얼라이언스, 점수는 상대에게 `fouls.major`(20): `score[credit].foulPoints`. `foul` 사건(`rule: 'G410'`, `penalty: 'major'`, `offender`, `credit`, `points`, `params { structure, nectar, color }`) | `[확인: CM G410, Table 10-4, 9.11]` `[가정: NECTAR마다 한 번, 부피로 들어온 NECTAR는 그 로봇 탓(로봇 하나)]` |
| G407 CONTROL 근사 (알림만) | `running`이고 `view.robotTouching ≥ CONTROL_MIN_BALLS`(5)인 상태가 `CONTROL_MIN_NANOS`(1.0 s) 이상 이어지면 에피소드마다 `rule` 사건 하나(`rule: 'G407'`, `level: 'warning'`, `params { count }`). 문턱 아래로 내려가거나 `running`이 끝나면 에피소드가 끝나 다시 셀 수 있다. 실행마다 `MAX_RULE_EVENTS`(20)개까지. 점수 없음                                                                                                                                                                                                                                                                                                                                                                                                           | `[가정: CM 용어집은 CONTROL의 수치를 정하지 않는다]` `[결정: 알림 20개 한도]`                                |

그 밖의 규칙(G402–G404·G409·G411·G417–G421, MINOR FOUL, RP·WIN·TIE)은 계산하지 않는다.

### 4.6 사건과 `final`

사건은 틱 순서로 쌓인다(`MAX_MATCH_EVENTS` 500개까지, 넘으면 오래된 것부터 버린다 `[결정]`). `drainEvents()`가 꺼내 비운다.

| 사건    | 필드                                                                             |
| ------- | -------------------------------------------------------------------------------- |
| `phase` | `tNanos`, `phase`                                                                |
| `tip`   | `tNanos`, `seconds`, `hive`(얼라이언스), `phase`, `points`                       |
| `foul`  | `tNanos`, `seconds`, `rule`, `penalty`, `offender`, `credit`, `points`, `params` |
| `rule`  | `tNanos`, `seconds`, `rule`, `level`, `params`                                   |
| `final` | `tNanos`, `seconds`(실제 흐른 시간), `score`(사본). `finish`가 한 번 낸다        |

`finish`는 구간 끝에 확정하지 않은 LEAVE·PARK를 지금 상태로 정한다(30 s·120 s 전에 끝난 실행). START 없이 `finish`만 불러도 던지지 않고 점수 0의 `final`을 낸다(관측기 단위의 성질이다. 세션은 START 전에 끝난 실행에 `finish`를 부르지 않는다, 5.5절).

### 4.7 방어와 공 번호

- 공 수가 바뀌면(`prevIn.length !== balls.count`) `scanBalls`가 공마다의 기억(`prevIn`·`charged`)을 새로 만들고 그 관측을 첫 관측으로 본다. 6d-1에서는 공 수가 실행 동안 일정하다(`ElementWorld.count`는 생성 때 정해짐). 6d-2의 사람 선수 NECTAR도 처음부터 목록 끝에 있는 필드 밖 공이라 공 수와 번호가 바뀌지 않는다(10절).
- 비유한 입력: 위 4.4절. `matchObserver.test.ts`의 "비유한 입력(방어)"이 지킨다.

---

## 5. 메인 프로세스(세션)

### 5.1 연결과 검증

| 단계                             | 내용                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 요청 검증(`launch.ts`)           | `PlayInitRequest.match?`가 있으면 `parseMatchOptions`가 정확히 세 키 `alliance`(`'red'\|'blue'`)·`scoring`(boolean)·`stopTeleopAtEnd`(boolean)만 받는다. 모르는 키·틀린 타입·null·배열은 `bad('match')`로 요청을 거절한다. 없으면 관측기가 없다(예전 요청과 같다)                                                                                                                                                                                                                                                                         |
| 만들기(`match.ts`)               | `createSessionMatch(request, world, resolve = resolveSeason)`는 `match.scoring`이 참이고, 세계 설명(`request.world`)이 있고, 세계가 `matchView`를 갖고(빈 세계 `EMPTY_WORLD`는 없다), 시즌의 `scoring`이 있을 때만 `{ observer, stopTeleopAtEnd, teleopSeconds }`를 만든다. 아니면 null이고 세션은 예전과 바이트가 같다(`match` 이벤트도 정지 대기도 없다). 종류 = `opMode.flavor === 'Autonomous' ? 'autonomous' : 'teleop'`, `stopTeleopAtEnd = flavor === 'teleop' && match.stopTeleopAtEnd`, `teleopSeconds = scoring.periods.teleop` |
| 연결(`controller.ts`·`index.ts`) | 컨트롤러가 `deps.match?.(request, world)`를 실행마다 불러 세션 옵션 `match`에 넘긴다. `index.ts`가 `createSessionMatch`를 연결한다                                                                                                                                                                                                                                                                                                                                                                                                        |

### 5.2 관측 호출

- 세션 `onTick` → `stepWorld(tNanos, outputs)`가 `world.step` 뒤에 `matchView()`를 읽고 `matchObserve(tNanos, view)`를 부른다(`observe(tNanos, this.startNanos, view)`). START 전에는 `startNanos`가 null이다.
- START 틱: `reply()`가 `startNanos = tick.tNanos`를 정하고 같은 틱을 `matchObserveAt`로 한 번 더 관측한다(1.3절).
- STOP이 적용되는 틱(사용자 STOP·Autonomous 30 s 자동 정지·TeleOp 2:00 자동 정지): `reply()`가 `matchStop(tick.tNanos)`를 부른다. `observer.stop`을 한 번 부르고 `judging`을 켜며 바로 `match` 이벤트를 보낸다.
- STOP이 적용된 적 없이 끝나는 실행(OpMode가 스스로 끝남·종료·충돌): `finish()`가 `matchEnsureStopped()`로 마지막 틱 시각에 `stop`을 먼저 부른다. 세계가 상태를 내주지 못하면(`matchView` 던짐) 경기를 접는다.
- 관측기가 던지면 `matchGuard`가 `matchBroken`을 켜고 `worldError`(`match <observe|stop|finish>: …`)를 한 번 알리며 그 실행의 `match` 이벤트를 끊는다(실행은 계속).

### 5.3 `match` 이벤트(`PlayEvent`의 `match` 변형)

`{ type: 'match', runId, tNanos, clock, score, events, judging?, final? }`. `events`는 마지막으로 보낸 뒤 쌓인 사건 전부이고(순서대로, 버려지지 않는다), `judging`은 STOP 틱부터 마지막 이벤트 전까지 참, `final`은 마지막 이벤트 하나에만 참(그때 `judging`은 없다). 관측기가 없으면 하나도 오지 않는다.

| 규칙                 | 값                                                                                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 바로 보냄(`fireNow`) | 단계가 바뀔 때(`clock().phase !== matchSentPhase`), 사건이 있을 때, `matchStop`(강제), 끝(`final`). 일시 정지·Step이 멈출 때는 기다리던 최신 상태를 `flush`한다                                                                       |
| 간격                 | 그 밖에 시계의 초(`Math.floor(seconds)`)·`finalMinute`·점수가 바뀌었을 때만 `MATCH_INTERVAL_MS`(100 ms 실제 시간)마다. 바뀐 것이 없고 사건도 없으면 보내지 않는다(키 = `JSON.stringify([phase, floor(seconds), finalMinute, score])`) |
| 첫 틱                | 관측한 첫 틱에 `pre` 상태를 한 번 보낸다                                                                                                                                                                                              |
| 컴파일 실패 등       | 틱을 받지 못한 실행(`matchObserved` 거짓)은 아무것도 보내지 않는다                                                                                                                                                                    |
| `runId`·직렬화       | 다른 이벤트와 같은 `runId` 규칙. 유한한 수만(JSON 왕복 뒤에도 같다: −0·NaN·Infinity 없음)                                                                                                                                             |

### 5.4 STOP 뒤 정지 대기

관측기가 있고 STOP이 적용되었으면(`matchStopped`) `finish()`의 `settleWorld`(마지막 출력으로 한 틱 더) 뒤 `beginRest`가 세계를 "모두 멈춤"까지 더 돌린다.

| 단계                 | 내용                                                                                                                                                                                                                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 시작 조건            | `match` 있음·`matchBroken` 아님·한 번 이상 관측함·`matchStopped`·정리 중 아님·마지막 출력 있음·세계가 `atRest` 함수를 가짐. 아니면 대기 없이 끝(옛 세계 호환·START 전 끝)                                                                                                                                                                  |
| 돌리는 것            | settle 틱(`last.tNanos + tickNanos`) 다음부터 같은 틱 간격(`tickNanos`)으로 `stepWorld(t, outputs)`를 반복한다. 출력은 마지막 틱 출력(그 틱이 `phase: 'stopping'`이면 그대로, 아니면 `failSafeOutputs`로 바꾼 것: 사이드카 fail safe가 안 걸린 끝)                                                                                         |
| 끝나는 때            | `restAtRest()`(`world.atRest()`)가 참이거나 `rest.t ≥ endT = t + REST_WAIT_NANOS`(10 s 가상, 2000틱), 세계가 던짐(`stepWorld`가 false)                                                                                                                                                                                                     |
| 묶음·양보            | 한 묶음 `REST_BATCH_TICKS` 100틱 또는 실제 `REST_BATCH_MS` 10 ms(먼저 닿는 쪽)에서 끊고 `clock.setTimeout(…, 0)`으로 이벤트 루프에 양보한다. 예외(`restFailed`)는 `worldError` 한 번으로 알리고 `completeRest`가 늘 `phase finished`·`finished`를 보내 `done`을 푼다(컨트롤러가 바쁨에 갇히지 않게)                                        |
| 대기 중 받지 않는 것 | 사이드카 줄(`tick`·`finished`)·명령(stop·start·pause·step·speed)·kill 시간 초과는 무시한다. 프로세스가 끝나도 대기는 이어지고 끝나면 `finished`를 보낸다. `dispose`(창 닫기·새 실행)는 기다리지 않고 지금 상태로 끝낸다(`abortRest`)                                                                                                       |
| 끝낸 뒤              | `completeFinish`: 정지 대기가 돌린 틱의 입력·자세·경기 요소 끝 상태가 마지막으로 나가고, `matchComplete`가 `observer.finish`를 부르고 `judging`을 끄고 `final: true` `match` 이벤트를 보낸다(`phase finished`·`finished`보다 먼저). `finished.tNanos`와 시계 표시는 STOP 시각 그대로, 끝 자세·잔상·`final` 게임 상태·점수는 대기 뒤 상태다 |

### 5.5 START 전에 끝난 실행(경기가 아님) `[결정: 6d-1 리뷰]`

INIT 뒤 START 없이 STOP·충돌·OpMode 반환으로 끝나면 `matchStop`이 `startNanos === null`이라 일찍 돌아가 `matchStopped`가 거짓이다. 그래서 `observer.stop`·`finish`가 없고, `beginRest`가 대기를 하지 않으며(`!matchStopped`), `judging`·`final`이 없다. 시계는 `pre`에 머문다(툴바 배지·경기 탭의 단계도 START 전에는 비어 있다). `matchComplete`는 쌓인 사건만 `final` 없는 `match` 이벤트로 비운다.

### 5.6 TeleOp 2:00 자동 정지

`SessionMatch.stopTeleopAtEnd`가 참이고(5.1절의 조건: 점수 켬·득점표 있는 시즌·TeleOp OpMode) `startNanos`가 있고 `tick.tNanos − startNanos ≥ teleopSeconds·1e9`인 첫 틱에 Autonomous 30 s 자동 정지와 같은 방식(`requestStop(false)`)으로 그 틱의 답에 STOP을 싣는다. 그 틱에 `stop`이 한 번 불린다. 끄면(기본) 120 s가 지나도 OpMode가 계속 돌고 단계만 `ended`가 된다. Autonomous OpMode는 이 규칙을 쓰지 않고(기존 30 s 자동 정지, `autoStopAutonomous` 설정을 따른다) TeleOp 툴바 시계(올라가는 가상 시간)는 바뀌지 않는다.

### 5.7 상수

| 상수                | 값                                | 위치                     | 상태                                                                                                                                           |
| ------------------- | --------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `MATCH_INTERVAL_MS` | 100(실제 ms)                      | `session.ts`             | `[결정: 렌더러가 10 Hz 넘게 다시 그리지 않게]`                                                                                                 |
| `REST_WAIT_NANOS`   | 10_000_000_000(가상 10 s, 2000틱) | `session.ts`(내보냄)     | `[가정: CM 10.5는 모두 멈춘 뒤 판정하지만 "멈춤"의 수치와 한도가 없다(Q&A 54 미답). 공이 10 s 안에 멎는다고 봄, 못 멎으면 그 상태로 `finish`]` |
| `REST_BATCH_TICKS`  | 100                               | `session.ts`             | `[결정: 명세에 값이 없어 구현이 고름]`                                                                                                         |
| `REST_BATCH_MS`     | 10(실제 ms)                       | `session.ts`             | `[결정: 6d-1 리뷰]` 1.3절                                                                                                                      |
| `MAX_MATCH_EVENTS`  | 500                               | `match/matchObserver.ts` | `[결정: 표시용 목록]`                                                                                                                          |
| `MAX_RULE_EVENTS`   | 20                                | `match/matchObserver.ts` | `[결정: 되풀이되는 알림이 목록을 채우지 않게]`                                                                                                 |
| `CONTROL_MIN_BALLS` | 5                                 | `match/matchObserver.ts` | `[가정]` G407 근사                                                                                                                             |
| `CONTROL_MIN_NANOS` | 1_000_000_000(1.0 s)              | `match/matchObserver.ts` | `[가정]` G407 근사                                                                                                                             |

---

## 6. 렌더러

### 6.1 개인 설정(`play/playSettings.ts`, `sandbot:playSettings`)

`RendererPlaySettings`에 `alliance`·`matchScore`·`autoStopTeleop`을 더했다. 렌더러 전용이고 `runSettings`는 공유 다섯 키 그대로다(시험이 요청의 `settings`에 새 키가 없음을 단언한다). 프로젝트 파일·세계 설명·실행 취소와 무관하다.

| 설정             | 기본    | 읽기 규칙             | 바꾸는 곳                                                                  | 상태                  |
| ---------------- | ------- | --------------------- | -------------------------------------------------------------------------- | --------------------- |
| `alliance`       | `'red'` | `'blue'`일 때만 파랑  | 환경 설정 › 시뮬레이션 › 경기, Field 인스펙터 `FieldMatchSection`(같은 값) | `[결정: 사용자 결정]` |
| `matchScore`     | 켬      | `=== false`일 때만 끔 | 환경 설정 › 시뮬레이션 › 경기                                              | `[결정]`              |
| `autoStopTeleop` | 끔      | `=== true`일 때만 켬  | 환경 설정 › 시뮬레이션 › 경기                                              | `[결정: 사용자 결정]` |

예전 저장값에 이 키가 없으면 기본값으로 읽는다(마이그레이션 없음). 다음 INIT부터 적용된다.

### 6.2 INIT 요청(`play/matchOptions.ts` `matchRequestFor`)

- 세계 설명(`world.spec`)이 없거나 그 실행의 시즌(`runField.season`)에 득점표가 없으면(`seasonHasScoring`) `match` 키를 보내지 않는다(예전 요청과 같은 바이트).
- 있으면 `{ alliance, scoring: matchScore && 득점표 있음, stopTeleopAtEnd: autoStopTeleop }`. 점수를 꺼도 키는 보내고(`scoring:false`) 호스트가 관측기를 만들지 않는다. `gameElements`(공 켜기)는 관계없다.
- INIT이 `playStore.match`를 새 실행의 빈 조각(`initialMatch`: `runId`·시즌·보낸 요청·OpMode 종류)으로 바꾼다. 이전 실행의 점수·사건은 그때 지워진다(끝난 실행의 값은 다음 INIT·프로젝트 열기까지 남는다).

### 6.3 스토어 조각(`play/matchState.ts`, `playStore.ts`)

`MatchData` = `{ runId, season, request, flavor, clock, score, events, judging, final }`.

- `applyMatchEvent`가 `match` PlayEvent를 반영한다. 모양이 틀린 시계·점수·사건 배열과 `final` 뒤의 이벤트, 떼어 놓은(detached) 실행·다른 `runId`의 이벤트는 받지 않는다(틀린 사건 하나는 그 사건만 거른다). 끝난(`finished`) 실행의 이벤트도 받는다(정지 대기를 마친 마지막 평가가 `finished` 뒤에 올 수 있다).
- 사건은 `MATCH_EVENT_LIMIT` 200개까지 보관한다(화면 목록 전용 `[결정]`, Console은 받은 사건을 모두 받는다).
- `judging = event.judging === true && !final`.
- 툴바 배지는 평평한 선택자 `matchBadgeKey(match)`(`''`·`auto`·`transition`·`teleop`·`ended`·`judging`)만 구독해 10 Hz로 오는 시계·점수 갱신에 다시 그리지 않고 단계가 바뀔 때·판정이 시작·끝날 때만 바뀐다. START 전(`pre`)과 경기 데이터가 없으면 `''`.

### 6.4 화면

| 요소                    | 내용                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 경기 탭(`MatchView`)    | 도크의 다섯째 탭(`DOCK_TABS`의 `'match'`, `sandbot:playDock`에 저장). 단계·경기 시계(`m:ss.s`, 0.1 s 단위로 내림 `formatMatchTime`)·이 구간 남은 시간·마지막 1분·판정 중·최종 표시, 얼라이언스별 "예상 점수" 표(LEAVE·PARK·HIVE TIP·CELL·FLOWER(소유·공 수)·Bottom NECTAR·GARDEN·받은 페널티·합계, 그 실행의 로봇 얼라이언스 열을 강조), "상대에게 준 점수" 줄, Autonomous 안내(CELL·FLOWER·Bottom NECTAR·GARDEN은 개수만), 사건 목록(START 기준 시각, 단계 알림은 제외), 도움말(공식 판정은 사람이 한다 CM 10.5, 가정은 `docs/assumptions.md`). 경기 데이터가 없을 때 이유 넷(`noRun`·`unavailable`·`off`·`waiting`) |
| 툴바 배지(`MatchBadge`) | 시계 옆에 AUTO·전환·TELEOP·종료·판정 중. 기존 시계(Autonomous는 30 s에서 거꾸로, TeleOp은 올라가는 가상 시간)는 바꾸지 않는다                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Console                 | `tip` → info, `foul` → warning(G410 문구에 구조물 이름과 "빨강/파랑 NECTAR"), `rule` → 그 수준, `final` → info 요약. 단계 알림은 Console에 남기지 않는다. 저장되는 본문은 번역하지 않은 값(`matchTip`·`matchFoul`·`matchRule`·`matchFinal`)이고 그릴 때 번역한다                                                                                                                                                                                                                                                                                                                                                      |
| Field 인스펙터          | `FieldMatchSection`: 득점표가 있는 시즌에만 보이는 얼라이언스 칸. 실행이 필드를 잠그면 그 실행의 값을 보이고 고칠 수 없다                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

모든 문구는 i18n(ko·en, `match.*`·`preferences.simulation.*`·`field.inspector.match.*`)이고 `matchLabels.test.ts`가 키·자리표시자 일치를 확인한다.

---

## 7. 버전과 기준 해시 열두째

`WORLD_SPEC_VERSION` 8·`PROJECT_VERSION` 14·사이드카 프로토콜 4·`MESH_CACHE_TAG` `model-v5`·센서 카탈로그는 그대로다. `match`는 메인 → 렌더러의 새 PlayEvent 변형(append-only, `runId` 부착)이라 사이드카 프로토콜과 무관하다.

`src/shared/sim/worldGolden.test.ts` `matchObserver()`. 해시 입력은 열째까지와 같은 월드 행(`[k, 입력, 자세, 하중, 알림, elementSnapshot(), hiveSnapshot()]`)에 틱마다 `atRest()`·`robotTouching`과 TeleOp·Autonomous 두 관측기(모두 START t = 0, 빨강)의 `clock()`·`score()`·꺼낸 사건을 더한 JSON의 SHA-256이다(`worldError`가 없고 월드 행에 `null`이 없어야 한다). 마지막에 Autonomous는 마지막 틱에 `stop`, 둘 다 `finish`한다. 장면마다 해시를 구하고 둘을 줄바꿈으로 이어 다시 SHA-256한 것이 열두째다.

| 번째 | 장면                                    | 해시                                                               | 6d-1에서 |
| ---- | --------------------------------------- | ------------------------------------------------------------------ | -------- |
| 1–11 | 앞 열 해시(6c 문서 9절·6b 문서 14.1절)  | (바뀌지 않았다)                                                    | 그대로   |
| 12   | **6d-1 경기 관측기(`matchObserver()`)** | `ef9e04b324b44dd5d8dd67b64aed05e315f50807877fd7e57a961b5294032041` | 새로     |

장면(`matchScene()`·`parkScene()`):

| 항목          | 값                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 장면 A        | 열째 `hiveTip()`(1000틱: 위로 향한 빨강 CELL에 3N+3P가 한 번 넘어가 쏟아지고, 인테이크가 FLOWER 11의 맨 아래 POLLEN을 꺼내고, 웹캠이 RED AUDIENCE를 봄)에 FLOWER <1>(구조물 9) 위 입구로 떨어뜨린 NECTAR 하나(`NECTAR_DROP` (−1.728254, −0.59418, 0.7))를 더한다. NECTAR가 0.17 s쯤 득점 부피로 들어와 G410이 되고 그 FLOWER의 소유와 Bottom NECTAR가 된다                                                                                                                                                                                                                                                                          |
| 장면 B        | `parkScene()`(240틱): 빨강 벽에 붙어 시작한 메카넘 로봇(LOADING ZONE 안, +Y를 봄, 시작 (−0.9, −innerHalf + HALF, π/2))이 0.8 s 앞으로 가 벽에서 떠나 구역 위 변에 외곽이 걸친 채 선다. GARDEN 공은 시작 배치 그대로                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 단언(해시 곁) | 장면 A: TeleOp·Autonomous 관측기마다 `tip` 하나(`phase` 각각 `teleop`·`auto`, `points` 20), G410 `foul` 하나(`offender` red, `credit` blue, 20점, `structure` '9'), `final` 하나, TeleOp 점수에서 빨강 `tipsTeleop` 1·`cellCount` 0·`gardenCount` 4, 파랑 `cellCount` 3·`gardenCount` 4·`foulPoints` 20, 빨강 `flowersOwned` 1·`bottomNectar` 1, Autonomous 점수는 TIP 20만이고 GARDEN은 개수 4·점수 0, 정지 대기 항 `atRest()`는 처음과 끝에 거짓, 로봇이 쥔 공은 5개 미만. 장면 B: Autonomous 빨강 `leave` 3·`park` 5·합계 8, TeleOp 빨강 `leave` 0·`park` 5, 양쪽 GARDEN 4·4, 로봇이 벽에서 떠남(`y > −innerHalf + HALF + 0.05`) |
| 같은 프로세스 | 두 장면을 두 번 돌려 장면 해시가 같아야 한다                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

해시를 장면 하나가 아니라 둘로 나눈 까닭: `hiveTip()`의 로봇은 벽에 닿거나 LOADING ZONE에 갈 수 없어 LEAVE·PARK를 만들지 못한다. G407은 해시에 없다(단위 시험만).

**libm 의존**: 관측기가 쓰는 초월 함수는 로봇 요의 `Math.cos`·`sin`(LEAVE·PARK 외곽 회전)과 HIVE 각의 `Math.cos`·`sin`(CELL 공간 틀)뿐이라 새 함수는 없다(월드가 이미 쓰는 같은 함수). 그러나 입력이 열째와 같은 HIVE 중력 토크의 `Math.sin`과 접촉 반올림에 기대므로 **Node·Electron을 올릴 때 다시 볼 해시가 하나 늘었다**. 관측기·접근자는 읽기만 하므로 앞의 열한 해시는 6d-1이 바꾸지 않았다.

**리뷰가 해시를 바꾼 이력**: 구현자 보고의 열두째 값(`fbc12d15…`)은 6d-1 리뷰 수정 두 가지(STOP 뒤 시계 고정, G410 사건의 `color` 추가) 전의 값이다. 지금 값은 위의 `ef9e04b3…`이고 1–11은 그대로다.

---

## 8. 성능

시험이 중앙값을 로그로 남기고 CI 상한은 목표의 5배다(4코어 기계가 느릴 수 있다). 아래는 `--disableConsoleIntercept`로 이 문서를 쓰며 잰 값과 구현자·리뷰 보고 값이다.

| 장면                                                                                              | 목표    | 구현자 보고           | 이 문서를 쓰며 잰 값                                                       | CI 상한 |
| ------------------------------------------------------------------------------------------------- | ------- | --------------------- | -------------------------------------------------------------------------- | ------- |
| `observe` 한 번(공 44·HIVE 2·FLOWER 4), TeleOp·Autonomous                                         | 0.05 ms | 0.0054 ms·0.0057 ms   | 0.0049 ms·0.0083 ms                                                        | 0.25 ms |
| `matchView()` + `atRest()` 한 번(공 31·HIVE 2)                                                    | 0.01 ms | 0.0005 ms             | 0.0015 ms                                                                  | 0.05 ms |
| 정지 대기: 실제 PhysicsWorld(GARDEN·FLOWER·CELL 공, 모두 쉬는 장면) 2000 하위 단계                | —       | 67–71 ms(0.035 ms/틱) | —                                                                          | —       |
| 정지 대기 상한: 쉬지 않는 로봇(제자리 회전) + 움직이는 공 54개가 가상 10 s(2001 세계 틱)에서 끊김 | —       | —                     | 약 3.7 s 벽시계(1.87 ms/틱, 리뷰가 4코어 기계에서 2.7–3.2 s·1.4–1.6 ms/틱) | —       |
| 정지 대기: HIVE 넘어감 장면(로봇 움직임 없음)                                                     | —       | —                     | 리뷰 보고: 795 세계 틱 약 0.73 s                                           | —       |
| 정지 대기: 관측기 없는 실행                                                                       | —       | settle 한 틱만        | settle 한 틱만                                                             | —       |

틱 하나의 비용이 장면마다 약 100배 다르다(공이 엉킨 장면의 100틱이 메인을 0.8–1.1 s 막았다). 그래서 정지 대기 묶음이 실제 10 ms로도 끊긴다(1.3절). 묶음 하나가 10 ms를 넘겨도 한 틱 정도(묶음 안의 마지막 틱)만 넘는다. 10 s 상한을 끝까지 도는 경우 `finished`가 그만큼(위 벽시계) 늦다.

---

## 9. 시험이 지키는 성질

이 문서를 쓰며 아래 시험을 다시 돌려 통과를 확인했다(공유 `match/`·`scoring.test.ts`·골든, 메인 `sessionMatch*`·`match`·`failSafe`). 리뷰가 "STOP 뒤 시계 고정"(1.3절)을 고치며 낡아진 렌더러 통합 시험의 기대(`matchStore.integration.test.ts`: 정지 대기 뒤 시계가 1.5 s보다 크다)는 렌더러 수정과 함께 "판정 중의 시계 = 최종 시계"로 고쳤다.

| 영역                                | 시험(파일)                                                                                                                                                                                                                         | 기준                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 득점표 데이터                       | `seasons/scoring.test.ts`                                                                                                                                                                                                          | 2.3절 끝                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 시계·구간                           | `match/matchObserver.test.ts`                                                                                                                                                                                                      | TeleOp·Autonomous 구간 경계·마지막 1분(`ended`에서도 참, Autonomous 거짓), 구간 끝 전 `stop`, STOP 뒤 시계 고정과 사건·`final`의 실제 시각, START 전 `stop`·START 전 틱은 점수·사건 없음                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| LEAVE·PARK                          | 같은 파일                                                                                                                                                                                                                          | START 때 닿고 30 s에 떠나면 3점(미리보기), 다시 닿으면 0, 처음부터 떨어져 있으면 0, 30 s 전 `stop`이 확정, 1 mm 허용 오차, TeleOp은 LEAVE 0, 네 벽·회전한 외곽 꼭짓점; PARK 겹침/닿기만/떨어짐, 회전한 외곽의 경계 상자만 겹침은 0, 파랑 로봇은 파랑 구역, AUTO 30 s·TELEOP 2:00 확정, 자세 null                                                                                                                                                                                                                                                                                                                                                                                    |
| TIP                                 | 같은 파일                                                                                                                                                                                                                          | 한 틱에 둘이면 둘·파랑은 파랑·20점, Autonomous는 `tipsAuto`(전환·정지 대기도 AUTO), START 전에 넘어간 것은 세지 않고 첫 관측이 기준, `stop` 뒤 `finish` 전에도 센다, HIVE 없는 월드도 던지지 않음                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| CELL·GARDEN·FLOWER                  | 같은 파일                                                                                                                                                                                                                          | CELL: θ < 0은 +X·θ > 0은 −X·θ = 0은 없음, 파랑 HIVE는 파랑, 공간 가장자리(뒷벽·입구·옆벽·밑판·지붕), 필드 밖 제외, Autonomous는 개수만. GARDEN: 원판이 사각형과 겹침(반지름만큼 밖까지, 모서리), 누가 넣었든 구역 색, 높이 제한 없음, 필드 밖 제외. FLOWER: 부피 가장자리(z 아래·위, 반지름), 소유(가장 위 NECTAR)·Bottom NECTAR·안의 모든 공 2점, 색별 소유·동률 낮은 번호, POLLEN만 있는 FLOWER 0점, 네 FLOWER 따로                                                                                                                                                                                                                                                               |
| G410                                | 같은 파일                                                                                                                                                                                                                          | 들어오는 순간 20점이 상대, 파랑 로봇이면 빨강에게, 첫 관측에 이미 안이면 반칙 아님, NECTAR마다 한 번, POLLEN 아님, 마지막 1분 면제(경계 포함), Autonomous는 늘 반칙, 끝난 뒤 진입 아님, 필드 밖 NECTAR 아님                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| G407                                | 같은 파일                                                                                                                                                                                                                          | 닿은 공 5개 이상이 1.0 s 이어지면 에피소드마다 하나(점수 없음), 1 s 안에 떨어지면 없음, 실행마다 20개까지, START 전·끝난 뒤 없음                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| OpMode 종류의 열                    | 같은 파일                                                                                                                                                                                                                          | Autonomous는 LEAVE·PARK·TIP만 점수(나머지 개수만), TeleOp은 PARK·TIP·CELL·FLOWER·Bottom NECTAR·GARDEN 점수·LEAVE 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 사건·`final`·방어                   | 같은 파일                                                                                                                                                                                                                          | 사건 500개 한도와 오래된 것부터 버림·`drainEvents`, `finish`가 미확정 LEAVE·PARK를 확정하고 `final` 하나, `stop` 뒤 정지 대기 관측이 `finish` 점수를 정함, START 없이도 `finish` 안 던짐, 같은 입력열은 같은 출력(JSON까지), 비유한 입력(NaN 좌표 공·비유한 HIVE 각·비유한 닿은 공 수)                                                                                                                                                                                                                                                                                                                                                                                              |
| 월드 접근자                         | `match/matchWorld.test.ts`                                                                                                                                                                                                         | `matchView()`(경기 요소 없는 세계의 값·같은 객체 재사용·BIOBUZZ 모든 묶음의 HIVE 순서와 시작 각·공이 하나도 없으면 공 층 null·`robotTouching`은 서로 다른 공·고정 기저 0), `atRest()`(서 있다 달리다 멈춤, 공 낙하·FLOWER 기둥 위 정착, HIVE 넘어가는 동안과 잠든 뒤, 관절), **차분**(HIVE 넘어감 장면·바퀴 로봇이 GARDEN 공을 미는 장면에서 틱마다 여러 번 불러도 출력 같음, 두 번 돌려도 같음), 실제 월드 관측(시작 배치 점수·START 전 0·HIVE 넘어감 TIP 한 번·FLOWER 반칙 한 번과 소유·결정성·LOADING ZONE PARK)                                                                                                                                                                 |
| 기준 해시                           | `worldGolden.test.ts`                                                                                                                                                                                                              | 열두째(7절). 1–11 그대로                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 성능                                | `match/matchPerf.test.ts`                                                                                                                                                                                                          | 8절                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 세션 호출·`match` 이벤트            | `src/main/sidecar/sessionMatch.test.ts`(가짜 관측기·세계)                                                                                                                                                                          | `observe` 틱마다(START 전 null, START 틱은 한 번 더)·`stop` STOP 틱에 한 번·`finish` 정지 대기 뒤 한 번, STOP 없이 끝나면 마지막 틱에 `stop`, 관측기가 던지면 `worldError` 한 번 뒤 경기 이벤트 없음, 관측기 없으면 `match` 이벤트도 `matchView`·`atRest` 호출도 없음, 첫 틱 `pre`, 바뀐 것이 없으면 안 보냄, START 단계 사건 즉시, 100 ms 간격(마지막 값은 간격 뒤), 사건은 빠짐없이 순서대로 한 번씩, 일시 정지·Step이 멈출 때 즉시                                                                                                                                                                                                                                               |
| 판정 중·정지 대기                   | 같은 파일                                                                                                                                                                                                                          | STOP 틱부터 마지막 이벤트 전까지 `judging`·마지막 하나만 `final`이고 `finished` 앞, `atRest`까지 마지막 출력으로 같은 틱 간격, 10 s(2000틱)에서 멈춤·묶음마다 양보, 대기 중 명령·줄·kill은 받지 않고 프로세스가 끝나도 이어짐, `dispose`는 지금 상태로 끝, 세계가 던지면 `worldError` 한 번, `atRest` 모르는 세계는 settle 한 틱 뒤 끝, 실제 시간 10 ms 묶음 한도·가짜 시계는 틱 수 한도, START 전 끝·충돌·stall 종료의 fail safe 출력, 마무리가 던져도 `finished` 한 번·`done` 풀림                                                                                                                                                                                                |
| TeleOp 2:00 자동 정지               | 같은 파일                                                                                                                                                                                                                          | 켜면 START 뒤 120 s 틱의 답에 STOP과 `stop` 한 번, 끄면 안 멈춤, 시즌의 `teleopSeconds`를 따름, Autonomous는 TeleOp 규칙으로 안 멈춤·30 s 정지 그대로, 관측기 없는 TeleOp은 안 멈춤                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 진짜 세션 + 진짜 월드 + 진짜 관측기 | `sessionMatchReal.test.ts`·`sessionMatchWorld.test.ts`·`sessionMatchRace.test.ts`·`sessionMatchIdentity.test.ts`·`matchSessionKit.ts`(시험 도구)                                                                                   | 이벤트 순서(`pre` → `teleop`(START) → 반칙 → TIP → `ended`(STOP, 판정 중) → `final` 하나, 그 뒤 `finished`뿐), STOP 때 안 넘어가도 정지 대기가 TIP을 센다, 세션이 먹인 사건·점수 = 손으로 먹인 것과 바이트까지 같음(START 틱 이중 관측 포함), 두 번 돌려 같음, JSON 왕복 뒤 같음, 쉬지 않는 장면은 가상 10 s에서 끊고 `final`을 보내며 벽시계를 기록, 쉬는 장면은 일찍 끝, 자동 정지 켬·끔·Autonomous 30 s의 단계 이음, 경주(정지 대기 중 명령·줄·exit·dispose, STOP 없는 끝, START 전 끝), **관측기가 없는 실행은 6d-1 전과 같은 PlayEvent 목록**(match 없음 = `scoring:false` = `matchView` 없는 세계)·관측기가 있어도 STOP 전까지 `match`를 뺀 목록이 같고 로봇·공 자세열이 같음 |
| 요청 검증·관측기 만들기·fail safe   | `match.test.ts`·`launch.test.ts`·`controller.test.ts`·`failSafe.test.ts`                                                                                                                                                           | 세 키만 받음·틀린 값 거절, 점수·세계·`matchView`·득점표가 모두 있을 때만 관측기와 TELEOP 길이, 얼라이언스·종류·자동 정지의 전달, `failSafeOutputs`(모터 끔·power·속도 목표 0·모드 유지, 서보 PWM 끔, 센서 그대로, 입력 불변·키 순서)                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 렌더러 상태·설정·요청               | `play/matchState.test.ts`·`matchOptions.test.ts`·`playSettings.test.ts`·`playStore.test.ts`·`playActions.test.ts`(INIT의 경기 관측기)                                                                                              | 조각 초기화·모양 확인·`applyMatchEvent`(이벤트 누적·200개 한도·`judging`·`final` 뒤 무시·다른 실행 무시)·`matchBadgeKey`(같은 단계의 시간·점수 변화는 같은 글자), 요청 모양(세계·득점표가 없으면 키 없음, 점수를 꺼도 보냄, 공 설정과 무관), 설정 기본값·마이그레이션·`runSettings` 다섯 키                                                                                                                                                                                                                                                                                                                                                                                         |
| 렌더러 화면                         | `play/matchModel.test.ts`·`matchConsole.test.ts`·`ui/MatchView.test.tsx`·`MatchBadge.test.tsx`·`MatchSubscription.test.tsx`·`editor/field/FieldMatchSection.test.tsx`·`SimulationPreferences*.test.tsx`·`i18n/matchLabels.test.ts` | 경기 탭 표·시간 글자·사건 목록·빈 상태, Console 본문(ko·en·저장된 본문에 한글 없음), 툴바 배지(기존 시계 글자 불변), 구독 격리(배지는 같은 단계의 갱신에 다시 안 그림, 도크는 경기 탭이 열렸을 때만), Field 얼라이언스 칸, 설정 칸, ko·en 키 일치                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 렌더러 통합                         | `play/matchFirstTick.test.ts`(I1)·`matchStore.integration.test.ts`(I3)                                                                                                                                                             | 렌더러 빌더 → JSON → `parseWorldSpec` → `PhysicsWorld` + `MatchObserver`: 외곽·PARK·얼라이언스 설정이 자기 LOADING ZONE을 고름, G304 프리셋에 스냅한 로봇은 START에서 벽에 닿고 떠나면 LEAVE 3, 시작 배치 공은 놓인 자리에서 셈(GARDEN·CELL·FLOWER POLLEN만으로는 소유자 없음), 'none'·모르는 시즌·점수 끔은 관측기 없음; 진짜 세션의 `match` 이벤트 → `playStore` → 화면의 숫자가 관측기의 마지막 점수·시계와 같음, 툴바 배지 순서, Console 순서(반칙 → TIP → 최종), 사건 중복 없음, 떼어 놓은 실행·NaN은 받지 않음. 알려진 결함 두 개를 `it.fails`로 기록(10절)                                                                                                                   |

시험 도구(제품 코드 아님): `match/matchTestkit.ts`(가짜 `MatchView`·관측기 만들기·FLOWER 축 상수), `src/main/sidecar/matchSessionKit.ts`(세션 시험 도구), `src/renderer/src/play/matchTestkit.ts`(시계·점수·사건 고정 값).

**하지 않은 것(검증하지 못한 것):** 실제 앱 E2E(빌드한 Electron, xvfb: 경기 탭이 실행 중 단계·시계를 보임, HIVE를 넘기는 실행의 TIP 점수, STOP 뒤 "판정 중"과 최종 줄, 얼라이언스 설정이 강조 열을 바꿈, TeleOp 2:00 자동 정지, INIT·STOP 반복에 콘솔 오류 없음)와 사이드카(JVM) 쪽 확인은 이 문서를 쓰는 동안 돌리지 않았다. 렌더러 CSS 배치(긴 ko·en 문구·좁은 도크)도 실제 창에서 보지 않았다.

실제 앱 E2E(2026-12-06, 빌드한 Electron, xvfb, 4코어): TeleOp(빨강 LOADING ZONE 안에서 시작한 시험 프로젝트)은 START부터 경기 탭 시계가 흐르고 배지가 TELEOP이다. STOP 뒤 "판정 중"이 보였다가(움직이는 중 STOP하면 약 0.35 s) "최종" 태그가 한 번 나오고, 시계는 STOP 시각(0:04.5)에 멈춘 채 배지가 "종료"가 된다. 점수는 PARK 5·CELL 3개×2점·GARDEN 4개×1점으로 빨강 15·파랑 10이고 Console에 "경기 끝" 줄이 하나다. Autonomous는 LEAVE 3점이 설정한 얼라이언스에만 간다(빨강 설정 → 빨강 3, 파랑 설정 → 파랑 3). CELL·GARDEN은 개수만 보이고 점수는 0이다. 자동 STOP을 켠 TeleOp은 정확히 2:00.0에 끝나고 "마지막 1분" 표식과 "최종"이 보인다. 점수·경기 시계를 끄고 실행하면 경기 탭이 이유를 말하고, 환경 설정에서 그 상태의 자동 STOP 칸은 흐려지며 이유가 붙고 체크는 그대로 눌린다. INIT에서 START 없이 STOP하면 경기가 아니다(시계 pre, 최종·배지·Console "경기 끝" 줄 없음). 컴파일 실패 뒤 경기 탭은 "값을 보내기 전에 끝났습니다"를 보인다. INIT·START·STOP 세 번 반복에서 콘솔·페이지 오류가 없다. 실제 앱에서 보지 못한 것: HIVE TIP·G410 반칙(골든 12와 진짜 세션·세계 통합 시험이 지킨다), 공이 많이 엉킨 정지 대기의 벽시계(통합 시험이 잰 값이 근거).

---

## 10. 알려진 한계·남은 일(6d-2·6d-3 이음새 포함)

### 10.1 한계

| 구분                 | 내용                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 예상 점수이다        | 공식 판정은 사람이 한다(CM 10.5). 위 `[가정]`이 모두 점수에 들어 있다: TIP·CELL의 득점 얼라이언스(HIVE 색), FLOWER 득점 부피(z·반지름), Bottom NECTAR가 전체에서 가장 아래인지 색별인지, CELL 안 = 공 중심, LEAVE 접촉 허용 1 mm와 START 때 닿아 있어야 함, PARK = LOADING ZONE과 일부라도 2D 겹침(자기 쪽 구역인 것은 TU14로 확인), G410 NECTAR마다 한 번·로봇 탓, "멈춤" 문턱과 10 s 상한. 대체 출처: Onshape CAD Reference 10-4 "FLOWER Scoring Volume", FIRST Q&A 54·59·64, 필드 심판의 판정(`docs/assumptions.md` 6d-1 표) |
| 점수가 붙는 규칙     | G410(MAJOR FOUL 20)뿐이다. G407은 근사 알림(공 5개 이상이 로봇 충돌체에 1.0 s 이상, 에피소드마다 하나, 실행마다 20개까지, 점수 없음)이고 닿은 공 수는 움직이는 로봇 몸체(바퀴 섀시·관절 몸체)에 닿은 서로 다른 공이다. 그 밖의 규칙·MINOR FOUL은 없다                                                                                                                                                                                                                                                                           |
| 점수 열              | OpMode 종류가 열을 정한다. Autonomous 실행은 LEAVE 3·PARK 5·TIP 20만 점수이고 CELL·FLOWER·Bottom NECTAR·GARDEN은 개수만 센다(공식 Table 10-2의 TELEOP 열). TeleOp 실행은 START부터 2:00을 TELEOP으로 센다(AUTO 구간이 앞에 없다: AUTO→TELEOP 이어 가기는 6d-3)                                                                                                                                                                                                                                                                  |
| 로봇 하나·상대 없음  | 점수 표는 두 열이지만 로봇의 얼라이언스 쪽만 LEAVE·PARK가 있다. 반대 얼라이언스의 점수는 HIVE·공·구역·"상대에게 준 점수"(G410)에서만 온다. RP(SWARM 16 불가·POLLINATOR·WIN·TIE)는 없다                                                                                                                                                                                                                                                                                                                                          |
| 로봇 외곽            | LEAVE·PARK는 CAD 외곽(`spec.robot.footprint`)이지 충돌체가 아니다. 외곽은 편집 자세라 펼친 팔은 보지 않는다. 형상이 없는 임시 상자 로봇은 18 in 상자 외곽이다                                                                                                                                                                                                                                                                                                                                                                   |
| 경기 요소를 끈 실행  | `gameElements`를 끄면 공이 없어 공 항목이 모두 0이고(HIVE도 고정이라 TIP도 없다) LEAVE·PARK만 센다. 관측기는 그래도 만들어진다                                                                                                                                                                                                                                                                                                                                                                                                  |
| "멈춤" 판정          | `atRest()`의 로봇 항은 한 틱의 순간값이다(3.2절). 리뷰가 settle 틱 바로 뒤 첫 대기 틱에서 거짓 "쉼"을 재현했다(그 뒤 56번 중 0). 공·HIVE 항은 0.5 s 연속이라 이 창이 없다. 바꾸지 않았다. 쉬지 않는 장면은 가상 10 s에서 끊긴다(그 상태로 `finish`)                                                                                                                                                                                                                                                                             |
| 시계와 사건의 시각   | 시계(`seconds`·`finalMinute`)는 STOP 틱에 얼고 사건과 `final`의 `seconds`는 실제 시간이다. 정지 대기 중의 TIP은 얼린 시계보다 늦은 시각을 갖는다. 툴바와 경기 탭의 시계는 START 전에는 `pre`다(START 기준 시계)                                                                                                                                                                                                                                                                                                                 |
| START 전에 끝난 실행 | 경기가 아니다(5.5절). 그 실행에는 `final`·점수가 없다                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 사건 한도            | 관측기 500개(오래된 것부터 버림, 한 실행에서 G407은 20개), 렌더러 화면 목록 200개(Console은 모두 받음). 점수는 한도와 무관하게 상태에서 센다                                                                                                                                                                                                                                                                                                                                                                                    |
| 판정 중 고착 방어    | 관측기가 `finish`에서 던지는 드문 경로에서는 `final`이 오지 않는다. 렌더러가 `phase finished`와 `finished`에서 `judging`을 끈다(`matchState.ts` `endMatchJudging`, 이 실행의 조각이고 판정 중일 때만 새 조각, `final`은 그대로라 "최종" 표시는 없다). `matchStore.integration.test.ts`가 지킨다                                                                                                                                                                                                                                 |
| 정지 대기 비용       | 쉬지 않는 장면은 가상 10 s = 2000틱을 모두 돌아 벽시계 약 3초(8절). 묶음마다 양보해 렌더러는 멈추지 않지만 `finished`가 그만큼 늦다                                                                                                                                                                                                                                                                                                                                                                                             |
| 사이드카·팀 코드     | 사이드카·가짜 SDK는 경기를 모른다(팀 코드는 점수·시계를 볼 수 없다). 팀 코드가 보는 시간·DS 타이머와 경기 시계는 별개다(경기 시계는 START 틱 기준 가상 시간)                                                                                                                                                                                                                                                                                                                                                                    |
| 버전                 | 6d-1은 `WORLD_SPEC_VERSION` 8·`PROJECT_VERSION` 14·사이드카 프로토콜 4·`MESH_CACHE_TAG` `model-v5`·센서 카탈로그를 그대로 두었고 기준 해시는 열둘이 되었다(1–11 그대로, 12가 새로)                                                                                                                                                                                                                                                                                                                                              |

### 10.2 6d-2·6d-3에 남긴 이음새

| 이음새                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **6d-2 사람 선수 NECTAR(해결됨)**: 공 수가 바뀌면 `ElementWorld.rayLayer()`의 캐시와 관측기 `scanBalls`의 기억(`prevIn`·`charged`)이 어긋나는 문제였다. 6d-2는 공을 실행 중 더하지 않고, 처음부터 목록 끝에 필드 밖 공으로 두었다가 표식만 푼다. 그래서 공 수·번호가 실행 내내 같다(`human-player-6d2.md` 2·5절)                                                                                                                                               |
| 6d-2(해결됨): 월드에는 HIVE가 넘어간 시각이 없고 횟수 `tips`만 있다. 투입 일정 `HumanPlayer`가 틱마다 `matchView().hives[].tips`의 증가를 직접 본다. 관측기의 `tip` 사건은 쓰지 않는다(점수를 꺼도 투입이 같다)                                                                                                                                                                                                                                                |
| 6d-3 AUTO→TELEOP 이어 가기: 관측기는 실행마다 새로 만들어지고 상태 저장·복원이 없다(`final` 사건의 점수만 나간다). 이어 가려면 TIP 개수·확정한 LEAVE·PARK·`foulPoints`·G410 `charged`·`lastTips`·`touchedAtStart` 등이 TELEOP 관측기로 넘어가야 한다. 월드 쪽은 `ElementWorldOptions.initial`·`initialHives`·`final`·`finalHives`가 있으나 HIVE가 멈춤에서 쉬는 상태로만 이어 갈 수 있고(`restStop` 없음) 되찾는 중인 공의 짝별 peak가 없다(6a·6b 문서의 한계) |
| 6d-3: 정지 대기가 돌린 틱의 상태가 `final` 게임 상태·끝 자세의 상태다(끝 자세·잔상·`final`은 대기 뒤 상태, `finished.tNanos`는 STOP 시각). 이어 가기가 어느 쪽을 읽을지 정해야 한다                                                                                                                                                                                                                                                                            |
| G417 위로 향한 CELL에만 LAUNCH 등 6b가 남긴 규칙은 6d-1에도 없다(득점·TIP은 "반대 멈춤에 닿음"으로만 센다)                                                                                                                                                                                                                                                                                                                                                     |

---

## 11. 원본 조사 자료 상태

| 자료                                                                                      | 상태                                                                                                                                                                                                | 이 문서에서 근거를 따라갈 수 없는 것                                                              |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `docs/research/6d/spec-6d1.md`(영어 계약), `docs/research/6d/plan-6d1.md`(한국어, 이긴다) | 저장소에 있다. 명세의 §3 규칙·§5 메인·§6 렌더러·§9 열린 값이 이 문서의 출발이고, 구현·리뷰가 명세와 다르게 정한 곳은 1.5절                                                                          | 구현과 다른 곳은 1.5절                                                                            |
| 구현 보고 셋(공유·메인·렌더러), 통합 보고, 적대적 리뷰 보고                               | 작업 폴더(scratchpad)에만 있었고 저장소에 없다(되살릴 수 없다). 이 문서의 리뷰 사실(시계 고정·START 전 끝·10 ms 묶음·fail safe 출력·G410 `color`·열둘째 해시 값)은 코드·시험 주석으로 다시 확인했다 | 구현자 보고의 성능 값·리뷰의 재현 횟수(0/56)는 보고가 말한 숫자로만 남았다                        |
| 공식 규정 본문(BIOBUZZ Competition Manual TU12, FIRST Q&A, CAD Reference 10-4)            | FIRST 배포 문서라 저장소에 넣지 않았다. 코드 주석이 절·Table 번호를 적은 만큼만 추적된다. CAD Reference 10-4는 Onshape 로그인이 필요해 읽지 못했다                                                  | 10.5의 문장, Table 10-2·10-4의 수치, Q&A 30·54·59의 질문·답 없음 상태는 주석과 계획이 옮긴 것이다 |
| 실측                                                                                      | 없음. 6d-1의 `[가정]`(득점 얼라이언스·FLOWER 부피·"멈춤" 문턱·LEAVE 허용·G407 문턱)은 모두 문서·질문으로 바꿀 대상이다                                                                              | `docs/assumptions.md` 6d-1 표의 측정 방법                                                         |
| 이 문서의 다시 잰 값                                                                      | 7절의 해시(골든 시험 통과)·8절 성능 세 줄·9절의 시험 통과는 이 문서를 쓰며 돌린 값이다                                                                                                              | 기계마다 다르다(성능)                                                                             |

따라서 이 문서의 숫자 중 현실에서 확인된 것은 점수·구간·페널티(공식 표)와 CELL 공간(공식 CAD)뿐이다. 6d-1이 확인한 것은 규칙의 코드 구현(시험), 월드 바이트 동일성(접근자·관측기가 읽기만 함), 세션 상태 기계(판정 중·정지 대기·START 전 끝)이고, FLOWER 득점 부피·득점 얼라이언스·"멈춤"의 문턱은 가정 또는 한계다.
