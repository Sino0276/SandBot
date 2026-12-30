# 사람 선수 NECTAR 자동 투입(6d-2) 기준 문서

이 문서는 6d-2 단계(사람 선수가 든 NECTAR가 필드 밖에서 기다리다가 HIVE TIP과 남은 60초 규칙에 따라 자기 LOADING ZONE에 들어오는 것)가 쓰는 값·규칙·위치·시험·한계를 적는다. 코드가 원본이고, 계획과 공식 근거 표는 `docs/research/6d/plan-6d2.md`, 명세는 `docs/research/6d/spec-6d2.md`다.

## 목차

1. 읽는 법과 파일
2. 데이터 흐름
3. 상수
4. 투입 일정
5. 월드: 대기 공과 자리
6. 세션과 렌더러
7. 버전과 기준 해시 열셋째
8. 시험과 실제 앱 확인
9. 알려진 한계·남은 일
10. 원본 조사 자료 상태

---

## 1. 읽는 법과 파일

상태 표기는 다른 기준 문서와 같다(`[확인]` 공식 문서, `[가정]` 출처 없음, `[결정]` 설계). CM은 BIOBUZZ Competition Manual이고 2026-12-31에 TU15까지 읽었다. 시간은 가상 시간(`tNanos`)이다.

| 파일                                                                                           | 역할                                                                                             |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `src/shared/sim/seasons/fieldSpec.ts`·`biobuzz.ts`                                             | `FieldHumanPlayer`, `FieldElements.humanPlayer`, `humanPlayerCount`, `checkFieldSpec`의 검사     |
| `src/shared/sim/worldSpec.ts`                                                                  | 판 9, 묶음 `humanPlayer`, 공 수 한도                                                             |
| `src/shared/sim/elements/spawn.ts`                                                             | `humanPlayerWaiting`(대기 공), `humanPlayerZone`, `loadingZoneSlots`(POLLEN 다시 넣기와 같은 칸) |
| `src/shared/sim/elements/elementWorld.ts`·`src/shared/sim/world.ts`                            | `setHumanEntries`, 틱 경계의 투입 `place`, 알림                                                  |
| `src/shared/sim/match/humanPlayer.ts`                                                          | 일정 계산 `HumanPlayer.plan`, 지연 상수                                                          |
| `src/shared/play.ts`                                                                           | `PlayHumanPlayerOptions`, 알림 `humanPlayerEntry`·`humanPlayerBlocked`                           |
| `src/main/sidecar/humanPlayer.ts`·`launch.ts`·`controller.ts`·`session.ts`                     | 실행마다 만들기, 요청 검증, 틱마다 부르기(`humanPlan`)와 끝내기(`humanStop`)                     |
| `src/renderer/src/play/`(`playSettings.ts`·`worldElements.ts`·`playActions.ts`·`playStore.ts`) | 개인 설정, 세계 설명 묶음, INIT 요청, Console 안내                                               |
| `play/ui/SimulationPreferences.tsx`, `editor/field/FieldElementsSection.tsx`(렌더러)           | 설정 칸(환경 설정 › 시뮬레이션, Field 인스펙터 '경기 요소')                                      |

## 2. 데이터 흐름

1. INIT 때 렌더러가 개인 설정이 켜졌으면 세계 설명 `elements.groups`에 `humanPlayer`를 넣고, 지연을 `PlayInitRequest.humanPlayer.delaySeconds`로 보낸다.
2. 월드는 공 목록 끝에 NECTAR 10개(빨강 5, 파랑 5)를 필드 밖 표식으로 만든다. 공은 최대 44개가 된다(시작 배치 30 + 프리로드 4 + 10).
3. 세션이 틱마다 `matchView()`를 읽어 `HumanPlayer.plan`에 넘기고, 돌려받은 번호를 `setHumanEntries`로 월드에 준다.
4. 월드가 다음 틱 경계에 빈 자리를 찾아 놓고 알린다. 공이 들어온 것은 다음 `plan`이 표식으로 안다.

