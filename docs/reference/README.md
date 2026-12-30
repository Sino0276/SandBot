# 기준 문서(docs/reference) 목차

SandBot을 처음부터 다시 만들 수 있게, 시뮬레이터·편집기가 쓰는 **치수·상수·식·표·설계 결정·시험 기준**을 단계별로 모은 문서다. 코드가 원본이고(값이 어긋나면 코드가 맞다), 이 문서는 코드와 CLAUDE.md를 읽어 값·단위·위치(파일·상수)·상태·근거를 한곳에 정리한 것이다. 가정값만 따로 모은 표는 `docs/assumptions.md`, 6a·6b·6c·6d-1·6d-2 때 쓴 명세·계획은 `docs/research/6a/`·`docs/research/6b/`·`docs/research/6c/`·`docs/research/6d/`다.

## 문서 목록

| 문서                                         | 단계                          | 다루는 것                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`editor-project.md`](editor-project.md)     | 편집기·공통                   | 좌표계·회전·단위 세 층, CAD 정렬·STEP 임포트, 씬 문서 불변 조건, 프로젝트 파일 v1–v14, 하드웨어 카탈로그·검증·이름 규칙, Java·구성 XML 생성, 오프셋 계산                                                                                                                                                             |
| [`sidecar-time.md`](sidecar-time.md)         | 1단계·L1·L2                   | JVM 사이드카, 가짜 SDK 세 층, 가상 시계·Hub 타이밍 비용표, 프로토콜(판 4), 틱·STOP·fail safe 규칙, 라이브러리 해석·Dashboard 대체                                                                                                                                                                                    |
| [`mass.md`](mass.md)                         | 3a 질량 모델                  | 메시 질량 성질 적분, 닫힘 지표, 재질 밀도 17종, 출력 재질 유효 밀도, COTS 질량 표 71개, 이름 규칙, 저울 맞추기                                                                                                                                                                                                       |
| [`motors-joints.md`](motors-joints.md)       | 3b 관절                       | SDK 모터 형식 표, 기어모터 데이터시트·전기 모델, VNH5050 전원단, 허브 제어 루프·PIDF, 서보 7종, 관절 동역학(CRBA·RNEA·LCP), 리깅                                                                                                                                                                                     |
| [`drivetrain.md`](drivetrain.md)             | 3c 구동계                     | 바퀴–타일 쿨롱 마찰(메카넘·옴니·일반), 롤러·굴림 저항, 바퀴 질량·관성, 법선 하중 분배, 벽 접촉, 부유 기저, Pedro 튜너 맞춤                                                                                                                                                                                           |
| [`field-biobuzz.md`](field-biobuzz.md)       | 4ab·4e 필드                   | BIOBUZZ 벽·레일·판·바닥·테이프·구조물 17개·HIVE·AprilTag 30–45, G304 시작 프리셋, 대칭 생성, 공 데이터, 'none' 시즌, 필드 CAD 보기, 씬 뷰 표시 치수                                                                                                                                                                  |
| [`sensors-vision.md`](sensors-vision.md)     | 4c·4d 센서·비전               | VL53L0X 거리·APDS-9151 컬러 모델, 광선 기본형, 잡음, 카메라 모델 표, 프레임 격자·판정, 사이드카 VisionPortal·AprilTagProcessor, OpenCV solvePnP 이식                                                                                                                                                                 |
| [`collision.md`](collision.md)               | 5 충돌                        | 볼록 껍질, 정적 형상, SAT·GJK 좁은 단계, 충돌 행·마찰 패치, Collider 4종, 편집 자세 겹침, 알림, 기준 해시 여덟째                                                                                                                                                                                                     |
| [`balls-6a.md`](balls-6a.md)                 | 6a 공 물리                    | POLLEN·NECTAR 데이터, 부드러운 법선·심·이력 스프링, 마찰·굴림 저항, 로봇 결합(Schur 보수), 섬·잠들기, 조밀 LCP, 필드 밖 다시 넣기, 프리로드, 기준 해시 아홉째                                                                                                                                                        |
| [`hive-flower-6b.md`](hive-flower-6b.md)     | 6b HIVE·FLOWER·CELL           | 공식 필드 CAD 측정(CELL·FLOWER·HIVE), FLOWER 케이지·CELL 트레이 부품 표, HIVE 한 축 동역학·두 멈춤·잠들기, 보정표와 massMoment 창, 공–HIVE 접촉, 웹캠 태그가 HIVE 각을 따름, 세계 설명 v8·프로토콜·씬 뷰, 기준 해시 여덟째 다시 잼·열째                                                                              |
| [`ball-rays-6c.md`](ball-rays-6c.md)         | 6c 센서·웹캠이 보는 공        | 공 층(`BallRays`)과 합성 캐스터(`withBalls`), 구–광선 규칙(원점 안·동률·필드 밖·잠듦), 가림·거울 후보 지우기, 거리·컬러 센서의 공 읽기(곡률·발자국 절벽), 웹캠 태그 가림, 세계 연결(`rayLayer`), 렌더러 공 층(`ballLayerFor`)·인스펙터·기즈모·INIT 안내(info), 기준 해시 열한째                                      |
| [`match-6d1.md`](match-6d1.md)               | 6d-1 점수·경기 시계·규칙 알림 | 시즌 데이터 `FieldScoring`(구간·점수·페널티·FLOWER 득점 부피·CELL 공간), 월드 읽기 접근자(`matchView`·`atRest`), 경기 관측기(구간 시계·LEAVE·PARK·TIP·CELL·FLOWER·Bottom NECTAR·GARDEN·G410·G407 근사), 세션의 `match` 이벤트·정지 대기·TeleOp 2:00 자동 정지, 경기 탭·툴바 배지·Console·개인 설정, 기준 해시 열두째 |
| [`human-player-6d2.md`](human-player-6d2.md) | 6d-2 사람 선수 NECTAR         | 시즌 데이터 `FieldElements.humanPlayer`, 필드 밖 대기 공과 `setHumanEntries`, 투입 일정 `HumanPlayer`(HIVE TIP마다 하나, 남은 60초, 투입 지연, 나간 공 다시 넣기), 세션·개인 설정·Console 안내, 세계 설명 v9, 기준 해시 열셋째                                                                                       |

6d는 셋으로 나뉜다. 6d-1(점수·경기 시계·규칙 알림)은 `match-6d1.md`, 6d-2(사람 선수 NECTAR)는 `human-player-6d2.md`가 맡는다. 6d-3(AUTO→TELEOP 이어 가기)은 아직 구현 전이라 문서가 없다. 6a·6b·6c·6d-1·6d-2 문서의 "알려진 한계·남은 일"(6b는 17.2절 "6c·6d에 남긴 이음새", 6c는 13.2절 "6d에 남긴 이음새", 6d-1은 10.2절 "6d-2·6d-3에 남긴 이음새", 6d-2는 9절)과 `docs/research/6a/plan-6a.md`·`docs/research/6b/plan-6b.md`·`docs/research/6c/plan-6c.md`·`docs/research/6d/plan-6d1.md`·`plan-6d2.md`의 "남길 이음새"·"위험과 대응"이 출발점이다.

## 읽는 법

- 각 문서는 같은 틀이다: 목차 → 읽는 법(상태 표기) → 범위·파일·데이터 흐름 → 단계별 상수·식 → 시험 기준 → **알려진 한계·남은 일** → **원본 조사 자료 상태**.
- 표 열은 항목 · 값 · 단위 · 위치(파일·상수) · 상태·근거다. 위치에 줄 번호는 없다(줄은 자주 바뀐다). 경로는 문서마다 맨 앞에서 기준 폴더를 밝힌다.
- 상태 표기: **[확인]** 코드 주석이 출처(SDK 소스·제조사 페이지·공식 CAD)를 적은 값, **[가정]** 출처 없이 정한 값(실측·팀 칸으로 바꿀 대상), **[결정]** 설계로 정한 값(사용자 결정은 그렇게 적음), **코드 값** 주석에 태그가 없는 값, **계산값** 문서를 쓰며 코드를 돌려 구한 값·환산, **출처 기록 없음** 코드·CLAUDE.md·`docs/assumptions.md` 어디에도 출처가 없는 값.
- 숫자를 문서만 보고 고치지 않는다. 값을 바꾸면 코드 상수·주석·이 문서·`docs/assumptions.md`를 함께 고친다(CLAUDE.md의 "가정값은 두 곳에 적는다").