월드는 경기 시간·TIP 권리를 모르고, `HumanPlayer`는 월드에 직접 쓰지 않는다 `[결정]`. 공을 처음부터 목록에 두어 공 수와 번호가 실행 내내 같으므로, 관측기의 G410 기억(`match-6d1.md` 4.7절)과 공 층 캐시(`ball-rays-6c.md`)가 그대로 맞는다 `[결정]`.

## 3. 상수

| 항목                    | 값               | 위치                                                  | 상태·근거                                                                          |
| ----------------------- | ---------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 사람 선수가 든 NECTAR   | 얼라이언스마다 5 | `seasons/biobuzz.ts` `elements.humanPlayer`           | [확인: CM 10.3.1]                                                                  |
| 투입 지연 기본          | 3 s              | `match/humanPlayer.ts` `DEFAULT_HUMAN_PLAYER_DELAY`   | [가정: 공식 시간·실측 없음. 6a의 다시 넣기 시간과 같은 값, 사용자 결정 2026-12-31] |
| 투입 지연 상한          | 30 s             | `match/humanPlayer.ts` `MAX_HUMAN_PLAYER_DELAY`       | [결정: 60초 안에 5개를 넣을 수 있는 가장 긴 지연 12초보다 넉넉한 값]               |
| 나머지를 모두 넣는 시각 | START 뒤 60 s    | `periods.teleop` 120 − `finalSeconds` 60(시즌 득점표) | [확인: CM G426 B]. 시즌에 득점표가 없으면 이 규칙이 없다                           |
| 나간 NECTAR 다시 넣기   | 3 s              | `elements/elementData.ts` `REENTRY_DELAY_NANOS`       | 언제든 다시 넣을 수 있음은 [확인: CM 10.8.2], 시간은 [가정](POLLEN과 같음)         |
| 자리 사이 여유          | 0.5 mm           | `elements/elementData.ts` `SLOT_GAP`                  | 6a 값 그대로                                                                       |

## 4. 투입 일정

얼라이언스마다 따로, 틱마다 다음 순서로 정한다.

1. START 뒤 자기 색 HIVE의 `tips`가 늘었으면 허락 수 `granted`를 그만큼 늘린다. START 전에 넘어간 것은 세지 않는다.
2. 요청하던 공이 필드 안에 있으면 넣은 수 `entered`를 늘리고 준비 시각을 지운다.
3. 남은 공이 있고 (TeleOp의 마지막 60초이거나 `granted > entered`)이면 준비를 시작한다. 준비한 지 투입 지연이 지나면 그 공을 요청한다.
4. 필드에 있다가 나간 NECTAR는 나간 지 3초 뒤 따로 요청한다. `granted`·`entered`를 바꾸지 않는다.

계산값(지연 3초, 틱 5 ms, 자리가 비어 있을 때): TIP에서 약 3.005초 뒤 하나. 60초부터 다섯이면 약 63, 66, 69, 72, 75초다. 공마다 틱 하나(5 ms)가 더 드는 것은 요청이 다음 틱 경계에 이루어지기 때문이다.

- **Autonomous OpMode:** TIP마다 하나만 넣는다. 60초 규칙은 TELEOP 남은 시간 기준이다. AUTO 중 투입을 말하는 명시 문장은 찾지 못했다 `[가정]`.
- **TeleOp이 2:00을 넘어 계속되면** 일정도 계속된다(자동 정지는 기본 끔).

## 5. 월드: 대기 공과 자리

- 대기 공은 `out` 표식이라 물리·충돌·센서 광선·웹캠 가림·점수·그리기에 들지 않는다. 필드 밖 알림(`elementOutOfField`)도 내지 않는다.
- 자리는 자기 색 LOADING ZONE의 벽 앞 칸이다. 공 중심이 벽 안쪽 면에서 r + 0.5 mm, 높이 r이고 속도 0, 깨어 있다. 구역 하나에 NECTAR 다섯이 나란히 들어간다. 바닥에 놓으므로 "타일에 먼저 닿는다"(G427.C)를 만족한다.
- 칸이 비었는지는 POLLEN 다시 넣기와 같은 검사(`slotFree`: 로봇 외곽, 로봇 충돌체, 다른 공)다. 모두 막혔으면 `humanPlayerBlocked`를 한 번 알리고 틱마다 다시 본다.
- `humanPlayerEntry`의 `entered`·`left`는 처음 넣은 공만 센다. 나갔다 돌아온 공은 `elementReentered`다.
- 사람 선수 묶음이 없는 세계에서는 나간 NECTAR가 6a처럼 밖에 남는다.