## 어떻게 만들었고 얼마나 믿을 수 있나

1. 영역마다 한 에이전트가 코드(상수·식·표)와 CLAUDE.md의 해당 단계 절을 읽어 문서를 썼다. 코드를 직접 실행해 얻은 값(환산·묶음 원점·튜너 결과 등)은 "계산값"으로 표시했다.
2. 다른 에이전트가 문서의 수치와 식을 코드와 한 줄씩 대조했다. 대조한 항목 수와 틀린 수는 아래와 같다. 틀린 것은 고쳤다(주로 반올림한 값·인용 위치·함수 이름). 지어낸 출처가 없다고 보고한 검증이 넷(field-biobuzz·motors-joints·drivetrain·collision)이고 나머지 다섯은 이 점을 따로 적지 않았다.

| 문서             | 대조한 항목 | 틀렸던 항목 |
| ---------------- | ----------- | ----------- |
| field-biobuzz    | 520         | 1           |
| motors-joints    | 330         | 8           |
| drivetrain       | 240         | 1           |
| collision        | 340         | 5           |
| mass             | 230         | 1           |
| sensors-vision   | 380         | 6           |
| sidecar-time     | 260         | 6           |
| balls-6a         | 330         | 2           |
| hive-flower-6b   | —           | —           |
| ball-rays-6c     | —           | —           |
| match-6d1        | —           | —           |
| human-player-6d2 | —           | —           |
| editor-project   | 430         | 9           |

hive-flower-6b는 별도 대조 에이전트 없이 작성자가 코드·시험·명세를 읽으며 썼다(그래서 대조 항목 수를 적지 않았다). 작성자가 직접 다시 돌려 확인한 것: 보정 임계 12개(이분법)와 넘어감 시간(놓기·던지기·더 무거운 짐), 성능 P7–P9, 관성 추정 스크립트, 부품·정적 형상·공 수.

ball-rays-6c도 별도 대조 에이전트 없이 작성자가 코드·시험·구현 보고·리뷰 보고를 읽으며 썼다. 작성자가 직접 다시 돌려 확인한 것: 공유 7개 파일 128개·렌더러 19개 파일 377개·기준 해시 11개 시험 통과, 성능 두 값(센서 +0.040 ms·카메라 프레임 +0.010 ms), 고립된 공의 읽는 최대 거리(POLLEN 0.538 m·빨강 NECTAR 0.580 m)와 컬러 발자국 절벽 간격(POLLEN 3.35 cm·NECTAR 4.31 cm), 시작 배치 공 수(30개). 실제 앱 E2E는 돌리지 않았다.

match-6d1도 별도 대조 에이전트 없이 작성자가 코드·시험·명세·계획을 읽으며 썼다(구현 보고와 적대적 리뷰 보고는 작업 폴더에만 있었고 저장소에 없다. 리뷰가 고친 것은 코드와 시험 주석으로 다시 확인했다). 작성자가 직접 다시 돌려 확인한 것: 기준 해시 시험(열두째 `ef9e04b3…`) 통과, 공유 `match/`·`seasons/scoring` 시험과 메인 `sessionMatch*`·`match`·`failSafe` 시험 통과, 성능 두 값(관측 한 번 TeleOp 0.0049 ms·Autonomous 0.0083 ms, `matchView`+`atRest` 0.0015 ms), 쉬지 않는 장면의 정지 대기 벽시계(2001 세계 틱 약 3.7 s). 렌더러 경기 시험은 렌더러 수정을 합친 뒤 전체 시험으로 확인했다. 실제 앱 E2E는 `match-6d1.md` 9절에 적었다.

human-player-6d2도 별도 대조 없이 구현한 작성자가 코드·시험·실행 기록을 보며 썼다. 확인한 시험과 실제 앱에서 본 것은 `human-player-6d2.md` 8절에 있다.

이 수치는 "문서가 코드와 같은가"를 확인한 것이지 "코드의 값이 현실과 같은가"를 확인한 것이 아니다.

## 추적되지 않는 것 (모든 문서 공통)

3a–5단계의 **원본 조사·명세 문서**(`p10mass`·`p11joint`·`p12drive`·`p13field`·`p14collide`의 `research/*`·`spec-*`·비평·기준 스크립트)는 저장소에 없고 되살릴 수 없다. 6a·6b·6c·6d-1·6d-2 명세·계획은 `docs/research/6a/`·`6b/`·`6c/`·`6d/`에 있다(6c의 코드 지도·구현 보고·리뷰 보고와 6d-1의 구현 보고·리뷰 보고는 작업 폴더에만 있어 저장소에 없다). 따라서:

- **일차 출처**(제조사 데이터시트의 표·그림 번호, 공식 CAD에서 잰 측정, 논문·FTC 매뉴얼의 절)는 코드 주석에 적힌 이름·URL까지만 추적된다. 각 문서는 이를 다시 열어 확인하지 않았고 "코드 주석 그대로 옮김"이라고 밝혔다.
- 주석의 `spec-3b §…`·`synthesis §…`·`critique E13` 같은 문서 번호는 가리키는 곳이 없다. 그 문장이 설명하는 결정의 이유는 주석에 적힌 한 줄뿐이다.
- 값의 대부분은 **[가정]**이다(공 접촉·공기, 마찰 계수, 허브 PIDF·주기, 회전자 관성, 재질 반사율, 비전 처리 시간 등). 실측해 바꿀 때의 방법은 `docs/assumptions.md`의 "측정 방법" 열과 각 문서의 한계 절에 있다.
- 공식 필드 CAD 측정(벽·구조물·태그 위치, 다리 SVD 맞춤)과 PnP 기준값은 원본 파일·스크립트가 없어 코드·시험이 고정한 숫자로만 남아 있다(`field-biobuzz.md` §20, `sensors-vision.md` §22). 다시 만들려면 FIRST 공식 필드 CAD와 OpenCV 4.10.0이 필요하다(CLAUDE.md의 `scripts/vision-pnp-oracle.py`).

## 문서를 쓰며 찾은 불일치 (코드·CLAUDE.md는 건드리지 않았거나 한 줄만 고침)