## 6. 세션과 렌더러

- `createSessionHumanPlayer`는 요청의 설정, 세계 설명의 묶음, 세계의 `matchView`·`setHumanEntries`가 모두 있을 때만 만든다. 경기 관측기(점수)와 관계없다.
- STOP이 적용된 틱에 요청을 비우고 접는다. 정지 대기(최대 10초) 동안 새 공이 들어오지 않아 마지막 평가가 흔들리지 않는다. 일정 계산이 던지면 `worldError`로 한 번 알리고 투입만 접는다.
- 개인 설정은 `sandbot:playSettings`의 `humanPlayer`(기본 켬)·`humanPlayerDelay`(기본 3)다. `runSettings`(공유 다섯 키)·프로젝트 파일에는 넣지 않는다. 경기 요소(공)를 끄면 두 칸을 쓰지 않는다.
- Field 인스펙터의 실행 중 공 수는 시작할 때 필드에 있던 공만 센다. 편집 중 씬 뷰·센서 값 줄은 대기 공을 그리거나 보지 않는다.
- 투입한 NECTAR는 놓인 것만으로 점수를 만들지 않는다(LOADING ZONE은 GARDEN·FLOWER·CELL이 아니다). 그 뒤 로봇이 옮기면 6d-1 규칙대로 센다.

## 7. 버전과 기준 해시 열셋째

`WORLD_SPEC_VERSION` 9(v8 이하는 받지 않음). `PROJECT_VERSION` 14, 사이드카 프로토콜 4, `MESH_CACHE_TAG` `model-v5`, 센서 카탈로그는 그대로다. 기준 해시 1~12는 바이트 그대로다.

열셋째는 `worldGolden.test.ts` `humanEntry()`의 `35e63fd82a7b313b7c87ad1078e195cabe17709fd0773ec052239fa484935275`다. BIOBUZZ, 묶음 넷, 1600틱(8초)이고 지연은 0.5초다. START를 −57초로 두어 3초에 남은 60초가 된다.

| 가상 시각     | 일어나는 일                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| 0.09 s        | 빨강 NECTAR 하나가 벽 밖으로 나간다                                                                                |
| 2.605 s       | 빨강 HIVE가 넘어간다                                                                                               |
| 3.095 s       | 빨강 LOADING ZONE에 선 로봇 때문에 막힘 안내                                                                       |
| 3.505–5.545 s | 파랑 다섯 개가 차례로 들어온다                                                                                     |
| 4–5 s         | 로봇이 구역을 떠난다                                                                                               |
| 4.29–5.815 s  | 나갔던 빨강 하나와 새 빨강 네 개가 들어온다. 다섯 자리가 차서 마지막 하나는 기다린다(끝까지 필드 밖 1개, 요청 1개) |

해시 입력은 틱마다 입력·자세·하중·알림·`elementSnapshot()`·`hiveSnapshot()`과 요청 목록이다. 새 초월 함수는 없지만 열째와 같은 HIVE 중력 토크의 `Math.sin`과 접촉 반올림에 기대므로 Node·Electron을 올릴 때 다시 볼 해시가 하나 늘었다.

## 8. 시험과 실제 앱 확인

| 시험                                                                                                      | 지키는 것                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `match/humanPlayer.test.ts`                                                                               | TIP마다 하나, 다른 색은 아님, 한 번에 하나, 60초 규칙, Autonomous, START 전, 막힘, 나간 공, 지연 0, 다섯 개 한도                                        |
| `elements/humanEntry.test.ts`                                                                             | 대기 공의 번호·자리, 다섯이 겹치지 않고 나란히 멈춤, 막혔다가 놓음, 다시 넣기, 잘못된 번호, 넣지 않은 동안 다른 공은 묶음이 없는 세계와 바이트까지 같음 |
| `seasons/humanPlayer.test.ts`                                                                             | BIOBUZZ 값과 `checkFieldSpec`이 틀린 데이터를 잡는 것                                                                                                   |
| `src/main/sidecar/humanPlayer.test.ts`·`launch.test.ts`                                                   | 진짜 세션 + `PhysicsWorld`의 투입 시각, 점수를 꺼도 같은 때, STOP 뒤·START 없는 실행은 넣지 않음, 예외 가두기, 요청 검증                                |
| 렌더러(`playSettings`·`playActions`·`playStore`·`consoleModel`·`fieldElements`·`SimulationPreferences.*`) | 설정 저장·자르기, INIT 요청, 안내 문구, 칸 막힘                                                                                                         |
| `play/worldElementsFirstTick.test.ts`                                                                     | 렌더러 빌더 → JSON → `parseWorldSpec` → `PhysicsWorld` 첫 틱의 대기 공                                                                                  |
| `worldGolden.test.ts`                                                                                     | 기준 해시 열셋                                                                                                                                          |

실제 앱(빌드한 Electron, xvfb, TeleOp 두 번, 콘솔·페이지 오류 없음)에서 본 것:

- **로봇이 구역 밖, 지연 3초:** HIVE가 1.960초에 넘어가고 빨강 첫 공이 4.965초에 들어왔다. START가 약 1초라 64.015초부터 3.005초 간격으로 두 얼라이언스가 하나씩 넣어 빨강은 73.030초, 파랑은 76.035초에 끝났다. 씬 뷰에서 두 구역의 벽 앞에 다섯 개가 나란히 보였다.
- **로봇이 빨강 구역에 섬, 지연 1초:** 막힘 안내가 2.965초에 한 번 나오고 빨강은 끝까지 들어오지 않았다. 파랑은 62.030–66.050초에 1.005초 간격으로 다섯 개가 들어왔다.

실제 앱에서 보지 않은 것: 설정을 끈 실행, 나간 NECTAR 다시 넣기, Autonomous(위 시험이 지킨다). 확인한 환경에서는 FTC Dashboard를 뺀 사이드카로 확인했다(Dashboard·외부 라이브러리 저장소가 네트워크에서 막혀 있었다).

## 9. 알려진 한계·남은 일

- 투입 지연 3초는 실측이 없는 `[가정]`이다. 경기 영상에서 TIP부터 공이 타일에 닿을 때까지를 재면 바꾼다.
- 사람 선수는 전략이 없다. 허락되면 늘 바로 준비하고, 아껴 두거나 로봇이 올 때까지 기다리지 않는다. 막힌 구역에는 빌 때까지 계속 기다린다.
- 공은 멈춘 채 벽 앞에 나타난다. 굴려 넣는 속도·회전이나 사람 손은 없다.
- 구역이 공 다섯으로 차면 더 넣지 못한다. 다시 들어온 공도 같은 자리를 쓴다.
- `humanPlayerBlocked`는 얼라이언스마다 실행에 한 번이라 나중에 다시 막혀도 알리지 않는다. 같은 순번의 `humanPlayerEntry`는 한 번뿐이라 모두 보인다.
- 규칙 위반(G426·G427)은 판정하지 않는다. 자동 일정은 처음부터 규칙 안에서만 넣는다.
- 6d-3(AUTO→TELEOP 이어 가기) 이음새: 넘겨받은 상태에서 첫 관측에 필드 밖인 NECTAR를 모두 "아직 넣지 않은 공"으로 보므로, AUTO에서 나간 공과 구별하려면 대기 공 번호·허락 수·넣은 수를 함께 넘겨야 한다.

## 10. 원본 조사 자료 상태

공식 문장의 출처 주소는 `plan-6d2.md`의 표에 있다. 지연 시간의 실측 자료와 AUTO 투입에 대한 Q&A 답은 찾지 못했다. 이 문서는 별도 대조 없이 작성자가 코드·시험·실행 기록을 보며 썼다.