- CLAUDE.md 3a 한계의 "서보는 60 g 하나다"는 `servoModel`별 질량 표(`mass/cotsTable.ts`) 도입 전 서술이라 고쳤다.
- 사이드카 `package-info.java`는 모터 power가 "꺼져 있거나 리셋이면 0"이라고 적었지만 코드(`Channel.publish`)는 리셋일 때만 0으로 만든다. `sidecar-time.md`가 코드 동작을 적었고 주석은 그대로다.
- `RunRequest.timing`(Hub 타이밍 비용표 덮어쓰기)은 프로토콜에 있으나 앱이 늘 빈 객체를 보내고 환경 설정에 비용표 칸이 없다. `docs/assumptions.md`의 "팀 칸: 환경 설정 › 시뮬레이션 Hub 타이밍"은 오차·시드 칸만 말한다.
- 코드 주석의 일부 숫자가 다시 계산한 값과 다르다: Pedro 튜너 맞춤 앞 감속 0.879 대 이 트리 0.8813 m/s²(`drivetrain.md`), goBILDA 웹캠 `crop`의 "fx 1.000배"가 1920×1080에서 0.990배(`sensors-vision.md`), `TOF_BIAS`·`TOF_NORM` 마지막 자리(`sensors-vision.md`), COTS `motorCotsKey` 주석의 "최대 38 g"(`mass.md`).
- (6b) 명세 부록 A.2의 FLOWER 백스톱 폭 8.9 mm·위치는 코드(12.7 mm, `FLOWER_BACKSTOP_U`)와 다르다. 코드 주석에 "같은 높이 모든 단면에서 0.5 in 폭이라 다시 쟀다"가 있다. `hive-flower-6b.md` 1.5절.
- (6b) 명세 부록 A.3의 HIVE 관성 기대 ≈ 0.35 kg·m²(CELL ≈ 1.07 kg·HIVE ≈ 2.6 kg)는 `inertia.py`를 돌린 값 0.3861(CELL 1.0927·HIVE 2.6654 kg)과 다르다. 코드는 0.386.
- (6b) 코드 주석 `RING_SECTORS`의 "구멍 현 오차 ≈ 0.7–0.9 mm"는 구멍 반지름 0.0387·0.0489·0.0507에서 r·(1 − cos 11.25°) = 0.74·0.94·0.97 mm라 가장 큰 값이 1 mm에 가깝다(명세 §11은 0.7–1.0 mm). 값은 코드 그대로다.
- (6b) 명세 §12가 약속한 `docs/research/6b/cad-measurements.md`는 만들지 않았다. 측정은 `cad-geometry-notes.txt`·`cad-scripts/`와 `hive-flower-6b.md` 2절이 맡는다.
- (6c) 명세 §1.3은 합성 캐스터의 `blocked`가 `'sensed'`·`'occludes'` 둘 다 공을 막는다고 정했지만, 제품 경로는 합성 `blocked`를 부르지 않는다(거리·컬러 모델은 `cast`·`panelMirrors`만, 4d는 `FieldRaycaster.blocked`와 `ballBlocks`를 직접 부른다). 인터페이스를 채우고 시험이 단언할 뿐이다. `ball-rays-6c.md` 1.5절.
- (6c) 구현 보고·시험 이름은 고립된 POLLEN의 읽는 최대 거리를 "약 0.55 m"라 적었는데, 1 mm 간격으로 다시 훑으면 0.538 m(빨강 NECTAR 0.580 m)다. 시험은 0.5–0.6 m 사이만 단언한다. `ball-rays-6c.md` 12.1절.
- (6c) 6a·6b·4c·4d 문서와 `docs/assumptions.md`의 "6c 전에"·"6c에서 넣음"·"6c 이음새"·"센서가 공을 보지 않는다" 서술(`balls-6a.md` 1.1·1.3·2.3·13·20절, `sensors-vision.md`의 재질 표·한계·판정 표, `hive-flower-6b.md`의 6c 보류 줄, `docs/assumptions.md` 6a·6b 표)은 6c가 끝난 뒤의 사실로 고쳤다.
- (6d-1) 명세·계획과 구현이 다른 곳(`atRest()`의 공 항은 속도만 보는 `restTimer`, GARDEN 겹침은 둥근 모서리, FLOWER 위 고리 부품은 하나 이상, `checkScoring`의 구역 검사, 열두째 해시는 두 장면, 검증은 `launch.ts`, STOP 뒤 시계 고정·START 전 끝·10 ms 묶음·fail safe 출력·G410 `color`)은 `match-6d1.md` 1.5절이다. `src/shared/play.ts`의 `match` 이벤트 주석은 "최대 약 60 Hz"라 적었지만 코드는 100 ms 간격(`MATCH_INTERVAL_MS`)이다.
- (6d-1) 6a·6b·6c 문서의 "점수는 6d"·"6d | 득점 판정, G407류 알림 … | 아직 없음" 서술(`balls-6a.md` 1.1·표·13절, `field-biobuzz.md` 한계, `hive-flower-6b.md` 범위·한계 표)은 점수·경기 시계·G410·G407 근사가 6d-1에 있다고 고쳤다. 사람 선수 NECTAR는 그 뒤 6d-2에서 구현했고 AUTO→TELEOP 이어 가기는 그대로 6d-3이다.
- 문서가 길다(합쳐 약 1만 줄). 표 위주라 처음부터 읽기보다 찾아 읽는 용도이고, 먼저 각 문서의 목차와 "알려진 한계·남은 일"을 본다.
