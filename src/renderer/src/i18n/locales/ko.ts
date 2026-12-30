// 기준 로케일. 키 구조는 여기서 정의하고, 다른 로케일은 같은 구조(Messages)를 따라야 타입 검사를 통과한다.
const ko = {
  common: {
    dismiss: '닫기',
    cancel: '취소'
  },
  toolbar: {
    language: '언어',
    lengthUnit: '길이 단위',
    noProject: '저장 안 된 씬',
    open: '열기',
    openShortcut: 'FtcRobotController 폴더 열기 (Ctrl+O)',
    save: '저장',
    saveShortcut: '저장 (Ctrl+S)',
    undo: '실행 취소',
    undoShortcut: '실행 취소 (Ctrl+Z)',
    redo: '다시 실행',
    redoShortcut: '다시 실행 (Ctrl+Shift+Z 또는 Ctrl+Y)',
    // 환경 설정 창(Unity의 Edit > Preferences)
    preferences: '환경 설정',
    preferencesTooltip: '환경 설정 (외부 스크립트 편집기, JDK, 시뮬레이션)',
    projectSettings: '프로젝트 설정',
    projectSettingsTooltip: '프로젝트 설정 (팀이 함께 쓰는 설정: 생성 코드의 단위)'
  },
  project: {
    chooseFolderTitle: 'FtcRobotController 폴더 선택',
    chooseStepTitle: 'STEP 파일 선택'
  },
  dialog: {
    unsavedChanges: '저장하지 않은 변경 사항이 있습니다. 저장할까요?',
    chooseLengthUnit: '길이를 어떤 단위로 볼까요? 툴바에서 언제든 바꿀 수 있습니다.',
    overwriteProject: '{{name}} 폴더에 이미 SandBot 프로젝트가 있습니다. 지금 씬으로 덮어쓸까요?',
    save: '저장',
    discard: '저장 안 함',
    overwrite: '덮어쓰기',
    cancel: '취소',
    importLarge:
      '{{fileName}}은(는) {{size}}입니다. 처음 불러올 때는 몇 분 걸릴 수 있습니다. 불러올까요?',
    importLargeMany:
      '큰 STEP 파일 {{count}}개(모두 {{size}})를 불러옵니다. 처음 불러올 때는 몇 분 걸릴 수 있습니다. 불러올까요?',
    importLargeWasm:
      '{{fileName}}은(는) {{size}}입니다. 이 PC에는 빠른 변환기가 없어 내장 변환기로 읽는데, 내장 변환기는 이렇게 큰 파일을 읽지 못하거나 아주 오래 걸릴 수 있습니다. 그래도 불러올까요?',
    importLargeManyWasm:
      '큰 STEP 파일 {{count}}개(모두 {{size}})를 불러옵니다. 이 PC에는 빠른 변환기가 없어 내장 변환기로 읽는데, 내장 변환기는 이렇게 큰 파일을 읽지 못하거나 아주 오래 걸릴 수 있습니다. 그래도 불러올까요?',
    import: '불러오기',
    closeWhileImporting:
      'STEP 파일을 불러오는 중입니다. 지금 닫으면 불러오기가 취소됩니다. 닫을까요?',
    close: '닫기',
    // 하이어라키 삭제(editor/sceneCommands.ts). {{undo}}는 실행 취소 단축키
    deleteWithCadParts:
      '지우는 CAD에서 다른 그룹으로 옮긴 오브젝트 {{count}}개와 거기 붙은 하드웨어 컴포넌트 {{components}}개도 함께 삭제됩니다. {{undo}}로 되돌릴 수 있습니다. 삭제할까요?',
    deleteWithCadPartsNoHardware:
      '지우는 CAD에서 다른 그룹으로 옮긴 오브젝트 {{count}}개도 함께 삭제됩니다. {{undo}}로 되돌릴 수 있습니다. 삭제할까요?',
    delete: '삭제'
  },
  notice: {
    // 필드(시즌) 알림
    fieldStartOverlap: '시작 자세가 필드 요소와 겹칩니다: {{robots}}',
    fieldUnknownSeason:
      '이 프로젝트의 필드 시즌 "{{season}}"을(를) 알 수 없어 공칭 12 ft 필드로 보이고 시뮬레이션합니다. 저장하면 시즌 문자열은 그대로 남습니다.',
    fieldAssumedSeason:
      '이 프로젝트는 필드 설정 전 형식이라 BIOBUZZ 필드로 열었습니다. Field에서 바꿀 수 있습니다.',
    // 잘라낸 오브젝트를 붙일 수 없는 이유(하이어라키 이동 규칙)
    pasteRejectedRobot:
      '로봇은 다른 오브젝트 아래에 붙일 수 없습니다. 로봇끼리 순서만 바꿀 수 있습니다.',
    pasteRejectedCadRoot:
      'CAD 루트는 지금 로봇 안에서 순서만 바꿀 수 있습니다(CAD 루트의 위치가 곧 CAD 정렬입니다).',
    pasteRejectedOtherRobot: '다른 로봇으로는 옮길 수 없습니다. 같은 로봇 안에 붙이세요.',
    pasteRejectedDescendant: '자기 자신이나 하위 오브젝트 아래에는 붙일 수 없습니다.',
    pasteRejectedMissing: '붙일 자리나 잘라낸 오브젝트가 없습니다.',
    importing: '{{fileName}} 불러오는 중…',
    importReadFailed: '{{fileName}}을(를) STEP 파일로 읽지 못했습니다.',
    importEmpty: '{{fileName}}에 불러올 형상이 없습니다.',
    importFailed: '{{fileName}}을(를) 불러오는 중 오류가 발생했습니다.',
    importMeshFailed:
      '{{fileName}}의 형상(삼각형)을 만들지 못했습니다. CAD에서 다시 내보내 보세요.',
    importOutOfMemory:
      '{{fileName}}을(를) 불러오다 메모리가 부족했습니다. 다른 프로그램을 닫고 다시 해 보세요. 그래도 안 되면 CAD에서 나사 같은 작은 부품을 빼고 다시 내보내 보세요.',
    importTooLarge:
      '{{fileName}}은(는) 내장 변환기로 읽기에 너무 큽니다. CAD(Onshape, Fusion 360 등)에서 나사 같은 작은 부품이나 필요 없는 부분을 빼고 다시 내보내 보세요.',
    importPartial: '{{fileName}}의 파트 {{count}}개는 형상을 만들지 못해 보이지 않습니다.',
    importIncomplete:
      '{{fileName}}의 일부 형상을 변환하지 못해 빠졌을 수 있습니다(메모리가 부족했을 수 있음). 다른 프로그램을 닫고 다시 불러오거나, CAD에서 다시 내보내 보세요.',
    cadLoadIncomplete:
      '{{fileName}}의 일부 형상을 변환하지 못해 불러오지 않았습니다(메모리가 부족했을 수 있음). 다른 프로그램을 닫고 인스펙터의 [다시 불러오기]를 눌러 보세요.',
    cadLoadCancelled:
      '{{fileName}} 불러오기를 취소했습니다. 인스펙터의 [다시 불러오기]로 다시 불러올 수 있습니다.',
    openingProject: '{{name}} 여는 중…',
    openFailed: '프로젝트를 열지 못했습니다 ({{detail}}).',
    saveFailed: '저장하지 못했습니다 ({{detail}}).',
    noTeamCode: '{{name}}에 TeamCode 폴더가 없습니다. FtcRobotController 폴더가 맞는지 확인하세요.',
    cadMissing: 'CAD 파일 {{count}}개를 찾지 못했습니다. 인스펙터의 [파일 다시 찾기]로 연결하세요.',
    // 필드 CAD 보기(4e): 버튼 이름은 그 버튼 글자(inspector.cad.relink)와 같아야 한다
    fieldCadMissing:
      '필드 CAD 파일 {{fileName}}을(를) 찾지 못했습니다. Field 인스펙터의 [파일 다시 찾기]로 연결하세요.',
    fieldCadDropped:
      'project.json의 필드 CAD 설정을 읽지 못해 버렸습니다. Field 인스펙터에서 다시 불러오세요.',
    settingsDropped:
      'project.json의 프로젝트 설정을 읽지 못해 기본값(코드 단위 SDK 기본)으로 열었습니다. [프로젝트 설정]에서 다시 고르세요.',
    cadChanged:
      '{{fileName}}의 파트 수가 저장할 때와 다릅니다. CAD가 바뀌어 일부 파트가 맞지 않을 수 있습니다.',
    codegenBlocked:
      '하드웨어 설정에 오류가 {{count}}개 있어 TeamCode 코드를 만들지 않았습니다. 인스펙터에서 확인하세요.',
    codegenNoTeamCode: 'TeamCode 폴더가 없어 하드웨어 코드를 만들지 못했습니다.',
    codegenSkipped:
      '직접 만든 파일과 이름이 겹쳐 덮어쓰지 않았습니다: {{files}}. 로봇 하드웨어의 클래스 이름을 바꾸세요.',
    codegenModified:
      '고친 생성 파일이라 덮어쓰지 않았습니다: {{files}}. SandBot이 다시 만들게 하려면 그 파일을 지우세요.',
    codegenCaseRenamed:
      '생성 파일 이름의 대소문자가 바뀌었습니다({{files}}). Windows·macOS의 git은 이 변경을 기록하지 않으니 커밋할 때 git mv -f로 이름을 바꾸세요.',
    codegenFailed: 'TeamCode에 생성 코드를 쓰지 못했습니다 ({{detail}}).',
    // 스크립트 연결·외부 편집기(2단계)
    scriptOpenFailed:
      '{{fileName}}을(를) 열지 못했습니다 ({{detail}}). .java 파일에 연결된 앱이 없을 수 있습니다. 툴바의 [환경 설정] > 외부 도구에서 외부 스크립트 편집기를 고르세요.',
    scriptLaunchFailed:
      '외부 스크립트 편집기로 {{fileName}}을(를) 열지 못했습니다 ({{detail}}). 툴바의 [환경 설정] > 외부 도구에서 편집기를 확인하세요.',
    scriptMissing: '{{fileName}}이(가) TeamCode에 없습니다. 인스펙터에서 연결을 확인하세요.',
    // Console의 Road Runner 튜닝 결과 줄을 파일 관리자에서 보이지 못했다(모의 저장소의 파일)
    simFileMissing: '{{fileName}}을(를) 찾지 못했습니다. 지웠거나 옮겼을 수 있습니다.',
    simFileRevealFailed: '{{fileName}}을(를) 파일 관리자에서 보이지 못했습니다 ({{detail}}).',
    scriptNotAllowed:
      '{{fileName}}은(는) 열 수 없는 경로입니다. TeamCode/src/main/java 안의 Java 파일만 엽니다.',
    // 줄로 열기(사용처·튜닝 값)를 편집기가 받지 못함. 앱을 켠 동안 한 번만 띄운다.
    lineIgnored:
      '외부 스크립트 편집기가 줄 번호를 받지 않아 파일만 열었습니다. 환경 설정에서 Android Studio 등을 고르면 그 줄로 엽니다.',
    // 사용처(4단계): 저장해 생성 코드를 맞춘 뒤 깨지는 TeamCode. 저장할 때마다 하나로 바꾼다. {{files}}는 파일 이름 3개까지.
    usagesBroken:
      'TeamCode {{count}}곳({{files}})이 저장한 생성 코드에 없는 이름을 씁니다. 인스펙터의 사용처에서 열 수 있습니다.',
    usagesBrokenByName:
      '구성 이름이 바뀌어 TeamCode 문자열 {{count}}곳({{files}})이 실행할 때 장치를 찾지 못합니다.',
    scriptLinksDropped:
      'project.json의 스크립트 연결 {{count}}개는 허용하지 않는 경로이거나 같은 오브젝트에 겹친 경로라 버렸습니다. 저장하면 파일에서도 빠집니다.',
    externalEditorFailed: '외부 스크립트 편집기 설정을 바꾸지 못했습니다 ({{detail}}).',
    externalEditorUnsupportedFile:
      '고른 파일은 외부 스크립트 편집기로 실행할 수 없습니다. 편집기의 실행 파일(Windows는 .exe)을 고르세요. .bat·.cmd·.lnk·.ps1은 쓸 수 없습니다.',
    externalEditorInvalidArgs:
      '인자를 바꾸지 않았습니다. $(File)을 넣고, 큰따옴표를 닫고, 줄바꿈 없이 너무 길지 않게 쓰세요.',
    // 튜닝 값 저장(3단계). 값은 Java 리터럴 글자다.
    tunableConflict:
      '{{file}}의 {{field}} 값이 SandBot 밖에서 바뀌어(파일 값 {{fileValue}}) SandBot 값 {{value}}을(를) 저장하지 않고 파일 값을 따랐습니다.',
    tunableMissing:
      '{{file}}에서 튜닝 값을 쓸 파일이나 필드를 찾지 못해(지워졌거나 이름이 바뀜) 저장하지 않았습니다: {{fields}}',
    tunableWriteFailed:
      '{{file}}에 튜닝 값을 쓰지 못했습니다 ({{detail}}). 값은 저장하지 않은 채로 남아 있으니 다시 저장해 보세요.',
    tunableFileBusy:
      '{{file}}이(가) 저장하는 동안 계속 바뀌어 튜닝 값을 쓰지 못했습니다. 값은 저장하지 않은 채로 남아 있으니 잠시 뒤 다시 저장하세요.',
    // 파일 상태 때문에 쓰지 못함(파일을 바꿔야 다시 저장할 수 있다)
    tunableFileReadOnly:
      '{{file}}이(가) 읽기 전용이라(이 사용자가 파일이나 그 폴더에 쓸 수 없음) 튜닝 값을 쓰지 못했습니다. 파일과 폴더를 쓰기 가능하게 바꾼 뒤 다시 저장하세요. 값은 저장하지 않은 채로 남아 있습니다.',
    tunableFileTooLarge:
      '{{file}}이(가) 1 MB를 넘어 튜닝 값을 쓰지 못했습니다. 파일을 1 MB 아래로 줄인 뒤 다시 저장하세요. 값은 저장하지 않은 채로 남아 있습니다.',
    tunableFileEncoding:
      '{{file}}은(는) UTF-8로 그대로 되돌릴 수 없어(다른 인코딩) 튜닝 값을 쓰지 못했습니다. 편집기에서 파일 인코딩을 UTF-8로 바꾼 뒤 다시 저장하세요. 값은 저장하지 않은 채로 남아 있습니다.',
    tunableFileGenerated:
      '{{file}}에 SandBot 생성 표식(@sandbot-generated)이 있어 튜닝 값을 쓰지 않았습니다. 팀이 직접 관리하는 파일이면 표식을 지운 뒤 다시 저장하세요. 값은 저장하지 않은 채로 남아 있습니다.',
    tunableFileUnicodeEscape:
      '{{file}}의 리터럴 밖(주석 등)에 \\u 이스케이프가 있어(javac가 먼저 바꾸므로 위치를 믿을 수 없음) 튜닝 값을 쓰지 못했습니다. 그 \\u를 지운 뒤 다시 저장하세요. 값은 저장하지 않은 채로 남아 있습니다.',
    tunableFileNotAllowed:
      '{{file}}이(가) 이제 TeamCode/src/main/java 안의 보통 파일이 아니라(밖을 가리키는 링크 등) 튜닝 값을 쓰지 않고 버렸습니다: {{fields}}',
    // 실행(사이드카 1단계): playInit이 받지 않은 이유. {{detail}}은 메인 프로세스의 영어 문장이다.
    playNotAllowed:
      '이 프로젝트에서는 실행할 수 없습니다 ({{detail}}). 프로젝트를 다시 열어 보세요.',
    playMissing:
      'OpMode 파일이나 TeamCode 폴더를 찾지 못해 실행하지 않았습니다 ({{detail}}). OpMode 목록을 다시 읽었습니다.',
    playNoJdk:
      '실행할 JDK가 없습니다. 환경 설정에서 고른 JDK 폴더를 쓸 수 없거나, 이 PC에서 JDK 17 이상을 찾지 못했습니다(Android Studio를 설치했다면 자동으로 찾습니다).',
    playNoSidecar:
      '실행기(사이드카)가 빌드되지 않았습니다. 개발 중이면 pnpm build:sidecar를 실행한 뒤 다시 INIT하세요.',
    playBusy: '이전 실행이 아직 끝나지 않았습니다. 잠시 뒤 다시 INIT하세요.',
    playFailed: '실행을 시작하지 못했습니다 ({{detail}}).',
    playInitFailed: '실행을 시작하지 못했습니다 ({{detail}}).',
    playNoAndroidSdk:
      '쓸 수 있는 Android SDK가 없습니다. 환경 설정에서 고른 SDK 폴더를 쓸 수 없게 되었거나(지웠거나 옮김), 자동으로 찾는 곳(프로젝트 local.properties의 sdk.dir, ANDROID_HOME·ANDROID_SDK_ROOT, 기본 위치)에 SDK가 없습니다. 팀 코드는 Android Studio처럼 프로젝트 compileSdk의 Android API로 컴파일하므로 Android SDK가 필요합니다. 환경 설정에서 SDK 폴더를 고르세요(고른 폴더를 쓸 수 없게 되었다면 다시 고르거나 자동으로 바꾸세요).',
    playNoAndroidPlatform:
      'Android SDK에 이 프로젝트의 플랫폼({{detail}})이 없습니다. Android Studio의 SDK Manager에서 설치한 뒤 다시 INIT하세요.',
    playCancelled: '라이브러리 받기를 취소해 실행하지 않았습니다.',
    // INIT 중 라이브러리 받기 진행([취소] = STOP)
    libraryResolving: '라이브러리 의존성 확인 중(파일 {{done}}개, {{size}})',
    libraryDownloading: '라이브러리 받는 중({{done}}/{{total}}, {{size}})'
  },
  // 알림의 행동 버튼
  noticeAction: {
    selectRobot: '로봇 고르기',
    showField: 'Field 보기',
    openJdkPreferences: 'JDK 설정 열기',
    openAndroidSdkPreferences: 'Android SDK 설정 열기'
  },
  // 진행 알림에 덧붙이는 STEP 불러오기 단계
  importPhase: {
    checking: '파일 확인 중',
    queued: '다른 파일이 끝나기를 기다리는 중',
    read: '파일 읽는 중',
    transfer: '형상 변환 중',
    mesh: '삼각형 만드는 중',
    write: '결과 정리 중',
    build: '화면에 올리는 중',
    wasm: '내장 변환기로 읽는 중'
  },
  units: {
    // 툴바·입력칸 옆에 쓰는 기호
    symbols: {
      mm: 'mm',
      cm: 'cm',
      m: 'm',
      in: 'in'
    },
    // 질량 기호(units.ts formatMass가 받는 글자. 질량 단위는 길이 표시 단위를 따른다)
    massSymbols: {
      g: 'g',
      kg: 'kg',
      lb: 'lb',
      oz: 'oz'
    },
    // 각도 기호(생성 코드 단위 줄)
    angleSymbols: {
      deg: '°',
      // 수와 사이를 띄운다(°는 붙인다)
      rad: ' rad'
    },
    names: {
      mm: 'mm (밀리미터)',
      cm: 'cm (센티미터)',
      m: 'm (미터)',
      in: 'in (인치)'
    },
    lengthInputHint:
      '단위를 붙여 입력할 수 있습니다 (예: 12in, 30cm, 150mm). 없으면 {{unit}}로 읽습니다.',
    angleRejected:
      '각도로 읽을 수 없습니다. 도(°) 단위 숫자를 넣거나 rad를 붙이세요. Esc로 되돌립니다.',
    angleInputHint: '도(°) 단위입니다. rad를 붙여 라디안으로 입력할 수도 있습니다.'
  },
  panels: {
    hierarchy: '하이어라키',
    scene: '씬',
    inspector: '인스펙터',
    // 씬 뷰 아래 패널(Unity의 Console 자리)의 탭
    dock: '콘솔·텔레메트리·장치·설정값·경기',
    console: '콘솔',
    telemetry: '텔레메트리',
    devices: '장치',
    // FTC Dashboard 설정 패널(Configuration)처럼 @Config 값을 실행 중 고친다
    config: '설정값',
    // 경기 시계·예상 점수·규칙 알림(6d-1)
    match: '경기'
  },
  objectKind: {
    robot: '로봇',
    assembly: '어셈블리',
    part: '파트',
    group: '그룹'
  },
  scene: {
    tool: '도구',
    tools: {
      view: '손 도구: 왼쪽 드래그로 화면 이동 (Q)',
      translate: '이동 (W)',
      rotate: '회전 (E)'
    },
    flySpeed: '비행 속도 {{speed}} {{unit}}/s · 휠로 조절, Shift로 빠르게',
    handleSpace: '핸들 축: 전역(필드 축) · 로컬(오브젝트 자신의 축) (X)',
    global: '전역',
    local: '로컬',
    // 고립 보기(Shift+H)
    isolation: '고립 보기: 선택한 오브젝트만 보입니다',
    exitIsolation: '나가기 ({{shortcut}})',
    // 실행 중 키보드 게임패드(씬 뷰에 포커스가 있을 때만)
    keyboardPad: {
      active: '키보드 → 게임패드 {{slot}}',
      inactive: '씬 뷰를 누르면 키보드 → 게임패드 {{slot}}',
      helpTitle: '키보드 게임패드 배치',
      layout: {
        leftStick: { keys: 'W A S D', field: '왼쪽 스틱' },
        rightStick: { keys: '↑ ← ↓ →', field: '오른쪽 스틱' },
        buttons: { keys: 'I J K L', field: 'Y X A B (패드 모양)' },
        bumpers: { keys: 'U O', field: '왼쪽·오른쪽 범퍼' },
        triggers: { keys: 'Q E', field: '왼쪽·오른쪽 트리거' },
        dpad: { keys: 'T F G H', field: '방향 패드 위·왼쪽·아래·오른쪽' },
        startBack: { keys: 'Enter · Backspace', field: 'start · back' }
      },
      hint: '씬 뷰에 포커스가 있는 동안 편집 단축키(F·Q/W/E·H·Delete 등)는 쓰지 않습니다. Ctrl 조합(저장·실행 취소·Ctrl+P)은 그대로입니다. 다른 곳을 누르면 모든 키를 뗍니다.'
    }
  },
  hierarchy: {
    // 맨 위 Field 줄(시즌 필드, Unity 씬 머리 줄 자리)
    fieldRow: 'Field — {{season}}',
    empty: '씬에 오브젝트가 없습니다',
    emptyHint: 'STEP 파일을 창에 끌어다 놓거나 [STEP 불러오기]를 누르세요.',
    importStep: 'STEP 불러오기',
    expand: '펼치기',
    collapse: '접기',
    // 헤더 [+] 버튼(Unity의 Create Empty)
    create: '빈 그룹 만들기',
    createTooltip: '빈 그룹 만들기 ({{shortcut}})',
    renameLabel: '오브젝트 이름',
    // 검색(Unity 하이어라키 검색칸). 이름과 장치 이름(구성 이름)으로 찾는다.
    search: '하이어라키 검색',
    searchPlaceholder: '검색 ({{shortcut}})',
    searchClear: '검색 지우기',
    searchNoResults: '"{{query}}"에 맞는 오브젝트가 없습니다',
    // 눈 아이콘(씬 뷰에서만 숨김)
    hide: '씬 뷰에서 숨기기',
    show: '씬 뷰에 보이기',
    visibilityTitle: '{{action}} (H, Alt+클릭은 이 오브젝트만)',
    cutTitle: '잘라냄: 붙일 행을 고르고 {{paste}}(다음 형제) 또는 {{child}}(자식)',
    menu: {
      label: '하이어라키 메뉴',
      cut: '잘라내기',
      paste: '붙여넣기',
      pasteAsChild: '자식으로 붙여넣기',
      selectChildren: '하위 모두 선택',
      rename: '이름 바꾸기',
      delete: '삭제',
      createEmpty: '빈 그룹 만들기',
      createEmptyParent: '빈 부모 그룹 만들기'
    }
  },
  inspector: {
    // 최상위 로봇의 시작 위치(시즌 G304 시작 프리셋으로 벽에 붙이기)
    startPreset: '시작 위치',
    startPresetNone: '—',
    startPresetTooWide:
      '외곽 폭 {{width}}이(가) 구간({{available}})보다 넓어 프리셋 {{count}}개를 쓸 수 없습니다.',
    startPresetConflict: '스냅하면 {{targets}}와(과) 겹쳐 프리셋 {{count}}개를 쓸 수 없습니다.',
    startFacing: {
      label: '벽을 보는 면',
      default: '기본(앞이 필드 쪽)',
      reverse: '반대(뒤가 필드 쪽)',
      left: '왼쪽이 필드 쪽',
      right: '오른쪽이 필드 쪽'
    },
    startOutline: '외곽 {{width}} × {{depth}}',
    // 시작 위치 선택칸의 얼라이언스 묶음
    startAlliance: { red: '빨강', blue: '파랑' },
    startOversize:
      '외곽 {{width}} × {{depth}}: 18 in 넘음(R102). 외곽은 CAD 경계 상자라 실제보다 클 수 있습니다.',
    collisionHeight: '충돌 높이 {{height}}',
    empty: '선택된 오브젝트가 없습니다',
    transform: '변환',
    position: '위치',
    rotation: '회전',
    frameField: '필드 기준',
    frameFieldHint: '필드 좌표계 값입니다. 원점은 필드 중앙 바닥이고 Z가 위입니다.',
    frameParent: '부모 기준',
    frameParentHint:
      '부모 오브젝트 ‘{{name}}’의 위치와 축을 기준으로 한 값입니다. 부모가 움직이면 함께 움직입니다.',
    // 실행 중인 로봇(과 그 하위)의 변환은 고칠 수 없다
    running: '실행 중',
    runningHint:
      '실행 중에는 이 로봇과 하위 오브젝트의 위치·회전을 고칠 수 없습니다. 씬 뷰는 시뮬레이터 자세로 그리고, 끝나면 편집 위치로 돌아갑니다(값은 바뀌지 않습니다).',
    cadAxes: 'CAD 파일의 축 방향으로 표시합니다 (위 {{up}} · 앞 {{forward}}).',
    robotCenter: '로봇 중심 기준',
    robotCenterHint:
      '로봇 원점(중심 바닥)에서 본 위치입니다. X 앞 · Y 왼쪽 · Z 위. 계산한 값이라 고칠 수 없습니다.',
    cad: {
      title: 'CAD 정렬',
      hint: 'CAD의 위·앞 축을 로봇의 위(Z)·앞(X)에 맞추고, 바닥 면 중심을 로봇 원점에 둡니다.',
      preset: '프리셋',
      presetYUp: 'Y-up (Fusion 360 기본 · SolidWorks · Inventor)',
      presetZUp: 'Z-up (Onshape · Fusion 360 Z-up)',
      presetCustom: '직접 지정',
      upAxis: '위쪽 축',
      forwardAxis: '앞쪽 축',
      missing: '파일을 찾을 수 없음',
      loading: '불러오는 중',
      failed: '형상을 불러오지 못함',
      cancelled: '불러오기 취소됨',
      relink: '파일 다시 찾기',
      reload: '다시 불러오기'
    },
    // 메커니즘 그룹(1단계): 이름 칸, 다중 선택, 그룹 코드, CAD 밖으로 옮긴 파트
    name: '이름',
    multiple: '{{count}}개 선택됨',
    multipleHint:
      '여러 오브젝트를 함께 편집하는 기능은 아직 없습니다. 목록에서 하나를 누르면 그것만 선택합니다. Ctrl+클릭은 선택에서 뺍니다.',
    multipleMore: '외 {{count}}개',
    group: {
      title: '메커니즘 그룹',
      className: 'Java 클래스 이름',
      classNameHint:
        '생성 하드웨어 클래스 안의 중첩 클래스 이름입니다. 비워 두면 그룹 이름에서 만듭니다(흐린 글자). 영문 대문자로 시작하고 영문·숫자만 씁니다.',
      access: '접근 경로',
      accessHint: 'OpMode에서 이 그룹을 쓰는 식입니다. robot은 하드웨어 클래스 변수입니다.',
      constants: '형식 이름',
      constantsHint:
        '이 그룹 장치의 상수(오프셋 등)는 이 형식 이름으로 씁니다. robot.…처럼 변수로 쓰면 Android Studio가 경고합니다.',
      noHardware: '하드웨어가 없는 그룹은 클래스를 만들지 않습니다.'
    },
    cadOrigin: {
      title: 'CAD 원본',
      hint: 'CAD ‘{{name}}’ 밖으로 옮겼습니다. 그 CAD의 정렬을 바꾸면 함께 움직이고, CAD를 지우면 함께 지워집니다.',
      select: 'CAD 루트 선택'
    },
    // 컴포넌트 목록(하드웨어 컴포넌트와 스크립트 연결 카드, Unity의 컴포넌트 목록)
    components: '컴포넌트',
    componentsEmpty: '붙은 컴포넌트가 없습니다.',
    // 튜닝 값(3단계): 스크립트 카드 안의 FTC Dashboard @Config 필드
    tunables: {
      loading: '튜닝 값을 읽는 중…',
      readFailed: '파일을 읽지 못해 튜닝 값을 보이지 못합니다.',
      configTag: '@Config',
      blockLabel: '튜닝 값 {{name}}',
      blockHint: 'FTC Dashboard에 ‘{{name}}’ 묶음으로 보이는 클래스 {{classPath}}입니다.',
      fieldHint:
        '{{declaration}} · {{line}}번째 줄. 더블클릭하면 이 줄을 외부 스크립트 편집기로 엽니다.',
      pending: '저장하지 않은 값입니다. 저장(Ctrl+S)할 때 Java 파일에 씁니다.',
      fileChanged: '파일 값: {{value}}',
      fileChangedHint:
        'SandBot 밖(Android Studio 등)에서 파일의 이 값이 바뀌었습니다. 이대로 저장하면 SandBot 값은 쓰지 않고 파일 값을 따릅니다. [SandBot 값 쓰기]를 누르거나 값을 새로 입력하면 저장할 때 파일 값 대신 그 값을 씁니다.',
      keepValue: 'SandBot 값 쓰기',
      keepValueHint: '저장할 때 바뀐 파일 값 대신 SandBot 값을 씁니다(실행 취소할 수 있음).',
      useFileValue: '파일 값 따르기',
      useFileValueHint: '저장하지 않은 SandBot 값을 버리고 파일 값을 씁니다(실행 취소할 수 있음).',
      // 저장하지 않은 값이 있지만 지금은 고칠 수 없는 칸(파일 자체를 쓸 수 없음 / 필드가 바뀜 / 필드를 찾지 못함)
      pendingFileLocked:
        '저장하지 않은 값입니다. 지금은 이 파일을 고칠 수 없어 저장해도 쓰지 못하고 저장하지 않은 채로 남습니다. 파일을 고칠 수 있게 바꾼 뒤 저장하면 씁니다.',
      pendingFieldLocked:
        '저장하지 않은 값입니다. SandBot 밖에서 이 필드가 고칠 수 없게 바뀌어, 저장하면 이 값을 쓰지 않고 파일 값을 따릅니다.',
      pendingFieldMissing:
        '저장하지 않은 값입니다. 파일에서 이 필드를 찾지 못해(지워졌거나 이름이 바뀜) 저장하면 이 값을 쓰지 않고 알립니다.',
      noConfig: 'FTC Dashboard의 @Config를 붙이면 public static 필드를 여기서 고칠 수 있습니다.',
      sharedHint:
        'static 값이라 이 파일을 연결한 모든 오브젝트가 같은 값을 봅니다. 저장(Ctrl+S)할 때 Java 파일에 씁니다.',
      dashboardHint:
        '로봇에서 FTC Dashboard로 바꾼 값은 로봇 메모리에만 있어 여기에 보이지 않습니다.',
      // 고칠 수 없는 칸의 이유
      readOnly: {
        expression: '식이라 고칠 수 없음',
        noInitializer: '초기값이 없어 고칠 수 없음',
        textBlock: '텍스트 블록이나 \\u가 든 문자열이라 고칠 수 없음',
        lineBreak: '줄바꿈이 든 문자열이라 고칠 수 없음',
        initializedInType: '생성자·초기화 블록이 값을 정할 수 있어 고칠 수 없음',
        unicodeEscape: '파일에 \\u 이스케이프가 있어 고칠 수 없음',
        null: 'null이라 고칠 수 없음',
        enum: 'enum 값은 아직 고칠 수 없음',
        object: '같은 파일의 new 형식()이 아니라 펼칠 수 없음',
        unsupportedType: '고칠 수 없는 형식',
        file: '파일을 고칠 수 없음'
      },
      // 파일 전체를 보기만 하는 이유
      fileReadOnly: {
        encoding: '이 파일은 UTF-8로 그대로 되돌릴 수 없어(다른 인코딩) 튜닝 값을 보기만 합니다.',
        generated: 'SandBot이 만든 파일이라 튜닝 값을 고치지 않습니다.',
        readOnly:
          '읽기 전용 파일이라(이 사용자가 파일이나 그 폴더에 쓸 수 없음) 튜닝 값을 보기만 합니다. 파일과 폴더를 쓰기 가능하게 바꾸면 고칠 수 있습니다.',
        tooLarge: '파일이 1 MB를 넘어 튜닝 값을 읽지 않습니다.',
        unicodeEscape:
          '파일에 \\u 이스케이프가 있어(javac가 먼저 바꾸므로 위치를 믿을 수 없음) 튜닝 값을 보기만 합니다.'
      }
    }
  },
  // 스크립트 연결(Unity의 스크립트 컴포넌트처럼 보이는 탐색용 연결, 2단계)
  scripts: {
    tag: '스크립트',
    field: '스크립트',
    fieldHint:
      '더블클릭하면 외부 스크립트 편집기로 엽니다. 편집기는 툴바의 [환경 설정]에서 고릅니다.',
    open: '열기',
    openLabel: '{{name}} 열기',
    remove: '제거',
    removeLabel: '{{name}} 연결 제거',
    navigationHint:
      '탐색용 연결입니다. 생성 하드웨어 코드는 이 파일을 참조하지 않고, 파일의 코드는 그대로 실행됩니다.',
    missing: '파일을 찾을 수 없음',
    checking: '확인 중…',
    relink: '다시 연결:',
    relinkHint:
      'TeamCode에서 같은 클래스(또는 같은 이름)의 파일을 이 위치에서 하나 찾았습니다. 누르면 연결을 이 파일로 바꿉니다(실행 취소할 수 있음).',
    notFound:
      'TeamCode에서 같은 클래스나 같은 이름의 파일을 하나로 찾지 못했습니다. 연결을 지우고 [컴포넌트 추가]에서 다시 연결하세요.',
    unknown: 'TeamCode 파일 목록을 다 읽지 못해 이 파일이 있는지 확인하지 못했습니다.',
    noProject: '프로젝트를 열거나 저장하면 TeamCode에서 이 파일을 찾아 열 수 있습니다.',
    noTeamCode: '프로젝트에 TeamCode 폴더가 없어 이 파일을 열 수 없습니다.',
    // 사용처(4단계)의 거꾸로 보기: 이 파일에서 사용처를 찾은 장치·그룹·로봇. 누르면 그 오브젝트를 고른다.
    usesHardware: '이 스크립트가 쓰는 하드웨어',
    usesHardwareHint:
      '사용처에서 이 파일이 쓰는 장치·그룹·로봇입니다(생성 코드와 구성 이름으로 찾는 문자열). 누르면 그 오브젝트를 고릅니다.',
    // Add Component 선택 상자의 항목
    addGroup: '스크립트',
    addOption: 'TeamCode 스크립트…',
    badge: '{ }',
    badgeTitle: '연결한 스크립트: {{names}}',
    picker: {
      label: 'TeamCode 스크립트 선택',
      placeholder: '클래스 이름으로 검색',
      loading: 'TeamCode 파일 목록을 읽는 중…',
      empty: '연결할 수 있는 Java 파일이 없습니다.',
      allLinked: 'TeamCode의 Java 파일을 모두 연결했습니다.',
      noMatch: '‘{{query}}’와 맞는 파일이 없습니다.',
      noProject: '프로젝트를 열거나 저장하면 TeamCode 스크립트를 고를 수 있습니다.',
      noTeamCode: '프로젝트에 TeamCode 폴더가 없습니다.',
      failed: 'TeamCode 파일 목록을 읽지 못했습니다.',
      truncated: '파일이 너무 많아 일부만 보입니다.',
      more: '외 {{count}}개 · 검색어로 좁히세요',
      defaultPackage: '(기본 패키지)'
    }
  },
  // 사용처(4단계, Android Studio의 Find Usages): 장치·그룹·로봇 카드의 접힌 "사용처"
  usages: {
    title: '사용처',
    // 머리줄 개수
    code: '코드 {{count}}',
    byName: '이름 {{count}}',
    warnings: '문제 {{count}}곳',
    none: '찾은 사용처 없음',
    searched: '찾은 것: {{terms}}',
    scanning: '찾는 중…',
    partialBadge: '(일부)',
    failed: '사용처를 찾지 못했습니다: {{detail}}',
    failedNoDetail: '사용처를 찾지 못했습니다.',
    noProject: '프로젝트를 열거나 저장하면 TeamCode에서 사용처를 찾습니다.',
    noTeamCode: '프로젝트에 TeamCode 폴더가 없어 사용처를 찾지 못합니다.',
    truncated: 'TeamCode 파일이 너무 많아 앞의 {{count}}개에서만 찾았습니다.',
    partial: '파일 {{count}}개는 찾지 않았습니다(너무 큰 파일, \\u 이스케이프, 읽기 실패).',
    kotlin: 'Kotlin(.kt) 파일은 찾지 않습니다.',
    unavailable:
      '로봇 클래스 이름 문제를 고치면 코드 사용처를 찾습니다. 이름으로 찾기는 그대로 합니다.',
    // 부분 제목
    sectionCode: '코드',
    sectionByName: '이름으로',
    byNameHint: '구성 이름으로 장치를 찾는 문자열입니다(hardwareMap.get, …Name(…) 등).',
    sharedName: '다른 로봇에도 같은 구성 이름의 장치가 있어 그 로봇의 사용처일 수도 있습니다.',
    samePortName:
      '같은 포트의 모터와 데드휠이 이 구성 이름을 함께 써서 다른 쪽 장치의 사용처일 수도 있습니다.',
    sameText: '같은 글자의 다른 문자열 {{count}}',
    sameTextHint:
      '장치를 찾는 데 쓰지 않는 문자열(텔레메트리 문구 등)입니다. 개수에 넣지 않습니다.',
    descendants: '하위 장치 {{count}}곳',
    constructs: '만드는 곳',
    // 행 배지와 읽어 주는 이름의 종류(lookup·text는 부분 제목이 이미 알려 배지로는 보이지 않는다)
    kinds: {
      field: '필드',
      constant: '상수',
      type: '형식',
      new: '생성',
      lookup: '이름',
      text: '문자열',
      unresolved: '없는 이름'
    },
    listLabel: '{{name}} 사용처',
    fileLabel: '{{file}}, {{count}}곳',
    // 결과 한도로 파일의 뒤가 잘렸을 수 있을 때(키마다 200곳까지만 받는다)
    fileLabelAtLeast: '{{file}}, {{count}}곳 이상',
    fileCountAtLeast: '{{count}}+',
    rowLabel: '{{file}} {{line}}번째 줄, {{kind}}: {{code}}',
    openHint: '더블클릭하거나 Enter를 누르면 외부 스크립트 편집기로 이 줄을 엽니다.',
    noLineHint:
      '지금 외부 스크립트 편집기는 줄 번호를 받지 않아 파일만 엽니다. 환경 설정에서 Android Studio 등을 고르면 이 줄로 엽니다.',
    more: '외 {{count}}곳',
    // 문제(⚠): 이름 바꾸기는 마지막으로 열거나 생성 코드를 맞춘 저장의 씬과 비교해 바꾼 카드에 붙인다
    renamedCode:
      '이전 이름 {{old}}을(를) 쓰는 곳 {{count}}곳: 지금 씬의 생성 코드로는 컴파일되지 않습니다.',
    renamedName:
      '이전 구성 이름 "{{old}}"을(를) 찾는 문자열 {{count}}곳: 지금 구성으로 실행하면 장치를 찾지 못합니다.',
    unresolved: '생성 코드에 없는 이름 {{count}}곳',
    unresolvedHint:
      '지금 씬으로 만드는 하드웨어 클래스에 없는 필드·형식을 쓰는 곳입니다. 그 코드로는 컴파일되지 않습니다.',
    unresolvedInClass: '이 클래스에 없는 이름 {{count}}곳',
    unknownNames: '구성에 없는 장치 이름 {{count}}곳',
    unknownNamesHint:
      'SandBot의 어느 로봇에도 이 구성 이름의 장치가 없습니다. 생성한 구성으로 실행하면 이 장치를 찾지 못합니다.'
  },
  // 환경 설정 창(Unity의 Edit > Preferences). 편집기 제품 이름(Android Studio 등)은 번역하지 않는다.
  // 프로젝트 설정 창(Unity Project Settings, editor/ProjectSettingsWindow.tsx). project.json에 저장하는 팀 설정
  projectSettings: {
    title: '프로젝트 설정',
    codeGeneration: {
      title: '코드 생성',
      lengthUnit: '길이 단위',
      angleUnit: '각도 단위',
      lengthUnits: {
        sdk: 'SDK 기본 (장치마다 API 단위)',
        mm: 'mm (밀리미터)',
        cm: 'cm (센티미터)',
        m: 'm (미터)',
        in: 'in (인치)'
      },
      angleUnits: {
        sdk: 'SDK 기본 (장치마다 API 단위)',
        deg: '° (도)',
        rad: 'rad (라디안)'
      },
      sdkHint:
        '생성 하드웨어 클래스의 오프셋·위치 상수 단위입니다. 팀이 함께 쓰는 프로젝트 설정이라 저장(Ctrl+S)할 때 생성 코드에 씁니다. SDK 기본은 장치마다 그 API가 받는 단위입니다(Pinpoint mm, OTOS in·°, 데드휠은 mm와 in 둘 다).',
      renameHint:
        '상수 이름 끝의 단위(_MM, _IN, _DEG 등)도 함께 바뀌므로 그 상수를 쓰는 팀 코드는 고쳐야 합니다. 저장하면 사용처가 깨지는 곳을 알립니다.'
    }
  },
  preferences: {
    title: '환경 설정',
    close: '닫기',
    categories: '분류',
    externalTools: {
      title: '외부 도구',
      scriptEditor: '외부 스크립트 편집기',
      openByExtension: '확장자로 열기',
      browse: '찾아보기…',
      browseTitle: '외부 스크립트 편집기 선택',
      exe: '실행 파일',
      args: '외부 스크립트 편집기 인자',
      argsHint:
        '$(File) 파일 경로 · $(Line) 줄 · $(Column) 열 · $(ProjectPath) 프로젝트 폴더. 공백이 들어갈 수 있는 값은 큰따옴표로 감싸세요.',
      reset: '초기화',
      resetHint: '인자를 기본값({{args}})으로 되돌립니다.',
      systemHint: '운영체제에서 .java 파일에 연결된 앱으로 엽니다. 줄 번호는 넘기지 못합니다.',
      detectedHint: '이 PC에서 찾은 편집기입니다. 프로젝트 폴더와 줄 번호를 함께 넘겨 엽니다.',
      noneDetected:
        '이 PC에서 Android Studio, IntelliJ IDEA, VS Code를 찾지 못했습니다. 다른 편집기는 [찾아보기…]로 고르세요.',
      loading: '불러오는 중…',
      loadFailed: '외부 스크립트 편집기 설정을 읽지 못했습니다. 창을 닫았다 다시 열어 보세요.'
    },
    // 외부 도구의 JDK 칸(Unity External Tools의 JDK처럼). 실행(사이드카)에 쓴다.
    jdk: {
      title: 'JDK',
      label: '실행에 쓸 JDK',
      auto: '자동 (권장)',
      browse: '찾아보기…',
      browseTitle: 'JDK 폴더 선택',
      option: 'JDK {{version}} · {{source}} — {{home}}',
      optionTooOld: 'JDK {{version}} · {{source}} — {{home}} ({{min}} 미만이라 쓸 수 없음)',
      sources: {
        setting: '직접 고름',
        androidStudio: 'Android Studio',
        javaHome: 'JAVA_HOME',
        path: 'PATH'
      },
      errors: {
        notJdk:
          '고른 폴더는 JDK가 아닙니다(bin/java·bin/javac·release 파일이 없음, JRE일 수 있음). 설정은 그대로입니다.',
        tooOld: '고른 JDK는 {{min}}보다 오래되어 쓸 수 없습니다. 설정은 그대로입니다.'
      },
      applyFailed: 'JDK 설정을 바꾸지 못했습니다 ({{detail}}).',
      active: '사용 중',
      activeValue: 'JDK {{version}} ({{source}}) {{home}}',
      none: 'JDK를 찾지 못했습니다. Android Studio를 설치했다면 자동으로 찾습니다. JDK {{min}} 이상이 필요합니다.',
      customMissing:
        '고른 JDK 폴더를 쓸 수 없습니다(지웠거나 옮김). 자동으로 바꾸거나 다시 고르세요. JDK {{min}} 이상이 필요합니다.',
      hint: '자동은 Android Studio에 들어 있는 JDK(jbr) → JAVA_HOME → PATH 순으로 찾습니다. JDK {{min}} 이상이 필요합니다.',
      loading: 'JDK 찾는 중…',
      loadFailed: 'JDK를 찾지 못했습니다 ({{detail}}). 창을 닫았다 다시 열어 보세요.'
    },
    // 팀 코드를 컴파일할 Android SDK(프로젝트 compileSdk 플랫폼의 Java API)
    androidSdk: {
      title: 'Android SDK',
      label: '컴파일에 쓸 Android SDK',
      auto: '자동 (권장)',
      browse: '찾아보기…',
      browseTitle: 'Android SDK 폴더 선택',
      option: '{{source}} — {{home}} ({{platforms}})',
      sources: {
        setting: '직접 고름',
        localProperties: 'local.properties',
        env: '환경 변수',
        default: '기본 위치'
      },
      errors: {
        notSdk: '고른 폴더는 Android SDK가 아닙니다(platforms 폴더가 없음). 설정은 그대로입니다.'
      },
      applyFailed: 'Android SDK 설정을 바꾸지 못했습니다 ({{detail}}).',
      active: '사용 중',
      activeValue: '{{home}} ({{source}})',
      platforms: '설치된 플랫폼',
      noPlatforms: '플랫폼 없음',
      none: 'Android SDK를 찾지 못했습니다. Android Studio를 설치했다면 자동으로 찾습니다.',
      customMissing:
        '고른 Android SDK 폴더를 쓸 수 없습니다(지웠거나 옮김). 자동으로 바꾸거나 다시 고르세요.',
      hint: '팀 코드는 Android Studio처럼 프로젝트 compileSdk 플랫폼의 Java API로 컴파일합니다(없는 플랫폼은 Android Studio의 SDK Manager에서 설치). 자동은 프로젝트 local.properties의 sdk.dir → ANDROID_HOME·ANDROID_SDK_ROOT → 기본 위치 순으로 찾습니다.',
      loading: 'Android SDK 찾는 중…',
      loadFailed: 'Android SDK를 찾지 못했습니다 ({{detail}}). 창을 닫았다 다시 열어 보세요.'
    },
    // 시뮬레이션(개인 설정, 다음 INIT부터)
    simulation: {
      hiveState: 'HIVE 시작 상태',
      hiveRed: '빨강 HIVE',
      hiveBlue: '파랑 HIVE',
      hiveStart: '넘어가지 않음',
      hiveTipped: '넘어감',
      hiveHint:
        '실행을 시작할 때의 HIVE 상태입니다. 개인 실행 설정이라 프로젝트에 저장되지 않고, 다음 INIT부터 적용됩니다. 실행 중에는 CELL에 들어간 공이 HIVE를 넘길 수 있고, 경기 요소(공)를 끄면 HIVE는 이 상태로 고정됩니다. Field 인스펙터의 같은 칸과 같은 값입니다.',
      title: '시뮬레이션',
      jitter: 'Hub 타이밍 오차',
      jitterOff: '끔 (늘 같은 결과)',
      jitterValue: '±{{percent}}%',
      jitterHint:
        '하드웨어 호출마다 가상 시간이 Hub 타이밍 표만큼 흐릅니다. 오차를 켜면 비용마다 그 범위 안에서 고르게 뽑아 실제 허브처럼 루프 시간이 조금씩 달라집니다. 시드가 같으면 결과도 같습니다.',
      seed: '시드',
      seedHint: '오차와 센서 잡음을 뽑는 순서(정수). 같은 코드·입력·시드면 같은 결과가 나옵니다.',
      autoStop: 'Autonomous는 START 뒤 {{seconds}}초에 자동으로 STOP (Driver Station과 같음)',
      battery: '배터리 전압',
      batteryUnit: 'V',
      batteryHint:
        '시뮬레이터의 배터리 전압({{min}}–{{max}} V). 모터 무부하 속도가 전압 ÷ 12에 비례하고, 허브 getVoltage()가 이 값을 돌려줍니다.',
      sensorNoise: '센서 잡음',
      sensorNoiseHint:
        '거리 센서 값(장치마다 고정 오프셋 ±10 mm와 측정마다 잡음, 데이터시트 산포)과 웹캠 태그 꼭짓점(σ 0.3 px)에 잡음을 더합니다. 컬러 센서에는 더하지 않습니다. 시드가 같으면 같은 값이 나옵니다.',
      // 6a: 움직이는 경기 요소(공). Field 인스펙터 '경기 요소' 구역과 같은 값
      gameElements: '경기 요소(공)',
      gameElementsHint:
        'POLLEN·NECTAR 공을 시뮬레이션합니다(시즌 시작 배치와 로봇 프리로드). 끄면 공 없이 실행합니다. 시즌에 경기 요소가 없으면 쓰지 않습니다. Field 인스펙터의 같은 칸과 같은 값입니다.',
      // 6d-2: 사람 선수의 NECTAR 자동 투입
      humanPlayer: '사람 선수 NECTAR 자동 투입',
      humanPlayerHint:
        '얼라이언스마다 NECTAR 5개를 들고 시작해, 자기 색 HIVE가 넘어갈 때마다 하나, TeleOp 남은 시간이 60초 이하면 나머지를 모두 자기 LOADING ZONE에 넣습니다. 필드 밖으로 나간 NECTAR도 3초 뒤 다시 넣습니다. 두 얼라이언스에 같이 적용되고, 점수를 꺼도 동작합니다. 경기 요소(공)를 끄면 적용되지 않습니다.',
      humanPlayerDelay: '투입 지연',
      humanPlayerDelayHint:
        '공 하나를 넣는 데 걸리는 시간입니다(0–{{max}}초, 여러 개면 공마다 걸립니다). 공식 규정에는 시간이 없어 기본 3초는 가정값입니다.',
      secondsUnit: '초',
      // 6d-1: 경기 관측기(점수·경기 시계·규칙 알림). Field 인스펙터 '경기' 구역의 얼라이언스 칸과 같은 값
      match: '경기',
      alliance: '로봇의 얼라이언스',
      allianceRed: '빨강',
      allianceBlue: '파랑',
      allianceHint:
        '시뮬레이션하는 로봇의 얼라이언스입니다. 경기 탭의 예상 점수에서 이 열을 강조하고, LEAVE·PARK(자기 쪽 LOADING ZONE)와 규칙 위반(G410)의 책임을 이 얼라이언스로 셉니다. 개인 실행 설정이라 프로젝트에 저장되지 않습니다. Field 인스펙터의 같은 칸과 같은 값입니다.',
      matchScore: '점수·경기 시계 (예상)',
      matchScoreHint:
        '경기 단계(AUTO·전환·TELEOP·종료)와 예상 점수·규칙 알림을 셉니다. 끄면 경기 탭이 비고 시뮬레이터는 점수 없이 돕니다(공 물리는 그대로). 득점표가 있는 시즌(BIOBUZZ)에서만 쓰고, 공식 판정은 사람이 합니다. 이 칸을 끄면 아래 TeleOp 자동 STOP도 함께 꺼집니다(경기 시계가 그 시각을 알려 주기 때문입니다).',
      autoStopTeleop: 'TeleOp는 경기 끝(2:00)에 자동으로 STOP',
      autoStopTeleopHint:
        '켜면 TeleOp OpMode를 START 뒤 2:00에 STOP합니다(경기 시간 제한). 끄면(기본) 직접 STOP할 때까지 돕니다. 점수·경기 시계를 켜고 득점표가 있는 시즌(BIOBUZZ)에서 실행할 때만 적용되고, 점수·경기 시계를 끄면 이 칸을 켜 두어도 자동 STOP은 일어나지 않습니다.',
      autoStopTeleopInactive:
        '지금은 점수·경기 시계가 꺼져 있어 적용되지 않습니다(설정값은 남아 있고, 위 칸을 켜면 다시 적용됩니다).',
      nextRun: '바꾼 값은 다음 INIT부터 씁니다. 실행 속도는 툴바에서 바꿉니다.'
    }
  },
  // 실행(사이드카 1단계): 툴바의 OpMode 선택·INIT/START/STOP·일시 정지·한 단계·속도·가상 시간.
  // INIT·START·STOP은 Driver Station 버튼 이름 그대로다.
  play: {
    controls: '실행',
    opMode: 'OpMode',
    opModeList: 'OpMode 목록',
    chooseOpMode: 'OpMode 선택',
    chooseOpModeTooltip: '실행할 OpMode 선택 (Driver Station의 OpMode 목록)',
    noOpModes: 'OpMode 없음',
    noProjectShort: 'OpMode',
    opModeTooltip: '{{flavor}} · {{name}}\n{{className}} ({{file}})',
    flavors: {
      TeleOp: 'TeleOp',
      Autonomous: 'Autonomous'
    },
    flavorShort: {
      TeleOp: 'TeleOp',
      Autonomous: 'Auto'
    },
    list: {
      loading: 'OpMode 찾는 중…',
      failed: 'OpMode 목록을 읽지 못했습니다 ({{detail}}).',
      noTeamCode: '프로젝트에 TeamCode 폴더가 없습니다.',
      empty: 'TeamCode에 @TeleOp·@Autonomous OpMode가 없습니다(@Disabled는 보이지 않습니다).',
      truncated: 'TeamCode 파일이 너무 많아 일부 OpMode만 보입니다.',
      // @OpModeRegistrar가 등록하는 OpMode(사이드카가 등록기를 실행해 읽는다)
      registeredLoading: '등록기(@OpModeRegistrar) OpMode 읽는 중…',
      registeredFailed: '등록기 OpMode를 읽지 못했습니다: {{reason}}',
      registeredCompile:
        '등록기 파일을 컴파일하지 못해(오류 {{count}}개) 등록기 OpMode가 보이지 않습니다. Console에서 그 줄을 열 수 있습니다.',
      registeredRegistrar:
        '등록기 {{names}}이(가) 오류를 던져 그 등록기의 OpMode가 빠졌습니다(Console).',
      // ListRegisteredResult의 실패 이유
      registeredFailure: {
        notAllowed: '이 프로젝트에서는 실행할 수 없음',
        missing: 'TeamCode나 등록기 파일을 찾지 못함',
        noJdk: 'JDK 17 이상을 찾지 못함(환경 설정 > 외부 도구)',
        noSidecar: '실행기(사이드카)가 빌드되지 않음',
        failed: '실행기 오류',
        noAndroidSdk: 'Android SDK를 찾지 못함(환경 설정 > 외부 도구)',
        noAndroidPlatform: '프로젝트의 Android 플랫폼이 설치되지 않음'
      },
      // 이 프로젝트의 코드 실행을 아직 믿지 않았을 때(등록기를 실행하지 않았다). 고르면 묻는다(play.codeTrust).
      registeredConsent: '등록기 OpMode 읽기…',
      registeredConsentHint: '이 PC에서 프로젝트의 Java 코드(@OpModeRegistrar)를 실행합니다',
      registeredTag: '등록기',
      registeredTooltip: '{{className}} · 등록기 {{registrar}}\n{{file}}',
      open: '열기',
      openTooltip: '외부 스크립트 편집기로 이 OpMode의 소스를 엽니다 (Alt+Enter)',
      openRegistrarTooltip:
        '외부 스크립트 편집기로 이 OpMode를 등록하는 등록기 줄을 엽니다 (Alt+Enter)'
    },
    init: 'INIT',
    start: 'START',
    stop: 'STOP',
    initTooltip: 'INIT: 저장한 TeamCode를 컴파일해 OpMode를 초기화합니다 ({{shortcut}})',
    startTooltip: 'START ({{shortcut}})',
    stopTooltip: 'STOP ({{shortcut}})',
    stoppingTooltip: '정지하는 중…',
    stopInit: 'START하지 않고 STOP',
    stopInitTooltip: 'START하지 않고 STOP',
    pause: '일시 정지',
    pauseTooltip: '일시 정지 ({{shortcut}}). 실행 전에 켜 두면 INIT 뒤 바로 멈춥니다.',
    step: '한 단계',
    stepTooltip: '한 단계: 일시 정지 중에 루프 하나만 진행합니다 ({{shortcut}})',
    speed: '실행 속도',
    speedTooltip:
      '실행 속도(가상 시간 ÷ 실제 시간). 최대는 기다리지 않고 최대한 빨리 돌립니다. 결과는 속도와 관계없이 같습니다.',
    speedMax: '최대',
    speedValue: '{{speed}}×',
    timeTooltip: '가상 시간 {{time}} (팀 코드가 보는 시간)',
    autonomousTooltip: 'Autonomous 남은 시간 · 가상 시간 {{time}}',
    timeIdleTooltip: '가상 시간 (실행하면 흐릅니다)',
    phase: {
      preparing: '준비 중…',
      compiling: '컴파일 중…',
      init: 'INIT',
      running: '실행 중',
      stopping: '정지 중…',
      finished: '끝남'
    },
    slow: '느림 {{ratio}}×',
    slowTooltip:
      '이 PC가 설정한 속도({{speed}}×)를 따라가지 못해 실제로는 {{ratio}}× 속도로 돌고 있습니다. 가상 시간 기준의 결과는 같습니다.',
    // INIT을 누를 수 없는 이유(버튼 도움말)
    disabled: {
      noProject:
        'FtcRobotController 프로젝트를 열거나 저장하면 TeamCode의 OpMode를 실행할 수 있습니다.',
      noTeamCode: '프로젝트에 TeamCode 폴더가 없어 실행할 수 없습니다.',
      noOpMode: '실행할 OpMode를 고르세요.',
      busy: '프로젝트를 열거나 저장하는 중입니다.',
      running: '실행 중입니다.'
    },
    // 등록기 OpMode 목록을 읽기 전에 한 번 묻는다(Android Studio의 Trust Project처럼). 프로젝트마다 기억한다.
    codeTrust: {
      message:
        '등록기 OpMode 목록을 읽으려고 {{project}} 프로젝트의 @OpModeRegistrar 코드(와 그 코드가 건드리는 클래스의 정적 초기화)를 이 PC에서 컴파일·실행합니다. INIT이 실행하는 것과 같은 코드이고, 이 PC의 파일과 네트워크에 접근할 수 있습니다. 믿을 수 있는 프로젝트에서만 실행하세요. 이 프로젝트에 대한 선택은 기억합니다.',
      confirm: '실행하고 기억'
    },
    saveBeforeRun:
      '저장하지 않은 변경 사항이 있습니다. 실행은 디스크의 TeamCode와 생성한 로봇 구성을 쓰므로 먼저 저장해야 합니다. 저장하고 실행할까요?',
    saveAndRun: '저장하고 실행',
    // 사이드카 오류의 머리말(뒤에 영어 원문이 붙는다)
    errorKind: {
      exception: '예외',
      unsupported: '지원하지 않는 SDK 기능',
      thread: '다른 스레드에서 호출',
      stall: '응답 없음',
      stuckInStop: 'STOP 뒤 끝나지 않음',
      load: 'OpMode를 불러오지 못함',
      config: '로봇 구성 오류',
      registrar: 'OpMode 등록기 오류',
      internal: '사이드카 내부 오류'
    },
    stallHint:
      '무한 루프일 수 있습니다. while 조건에 opModeIsActive()를 넣고, 루프 안에서 하드웨어를 쓰거나 sleep·idle()을 부르는지 확인하세요(가상 시계는 SDK 호출로만 흐릅니다). STOP을 누르면 JVM을 끝냅니다.',
    finishReason: {
      stopped: 'STOP으로 끝남',
      returned: 'OpMode가 스스로 끝남',
      terminated: '강제로 끝남 (terminateOpModeNow 또는 System.exit)',
      exception: '오류로 끝남',
      compileFailed: '컴파일 오류',
      loadFailed: 'OpMode나 로봇 구성을 불러오지 못함',
      stuck: 'STOP 뒤 끝나지 않아 포기함',
      shutdown: '정리하며 끝냄',
      listed: '등록기 OpMode 목록을 읽음',
      killed: 'JVM을 강제로 끝냄',
      crashed: '실행기가 비정상 종료됨'
    },
    // finished killed의 detail(메인이 JVM을 끝낸 이유)
    killedDetail: {
      stopTimeout: 'STOP 뒤 5초 안에 끝나지 않아 JVM을 끝냈습니다.',
      stalled: '응답하지 않는(무한 루프일 수 있는) OpMode를 STOP해 JVM을 바로 끝냈습니다.',
      shutdownTimeout: '정리하는 동안 끝나지 않아 JVM을 끝냈습니다.'
    },
    gamepad: {
      disconnected: '게임패드 {{slot}}: 연결 안 됨',
      connected: '게임패드 {{slot}}: {{id}}',
      nonStandard: '게임패드 {{slot}}: {{id}} (표준 배치가 아니라 입력을 보내지 않음)',
      keyboard: '게임패드 {{slot}}: 키보드 (실행 중 씬 뷰를 누르면 입력)',
      hint: '실행 중에만 읽습니다. 연결한 뒤 버튼을 한 번 눌러야 보입니다. 처음·둘째로 연결한 패드가 gamepad1·gamepad2이고, 실행을 시작할 때 패드가 없는 첫 자리는 키보드가 맡습니다(실행하는 동안 자리는 바뀌지 않으므로 패드 버튼은 INIT 전에 누르세요).'
    }
  },
  // Console(Unity Console). 팀 코드·javac의 영어 문장은 그대로 보인다.
  console: {
    clear: '지우기',
    clearOnPlay: '실행할 때 지우기',
    clearOnPlayHint: 'INIT할 때마다 Console을 지웁니다.',
    search: 'Console 검색',
    levels: '보일 항목',
    levelToggle: {
      info: '로그 {{count}}개 보이기·숨기기',
      warning: '경고 {{count}}개 보이기·숨기기',
      error: '오류 {{count}}개 보이기·숨기기'
    },
    list: 'Console 항목',
    empty:
      '로그가 없습니다. OpMode를 실행하면 System.out·RobotLog 출력, 컴파일 오류, 실행 오류가 여기에 보입니다.',
    noMatch: '검색어나 보일 항목에 맞는 것이 없습니다.',
    noSelection: '항목을 고르면 전체 내용과 스택이 보입니다.',
    openHint: '더블클릭하거나 Enter를 누르면 외부 스크립트 편집기로 이 줄을 엽니다.',
    openLink: '누르면 외부 스크립트 편집기로 이 줄을 엽니다.',
    // Road Runner 튜닝 결과 줄(simNotice rrTuningSaved): 파일 관리자에서 보이기
    revealFile: '폴더에서 보기',
    revealHint: '더블클릭하거나 Enter를 누르면 파일 관리자에서 이 파일을 보입니다.',
    rrTuningHint:
      'Road Runner 튜닝 OpMode가 SandBot의 모의 저장소(로봇의 /sdcard/FIRST 자리)에 쓴 결과입니다. SandBot은 Road Runner 회귀(regression) 웹 페이지를 내주지 않습니다. 그 페이지는 Road Runner를 올린 로봇이 내주므로(http://192.168.43.1:8080/tuning/ 아래에서 이 결과 종류의 페이지) 로봇에 연결해 [Browse]로 이 파일을 고르면 그래프와 맞춘 값을 볼 수 있습니다. 값은 SandBot 시뮬레이터에서 잰 것이라 실제 로봇의 튜닝을 대신하지 않습니다.',
    diagnosticKind: {
      error: '오류',
      warning: '경고',
      note: '참고'
    },
    compiled: '컴파일 완료 ({{millis}} ms)',
    compiledWithWarnings: '컴파일 완료, 경고 {{count}}개 ({{millis}} ms)',
    compileFailed: '컴파일 오류 {{count}}개 ({{millis}} ms). 항목을 더블클릭하면 그 줄을 엽니다.',
    runStarted: '{{name}} INIT · 로봇 구성 {{config}}',
    runStartedNoConfig:
      '{{name}} INIT · 하드웨어가 있는 로봇이 없어 장치 없는 hardwareMap으로 실행합니다',
    finished: 'OpMode 끝: {{reason}}',
    exception: '예외 클래스',
    thread: '스레드',
    code: '진단 코드',
    // 경기 관측기(6d-1)의 사건. 점수는 모두 예상이다(공식 판정은 사람이 한다)
    match: {
      tip: '{{hive}} 넘어감 ({{phase}}): {{alliance}} 얼라이언스 +{{points}}점 (예상)',
      foul: {
        G410: 'G410 (예상): {{nectar}}이(가) 경기 마지막 1분 전에 {{structure}}의 득점 부피로 들어갔습니다 → {{penalty}}, {{credit}} 얼라이언스에 +{{points}}점',
        other: '{{rule}} (예상): {{penalty}}, {{credit}} 얼라이언스에 +{{points}}점'
      },
      rule: {
        G407: 'G407 CONTROL (추정): 공 {{count}}개가 1초 넘게 로봇에 닿아 있습니다. 점수는 없고, 실제 판정은 심판이 합니다.',
        other: '{{rule}} (추정)'
      },
      final: '경기 끝 — 예상 점수: 빨강 {{red}} · 파랑 {{blue}} (내 로봇: {{alliance}})',
      finalPlain: '경기 끝 — 예상 점수: 빨강 {{red}} · 파랑 {{blue}}',
      finalLine:
        '{{alliance}} {{total}}점: LEAVE {{leave}}점 · PARK {{park}}점 · HIVE TIP {{tips}}회 {{tipPoints}}점 · CELL {{cellCount}}개 {{cellPoints}}점 · FLOWER 소유 {{flowersOwned}}·공 {{flowerCount}} {{flowerPoints}}점 · Bottom NECTAR {{bottomNectar}}개 {{bottomNectarPoints}}점 · GARDEN {{gardenCount}}개 {{gardenPoints}}점 · 받은 페널티 {{foulPoints}}점',
      estimateHint:
        '예상 점수입니다. 공식 판정은 사람이 합니다(CM 10.5). 자세한 내용은 아래 패널의 경기 탭을 보세요.'
    },
    // 실행 흐름이 남기는 안내
    notices: {
      // 필드(시즌) 경고(INIT)
      worldStartOverlap:
        '시작 자세가 필드 요소({{targets}})와 겹칩니다. 걸친 채로는 밀어내지 않고, 깊이 걸치면 빠져나가거나 통과할 수 있습니다.',
      worldUnknownSeason:
        '필드 시즌 "{{season}}"을(를) 알 수 없어 공칭 12 ft 필드로 시뮬레이션합니다.',
      // 시뮬레이터의 세계 설명(play/worldSpec.ts)을 만들 때 남기는 경고(INIT)
      worldNoWheels:
        '바퀴 컴포넌트가 없어 로봇이 움직이지 않습니다. 바퀴 파트(또는 그룹)에 [컴포넌트 추가 → 바퀴]를 붙이세요.',
      worldWheelNoMotor: '바퀴 {{name}}에 구동 모터가 없어 굴리지 않습니다(따라 구르기만 합니다).',
      // 3c 구동계 동역학
      worldFewWheels:
        '바퀴 접점이 셋보다 적거나 한 줄에 있어 로봇 무게를 바퀴에 나눌 수 없습니다. 시뮬레이터는 로봇이 넘어지지 않는 것으로 계산합니다.',
      worldChassisMass:
        '로봇 몸체(관절 몸체를 뺀 질량)가 {{mass}} kg로 너무 작아 기본 질량 {{fallback}} kg로 계산합니다. Rigidbody 카드에서 저울 무게를 넣으세요.',
      worldChassisMassPending:
        '로봇 몸체에 아직 읽는 중이거나 읽지 못한 메시 {{count}}개가 있어 그 형상 없이 질량·무게중심·관성을 계산합니다. 로봇의 가속·제동이 실제와 다를 수 있습니다.',
      worldWheelMotorMissing:
        '바퀴 {{name}}의 구동 모터를 이 로봇에서 찾을 수 없어(지웠거나 다른 로봇의 모터) 굴리지 않습니다.',
      worldRollersAmbiguous:
        '메카넘 바퀴 {{name}}의 롤러 형을 위치로 정할 수 없어 앞왼·뒤오른형으로 둡니다. 바퀴 카드에서 롤러를 고르세요.',
      worldSharedEncoder:
        '데드휠 {{deadWheel}}이(가) 모터 {{motor}}와 엔코더 포트를 함께 쓰는데 그 모터의 런 모드가 엔코더 사용입니다. 실제로는 포드 엔코더로 제어되지만 시뮬레이터는 모터 축 엔코더로 제어한다고 가정합니다.',
      worldDuplicateMotor:
        '모터 장치 이름 {{name}}이(가) 겹치거나 비어 있어 시뮬레이터가 그 모터를 쓰지 않습니다.',
      // 한도를 넘은 목록마다 한 문장(worldSpec.ts capped)
      worldTooManyMotors: '모터 수가 시뮬레이터 한도({{max}}개)를 넘어 앞의 {{max}}개만 씁니다.',
      worldTooManyWheels: '바퀴 수가 시뮬레이터 한도({{max}}개)를 넘어 앞의 {{max}}개만 씁니다.',
      worldTooManyDeadWheels:
        '데드휠 수가 시뮬레이터 한도({{max}}개)를 넘어 앞의 {{max}}개만 씁니다.',
      worldTooManyPinpoints:
        'Pinpoint 수가 시뮬레이터 한도({{max}}개)를 넘어 앞의 {{max}}개만 씁니다.',
      worldTooManyOtos: 'OTOS 수가 시뮬레이터 한도({{max}}개)를 넘어 앞의 {{max}}개만 씁니다.',
      worldTooManyImus: 'IMU 수가 시뮬레이터 한도({{max}}개)를 넘어 앞의 {{max}}개만 씁니다.',
      worldTooManyJoints:
        '관절 수가 시뮬레이터 한도({{max}}개)를 넘어 하이어라키 순서로 앞의 {{max}}개만 씁니다. 나머지는 바깥 관절과 함께 움직입니다.',
      // 관절(3b, play/worldJoints.ts)
      worldJointNoMass:
        '관절 {{name}}의 몸체 질량을 알 수 없어(형상이 없거나 아직 읽지 못함) 1 g으로 둡니다. 질량 카드에서 질량을 넣으세요.',
      worldJointMassPending:
        '관절 {{name}}의 몸체에 아직 읽는 중인 메시 {{count}}개가 있어 그 질량을 빼고 계산합니다.',
      worldJointNoMotor: '관절 {{name}}의 모터 구동에 모터를 고르지 않아 구동하지 않습니다.',
      worldJointMotorMissing:
        '관절 {{name}}의 구동 모터를 이 로봇에서 찾을 수 없어(지웠거나 다른 로봇의 모터, 이름이 겹침) 그 모터를 쓰지 않습니다.',
      worldJointMotorOnWheel:
        '모터 {{motor}}이(가) 바퀴를 구동하므로 관절 {{name}}을(를) 함께 구동하지 않습니다.',
      worldJointMotorShared:
        '모터 {{motor}}을(를) 앞의 관절이 이미 구동해 관절 {{name}}에서는 쓰지 않습니다.',
      worldJointMotorsDiffer:
        '관절 {{name}}을(를) 함께 구동하는 모터들의 형식·감속비가 달라 첫 모터의 값으로 계산합니다.',
      worldJointServoMissing:
        '관절 {{name}}의 서보를 이 로봇에서 찾을 수 없어(지웠거나 다른 종류·다른 로봇의 장치) 구동하지 않습니다.',
      worldJointServoShared:
        '서보 {{servo}}을(를) 앞의 관절이 이미 구동하거나 다른 장치와 이름이 겹쳐 관절 {{name}}은(는) 구동하지 않습니다. 서보 하나는 관절 하나만 구동합니다(두 손가락 집게는 한 관절로 두세요).',
      worldJointRatioRange:
        '관절 {{name}}의 감속비·스풀 지름으로 정한 전달 비가 시뮬레이터 범위 밖이라 구동하지 않습니다.',
      worldJointServoOnSlide:
        '위치 서보는 회전 관절만 구동합니다. 직선 관절 {{name}}은(는) CR 서보와 스풀로 구동하세요.',
      worldJointStageInvalid:
        '다단 슬라이드 {{name}}의 단 {{stage}}이(가) 바로 아래 단의 자식인 직선 관절(구동: 위 단)이 아니어서 그 단부터는 묶지 않습니다.',
      worldJointStageOrphan:
        '관절 {{name}}은(는) 위 단인데 어느 다단 슬라이드 구동에도 들지 않아 구동하지 않습니다.',
      worldLimitSwitchJointMissing:
        '리밋 스위치 {{name}}의 관절을 이 로봇에서 찾을 수 없어 누르지 않습니다.',
      worldLimitSwitchNoLimit:
        '리밋 스위치 {{name}}의 관절 {{joint}}에 한계가 없어 누르지 않습니다.',
      worldLimitSwitchDuplicate:
        '리밋 스위치 {{name}}의 장치 이름이 다른 장치와 겹쳐 누르지 않습니다.',
      worldLimitSwitchTooMany:
        '관절 {{joint}}의 리밋 스위치가 시뮬레이터 한도({{max}}개)를 넘어 {{name}}은(는) 누르지 않습니다.',
      worldSensorOnJoint:
        '{{name}}이(가) 관절 {{joint}} 위에 있지만 시뮬레이터는 로봇 몸체에 붙은 것으로(편집 자세에서) 계산합니다.',
      // 거리·컬러 센서(4c, play/worldSensors.ts·playActions worldFor)
      worldSensorNoHousing:
        '센서 {{name}}의 형상이 없거나 아직 읽는 중이라 하우징 앞면 대신 피벗에서 잽니다.',
      worldSensorOnRobot:
        '센서 {{name}}이(가) 로봇·CAD 루트에 붙어 있어 피벗에서 잽니다. 센서 파트에 붙이세요.',
      worldSensorFarHousing:
        '센서 {{name}}의 하우징 앞면이 피벗에서 {{distance}} 떨어져 있습니다. 센서보다 큰 그룹에 붙였는지 확인하세요.',
      worldSensorBelowFloor:
        '센서 {{name}}의 앞면이 바닥 아래에 있어 바닥을 보지 못할 수 있습니다.',
      worldSensorSelfHit:
        '센서 {{name}}의 광선을 자기 로봇의 {{part}}이(가) 가립니다. 시뮬레이터는 자기 로봇을 보지 않으므로 값이 실제 로봇과 다릅니다.',
      // 6c: 실행 시작(t = 0)에 센서가 맞는 면이 경기 요소 공이다(안내)
      worldSensorSeesBall:
        '센서 {{name}}이(가) 실행 시작(t = 0)에 {{ball}} 공을 봅니다. 시작 배치와 프리로드(팀이 Preload Slot을 두지 않으면 로봇 앞에 자동 배치) 공은 센서에 보여, 첫 값이 벽·구조물이 아니라 그 공의 거리·색입니다. 보이지 않게 하려면 경기 요소를 끄거나 Preload Slot의 자리를 옮기세요.',
      worldDuplicateSensor:
        '센서 장치 이름 {{name}}이(가) 다른 장치와 겹치거나 비어 있어 시뮬레이터가 그 센서를 쓰지 않습니다.',
      worldTooManyDistanceSensors:
        '거리 센서 수가 시뮬레이터 한도({{max}}개)를 넘어 앞의 {{max}}개만 씁니다.',
      worldTooManyColorSensors:
        '컬러 센서 수가 시뮬레이터 한도({{max}}개)를 넘어 앞의 {{max}}개만 씁니다.',
      // 웹캠(4d, play/worldCameras.ts·playActions worldFor)
      worldCameraNotConfigured:
        '웹캠 {{name}}에 시리얼이 없어 구성 XML에 들어가지 않으므로 시뮬레이터가 그 웹캠을 쓰지 않습니다.',
      worldDuplicateCamera:
        '웹캠 장치 이름 {{name}}이(가) 다른 장치와 겹치거나 비어 있어 시뮬레이터가 그 웹캠을 쓰지 않습니다.',
      worldTooManyCameras: '웹캠 수가 시뮬레이터 한도({{max}}개)를 넘어 앞의 {{max}}개만 씁니다.',
      worldCameraNoHousing:
        '웹캠 {{name}}의 형상이 없거나 아직 읽는 중이라 하우징 앞면 대신 피벗을 렌즈로 씁니다.',
      worldCameraOnRobot:
        '웹캠 {{name}}이(가) 로봇·CAD 루트에 붙어 있어 피벗을 렌즈로 씁니다. 웹캠 파트에 붙이세요.',
      worldCameraFarHousing:
        '웹캠 {{name}}의 렌즈(하우징 앞면)가 피벗에서 {{distance}} 떨어져 있습니다. 웹캠보다 큰 그룹에 붙였는지 확인하세요.',
      worldCameraSelfHit:
        '웹캠 {{name}}의 시야를 자기 로봇의 {{part}}이(가) 가립니다. 시뮬레이터는 자기 로봇을 보지 않으므로 보이는 태그가 실제 로봇과 다릅니다.',
      // 6c: 실행 시작(t = 0)에 경기 요소 공이 태그를 가린다(안내)
      worldCameraSeesBall:
        '웹캠 {{name}}의 시야에서 경기 요소 공이 실행 시작(t = 0)에 태그 {{tags}}을(를) 가립니다. 시작 배치와 프리로드(팀이 Preload Slot을 두지 않으면 로봇 앞에 자동 배치) 공은 구조물처럼 태그를 가립니다. 경기 요소를 끄거나 Preload Slot의 자리를 옮기면 보입니다.',
      worldWheelOnJoint:
        '바퀴 {{name}}이(가) 관절 {{joint}} 위에 있지만 시뮬레이터는 로봇 몸체에 붙은 것으로(편집 자세에서) 계산합니다.',
      // 몸체 충돌(5, play/worldColliders.ts·playActions worldFor)
      worldColliderPending:
        '{{name}}의 메시 {{count}}개를 아직 읽는 중이거나 읽지 못해 그 메시 없이 충돌 형상을 만듭니다.',
      worldColliderDegenerate:
        '{{name}}의 충돌 형상 {{count}}개가 평평하거나 너무 얇아(1 mm 아래) 볼록 껍질을 만들 수 없어 쓰지 않습니다.',
      worldColliderOutOfRange:
        '{{name}}의 충돌 형상 {{count}}개가 시뮬레이터 좌표 한도(몸체 기준 10 m, 볼록 껍질 점 6.5 m)를 넘어 쓰지 않습니다.',
      worldColliderNoMeshes:
        '{{name}}의 켠 Mesh Collider {{count}}개가 이 몸체의 메시를 하나도 품지 않아 쓰지 않습니다. 메시가 있는 오브젝트나 그 상위(같은 몸체)에 붙이세요.',
      worldTooManyColliders:
        '{{name}}의 충돌체가 시뮬레이터 한도(몸체마다 {{max}}개)를 넘어 앞의 {{max}}개만 씁니다.',
      worldTooManyWorldColliders:
        '충돌체 수가 시뮬레이터 한도({{max}}개)를 넘어 몸체 순서로 앞의 {{max}}개만 씁니다.',
      worldJointStartOverlap:
        '관절 몸체 {{name}}이(가) 시작 자세에서 {{targets}}와(과) 겹칩니다. 걸친 채로는 밀어내지 않습니다.',
      // 경기 요소 프리로드(6a, play/worldElements.ts·playActions worldFor)
      worldTooManyPreloads:
        'Preload Slot이 로봇마다 한도({{max}}개)를 넘어 하이어라키 순서로 앞의 {{max}}개만 씁니다.',
      worldPreloadOverlap:
        'Preload Slot {{name}}의 POLLEN이 {{target}}와(과) 겹칩니다. 겹침이 가정한 딱딱한 심(반지름의 30 %, 공끼리는 두 공을 합쳐 60 %)보다 얕아 시작하면 공이 보통 밀려나지만, 두 면 사이 틈이 좁게 벌어져 있으면(기본 마찰로 약 50° 아래) 마찰에 붙잡혀 눌린 채 남을 수 있습니다. 자리를 옮기세요.',
      worldPreloadEmbedded:
        'Preload Slot {{name}}의 POLLEN이 {{target}}와(과) 가정한 딱딱한 심(반지름의 30 %, 공끼리는 두 공을 합쳐 60 %)보다 깊이 겹칩니다. 시작하면 공이 그 안에 박힌 채 남거나, 다른 겹침이나 중력에 밀려 그 안에서 움직이거나 튀어 나갈 수 있습니다. 자리를 옮기거나 Collider를 나누세요.',
      worldPreloadSqueezed:
        'Preload Slot {{name}}의 POLLEN이 {{target}}와(과) 겹치고 반대쪽에도 겹쳐 빠져나갈 자리가 없어 시작해도 밀려나지 않고 눌린 채 남습니다. 자리를 옮기거나 공이 들어갈 틈을 넓히세요.',
      worldPreloadBelowFloor:
        'Preload Slot {{name}}의 POLLEN이 바닥 아래에 있어 그 자리는 쓰지 않습니다.',
      worldPreloadNoRoom:
        '로봇 앞·뒤·왼쪽·오른쪽이 모두 벽이나 구조물에 막혀 프리로드 POLLEN 없이 실행합니다. 로봇에 Preload Slot을 두세요.',
      worldGenerationStale:
        '장치 이름이 생성 구성과 다를 수 있어 바퀴·관절이 움직이지 않을 수 있습니다.',
      worldInvalid: '시뮬레이터 세계를 만들지 못해 로봇이 움직이지 않습니다 ({{detail}}).',
      generationBlocked:
        '마지막 저장에서 하드웨어 설정 오류 {{count}}개 때문에 생성 코드를 만들지 않았습니다. TeamCode에 남아 있는 이전 하드웨어 클래스·구성으로 실행합니다.',
      generationFailed:
        '마지막 저장에서 생성 코드를 쓰지 못했습니다 ({{detail}}). TeamCode의 하드웨어 클래스·구성이 지금 씬과 다를 수 있습니다.',
      configNotGenerated:
        '{{file}}은(는) 팀이 고쳤거나 직접 만든 파일이라 SandBot이 덮어쓰지 않았습니다. 그 파일의 구성으로 실행합니다.',
      configMissing:
        '로봇 구성 {{file}}이(가) TeamCode에 없어 장치 없는 hardwareMap으로 실행합니다. 프로젝트를 저장하면 생성됩니다.',
      // INIT 때 지금 씬에 하드웨어 검증 오류가 있다(저장하지 않고 연 프로젝트 등, 이번 세션의 저장이 막힌 것은 generationBlocked)
      configBlocked:
        '지금 씬에 하드웨어 설정 오류 {{count}}개가 있어 로봇 구성 {{file}}을(를) 만들 수 없습니다. TeamCode에 남아 있는 구성(없으면 장치 없는 hardwareMap)으로 실행합니다. 인스펙터에서 오류를 고친 뒤 저장하세요.',
      // INIT 때 디스크의 구성 XML이 지금 씬에서 만든 구성과 다르다(메인의 표식 해시 비교)
      configStale:
        'TeamCode의 로봇 구성 {{file}}이(가) 지금 씬에서 만든 구성과 다릅니다. 그 파일의 구성으로 실행합니다. 프로젝트를 저장(Ctrl+S)하면 다시 생성됩니다.',
      // 등록기(@OpModeRegistrar) OpMode 목록을 읽을 때
      registeredFailed: '등록기 OpMode 목록을 읽지 못했습니다: {{reason}} ({{detail}})',
      registeredCompileFailed:
        '등록기(@OpModeRegistrar) 파일을 컴파일하지 못해 등록기 OpMode를 읽지 못했습니다(오류 {{count}}개). 진단을 더블클릭하면 그 줄을 엽니다.',
      // 씬 뷰 Dashboard 오버레이 그림(drawImage '/images/…')을 읽지 못했다(실행마다 그림 하나에 한 번). 고치고 SandBot
      // 창으로 돌아오거나 다시 INIT하면 다시 읽는다.
      dashImageMissing:
        'Dashboard 그림 TeamCode/src/main/assets/{{path}}이(가) 없어 그리지 않습니다. 파일을 넣고 SandBot 창으로 돌아오거나 다시 INIT하면 다시 읽습니다.',
      dashImageNotAllowed:
        'Dashboard 그림 TeamCode/src/main/assets/{{path}}은(는) 보통 파일이 아니거나 assets 밖을 가리켜 읽지 않습니다 ({{detail}}).',
      dashImageTooLarge:
        'Dashboard 그림 TeamCode/src/main/assets/{{path}}이(가) 크기 한도({{max}} MB)를 넘어 그리지 않습니다 ({{detail}}).',
      dashImageFailed:
        'Dashboard 그림 TeamCode/src/main/assets/{{path}}을(를) 읽지 못해 그리지 않습니다 ({{detail}}). 고친 뒤 SandBot 창으로 돌아오거나 다시 INIT하면 다시 읽습니다.',
      // 시뮬레이터 안내(simNotice, SimNoticeCode)
      sim: {
        sharedEncoderMode:
          '{{device}} 모터를 엔코더 모드(RUN_USING_ENCODER·RUN_TO_POSITION)로 돌립니다. 같은 포트에 데드휠이 연결되어 있어 실제 로봇에서는 포드 엔코더로 제어되지만, 시뮬레이터는 모터 축 엔코더로 제어한다고 가정합니다.',
        worldError: '시뮬레이터 계산 중 오류가 나 이전 센서 값을 계속 보냅니다 ({{detail}}).',
        // 3c: 법선 하중(받쳐지지 않은 모멘트·뜬 바퀴가 0.1초 넘게 이어짐, 실행마다 한 번)
        tipping:
          '로봇 무게중심이 바퀴가 받칠 수 있는 범위 밖으로 나갔습니다(실제 로봇은 기울거나 넘어질 수 있습니다). 시뮬레이터는 평면에서만 계산해 넘어지지 않습니다.',
        wheelLift:
          '바퀴 하나 이상이 하중 없이 바닥에서 뜬 상태가 0.1초 넘게 이어졌습니다. 그동안 그 바퀴는 헛돕니다.',
        // 5: 몸체 충돌(실행마다 한 번)
        collisionOverlap:
          '{{body}}이(가) {{target}}에 1 mm 넘게 파고들었습니다(실행마다 한 번). 빠르게 도는 몸체라면 Collider를 조금 크게 잡으세요.',
        collisionLimit:
          '충돌 접촉이 한 계산 단계의 행 한도를 넘어 일부 접촉을 뺐습니다(실행마다 한 번). Collider를 줄이거나 합치면 줄어듭니다.',
        collisionLift:
          '메커니즘이 로봇 무게보다 세게 바닥이나 벽 윗면을 누릅니다. 실제 로봇은 들리지만 시뮬레이터는 들지 않습니다(실행마다 한 번).',
        // 6a: 경기 요소(공). params.kind로 고른다(실행마다 종류별 한 번)
        elementOutOfField: {
          pollen:
            'POLLEN이 필드 밖으로 나갔습니다. 3초 뒤 경기 요원이 가까운 LOADING ZONE에 다시 넣습니다(실행마다 한 번).',
          nectarRed:
            '빨강 NECTAR가 필드 밖으로 나갔습니다. 사람 선수 투입을 켰으면 3초 뒤 빨강 LOADING ZONE에 다시 넣고, 껐으면 밖에 남습니다(실행마다 한 번).',
          nectarBlue:
            '파랑 NECTAR가 필드 밖으로 나갔습니다. 사람 선수 투입을 켰으면 3초 뒤 파랑 LOADING ZONE에 다시 넣고, 껐으면 밖에 남습니다(실행마다 한 번).'
        },
        elementReentered: {
          pollen: '경기 요원이 필드 밖 POLLEN을 LOADING ZONE에 다시 넣었습니다(실행마다 한 번).',
          nectarRed:
            '빨강 사람 선수가 필드 밖 NECTAR를 LOADING ZONE에 다시 넣었습니다(실행마다 한 번).',
          nectarBlue:
            '파랑 사람 선수가 필드 밖 NECTAR를 LOADING ZONE에 다시 넣었습니다(실행마다 한 번).'
        },
        elementCrushed:
          '공이 반지름의 30 %(가정한 딱딱한 심) 넘게 눌렸습니다. 실제 공은 찌그러질 수 있습니다. 롤러 간격을 넓히세요(실행마다 한 번).',
        elementCouplingLimit:
          '로봇에 닿은 공이 많아 일부 공은 로봇을 밀지 않고 로봇에 밀리기만 합니다(실행마다 한 번).',
        elementIslandLarge:
          '서로 닿은 공 더미가 커서 근사 반복으로 풉니다. 더미 안의 힘이 조금 부정확할 수 있습니다(실행마다 한 번).',
        // 6b: HIVE 넘어감(안내, params.hive로 고른다, HIVE마다 실행에 한 번)
        hiveTip: {
          red: '빨강 HIVE가 넘어갔습니다(실행마다 한 번 알림).',
          blue: '파랑 HIVE가 넘어갔습니다(실행마다 한 번 알림).'
        },
        // 6d-2: 사람 선수의 NECTAR 투입(안내, params.alliance로 고른다)
        humanPlayerEntry: {
          red: '빨강 사람 선수가 NECTAR를 LOADING ZONE에 넣었습니다({{entered}}번째, 남은 {{left}}개).',
          blue: '파랑 사람 선수가 NECTAR를 LOADING ZONE에 넣었습니다({{entered}}번째, 남은 {{left}}개).'
        },
        humanPlayerBlocked: {
          red: '빨강 LOADING ZONE이 로봇이나 공으로 막혀 사람 선수가 자리가 빌 때까지 기다립니다(실행마다 한 번).',
          blue: '파랑 LOADING ZONE이 로봇이나 공으로 막혀 사람 선수가 자리가 빌 때까지 기다립니다(실행마다 한 번).'
        },
        dashCamera:
          'FTC Dashboard 카메라 스트림(startCameraStream)은 시뮬레이션하지 않습니다. 호출은 아무것도 하지 않습니다.',
        dashImage: 'FTC Dashboard sendImage는 보이지 않습니다. 호출은 아무것도 하지 않습니다.',
        // file은 모의 저장소(userData/sim-files/<프로젝트>/FIRST, 로봇의 /sdcard/FIRST) 안의 절대 경로
        rrTuningSaved: 'Road Runner 튜닝 결과를 저장했습니다: {{file}}',
        // 비전(4d, spec-4d §1.14)
        visionProcessorUnsupported:
          '시뮬레이터에는 카메라 영상이 없어 {{processor}} 처리기는 시뮬레이션하지 않습니다(프레임을 받지 않습니다). 영상 없이 필드 기하로 계산하는 AprilTag 처리기만 동작합니다.',
        aprilTagNoFieldPose:
          'SDK의 BIOBUZZ 태그 라이브러리에는 필드 위치가 없어 {{cluster}}의 robotPose는 CELL 기준 값입니다(실제 로봇도 같습니다). 필드 자세가 필요하면 BIOBUZZ가 없는 라이브러리(getSampleTagLibrary 등)에 HIVE 상태에 맞춘 묶음을 직접 넣어야 합니다. 현재 게임 라이브러리에는 setAllowOverwrite로도 더할 수 없습니다. Field 인스펙터가 묶음 위치를 보여 줍니다.',
        // params.solver로 고른다(OPENCV_SQPNP → sqpnp, APRILTAG_BUILTIN → builtin)
        visionSolverSubstituted: {
          sqpnp:
            'OPENCV_SQPNP 자세 풀이는 OPENCV_ITERATIVE로 대신 계산합니다(잡음이 없으면 같은 값이고, 잡음이 있으면 조금 다릅니다).',
          builtin:
            'APRILTAG_BUILTIN 단일 태그 자세 풀이는 OPENCV_ITERATIVE로 대신 계산합니다(실제는 apriltag 네이티브 풀이라 값이 조금 다릅니다). 태그 묶음에는 이 풀이를 쓸 수 없습니다.'
        },
        visionSolverStop:
          '{{solver}} 자세 풀이는 BIOBUZZ 태그 묶음을 풀지 못해 OpenCV 예외로 OpMode가 멈춥니다. 실제 로봇에서도 같습니다(OPENCV_ITERATIVE를 쓰세요).',
        visionMultipleAprilTag:
          '한 VisionPortal에 AprilTag 처리기가 둘 이상 켜져 있습니다. 시뮬레이터는 첫 처리기의 패밀리·데시메이션으로 검출합니다.',
        visionFrameCapture: '{{method}}는 시뮬레이터에 영상이 없어 아무것도 하지 않습니다.',
        visionResumeNullFormat:
          '스트림 형식 없이 resumeStreaming을 불러 카메라가 STARTING_STREAM에 머뭅니다. 실제 SDK 12.0도 카메라 스레드에서 NullPointerException이 나 스트림이 다시 시작되지 않습니다(앱이 멈출 수도 있습니다). VisionPortal.Builder에 setStreamFormat(VisionPortal.StreamFormat.YUY2)를 넣으세요.',
        visionCalibrationSkipped:
          'teamwebcamcalibrations.xml의 보정 하나를 SDK가 버립니다(실제 로봇은 알리지 않고 버립니다): {{detail}}'
      },
      // 라이브러리 의존성 보고(INIT, src/main/libraries). 좌표마다 이유(LibraryReason)로 한 줄.
      library: {
        summary:
          '팀 Gradle의 라이브러리 {{count}}개: 사용 {{used}} · 제공 {{provided}} · 불러오지 않음 {{unsupported}} · 받지 못함 {{failed}}',
        summaryPlatform:
          '팀 Gradle의 라이브러리 {{count}}개: 사용 {{used}} · 제공 {{provided}} · 불러오지 않음 {{unsupported}} · 받지 못함 {{failed}} · Android API {{api}}로 컴파일',
        platformGuessed:
          'Gradle 파일에서 compileSdk를 찾지 못해 설치된 가장 높은 Android 플랫폼(API {{api}})으로 컴파일합니다. Android Studio와 결과가 다를 수 있습니다.',
        firstUse:
          '{{coordinate}}: 저장소가 체크섬을 주지 않아 처음 받은 파일의 해시를 기록했습니다. 다음부터 내용이 바뀌면 쓰지 않습니다.',
        firstUseUnrecorded:
          '{{coordinate}}: 저장소가 체크섬을 주지 않는데 처음 받은 파일의 해시를 기록하지 못했습니다(라이브러리 캐시의 first-use.json에 쓸 수 없음). 이번에는 쓰지만 아직 내용이 바뀌는 것을 막지 못합니다. 다음 INIT에 다시 확인해 기록합니다.',
        // FTC Dashboard(status replaced): 컴파일은 팀 버전의 실제 jar, 실행은 SandBot 구현
        replaced:
          '{{coordinate}}: FTC Dashboard는 이 버전의 실제 jar로 컴파일하고 SandBot 구현으로 실행합니다(포트·웹 서버 없음). 패킷은 텔레메트리와 씬 뷰에, @Config 값은 설정값 탭에 보이고, 카메라 스트림·이미지는 보이지 않습니다.',
        // Sloth용 FTC Dashboard(com.acmerobotics.slothboard)
        slothboard:
          '{{coordinate}}: Sloth용 FTC Dashboard는 지원하지 않아 불러오지 않습니다. 원래 FTC Dashboard(com.acmerobotics.dashboard:dashboard)를 쓰세요.',
        links:
          '{{library}}: 링크 검사에서 문제 {{count}}개(없는 클래스·멤버, 아직 지원하지 않는 SDK 기능). 그 코드에 닿으면 실행 중 오류가 납니다.',
        none: '{{coordinate}}',
        pedroTuning:
          '{{coordinate}}: Pedro AutoTune(tuning)은 웹 서버와 자체 스레드를 써서 로봇에서만 동작합니다. SandBot은 불러오지 않습니다(튜닝 코드는 컴파일되지 않습니다).',
        pedro2:
          '{{coordinate}}: Pedro Pathing 2.x는 지원하지 않습니다. 3.x 이상(com.pedropathing:revhub)으로 옮기세요.',
        panels: '{{coordinate}}: Panels(com.bylazar)는 지원하지 않아 불러오지 않습니다.',
        dairy:
          '{{coordinate}}: Sloth·Sinister(dev.frozenmilk)는 Android 앱 훅·핫 리로드라 SandBot에서 쓸 수 없어 불러오지 않습니다.',
        ftcLibVision: '{{coordinate}}: FTCLib vision은 네이티브 OpenCV를 써서 불러오지 않습니다.',
        notSupported:
          '{{coordinate}}: SandBot이 지원하는 라이브러리(Road Runner 1.0, Pedro Pathing 3.x, FTCLib core, FTC Dashboard)도 그 의존성도 아니어서 불러오지 않습니다.',
        dynamicVersion:
          '{{coordinate}}: 버전이 고정되지 않아(+·latest·범위·SNAPSHOT) 불러오지 않습니다. 실행이 매번 같도록 정확한 버전을 쓰세요.',
        localModule: '{{coordinate}}: 로컬 모듈·파일 의존성은 SandBot이 읽지 않습니다.',
        repositoryNotAllowed:
          '{{coordinate}}: 이 라이브러리를 받을 저장소를 Gradle 파일이 선언하지 않았고, 선언한 다른 저장소는 SandBot이 허용하지 않습니다.',
        notFound: '{{coordinate}}: 저장소와 Gradle 캐시에서 찾지 못했습니다.',
        offline:
          '{{coordinate}}: 네트워크에 닿지 못했고 캐시에도 없습니다. 인터넷에 연결한 뒤 다시 INIT하세요(Android Studio에서 한 번 빌드했다면 Gradle 캐시에서 읽습니다).',
        rateLimited:
          '{{coordinate}}: 저장소가 요청을 막았습니다(HTTP 429). 잠시 뒤 다시 INIT하세요.',
        checksumMismatch:
          '{{coordinate}}: 받은 파일이 체크섬이나 기록한 해시와 달라 쓰지 않습니다.',
        tooLarge: '{{coordinate}}: 파일이 크기 한도를 넘어 받지 않았습니다.',
        badArchive:
          '{{coordinate}}: jar·AAR을 읽을 수 없거나 네이티브 코드(jni)가 들어 있어 쓰지 않습니다.',
        protectedPackage:
          '{{coordinate}}: JDK나 FTC SDK 패키지의 클래스를 담고 있어 쓰지 않습니다.',
        badMetadata: '{{coordinate}}: POM이나 Gradle 모듈 메타데이터를 읽을 수 없습니다.',
        cancelled: '{{coordinate}}: 받기를 취소했습니다.'
      }
    },
    // 의존성 보고 항목의 자세히 칸
    library: {
      detail: '세부',
      requestedBy: '끌어온 쪽',
      requested: '요청된 버전',
      source: '출처',
      integrity: '무결성',
      sources: {
        gradleCache: 'Android Studio의 Gradle 캐시',
        libraryCache: 'SandBot 라이브러리 캐시',
        download: '저장소에서 받음'
      },
      integrities: {
        checksum: '저장소의 체크섬과 맞음',
        pinned: 'SandBot이 아는 해시와 맞음',
        firstUse: '처음 받은 해시를 기록함(저장소에 체크섬 없음)',
        gradleCache: 'Gradle 캐시의 SHA-1과 맞음',
        firstUseUnrecorded:
          '처음 받은 해시를 기록하지 못함(저장소에 체크섬 없음, 다음 INIT에 다시 기록)'
      },
      linkKind: {
        missingClass: '없는 클래스',
        missingMember: '없는 멤버',
        unsupported: '아직 지원하지 않음'
      },
      // 컴파일 진단(패키지를 찾지 못함)에 붙는 안내(DiagnosticHint)
      hintNotLoaded:
        '이 패키지는 팀 Gradle에 선언한 {{coordinate}}의 것이지만 SandBot이 불러오지 않았습니다. {{reason}}',
      hintDependencyNotLoaded:
        '이 패키지는 팀 Gradle에 선언한 {{requestedBy}}이(가) 끌어오는 {{coordinate}}의 것이지만 SandBot이 불러오지 않았습니다. {{reason}}',
      hintUndeclared:
        '패키지 {{packageName}}의 라이브러리를 팀 Gradle 파일(TeamCode/build.gradle 등)에 선언하지 않았습니다. Android Studio에서도 컴파일되지 않습니다.',
      hintMaybeUndeclared:
        '패키지 {{packageName}}의 라이브러리를 SandBot이 읽은 팀 Gradle 선언에서 찾지 못했습니다. SandBot이 읽지 못한 Gradle 내용이나 불러오지 않은 라이브러리에 있을 수 있습니다(Console의 Gradle·라이브러리 줄).'
    },
    // 팀 Gradle 파일을 읽다 풀지 못한 것(GradleDiagnosticCode)
    gradle: {
      unresolvedValue: '값을 리터럴로 풀 수 없어 이 선언을 읽지 않았습니다',
      unsupportedSyntax: '읽지 못하는 문법이라 건너뛰었습니다',
      remoteScript: '원격 스크립트(apply from: https://…)는 읽지 않습니다',
      outsideProject: '프로젝트 밖 파일은 읽지 않습니다',
      missingFile: 'apply from 대상 파일이 없습니다',
      tooLarge: '파일이 너무 커서 읽지 않았습니다',
      tooDeep: '중첩이나 apply from이 너무 깊거나 파일이 너무 복잡해 더 읽지 않았습니다',
      tooMany: '개수 한도를 넘어 넘은 것(목록이 넘은 선언은 그 선언 전체)을 읽지 않았습니다',
      tooMuchWork:
        'Gradle 파일을 읽는 일이 너무 많아 여기서 읽기를 멈췄습니다. 그 앞에서 읽은 것은 씁니다',
      localDependency:
        '로컬 모듈·파일 의존성(project()·files()·fileTree)은 SandBot이 쓰지 않습니다',
      versionCatalogEntry: 'gradle/libs.versions.toml에서 찾지 못한 항목입니다'
    }
  },
  // 텔레메트리 탭(Driver Station 화면처럼)
  telemetry: {
    noRun: 'OpMode를 실행하면 Driver Station처럼 텔레메트리가 보입니다.',
    empty: '아직 받은 텔레메트리가 없습니다(telemetry.update()가 보낼 때 보입니다).',
    log: '텔레메트리 로그',
    sentAt: '보낸 가상 시간',
    // FTC Dashboard 텔레메트리(sendTelemetryPacket, Dashboard의 Telemetry 패널처럼 키마다 마지막 값)
    dashboard: 'FTC Dashboard',
    dashboardHint:
      'FTC Dashboard로 보낸 패킷(TelemetryPacket.put·addLine)입니다. 키마다 마지막 값을 보이고, clearTelemetry가 지웁니다. 필드 그림(fieldOverlay)은 씬 뷰 바닥에 그립니다.',
    dashboardEmpty: '받은 패킷에 값이 없습니다.',
    dashboardLog: 'Dashboard 로그'
  },
  // Config 탭(FTC Dashboard 설정 패널처럼 @Config·addConfigVariable 변수)
  config: {
    noRun:
      'OpMode를 실행하면 FTC Dashboard의 @Config 값이 여기에 보이고, 실행 중에 고칠 수 있습니다(Dashboard 설정 패널처럼).',
    empty: '이 실행에는 Dashboard 설정 변수가 없습니다(@Config 클래스나 addConfigVariable이 없음).',
    waiting:
      'Dashboard 설정 변수를 기다리는 중입니다(OpMode가 FTC Dashboard를 쓰지 않으면 오지 않습니다).',
    tree: 'Dashboard 설정 변수',
    revertHint:
      '실행 중 바꾼 값은 STOP하면 되돌아갑니다(다음 실행은 파일 값). 파일에 남기려면 [파일에 반영]을 누른 뒤 저장(Ctrl+S)하세요.',
    readOnlyHint: 'INIT·실행 중에만 고칠 수 있습니다. 마지막 값은 다음 INIT까지 보입니다.',
    hardware: '하드웨어(withHardwareRoot)',
    expand: '펼치기',
    collapse: '접기',
    changed: '이 실행이 시작할 때와 다른 값이 있습니다.',
    startValue: '(시작 {{value}})',
    startValueHint: '이 실행이 시작할 때의 값입니다.',
    sentHint: '보낸 값입니다. 다음 틱 경계에서 적용합니다(일시 정지 중이면 진행할 때).',
    invalidHint: '이 형식으로 받을 수 없는 값이라 보내지 않습니다.',
    tooLongHint: '글자가 {{max}}자를 넘어 보내지 않습니다.',
    apply: '파일에 반영',
    applyHint:
      '이 값을 {{file}}의 {{field}} 튜닝 값(저장하지 않은 변경)으로 옮깁니다. 저장(Ctrl+S)하면 Java 파일에 씁니다. 실행 취소할 수 있습니다.',
    applied: '반영함(저장하지 않음)',
    // [파일에 반영]을 쓸 수 없는 이유(play/dashConfigModel.ts ApplyBlock)
    applyBlocked: {
      noSource:
        '필드에서 읽는 변수가 아니라(addConfigVariable, 배열 원소 등) 파일에 반영할 수 없습니다.',
      notTeamCode: 'TeamCode의 Java 파일이 아닌 클래스의 값이라 파일에 반영할 수 없습니다.',
      loading: '{{file}}을(를) 읽는 중입니다.',
      missing:
        '{{file}}을(를) TeamCode에서 찾지 못해 반영할 수 없습니다(라이브러리 클래스일 수 있음).',
      readFailed: '{{file}}을(를) 읽지 못해 반영할 수 없습니다.',
      file: '{{file}}을(를) 고칠 수 없어(읽기 전용, 다른 인코딩, 생성 파일, \\u 이스케이프 등) 반영할 수 없습니다.',
      noField:
        '{{file}}에서 {{field}} 튜닝 값을 찾지 못했습니다(다른 파일의 상위 클래스 필드, 지운 필드 등).',
      typeChanged: '파일의 {{field}} 형식이 실행한 코드와 달라 반영할 수 없습니다.',
      value: '이 값은 그 형식의 Java 리터럴로 쓸 수 없습니다(NaN·무한대 등).',
      inFile: '이미 파일의 값과 같습니다.',
      applied: '이미 반영했습니다. 저장(Ctrl+S)하면 파일에 씁니다.',
      readOnly: '파일의 {{field}}: {{reason}}'
    }
  },
  // 장치 탭(장치 출력 표)
  devices: {
    noRun: 'OpMode를 실행하면 장치 출력(모터 출력, 서보 위치 등)이 보입니다.',
    noConfig: '하드웨어가 있는 로봇이 없어 장치 없이 실행했습니다.',
    empty: '아직 받은 장치 출력이 없습니다.',
    name: '이름',
    type: '종류',
    values: '출력',
    inputs: '센서 값',
    inputsHint:
      '시뮬레이터가 보낸 허브 원시 값(엔코더 틱, IMU 각 등)입니다. 팀 코드가 읽는 값은 SDK가 방향·단위를 적용한 값입니다.',
    selectHint: '누르면 {{name}}을(를) 고릅니다.',
    joints: '관절',
    jointName: '관절',
    jointType: '종류',
    jointValue: '값',
    jointsHint: '시뮬레이터가 보낸 관절 위치입니다(편집 자세가 0). 누르면 그 오브젝트를 고릅니다.',
    // 웹캠 입력 tags 요약(4d, play/deviceRows.ts): 원소 대신 id 목록
    tags: '태그 {{count}}장: {{ids}}',
    tagsNone: '태그 없음'
  },
  // 경기 탭·툴바 경기 단계 배지(6d-1): 경기 시계(START 기준)·예상 점수·사건. 점수는 Table 10-2, 해석이 갈리는 곳은 가정이다
  match: {
    phase: {
      pre: '시작 전',
      auto: 'AUTO',
      transition: '전환',
      teleop: 'TELEOP',
      ended: '종료'
    },
    judgingBadge: '판정 중',
    badgeTooltip: '경기 단계(START 기준). 예상 점수와 사건은 아래 패널의 경기 탭에서 봅니다.',
    judgingTooltip:
      'STOP 뒤 공과 HIVE가 모두 멈출 때까지 더 계산하는 중입니다(최대 10초). 점수는 그동안 바뀔 수 있습니다.',
    alliance: { red: '빨강', blue: '파랑' },
    penalty: { minor: 'MINOR FOUL', major: 'MAJOR FOUL' },
    timeLabel: '경기 시간',
    remaining: '이 구간 남은 시간 {{time}}',
    finalMinute: '마지막 1분',
    finalMinuteHint:
      'TELEOP 시계 기준 남은 시간이 60초 이하입니다. 이때부터는 NECTAR를 FLOWER에 넣어도 G410 위반이 아닙니다.',
    finalTag: '최종',
    judgingHint:
      'STOP 뒤 공과 HIVE가 모두 멈출 때까지 최대 10초(가상 시간) 더 계산합니다. 그동안 점수가 바뀔 수 있고, 끝나면 "최종"으로 바뀝니다.',
    estimated: '예상 점수',
    item: '항목',
    mine: '내 로봇',
    rows: {
      leave: 'LEAVE',
      park: 'PARK',
      tip: 'HIVE TIP',
      cell: 'CELL',
      flower: 'FLOWER',
      bottomNectar: 'Bottom NECTAR',
      garden: 'GARDEN',
      foul: '받은 페널티',
      total: '합계'
    },
    rowHints: {
      leave:
        'AUTO가 끝났을 때, START에 닿아 있던 둘레 벽에서 로봇이 떨어져 있으면 점수(Autonomous OpMode에서만).',
      park: '경기 구간이 끝났을 때 로봇이 자기 쪽 LOADING ZONE에 (일부라도) 겹쳐 있으면 점수.',
      tip: 'HIVE가 넘어갈 때마다 그 HIVE 색 얼라이언스 몫(가정: 공식 문장이 어느 쪽인지 분명하지 않습니다).',
      cell: 'TELEOP: 위로 향한 CELL 안의 공마다, 그 HIVE 색 얼라이언스 몫(가정). 개수는 지금 상태로 셉니다.',
      flower:
        'TELEOP: 가장 위 NECTAR의 색 얼라이언스가 소유한 FLOWER의 득점 부피 안 공(POLLEN·NECTAR)마다 득점. 부피 치수는 가정입니다.',
      bottomNectar:
        'TELEOP: FLOWER마다 득점 부피 안에서 가장 아래 NECTAR의 색 얼라이언스에 보너스(가정: 전체에서 가장 아래).',
      garden: 'TELEOP: GARDEN 안의 공마다 그 GARDEN 색 얼라이언스 몫(누가 넣었든).',
      foul: '상대 얼라이언스의 위반으로 받은 점수. 이 로봇이 낸 위반은 상대 칸에 들어갑니다.',
      total: '위 항목의 점수 합(받은 페널티 포함).'
    },
    count: '×{{count}}',
    flowerCount: '소유 {{owned}} · 공 {{count}}',
    given: '이 로봇이 낸 위반으로 {{alliance}} 얼라이언스가 받은 점수: {{points}}점',
    givenHint:
      '이 로봇의 얼라이언스가 낸 위반(G410 등)의 점수는 상대 얼라이언스의 "받은 페널티"로 들어가고 내 합계에는 들어가지 않습니다.',
    autonomousNote:
      'Autonomous OpMode 실행입니다. Table 10-2에서 CELL·FLOWER·Bottom NECTAR·GARDEN은 TELEOP 열에만 점수가 있어 개수만 보이고 0점입니다.',
    noBalls:
      '경기 요소(공)를 끄고 실행해 TIP·CELL·FLOWER·Bottom NECTAR·GARDEN은 세지 않습니다(LEAVE·PARK만 셉니다). 환경 설정 › 시뮬레이션이나 Field 인스펙터에서 켜세요(다음 INIT부터).',
    events: '사건',
    noEvents: '아직 사건이 없습니다.',
    help: '예상 점수입니다. 공식 판정은 사람이 합니다(CM 10.5). 해석이 갈리는 규칙(TIP·CELL의 득점 얼라이언스, FLOWER 득점 부피, "멈춤"의 기준 등)은 가정이고 docs/assumptions.md에 모아 두었습니다.',
    empty: {
      noRun: 'OpMode를 실행하면 경기 단계와 예상 점수가 여기에 보입니다.',
      unavailable:
        '이 실행은 점수를 세지 않았습니다(필드 시즌에 득점표가 없거나 하드웨어가 있는 로봇이 없음). BIOBUZZ 시즌에서 로봇을 둔 프로젝트를 실행하면 보입니다.',
      off: '점수·경기 시계를 끄고 실행했습니다. 환경 설정 › 시뮬레이션 › 경기에서 켜세요(다음 INIT부터).',
      waiting: '첫 경기 값을 기다리는 중입니다(START하면 경기 시계가 흐릅니다).',
      noData:
        '이 실행은 경기 값을 보내기 전에 끝났습니다(컴파일 오류이거나 INIT 도중에 멈췄을 수 있습니다). Console을 확인하세요.'
    }
  },
  hardware: {
    // 생성 코드 경로(메커니즘 그룹 1단계)
    javaPath: 'Java 필드',
    javaPathHint:
      'OpMode에서 이 장치를 쓰는 식입니다. robot은 하드웨어 클래스 변수입니다 ({{className}} robot = new {{className}}(hardwareMap);).',
    javaConstants: 'Java 상수',
    badge: '⚙ {{count}}',
    severity: {
      error: '하드웨어 오류',
      warning: '하드웨어 경고'
    },
    severityBelow: {
      error: '하위 오브젝트에 하드웨어 오류',
      warning: '하위 오브젝트에 하드웨어 경고'
    },
    add: '컴포넌트 추가…',
    remove: '제거',
    removeLabel: '{{name}} 제거',
    orphan: '로봇에 속하지 않은 오브젝트라 코드를 만들지 않습니다.',
    deviceName: '장치 이름',
    hub: '허브',
    hubs: {
      controlHub: 'Control Hub',
      expansionHub: 'Expansion Hub'
    },
    hubOff: '{{hub}} (꺼짐)',
    portKinds: {
      motor: '모터 포트',
      servo: '서보 포트',
      digital: '디지털 포트',
      analog: '아날로그 포트',
      i2c: 'I2C 버스',
      encoder: '엔코더 포트',
      usb: '연결'
    },
    portUsedBy: '{{port}} · {{names}}',
    usb: 'Control Hub USB 포트',
    objectNone: '(없음)',
    objectMissing: '(찾을 수 없는 오브젝트)',
    // 시뮬레이터 전용 속성(생성 코드와 관계없음)
    simulationOnly: '시뮬레이터 전용 설정입니다(생성 코드·구성 XML에는 쓰지 않습니다).',
    gearboxModelDefault: '모델 기본',
    gearboxReset: '모델 기본으로',
    gearboxResetHint: '모터 종류의 SDK 감속비로 되돌립니다.',
    gearboxResetHintJoint:
      '모터 종류의 데이터시트 감속비(관절 시뮬레이션이 쓰는 실제 값)로 되돌립니다.',
    // 바퀴(시뮬레이터 설정, Unity WheelCollider처럼 바퀴 파트에 붙인다)
    wheel: {
      addGroup: '시뮬레이션',
      addOption: '바퀴',
      title: '바퀴',
      kind: '종류',
      kinds: {
        mecanum: '메카넘',
        omni: '옴니',
        traction: '일반 (그립)'
      },
      diameter: '지름',
      fitSize: '파트 크기로',
      fitSizeHint:
        '이 오브젝트(그룹이면 하위 파트) 경계 상자의 높이(로봇 위아래 크기)를 지름으로 씁니다. 바퀴 축은 수평이라 바퀴가 어느 쪽을 향해도(X 드라이브의 45° 옴니 등) 높이가 지름입니다.',
      fitSizeNone: '형상이 없어 크기를 잴 수 없습니다.',
      motor: '구동 모터',
      motorNone: '(없음: 따라 구르기만)',
      motorMissing: '(찾을 수 없는 모터)',
      gearRatio: '외부 감속비',
      gearRatioHint: '모터 출력축에서 바퀴까지의 감속비입니다(직결이면 1).',
      angle: '굴림 방향 (°)',
      angleHint:
        '바퀴가 앞으로 구를 때 미는 방향입니다. 로봇 앞(+X)이 0°, 반시계가 +입니다. CAD 파트의 회전과 관계없습니다.',
      rollers: '롤러',
      rollerOptions: {
        auto: '자동',
        flbr: '앞왼·뒤오른형',
        frbl: '앞오른·뒤왼형'
      },
      rollersAuto: '자동 ({{type}})',
      rollersHint:
        '위에서 볼 때 롤러가 X를 이루는 표준 배치에서 앞왼쪽·뒤오른쪽 자리의 바퀴가 앞왼·뒤오른형입니다. 자동은 메카넘 바퀴들의 중심에 대한 사분면으로 정합니다.',
      topSpeed: '최고 속도 ≈ {{speed}} {{unit}}/s (무부하, {{volts}} V)',
      topSpeedNoMotor: '구동 모터를 고르면 최고 속도를 보입니다.',
      // 3c: 타일 마찰(Unity WheelCollider Friction 자리)과 계산값
      friction: '마찰 계수',
      frictionDefault: '종류 기본 ({{value}})',
      frictionHint:
        '잠근 바퀴를 필드 타일에서 끌 때의 마찰 계수(제조사 표기 CoF)입니다. 바퀴가 미끄러질 때 로봇 가속은 약 μ·g입니다. 메카넘은 시뮬레이터가 롤러 축 계수(√2·μ에서 롤러 저항 몫을 뺀 값)로 바꿔, 잠근 바퀴를 끌 때의 겉보기 계수가 이 값과 같게 합니다. 비우면 종류 기본값(측정 없는 가정)을 씁니다.',
      wheelMass: '바퀴 질량 {{mass}} · 회전 관성 {{inertia}} kg·m²',
      wheelMassDefault: '바퀴 질량 {{mass}}(종류 기본, 질량 모름) · 회전 관성 {{inertia}} kg·m²',
      wheelMassDefaultHint:
        '질량 모델이 이 바퀴의 질량을 알지 못해(형상을 읽는 중이거나 읽지 못함, 표면 메시, 형상 없는 그룹, 하위 하드웨어를 빼면 남는 것이 없음) 종류 기본 질량으로 회전 관성을 계산합니다. 질량 카드에서 질량을 넣을 수 있습니다.',
      wheelMassClipped:
        '바퀴 질량 {{mass}}(질량 모델 값 {{model}}에서 자름) · 회전 관성 {{inertia}} kg·m²',
      wheelMassClippedHint:
        '이 바퀴 하위의 질량이 바퀴 하나로 보기에 너무 크거나 작아서 회전 관성에는 {{min}}–{{max}}로 자른 값을 씁니다. 바퀴 컴포넌트는 바퀴 파트(또는 바퀴만 묶은 그룹)에 붙이세요.',
      staticLoad: '정지 하중 ≈ {{load}} N · 견인 한계 ≈ {{limit}} N',
      staticLoadUnknown: '로봇 질량을 계산하면 정지 하중을 보입니다.',
      frictionRejected: '{{min}}–{{max}} 사이의 마찰 계수를 넣으세요. 비우면 종류 기본값을 씁니다.',
      motorMissingWarning:
        '구동 모터를 이 로봇에서 찾을 수 없습니다(지웠거나 다른 로봇의 모터). 실행할 때 이 바퀴는 굴리지 않습니다.',
      rollersAmbiguousWarning:
        '위치로 롤러 형을 정할 수 없어(메카넘 바퀴들의 중심선 위이거나 굴림 방향이 앞뒤가 아님) 앞왼·뒤오른형으로 둡니다. 롤러를 직접 고르세요.',
      orphan: '로봇에 속하지 않은 오브젝트라 시뮬레이터가 쓰지 않습니다.',
      hint: '바퀴는 시뮬레이터 설정입니다. 생성 코드·구성 XML과 관계없고, 위치는 이 오브젝트(그룹이면 하위 파트들의 중심)에서 정합니다. 구동 모터의 방향(인스펙터)은 +power면 이 바퀴가 앞으로 구르는 방향으로 봅니다.'
    },
    // 로봇 카드의 구동계 요약
    drivetrain: {
      title: '구동계 (시뮬레이터)',
      summary: '바퀴 {{count}}개 · {{kinds}}',
      kindCount: '{{kind}} {{count}}',
      traction: '앞 방향 견인 한계 가속 ≈ {{accel}} {{unit}}/s² ({{g}} g)',
      tractionHint:
        '모든 바퀴가 미끄러질 때 바닥이 로봇 앞(+X)으로 줄 수 있는 힘 ÷ 로봇 질량입니다. 구동하는 바퀴마다 정지 하중과 마찰 계수, 굴림 방향·롤러(메카넘·옴니)를 따집니다. X 드라이브처럼 비스듬히 구르는 바퀴는 앞으로 덜 밀고(옴니는 롤러 저항이 거슬러 더 줄어듭니다), 옆으로 구르는 바퀴(H 드라이브)는 앞으로 밀지 못합니다.',
      topSpeed: '최고 속도 ≈ {{speed}} {{unit}}/s (무부하, {{volts}} V)',
      topSpeedRange: '최고 속도 ≈ {{min}}–{{max}} {{unit}}/s (바퀴마다 다름, 무부하, {{volts}} V)',
      none: '바퀴가 없습니다. 바퀴 파트에 [컴포넌트 추가 → 바퀴]를 붙이면 실행할 때 로봇이 움직입니다.'
    },
    categories: {
      actuator: '구동 장치',
      sensor: '센서',
      imu: 'IMU',
      odometry: '오도메트리',
      vision: '비전',
      other: '기타'
    },
    types: {
      motor: 'DC 모터',
      servo: '서보',
      crServo: '연속 회전 서보',
      sparkMini: 'REV SPARK Mini',
      imu: '허브 내장 IMU',
      distanceSensor: '거리 센서 (REV 2m)',
      colorSensor: '컬러 센서 (REV V3)',
      touchSensor: '터치 센서 (REV)',
      digitalDevice: '디지털 장치',
      analogInput: '아날로그 입력',
      led: 'LED',
      blinkin: 'REV Blinkin LED 드라이버',
      webcam: '웹캠',
      limelight: 'Limelight 3A',
      huskyLens: 'HuskyLens',
      pinpoint: 'goBILDA Pinpoint',
      otos: 'SparkFun OTOS',
      octoQuad: 'OctoQuad',
      deadWheel: '데드휠 (오도메트리 포드)'
    },
    props: {
      motorModel: '모터 종류',
      direction: '방향',
      runMode: '런 모드',
      zeroPowerBehavior: '0 출력 동작',
      pulseRange: '펄스 범위',
      scaleMin: '범위 최소',
      scaleMax: '범위 최대',
      chip: 'IMU 칩',
      logoFacing: '로고 방향',
      usbFacing: 'USB 방향',
      gain: '게인',
      mode: '모드',
      serialNumber: '시리얼',
      podType: '포드 종류',
      xPod: 'X 포드 파트',
      yPod: 'Y 포드 파트',
      xDirection: 'X 엔코더',
      yDirection: 'Y 엔코더',
      mountingAngle: '장착 각도 (°)',
      linearScalar: '거리 보정',
      angularScalar: '각도 보정',
      measures: '측정 방향',
      reversed: '엔코더 반전',
      gearbox: '기어박스 감속비',
      podDiameter: '포드 바퀴 지름',
      podCpr: '엔코더 CPR',
      stallTorque: '정지 토크 (N·m, 0 = 데이터시트)',
      freeSpeed: '무부하 속도 (rpm, 0 = 데이터시트)',
      servoModel: '서보 모델',
      limitJoint: '리밋 스위치 관절',
      limitAt: '눌리는 끝',
      limitDistance: '눌리는 거리',
      limitAngle: '눌리는 각도',
      // 거리·컬러 센서 조준(4c). rowLabel이 " (°)"를 붙인다
      aimYaw: '조준 방향',
      aimPitch: '조준 높이각(위 +)',
      // 웹캠(4d). cameraModel은 선택칸, aimRoll은 rowLabel이 " (°)"를 붙인다
      cameraModel: '카메라 모델',
      aimRoll: '롤(뒤에서 볼 때 시계 방향 +)'
    },
    // 속성 칸의 도움말(catalog의 hint)
    propHints: {
      stallTorque:
        '시뮬레이터가 이 모터(바퀴·관절·인테이크 등)의 토크에 쓰는 값입니다. 0이면 모델·감속비의 데이터시트 값이고, 잰 값으로 덮어씁니다. 생성 코드는 쓰지 않습니다.',
      freeSpeed:
        '시뮬레이터가 이 모터(바퀴·관절·인테이크 등)의 속도에 쓰는 값입니다. 0이면 모델·감속비의 데이터시트 값이고, 잰 값으로 덮어씁니다. 생성 코드는 쓰지 않습니다.',
      limitDistance:
        '연결한 직선 관절이 고른 끝에서 이 거리 안이면 눌립니다. 0이면 기본값 2 mm입니다.',
      limitAngle: '연결한 회전 관절이 고른 끝에서 이 각도 안이면 눌립니다. 0이면 기본값 1°입니다.',
      aimYaw:
        '로봇 앞(+X)에서 반시계 +입니다. 로봇 좌표 기준이고 CAD 파트 회전과 관계없습니다. 위·아래를 볼 때는 요가 값을 거의 바꾸지 않습니다.',
      aimPitch:
        '수평에서 위가 +이고 아래를 보면 −90°입니다(Transform 회전 Y와 부호가 반대). 로봇 좌표 기준입니다.',
      // 웹캠(4d). webcam의 aimYaw·aimPitch는 위 4c 키를 같이 쓴다
      cameraModel:
        '시뮬레이터가 쓰는 렌즈(SDK 내장 보정 값)와 SDK가 찾는 보정의 카메라입니다. 실제 웹캠과 같은 모델을 고르세요. 목록은 SDK에 내장 보정이 있는 카메라뿐입니다.',
      aimRoll:
        '광축 둘레 회전입니다. 카메라를 뒤에서 볼 때 시계 방향이 +이고, 영상은 반대로 돕니다. 로봇 좌표 기준입니다.'
    },
    // 실행 중인 로봇의 조준 칸 배지(inspector.running) 도움말
    aimRunningHint: '다음 INIT부터 적용됩니다.',
    // 거리·컬러 센서 카드의 편집 자세 값 줄(4c, editor/hardware/sensorReading.ts)
    sensorReading: {
      distance: '편집 자세 값: {{value}} ({{surface}})',
      distanceOut: '편집 자세 값: 범위 밖(getDistance가 {{max}}를 돌려줌)',
      distanceWeak: '편집 자세 값: 신호 약함(반사율 {{reflectance}}, 최대 {{maxRange}})',
      color:
        'red {{r}} · green {{g}} · blue {{b}} · 정규화(게인 {{gain}}) {{nr}}·{{ng}}·{{nb}} · alpha {{alpha}}',
      colorDistance: 'getDistance {{distance}} (실제 {{actual}}, {{surface}})',
      colorNothing: '물체 없음: 축이 닿는 면이 없어 배경 값이고 getDistance는 상한입니다.',
      hint: "고른 시즌 필드에서 편집 자세(관절 0)로 시뮬레이터와 같은 계산을 한 값입니다. 잡음·칩 측정 주기는 넣지 않습니다. 실행 중 값은 장치 탭에 있습니다(칩 원래 값). 개인 설정의 경기 요소가 켜져 있고 시즌에 공이 있으면 시작 배치와 프리로드(Preload Slot, 없으면 자동 배치) 공이 보이고, 위로 향한 CELL의 NECTAR는 HIVE 시작 상태 설정을 따릅니다. FLOWER 안의 공은 FLOWER 상자에 가려 보이지 않습니다. 공의 반사율은 실측하지 않은 가정값입니다. 다른 로봇과 자기 로봇의 몸체는 보지 않습니다. Field 요소를 숨겨도 센서는 구조물과 공을 봅니다. 'none' 시즌의 벽은 레일과 투명판으로 계산합니다. getDistance는 표면 반사율에 따라 실제 거리와 다릅니다(REV 맞춤은 흰 카드).",
      // 광선이 맞은 면(field/fieldLabels.ts sensorSurfaceLabel)
      surfaces: {
        floor: '바닥 타일',
        tape: '{{alliance}} {{name}}',
        rail: '{{wall}} 레일',
        panel: '{{wall}} 투명판',
        // 경기 요소 공(6c, ballRays.ts SurfaceRef 'ball')
        balls: {
          pollen: 'POLLEN',
          nectarRed: '빨강 NECTAR',
          nectarBlue: '파랑 NECTAR'
        },
        alliances: {
          red: '빨강',
          blue: '파랑'
        }
      },
      // 값 줄 끝의 경고(여럿이면 이 순서)
      tails: {
        onRobot: '로봇·CAD 루트에 붙어 있어 피벗에서 잽니다. 센서 파트에 붙이세요.',
        pivotLoading: '형상을 읽는 중이라 피벗에서 잽니다.',
        pivot: '형상이 없어 하우징 앞면 대신 피벗에서 잽니다.',
        farHousing:
          '하우징 앞면이 피벗에서 {{distance}} 떨어져 있습니다. 센서보다 큰 그룹에 붙였는지 확인하세요.',
        belowFloor: '센서 앞면이 바닥 아래에 있습니다.',
        outsideField: '센서 앞면이 필드 벽 밖에 있습니다.',
        selfHit:
          '자기 로봇의 {{part}}이(가) {{distance}} 앞에서 광선을 가립니다(시뮬레이터는 자기 로봇을 보지 않습니다).',
        selfHitPartial:
          '원뿔 가장자리가 자기 로봇에 걸립니다(시뮬레이터는 자기 로봇을 보지 않습니다).'
      },
      // 세계 설명에서 빠진 센서(play/worldSensors.ts sensorExclusions): 값 대신 이 줄만
      excluded: {
        emptyName: '시뮬레이터에서 빠짐: 장치 이름이 비었습니다.',
        duplicateName: '시뮬레이터에서 빠짐: 장치 이름이 다른 장치와 겹칩니다.',
        tooMany: '시뮬레이터에서 빠짐: 이 종류의 센서 수가 시뮬레이터 한도를 넘었습니다.',
        outsideRobot: '시뮬레이터에서 빠짐: 로봇 밖에 있습니다.'
      }
    },
    // 웹캠 카드의 편집 자세 줄(4d, editor/hardware/cameraReading.ts): VisionPortal 기본 640×480·데시메이션 3
    cameraReading: {
      lens: '렌즈 640×480: fx {{fx}} · cx {{cx}} · cy {{cy}} ({{source}})',
      // 렌즈 값의 출처(cameraData.ts TrueIntrinsics.source). 뒤의 둘은 SDK가 대체값 578.272를 쓴다
      sources: {
        exact: '내장 보정 그대로',
        scaled: '{{from}} 보정을 줄임(SDK도 같음)',
        heightRatio: '{{from}} 보정에서 높이 비로 추정(SDK는 578.272를 씀)',
        crop: '{{from}} 보정을 잘라 추정(SDK는 578.272를 씀)'
      },
      // tags: 묶음별 "RED AUDIENCE 34·35·36·37"
      visible: '보이는 태그: {{tags}}',
      none: '보이는 태그 없음',
      // 놓친 이유가 가림·작음·스침인 태그 수(꼬리, 0이 아닌 것만 rejectedParts를 ", "로 이어 list에)
      rejected: '({{list}})',
      rejectedParts: {
        occluded: '가려짐 {{count}}',
        tooSmall: '작음 {{count}}',
        grazing: '스침 {{count}}'
      },
      hint: 'VisionPortal 기본(640×480, 데시메이션 3)으로 편집 자세에서 보이는 태그입니다. BIOBUZZ 태그는 바닥 위 0.9–1.3 m의 HIVE CELL 아래면에서 60° 아래를 봅니다. 개인 설정의 경기 요소가 켜져 있고 시즌에 공이 있으면 시작 배치와 프리로드(Preload Slot, 없으면 자동 배치) 공이 태그를 가립니다(위로 향한 CELL의 NECTAR는 HIVE 시작 상태 설정을 따릅니다). FLOWER 안의 공은 가리지 않습니다. 다른 로봇과 자기 로봇의 몸체는 가리지 않습니다.',
      // 줄 끝의 경고(여럿이면 이 순서)
      tails: {
        onRobot: '로봇·CAD 루트에 붙어 있어 피벗을 렌즈로 씁니다. 웹캠 파트에 붙이세요.',
        pivot: '형상이 없거나 읽는 중이라 하우징 앞면 대신 피벗을 렌즈로 씁니다.',
        farHousing:
          '렌즈(하우징 앞면)가 피벗에서 {{distance}} 떨어져 있습니다. 웹캠보다 큰 그룹에 붙였는지 확인하세요.',
        selfHit:
          '자기 로봇의 {{part}}이(가) 시야 가운데를 가립니다(시뮬레이터는 자기 로봇을 보지 않습니다).',
        selfHitPartial:
          '시야 가장자리가 자기 로봇에 걸립니다(시뮬레이터는 자기 로봇을 보지 않습니다).',
        notConfigured: '시리얼이 없어 구성 XML에 들어가지 않으므로 시뮬레이터에서 빠집니다.'
      },
      // 세계 설명에서 빠진 웹캠(play/worldCameras.ts cameraExclusions): 값 대신 이 줄만
      excluded: {
        emptyName: '시뮬레이터에서 빠짐: 장치 이름이 비었습니다.',
        duplicateName: '시뮬레이터에서 빠짐: 장치 이름이 다른 장치와 겹칩니다.',
        tooMany: '시뮬레이터에서 빠짐: 웹캠 수가 시뮬레이터 한도를 넘었습니다.',
        outsideRobot: '시뮬레이터에서 빠짐: 로봇 밖에 있습니다.',
        notConfigured: '시뮬레이터에서 빠짐: 시리얼이 없어 구성 XML에 들어가지 않습니다.'
      }
    },
    options: {
      motorModel: {
        goBilda5202: 'goBILDA 5202/5203/5204',
        goBilda5201: 'goBILDA 5201',
        revHdHex20: 'REV HD Hex 20:1',
        revHdHex40: 'REV HD Hex 40:1',
        revUltraPlanetary: 'REV UltraPlanetary',
        revCoreHex: 'REV Core Hex',
        neverest20: 'NeveRest 20',
        neverest40: 'NeveRest 40',
        neverest60: 'NeveRest 60',
        tetrix: 'TETRIX',
        matrix12v: 'MATRIX 12V',
        studicaMaverick: 'Studica Maverick',
        unspecified: '지정 안 함 (일반 모터)'
      },
      direction: {
        forward: '정방향 (FORWARD)',
        reverse: '역방향 (REVERSE)'
      },
      runMode: {
        withoutEncoder: '엔코더 없이',
        usingEncoder: '엔코더 사용',
        resetThenUsingEncoder: '엔코더 초기화 후 사용'
      },
      zeroPowerBehavior: {
        brake: '브레이크 (BRAKE)',
        float: '자유 회전 (FLOAT)'
      },
      pulseRange: {
        standard: '표준 (600–2400 µs)',
        fullRange: '전체 (500–2500 µs)'
      },
      chip: {
        bhi260ap: 'BHI260AP (2022년 9월 이후 Control Hub)',
        bno055: 'BNO055 (이전 허브)'
      },
      hubDirection: {
        up: '위',
        down: '아래',
        forward: '앞',
        backward: '뒤',
        left: '왼쪽',
        right: '오른쪽'
      },
      mode: {
        input: '입력',
        output: '출력'
      },
      podType: {
        fourBar: '4-Bar 포드',
        swingarm: '스윙암 포드',
        revThroughBore: 'REV Through Bore (8192 CPR)',
        custom: '직접 입력'
      },
      encoderDirection: {
        forward: '정방향',
        reversed: '역방향'
      },
      measures: {
        forward: '앞뒤 (평행 포드)',
        strafe: '좌우 (수직 포드)'
      },
      reversed: {
        no: '아니오',
        yes: '예'
      },
      servoModel: {
        gobildaTorque: 'goBILDA 2000 Torque (25-2)',
        gobildaSpeed: 'goBILDA 2000 Speed (25-3)',
        gobildaSuperSpeed: 'goBILDA 2000 Super Speed (25-4)',
        axonMax: 'Axon MAX',
        axonMini: 'Axon MINI',
        axonMicro: 'Axon MICRO',
        revSmartServo: 'REV Smart Robot Servo'
      },
      limitAt: {
        lower: '아래 한계',
        upper: '위 한계'
      },
      cameraModel: {
        logitechC920: 'Logitech C920',
        logitechC270: 'Logitech C270',
        logitechC310: 'Logitech C310',
        lifecamHd3000: 'Microsoft LifeCam HD-3000',
        gobilda3122: 'goBILDA USB Camera (3122-0003-0001)'
      }
    },
    hints: {
      imu: '허브의 REV 로고와 USB 포트가 로봇의 어느 쪽을 향하는지 고릅니다. 씬에서 보라 화살표는 로고 방향, 주황 화살표는 USB 방향입니다.',
      webcam:
        'Driver Station의 Configure Robot에서 스캔하면 보이는 USB 시리얼을 넣으세요. 비어 있으면 구성 XML에 넣지 않습니다.',
      limelight:
        'Driver Station 스캔으로 확인한 시리얼을 EthernetOverUsb:<인터페이스>:<IP> 형식으로 넣으세요.',
      pinpoint:
        'X 포드는 앞뒤, Y 포드는 좌우 이동을 잽니다. 오프셋은 고른 파트의 위치로 계산합니다.',
      otos: '오프셋 위치는 이 파트의 위치로 계산합니다. 방향은 센서 화살표가 로봇 앞에서 돌아간 각도(장착 각도, 반시계 +)로 정합니다.',
      deadWheel:
        '위치는 이 파트에서 계산합니다. 같은 번호 모터 포트에 모터가 있으면 그 모터 이름으로 엔코더를 읽습니다.'
    },
    derived: {
      // 생성 상수와 같은 코드 단위·글자(프로젝트 설정)
      pinpoint: '오프셋: X {{x}} {{unit}}, Y {{y}} {{unit}}',
      otos: '오프셋: X {{x}} {{unit}}, Y {{y}} {{unit}}, H {{h}}{{angleUnit}}',
      deadWheel: '위치: X {{x}} {{unit}}, Y {{y}} {{unit}}',
      motorOutput: '출력축 {{rpm}} RPM (무부하, 12 V) · {{ticks}} 틱/회전',
      // 데이터시트 실제 감속비가 SDK 감속비(엔코더 틱)와 다를 때(UltraPlanetary·Core Hex 모델 기본 등)
      motorOutputRatio:
        '출력축 {{rpm}} RPM (무부하, 12 V) · {{ticks}} 틱/회전 · 토크·속도는 실제 감속비 {{ratio}}:1',
      jointMotorOutput:
        '관절: 출력축 {{rpm}} RPM (무부하, 12 V) · {{ticks}} 틱/회전 · 실제 감속비 {{ratio}}:1',
      deadWheelPod: '포드 해상도: {{ticks}} 틱/mm',
      // 웹캠(4d): SDK setCameraPose 값(렌즈 = 하우징 앞면, hardware/mounting.ts sdkCameraPose)
      webcam:
        'setCameraPose: Position(INCH, {{x}}, {{y}}, {{z}}) · YawPitchRollAngles(DEGREES, {{yaw}}, {{pitch}}, {{roll}})'
    },
    // 계산값 줄의 도움말
    derivedHints: {
      webcam:
        'AprilTagProcessor.Builder.setCameraPose에 넣을 값입니다(SDK 로봇 좌표: X 오른쪽, Y 앞, Z 위). 로봇 중심 바닥이 원점입니다.'
    },
    robot: {
      title: '로봇 하드웨어',
      className: '클래스 이름',
      configName: '구성 이름',
      expansionHub: 'Expansion Hub',
      expansionHubEnabled: '사용',
      address: '주소',
      noComponents:
        '파트에 하드웨어 컴포넌트를 붙이면, 저장할 때 TeamCode에 하드웨어 클래스와 로봇 구성 XML을 만듭니다.',
      files: '생성 파일 (TeamCode)',
      usage: 'OpMode에서 쓰는 법',
      componentCount: '컴포넌트 {{count}}개',
      issues: '문제 ({{count}})'
    },
    generation: {
      notSaved: '저장(Ctrl+S)하면 생성합니다.',
      blocked:
        '마지막 저장: 프로젝트에 하드웨어 오류가 {{count}}개 있어 아무 파일도 만들지 않았습니다.',
      failed: '마지막 저장: 파일을 쓰지 못했습니다 ({{detail}}).',
      noTeamCode: '마지막 저장: TeamCode 폴더가 없습니다.',
      deleted: '마지막 저장에서 지운 이전 생성 파일: {{files}}',
      fileStates: {
        written: '저장함',
        unchanged: '변경 없음',
        skipped: '직접 만든 파일이 있어 건너뜀',
        modified: '고친 파일이라 덮어쓰지 않음',
        missing: '아직 만들지 않음'
      }
    },
    issues: {
      emptyName: '장치 이름이 비어 있습니다.',
      nameWhitespace:
        '"{{name}}" 앞뒤에 공백이 있습니다. Driver Station 이름과 맞지 않을 수 있습니다.',
      duplicateName: '장치 이름 "{{name}}"이(가) 겹칩니다.',
      fieldNameCollision: '{{names}}이(가) 같은 Java 필드 {{field}}이(가) 됩니다.',
      portOutOfRange: '{{name}}: 포트 {{port}}은(는) 범위(0–{{max}}) 밖입니다.',
      portConflict: '포트 {{port}}을(를) {{names}}이(가) 같이 씁니다.',
      i2cAddressConflict: 'I2C 버스 {{bus}}에서 {{names}}의 주소가 겹칩니다. 다른 버스에 다세요.',
      imuOrientationInvalid: '{{name}}: 로고 방향과 USB 방향은 서로 수직이어야 합니다.',
      touchSensorEvenChannel:
        '{{name}}: REV 터치 센서는 홀수 디지털 채널(1, 3, 5, 7)에서 동작합니다.',
      encoderMotorConflict:
        '{{name}}: 같은 포트 {{port}}의 모터 {{motor}}이(가) 엔코더를 씁니다. 그 모터의 런 모드를 "엔코더 없이"로 바꾸세요.',
      deadWheelSlowPort:
        '{{name}}: 엔코더 포트 {{port}}은(는) 빠른 회전에서 값을 놓칠 수 있습니다. 앞뒤 포드는 0번이나 3번에 다세요.',
      expansionHubDisabled:
        '{{name}}이(가) 꺼진 Expansion Hub에 있습니다. 로봇 하드웨어에서 Expansion Hub를 켜세요.',
      serialMissing:
        '{{name}}: 시리얼이 없어 구성 XML에 넣지 않고, 하드웨어 클래스의 이 필드는 null이 됩니다.',
      limelightSerialInvalid:
        '{{name}}: 시리얼이 EthernetOverUsb:<인터페이스>:<IP> 형식이 아닙니다.',
      pinpointPodMissing:
        '{{name}}: 이 로봇의 X·Y 포드 파트를 고르세요. 고르기 전에는 오프셋을 0으로 만듭니다.',
      orphanComponent: '{{name}}: 로봇에 속하지 않은 오브젝트에 붙어 있어 코드를 만들지 않습니다.',
      invalidClassName: '"{{className}}"은(는) Java 클래스 이름으로 쓸 수 없습니다.',
      duplicateClassName: '다른 로봇과 생성 파일 이름이 겹칩니다 ({{className}}).',
      emptyConfigName: '로봇 구성 이름이 비어 있습니다.',
      duplicateConfigName: '다른 로봇과 구성 이름 "{{configName}}"이(가) 겹칩니다.',
      expansionHubAddressReserved:
        'Expansion Hub 주소 {{address}}은(는) SDK가 시스템용으로 남겨 둔 범위입니다(보통 1–10). 허브의 실제 주소와 같은지 확인하세요.',
      servoScaleInvalid:
        '{{name}}: 범위 최소가 범위 최대보다 작아야 합니다. 서보를 반대로 돌리려면 방향을 바꾸세요.',
      imuChipHub: '{{name}}: Expansion Hub의 내장 IMU는 BNO055입니다. IMU 칩을 BNO055로 바꾸세요.',
      constantNameCollision:
        '{{names}}이(가) 같은 상수 {{constant}}을(를) 만듭니다. 이름을 바꾸세요.',
      expansionHubAddressInvalid:
        'Expansion Hub 주소 {{address}}은(는) 쓸 수 없습니다 (1–254, 173 제외).',
      invalidGroupName:
        '그룹 "{{name}}": "{{className}}"은(는) Java 클래스 이름으로 쓸 수 없습니다. 하이어라키의 그룹 이름이 생성 코드의 클래스 이름이 되므로 영문 대문자로 시작하고 영문·숫자만 쓰세요. 이름을 그대로 두려면 그룹 인스펙터에서 "Java 클래스 이름"을 정하세요.',
      reservedGroupName:
        '그룹 "{{name}}": 클래스 이름 {{className}}은(는) 생성 코드가 쓰는 Java 타입과 같아 쓸 수 없습니다. 다른 이름을 쓰세요.',
      duplicateGroupClass:
        '{{names}}: Java 클래스 이름 {{className}}이(가) 겹칩니다. 같은 클래스 안의 그룹은 대소문자만 달라서는 안 되고, 그룹을 감싸는 클래스(로봇 클래스 포함)와 같은 이름도 쓸 수 없습니다.',
      reservedFileName:
        '클래스 이름 {{className}}은(는) Windows의 장치 이름이라 파일 이름({{className}}.java)으로 쓸 수 없습니다. 다른 이름을 쓰세요.'
    }
  },
  // 질량(시뮬레이터 설정, editor/mass). 질량 숫자는 표시 단위(formatMass)로 바꿔 넣는다.
  mass: {
    addOption: '질량',
    title: '질량',
    orphan: '로봇에 속하지 않은 오브젝트라 로봇 질량에 들어가지 않습니다.',
    material: '재질',
    materialHint:
      '이 오브젝트와 하위 파트의 재질입니다. 하위가 다시 정하면 그것을 씁니다. 비우면 위 오브젝트의 재질, 이름 규칙(나사·베어링 등), 로봇 기본 재질 순으로 정합니다.',
    materialGroups: {
      stock: '재료',
      printed: '3D 출력'
    },
    materials: {
      aluminum6061: '알루미늄 6061',
      aluminum7075: '알루미늄 7075',
      steel: '강철',
      stainless: '스테인리스강',
      brass: '황동',
      polycarbonate: '폴리카보네이트',
      acetal: '아세탈 (POM)',
      hdpe: 'HDPE',
      nylon: '나일론',
      carbonFiber: '탄소섬유',
      plywood: '합판',
      rubber: '고무',
      foam: '폼',
      pla: 'PLA',
      petg: 'PETG',
      abs: 'ABS',
      tpu: 'TPU'
    },
    inheritObject: '상속: {{material}} ({{owner}})',
    inheritRobot: '상속: {{material}} (로봇 기본)',
    inheritBuiltIn: '상속: {{material}} (기본)',
    inheritNameRule: '상속: 이름 규칙 ‘{{rule}}’',
    infill: '채움률 (%)',
    infillHint:
      '슬라이서의 채움률입니다. 벽과 위아래 면(약 1.1 mm)은 꽉 찬 것으로 보고, 그 안쪽에만 채움률을 씁니다. 하위 파트로 물려줍니다.',
    infillInherited: '상속 {{percent}}',
    infillDefault: '기본 {{percent}}',
    override: '질량 직접 입력',
    overrideHint:
      '이 오브젝트 하위 전체의 질량입니다(저울에 단 서브어셈블리, 데이터시트 값). 하위 형상의 부피 비율로 나눠 놓습니다. 비우면 추정합니다.',
    overridePlaceholder: '추정 {{mass}}',
    massInputHint:
      '단위를 붙여 입력할 수 있습니다 (예: 437g, 1.2kg, 3lb, 8oz). 단위가 없으면 {{unit}}입니다.',
    massInputRejected:
      '받지 않은 값이라 바꾸지 않았습니다. 0보다 크고 {{max}} 이하인 질량을 넣으세요(단위가 없으면 {{unit}}). Esc로 되돌립니다.',
    infillRejected:
      '받지 않은 값이라 바꾸지 않았습니다. 0–100 사이의 채움률(%)을 넣으세요. Esc로 되돌립니다.',
    centerOfMass: '무게중심',
    centerOfMassAuto: '자동',
    centerOfMassUnused:
      '이 무게중심은 지금 쓰이지 않습니다. 질량을 직접 입력했거나 이 오브젝트에 데이터시트 질량이 있을 때만 씁니다.',
    centerOfMassHint:
      '직접 입력한 질량(또는 데이터시트 질량)의 무게중심입니다. 이 오브젝트 기준(로컬) 값이고, 자동이면 하위 형상의 무게중심입니다.',
    result: '결과: {{mass}} · {{source}}',
    resultNone: '아직 계산한 질량이 없습니다.',
    scaledTag: '(저울 무게에 맞춤)',
    loadingTag: '(형상을 읽는 중, 일부만 셈)',
    massLoading: '—',
    resultCenterRobot: '무게중심 (로봇 기준)',
    resultCenterField: '무게중심 (필드 기준)',
    resultCenterHint: '이 오브젝트 하위 전체의 무게중심입니다. 계산한 값이라 고칠 수 없습니다.',
    hint: '질량은 시뮬레이터 설정입니다. 생성 코드·구성 XML과 관계없고, 씬 뷰에 이 오브젝트의 무게중심(작은 흰 점)과 로봇의 무게중심(청록 십자)을 보입니다.',
    estimateLine: '질량(추정) {{mass}} · {{source}}',
    estimateHint: '누르면 질량 카드를 붙여 재질·질량을 정할 수 있습니다.',
    source: {
      from: '{{text}} ({{owner}})',
      override: '직접 입력',
      cots: '데이터시트: {{product}}',
      ratio: '{{product}} {{ratio}}:1',
      cartridges: '{{product}} (카트리지 {{count}}개)',
      material: '재질: {{material}}',
      nameRule: '이름 규칙: ‘{{rule}}’',
      nameRuleMaterial: '이름 규칙: ‘{{rule}}’ → {{material}}',
      nameRuleZero: '이름 규칙: ‘{{rule}}’ (질량 없음)',
      robotDefault: '로봇 기본 재질: {{material}}',
      defaultMass: '기본값 (질량 정보 없음)',
      none: '질량 없음 (형상 없음 또는 표면 메시)',
      loading: '형상을 읽는 중'
    },
    warnings: {
      scaleUnusual:
        '저울 무게에 맞추려면 추정한 질량에 {{scale}}배를 곱해야 합니다. CAD에 없는 전선·나사·허브(보통 전체의 5–15%)보다 큰 차이라 재질·채움률·빠진 부품을 확인하세요.',
      scaleImpossible:
        '직접 입력·데이터시트 질량({{fixed}})이 저울 무게({{weighed}}) 이상이거나 추정할 형상이 없어 저울 무게에 맞추지 않았습니다.',
      defaultMass:
        '질량을 셀 수 있는 형상이 없어 기본값 {{mass}}(FTC 대회 로봇에 흔한 무게)을 로봇 외곽 상자에 고르게 둡니다(무게중심·관성은 상자로 근사). 저울 무게를 넣거나 솔리드로 된 CAD를 불러오세요.',
      defaultMassFixed:
        '질량을 셀 수 있는 형상이 없어 기본값 {{mass}}(FTC 대회 로봇에 흔한 무게) 가운데 직접 입력·데이터시트 질량 {{fixed}}은 제자리에 두고 나머지 {{rest}}를 로봇 외곽 상자에 고르게 둡니다(무게중심·관성은 상자로 근사). 저울 무게를 넣거나 솔리드로 된 CAD를 불러오세요.',
      defaultMassCovered:
        '질량을 셀 수 있는 형상이 없지만 직접 입력·데이터시트 질량 {{fixed}}이 기본값 {{mass}} 이상이라 그 질량만 쓰고 외곽 상자를 더하지 않습니다. 저울 무게를 넣거나 솔리드로 된 CAD를 불러오세요.',
      defaultMassLoadingDefault:
        '형상을 읽는 동안 기본값 {{mass}}(FTC 대회 로봇에 흔한 무게)를 로봇 외곽 상자에 고르게 둡니다(무게중심·관성은 상자로 근사). 다 읽으면 형상으로 계산합니다.',
      defaultMassLoadingDefaultFixed:
        '형상을 읽는 동안 기본값 {{mass}}(FTC 대회 로봇에 흔한 무게) 가운데 직접 입력·데이터시트 질량 {{fixed}}은 제자리에 두고 나머지 {{rest}}를 로봇 외곽 상자에 고르게 둡니다(무게중심·관성은 상자로 근사). 다 읽으면 형상으로 계산합니다.',
      defaultMassLoadingCovered:
        '형상을 읽는 동안 직접 입력·데이터시트 질량 {{fixed}}만 씁니다(기본값 {{mass}} 이상이라 외곽 상자를 더하지 않습니다). 다 읽으면 형상으로 계산합니다.',
      defaultMassWeighed:
        '질량을 셀 수 있는 형상이 없어 저울 무게 {{mass}}를 로봇 외곽 상자에 고르게 둡니다(무게중심·관성은 상자로 근사). 솔리드로 된 CAD를 불러오면 형상으로 나눕니다.',
      defaultMassLoading:
        '형상을 읽는 동안 저울 무게 {{mass}}를 로봇 외곽 상자에 고르게 둡니다(무게중심·관성은 상자로 근사). 다 읽으면 형상으로 나눕니다.',
      defaultMassLoadingFixed:
        '형상을 읽는 동안 저울 무게 {{mass}} 가운데 직접 입력·데이터시트 질량 {{fixed}}은 제자리에 두고, 나머지 {{rest}}를 로봇 외곽 상자에 고르게 둡니다(무게중심·관성은 상자로 근사). 다 읽으면 형상으로 나눕니다.',
      defaultMassWeighedFixed:
        '질량을 셀 수 있는 형상이 없어 저울 무게 {{mass}} 가운데 직접 입력·데이터시트 질량 {{fixed}}은 제자리에 두고, 나머지 {{rest}}를 로봇 외곽 상자에 고르게 둡니다(무게중심·관성은 상자로 근사). 솔리드로 된 CAD를 불러오면 형상으로 나눕니다.',
      pending: '형상을 읽는 중인 메시 {{count}}개는 아직 계산에 들어가지 않았습니다.',
      missing:
        '형상 정보가 없는 메시 {{count}}개는 계산에 들어가지 않았습니다. CAD를 읽지 못했거나 취소했으면 그 CAD 루트에서 다시 불러오거나 파일을 다시 찾으세요.',
      pendingCovered:
        '직접 입력·데이터시트 질량을 정한 오브젝트 안의 메시 {{count}}개는 형상을 읽는 중이라, 그 질량을 읽은 형상에(없으면 그 오브젝트 원점에) 둡니다.',
      missingCovered:
        '직접 입력·데이터시트 질량을 정한 오브젝트 안의 메시 {{count}}개는 형상 정보가 없어, 그 질량을 남은 형상에(없으면 그 오브젝트 원점에) 둡니다.'
    },
    notices: {
      innerMassExceeds:
        '{{object}} 안의 질량 직접 입력 합({{inner}})이 {{object}}의 질량({{mass}})보다 커서 안쪽 값을 그대로 씁니다.',
      centerOfMassIgnored:
        '{{object}}의 무게중심 덮어쓰기는 쓰이지 않습니다. 질량을 직접 입력했거나 데이터시트 질량을 정한 오브젝트에서만 쓰고, 안쪽 직접 입력이 질량을 다 쓰면 옮길 몫이 없습니다.',
      podIgnored:
        '{{object}}을(를) {{pinpoint}}의 Pinpoint 포드로 볼 수 없어 포드 질량을 쓰지 않고 추정합니다({{reason}}).',
      cotsIgnored:
        '{{object}}의 하위를 {{product}} 하나로 볼 수 없어 데이터시트 질량을 쓰지 않고 형상으로 추정합니다({{reason}}). 그 부품의 형상만 품은 오브젝트에 붙이세요.',
      cotsReasons: {
        otherRobot: 'Pinpoint와 다른 로봇에 있음',
        containsPinpoint: 'Pinpoint 자신이거나 그 상위',
        containsCots: '하위에 다른 상용 부품(모터·서보·바퀴·포드·SKU 이름)이 있음',
        containsCad: '하위에 CAD 루트가 있음',
        tooLarge: '형상이 그 부품 하나로 보기에 너무 큼'
      }
    },
    rigidbody: {
      title: 'Rigidbody',
      simulationOnly: '시뮬레이터',
      mass: '질량',
      massNone: '—',
      breakdown: '직접 입력·데이터시트 {{fixed}} + 추정 {{estimated}}',
      breakdownDefault: '기본값 (질량을 셀 형상 없음, 외곽 상자로 근사)',
      breakdownDefaultLoading: '기본값 (형상을 읽는 중, 외곽 상자로 근사)',
      breakdownDefaultFixed:
        '기본값: 직접 입력·데이터시트 {{fixed}} + 나머지 {{rest}} (질량을 셀 형상 없음, 외곽 상자로 근사)',
      breakdownDefaultLoadingFixed:
        '기본값: 직접 입력·데이터시트 {{fixed}} + 형상을 읽는 중인 나머지 {{rest}} (외곽 상자로 근사)',
      breakdownWeighedBox: '저울 무게 (질량을 셀 형상 없음, 외곽 상자로 근사)',
      breakdownWeighedFixed:
        '저울 무게: 직접 입력·데이터시트 {{fixed}} + 형상을 읽는 중인 나머지 {{rest}} (외곽 상자로 근사)',
      breakdownWeighedBoxFixed:
        '저울 무게: 직접 입력·데이터시트 {{fixed}} + 나머지 {{rest}} (질량을 셀 형상 없음, 외곽 상자로 근사)',
      breakdownWeighedLoading: '저울 무게 (형상을 읽는 중, 외곽 상자로 근사)',
      scaled: '· 추정에 ×{{scale}} (저울 무게에 맞춤)',
      weighed: '저울 무게',
      weighedHint:
        '저울에 단 로봇 전체 무게입니다. 넣으면 직접 입력·데이터시트 질량을 뺀 나머지에 맞게 추정한 파트의 질량에 같은 비율을 곱합니다.',
      weighedPlaceholder: '비우면 추정 그대로',
      defaultMaterial: '기본 재질',
      defaultMaterialHint:
        '재질을 정하지 않았고 이름 규칙에도 맞지 않는 파트의 재질입니다. FTC 로봇 구조재는 대개 알루미늄입니다.',
      defaultMaterialBuiltIn: '{{material}} (기본)',
      centerOfMass: '무게중심',
      centerOfMassHint:
        '로봇 원점(중심 바닥)에서 본 무게중심입니다. X 앞 · Y 왼쪽 · Z 위. 계산한 값이라 고칠 수 없습니다.',
      principalMoments: '주관성',
      principal1: 'I₁',
      principal2: 'I₂',
      principal3: 'I₃',
      inertiaUnit: 'kg·m²',
      principalMomentsHint: '무게중심 기준 관성 행렬의 주값(kg·m²)입니다. 계산한 값입니다.',
      openMeshes: '열린 메시 {{count}}개 (부피의 {{percent}}%, 근사)',
      surfaceMeshes: '표면 메시 {{count}}개 (질량 0)',
      pendingMeshes: '읽는 중 {{count}}개',
      cadSummary: '{{name}}: {{parts}}',
      notices: '쓰지 못한 질량 설정',
      hint: 'CAD에 없는 무거운 부품(배터리·허브 등)은 그 자리에 빈 그룹을 만들고(Create Empty) 질량을 직접 넣으면 그 위치의 점질량이 됩니다. 저울 무게 맞추기는 형상 전체에 비율로 퍼뜨리므로 무게중심을 그쪽으로 옮기지 않습니다.'
    }
  },
  // 관절 카드(Unity ArticulationBody, editor/joint/). 시뮬레이터 설정이라 생성 코드와 관계없다.
  joint: {
    addOption: '관절',
    title: 'Articulation Body',
    orphan: '로봇에 속하지 않은 오브젝트라 시뮬레이터가 쓰지 않습니다.',
    type: '관절 종류',
    types: {
      revolute: '회전 (Revolute)',
      prismatic: '직선 (Prismatic)'
    },
    anchor: '앵커',
    anchorHint:
      '관절 원점입니다. 이 오브젝트의 로컬 좌표(이 오브젝트 자신의 축)로 넣습니다. 회전 관절은 이 점을 지나는 축 둘레로 돌고, 직선 관절에는 위치가 상관없습니다.',
    anchorReset: '피벗으로',
    anchorResetHint: '앵커를 이 오브젝트의 피벗(원점)에 둡니다.',
    axis: '축',
    axisSign: '축 방향',
    axisHint:
      '이 오브젝트의 로컬 축입니다. 회전 관절은 그 축 둘레 오른손 방향이, 직선 관절은 그 방향이 +입니다. CAD 파트의 축은 CAD 파일의 축입니다.',
    robotAxis: '로봇 기준 축: {{axis}}',
    fieldAxis: '필드 기준 축: {{axis}}',
    robotAxes: {
      '+x': '+X (앞)',
      '-x': '−X (뒤)',
      '+y': '+Y (왼쪽)',
      '-y': '−Y (오른쪽)',
      '+z': '+Z (위)',
      '-z': '−Z (아래)'
    },
    robotAxisVector: '({{x}}, {{y}}, {{z}})',
    limits: '한계 (Motion)',
    limited: '한계 있음',
    limitedHint:
      '끄면 끝없이 도는 관절입니다(Unity의 Motion: Free). 직선 관절은 늘 한계가 있습니다.',
    lower: '아래 한계',
    upper: '위 한계',
    limitsHint:
      '편집 자세(지금 씬의 자세)가 0이고 한계는 0을 품어야 해서, 아래 한계는 0 이하·위 한계는 0 이상으로 맞춥니다. 한계에 닿으면 멈추고 튀지 않습니다.',
    friction: '마찰 (Joint Friction)',
    frictionHint:
      '움직임을 막는 일정한 마찰(쿨롱)입니다. 회전 관절은 N·m, 직선 관절은 N입니다. 모터·서보 기어의 마찰은 따로 계산하므로 베어링·슬라이드 몫만 넣습니다.',
    damping: '감쇠 (Damping)',
    dampingHint: '속도에 비례하는 마찰(점성)입니다.',
    units: {
      torque: 'N·m',
      force: 'N',
      rotaryDamping: 'N·m·s/rad',
      linearDamping: 'N·s/m',
      rotaryStiffness: 'N·m/rad',
      linearStiffness: 'N/m'
    },
    spring: '스프링',
    springHint: '관절에 거는 스프링입니다(고무줄로 거든 팔, 정하중 스프링을 단 리프트 등).',
    springKinds: {
      none: '없음',
      constantForce: '정하중 (Constant Force)',
      linear: '선형 (Linear)'
    },
    springForce: '힘',
    springForceHint:
      '위치와 관계없이 + 방향으로 미는 힘(직선, N)이나 토크(회전, N·m)이고 0 이상입니다. − 방향으로 밀려면 축 부호를 바꿉니다(한계도 그 방향 기준이 됩니다).',
    springStiffness: '강성',
    springStiffnessHint: '기준 위치에서 벗어난 만큼 되돌리는 힘의 비율입니다.',
    springRest: '기준 위치',
    springRestHint: '스프링 힘이 0인 관절 위치입니다(편집 자세가 0).',
    drive: '구동 (Drive)',
    driveHint:
      '관절을 움직이는 허브 장치입니다. 목표·이득은 팀 코드와 허브 펌웨어가 정합니다(Unity 드라이브의 목표·강성 대신).',
    driveKinds: {
      none: '없음',
      motor: 'DC 모터',
      servo: '서보',
      crServo: '연속 회전 서보',
      stage: '위 단 (다단 슬라이드)'
    },
    motors: '모터',
    motorsHint:
      '이 관절을 같이 구동하는 모터입니다(양쪽 리프트처럼 최대 {{max}}개). 모터 방향(인스펙터)은 +power면 관절이 + 방향으로 가는 방향으로 봅니다.',
    noMotorOptions: '이 로봇에 DC 모터가 없습니다.',
    motorMissing: '(찾을 수 없는 모터)',
    device: '장치',
    deviceNone: '(고르지 않음)',
    deviceMissing: '(찾을 수 없는 장치)',
    gearRatio: '외부 감속비',
    gearRatioHint: '장치 출력축에서 관절까지의 감속비입니다(직결이면 1).',
    servoEditPosition: '편집 자세의 서보 위치',
    servoEditPositionHint:
      '씬의 편집 자세(관절 값 0)일 때 팀 코드가 주는 servo.setPosition 값입니다(0–1, 기본 0.5). 서보 혼을 끼운 각에 맞춥니다. 예: 집게를 닫힌 채 모델링했고 코드가 setPosition(0.35)로 닫으면 0.35입니다. 펄스는 SDK처럼 이 서보 컴포넌트의 방향(REVERSE), 범위 비율(scaleRange), 펄스 범위(표준 600–2400 µs, 전체 500–2500 µs)를 거쳐 셉니다. 팀 코드가 실행 중 다른 방향·범위를 쓰면 편집 자세가 그만큼 어긋납니다.',
    servoDirection: '+펄스 방향',
    servoDirectionHint:
      '펄스가 길어질 때 관절이 도는 방향입니다(서보를 끼운 방향). 서보 컴포넌트·팀 코드의 setDirection(REVERSE)는 setPosition이 펄스가 되는 쪽을 바꾸므로 이것과 따로 실제처럼 반대로 돌립니다.',
    crServoDirectionHint:
      '펄스가 길어질 때(방향 FORWARD에서 power +) 관절이 도는 방향입니다(서보를 끼운 방향). 멈춤은 늘 power 0(1500 µs)입니다. 서보 컴포넌트·팀 코드의 setDirection(REVERSE)는 이것과 따로 실제처럼 반대로 돌립니다.',
    servoDirections: {
      forward: '관절 + 방향',
      reverse: '관절 − 방향'
    },
    spoolDiameter: '스풀 지름',
    spoolDiameterHint:
      '줄을 감는 스풀(풀리)의 지름입니다. 한 바퀴에 둘레만큼 움직입니다. 기본값은 둘레 112 mm 풀리입니다.',
    rigging: '리깅',
    riggingHint:
      '다단 슬라이드의 줄 걸기입니다. 캐스케이드는 모든 단이 같이 펴지고(맨 위 단이 단 수배 빠름), 연속은 줄 하나가 단들을 차례로 폅니다.',
    riggingKinds: {
      direct: '한 단',
      cascade: '캐스케이드',
      continuous: '연속'
    },
    stages: '위 단',
    stagesHint:
      '이 관절 위의 단을 아래에서 위 순서로 넣습니다. 단마다 바로 아래 단의 하위에 있는 직선 관절이고 구동이 "위 단"이어야 합니다.',
    stageAdd: '단 추가…',
    stageRemove: '단 빼기',
    stageRemoveLabel: '{{name}} 빼기',
    stageMissing: '(찾을 수 없는 관절)',
    stageNone:
      '이 오브젝트 하위에 직선 관절이 없습니다. 위 단 오브젝트에 직선 관절(구동: 위 단)을 붙이세요.',
    stageOf: '아래 단 {{name}}의 구동을 따라 움직입니다.',
    maxSpeedMotor: '최고 속도 ≈ {{speed}} {{unit}} (무부하, {{volts}} V)',
    maxSpeedServo: '최고 속도 ≈ {{speed}} {{unit}} (무부하)',
    endSpeed: '맨 위 단 ≈ {{speed}} {{unit}}',
    load: '중력 부하 (편집 자세) ≈ {{load}} {{unit}}',
    loadWithSpring: '중력·스프링 부하 (편집 자세) ≈ {{load}} {{unit}}',
    loadNone: '편집 자세에서 중력 부하가 없습니다.',
    loadNoneWithSpring: '편집 자세에서 중력과 스프링이 맞서 부하가 없습니다.',
    loadHint:
      '편집 자세에서 이 관절(다단이면 위 단까지)이 버텨야 하는 힘입니다. 질량 모델의 질량·무게중심으로 계산한 중력에, 스프링이 있으면 스프링 힘을 더합니다.',
    capacity: '정지 토크 ≈ {{capacity}} {{unit}}',
    capacityMargin: '정지 토크 ≈ {{capacity}} {{unit}} · 여유 ×{{margin}}',
    capacityForce: '정지 힘 ≈ {{capacity}} {{unit}}',
    capacityForceMargin: '정지 힘 ≈ {{capacity}} {{unit}} · 여유 ×{{margin}}',
    capacityHint:
      '장치의 데이터시트 정지 토크를 관절 좌표로 옮긴 값(직선 관절은 스풀이 내는 힘)과 부하에 대한 비입니다. 모터를 여럿 묶으면 첫 모터의 값 × 모터 수입니다(시뮬레이터와 같음). 1보다 작으면 멈춰 버티지 못합니다.',
    preview: '미리보기',
    previewHint:
      '씬 뷰에서 관절을 움직여 봅니다. 보기만 바꾸고 씬·저장·실행 취소와 관계없습니다. 다른 오브젝트를 고르면 편집 자세로 돌아갑니다.',
    previewReset: '0으로',
    hint: '관절은 시뮬레이터 설정입니다. 생성 코드·구성 XML과 관계없습니다. 이 오브젝트와 하위가 한 몸체로 움직이고, 안쪽 관절의 하위는 그 관절의 몸체입니다.',
    warnings: {
      noMotor: '구동 모터를 고르지 않아 실행할 때 구동하지 않습니다.',
      motorMissing:
        '구동 모터를 이 로봇에서 찾을 수 없습니다(지웠거나 다른 로봇의 모터). 실행할 때 그 모터는 쓰지 않습니다.',
      motorOnWheel: '모터 {{motor}}은(는) 바퀴를 구동하므로 이 관절에서는 쓰지 않습니다.',
      motorShared:
        '모터 {{motor}}은(는) 관절 {{joint}}이(가) 이미 구동하므로 이 관절에서는 쓰지 않습니다.',
      motorsDiffer:
        '같이 묶은 모터의 형식·감속비·덮어쓴 값이 달라, 시뮬레이터는 모든 모터를 첫 모터의 값으로 계산합니다.',
      servoMissing: '구동 장치를 이 로봇에서 찾을 수 없어 실행할 때 구동하지 않습니다.',
      servoOnSlide:
        '위치 서보는 회전 관절만 구동합니다. 직선 관절은 연속 회전 서보와 스풀로 구동하세요.',
      stageInvalid:
        '위 단 {{stage}}이(가) 바로 아래 단의 하위에 있는 직선 관절(구동: 위 단)이 아니어서 그 단부터는 묶지 않습니다.',
      stageOrphan: '어느 다단 슬라이드 구동에도 들지 않아 구동하지 않습니다.',
      noMass:
        '몸체(이 오브젝트 하위에서 안쪽 관절의 하위를 뺀 것)의 질량을 알 수 없어(형상이 없거나 질량 0) 시뮬레이터가 1 g으로 둡니다. 질량 카드에서 질량을 넣으세요.',
      massPending: '몸체에서 아직 읽는 중인 메시 {{count}}개의 질량이 빠져 있습니다.',
      cannotHold: '정지 토크(힘)가 편집 자세의 부하보다 작아 버티지 못합니다.'
    }
  },
  // 충돌체(Unity Collider, 시뮬레이터 설정, editor/collider, spec-5). 카드 제목의 Unity 컴포넌트 이름은 번역하지 않는다.
  // 길이·깊이·오차는 표시 길이 단위(formatLength)로 바꿔 넣는다.
  collider: {
    addOptions: {
      box: '상자 충돌체 (Box Collider)',
      capsule: '캡슐 충돌체 (Capsule Collider)',
      mesh: '메시 충돌체 (Mesh Collider)',
      cylinder: '원기둥 충돌체 (Cylinder Collider)'
    },
    titles: {
      box: 'Box Collider',
      capsule: 'Capsule Collider',
      mesh: 'Mesh Collider',
      // 6a: Unity에 없는 Collider(임시 편차). 제목은 Unity 꼴로 번역하지 않는다
      cylinder: 'Cylinder Collider'
    },
    simulationOnly: '시뮬레이터',
    remove: '제거',
    enabled:
      '끄면 이 Collider는 충돌하지 않습니다. 끈 Collider가 있어도 이 몸체는 자동 볼록 껍질을 쓰지 않습니다.',
    center: '중심 (Center)',
    centerHint: '이 오브젝트의 로컬 좌표(피벗 기준, 이 오브젝트 자신의 축)입니다.',
    sizeHint: '이 오브젝트 자신의 축 방향 전체 크기입니다(각 축 1 mm 이상).',
    size: '크기 (Size)',
    radius: '반지름 (Radius)',
    height: '높이 (Height)',
    heightHint: '반구를 포함한 전체 높이입니다. 반지름의 두 배보다 작으면 구입니다.',
    // 6a: Cylinder Collider(Unity에 없음)
    cylinderHeightHint: '납작한 뚜껑까지의 전체 높이입니다(1 mm 이상).',
    cylinderHint:
      'Unity에는 Cylinder Collider가 없습니다(SandBot 임시 편차). 롤러·플라이휠처럼 공이 닿는 둥근 면에 씁니다. 공과는 정확한 원기둥으로, 벽·구조물·바닥·다른 몸체와는 외접 32각 기둥으로 부딪힙니다.',
    direction: '방향 (Direction)',
    directions: {
      x: 'X축',
      y: 'Y축',
      z: 'Z축'
    },
    convex: '볼록 (Convex)',
    convexHint: '볼록한 Mesh Collider만 지원합니다. 오목한 모양은 Collider를 여러 개로 나누세요.',
    vertexLimit: '꼭짓점 한도 (Vertex Limit)',
    vertexLimitHint:
      '볼록 껍질 꼭짓점 수의 한도(8–64)입니다. 크게 하면 메시에 더 가깝지만 계산이 늘어납니다.',
    friction: '마찰 (Friction)',
    frictionHint: '비우면 0.4. 닿는 두 면의 값을 평균합니다(Unity Average).',
    fitChildren: '하위에 맞추기',
    fitChildrenHint:
      '이 오브젝트와 하위 메시의 경계 상자에 중심과 크기를 맞춥니다(Unity Fit to Children).',
    fitChildrenNone: '맞출 하위 형상이 없습니다.',
    fitChildrenPending:
      '형상이 없는 메시 {{count}}개(아직 읽지 않았거나 읽지 못함)를 빼고 맞춥니다.',
    cadAxes: '축: CAD 파일 축(위 = {{up}}, 앞 = {{forward}})',
    hull: '볼록 껍질 {{points}}점 · 오차 약 {{error}}',
    hullPending:
      '메시 형상이 없어(아직 읽지 않았거나 읽지 못함) 볼록 껍질을 만들지 못했습니다. 메시를 읽으면 다시 만듭니다.',
    hullNone: '이 오브젝트와 하위에 이 몸체의 메시가 없어 충돌하지 않습니다.',
    hullDegenerate:
      '메시가 평평하거나 너무 얇아(1 mm 아래) 볼록 껍질을 만들 수 없어 충돌하지 않습니다.',
    outOfRange:
      '몸체 기준 위치가 시뮬레이터 좌표 한도(상자 중심·캡슐 끝점 10 m, 볼록 껍질 점 6.5 m)를 넘어 이 Collider는 충돌하지 않습니다. 중심이나 크기를 줄이세요.',
    hullErrorLarge:
      '볼록 껍질이 메시보다 약 {{error}}까지 작습니다. 꼭짓점 한도를 올리거나 부품마다 Collider를 나누세요.',
    orphan: '로봇 밖 Collider는 시뮬레이터가 쓰지 않습니다(정적 장애물이 아닙니다).',
    bodyOf: '관절 {{name}}의 몸체 충돌체',
    bodyOfChassis: '로봇 몸체(섀시)의 충돌체',
    meshesInOtherBody:
      '하위 메시는 관절 {{name}}의 몸체입니다. 관절 오브젝트나 그 하위에 붙이세요.',
    replacesAuto:
      '{{body}}에 Collider가 있으면 자동 볼록 껍질을 쓰지 않습니다. 이 몸체는 붙인 Collider로만 충돌합니다.',
    runningHint: '다음 INIT부터. 씬 뷰는 실행을 시작할 때의 형상입니다.',
    tooMany: '한 오브젝트에 Collider는 {{max}}개까지 붙일 수 있습니다.',
    capped:
      '시뮬레이터 한도(몸체마다 {{body}}개, 로봇 전체 {{world}}개)를 넘어 이 Collider는 쓰지 않습니다. 몸체·하이어라키 순서로 앞의 것이 먼저 쓰입니다.',
    // 받지 않은 입력칸 값의 설명(입력칸은 글자를 남겨 틀렸다고 보인다)
    invalid: {
      friction: '0–2 사이 수를 넣으세요. 비우면 기본값 0.4입니다. Esc로 되돌립니다.',
      size: '1 mm 이상 10 m 이하 길이를 넣으세요. 단위를 붙일 수 있습니다. Esc로 되돌립니다.',
      length: '길이로 읽을 수 없거나 범위 밖입니다. 단위를 붙일 수 있습니다. Esc로 되돌립니다.',
      vertexLimit: '8–64 정수를 넣으세요. Esc로 되돌립니다.'
    },
    // Rigidbody·Articulation Body 카드의 몸체 충돌 구역
    body: {
      title: '충돌',
      colliders: '충돌 형상: Collider {{count}}개',
      disabled: '충돌 형상: 모든 Collider가 꺼져 충돌하지 않음',
      auto: '충돌 형상: 자동 볼록 껍질 {{points}}점 · 오차 약 {{error}}',
      autoHint: '더 정확히 하려면 Mesh Collider(꼭짓점 한도 64)를 붙이거나 부품마다 나누세요.',
      fallback: '충돌 형상: 외곽 상자({{reason}})',
      none: '충돌 형상: 없음({{reason}})',
      // 외곽 상자·없음의 까닭(editor/collider/colliderCardModel.ts bodyShapeReason)
      reasons: {
        colliders: '켠 Collider가 형상을 만들지 못함, 각 Collider 카드 참고',
        loading: '메시를 아직 읽지 못함',
        degenerate: '메시가 평평하거나 너무 얇음',
        outOfRange: '좌표가 시뮬레이터 한도를 넘음',
        noMeshes: '이 몸체에 메시가 없음'
      },
      capped:
        'Collider {{count}}개는 시뮬레이터 한도(몸체마다 {{body}}개, 로봇 전체 {{world}}개)를 넘어 쓰지 않습니다(씬 뷰에 흐리게).',
      pending:
        '형상이 없는 메시 {{count}}개(아직 읽지 않았거나 읽지 못함)는 충돌 형상에 들지 않았습니다.',
      fixedBase: '바퀴가 없어 섀시는 고정입니다. 필드와는 충돌하지 않고 관절 몸체와만 충돌합니다.',
      floorTouch:
        '편집 자세에서 바닥에 닿아 있습니다. 실행 중 바닥 마찰이 로봇 이동을 늦출 수 있습니다.'
    },
    // 자기 충돌(같은 로봇의 몸체끼리)
    self: {
      title: '자기 충돌',
      adjacentHint:
        '바로 붙은 부모·자식 몸체끼리는 늘 충돌하지 않습니다(Unity ArticulationBody와 같음).',
      adjacentParent: '부모 몸체 {{name}}와(과)는 늘 충돌하지 않습니다',
      ignoredTitle: '처음부터 겹쳐 무시함',
      pair: '{{a}} ↔ {{b}} (겹침 {{depth}})',
      force: '그래도 충돌',
      forceHint:
        '편집 자세에서 겹친 두 몸체를 실행 중에도 충돌시킵니다. 겹친 채로는 밀어내지 않아 그 자리에서 서로 묶일 수 있습니다.',
      none: '편집 자세에서 겹친 몸체 짝이 없습니다.',
      chassis: '로봇 몸체',
      staleForced: '지금은 겹치지 않는 짝의 [그래도 충돌] 설정 {{count}}개',
      clearStale: '지우기'
    },
    // 충돌 대상(Console collisionOverlap·시작 겹침): 벽·구조물은 field.* 이름을 쓴다
    target: {
      floor: '바닥'
    }
  },
  // 프리로드 자리(Preload Slot, 6a, editor/preload/). 카드 제목은 Unity 컴포넌트처럼 번역하지 않는다
  preload: {
    title: 'Preload Slot',
    addOption: '프리로드 자리 (Preload Slot)',
    addExists: '이 오브젝트에는 이미 Preload Slot이 있습니다.',
    addLimit: '로봇마다 Preload Slot은 {{max}}개까지입니다.',
    addNotAllowed:
      '로봇·CAD 루트에는 둘 수 없습니다. 하위에 빈 그룹(Create Empty)을 만들어 붙이세요.',
    enabled: '끄면 이 자리는 쓰지 않습니다(자동 배치로 바뀌지 않습니다).',
    element: '경기 요소 (Element)',
    elementHint: 'BIOBUZZ 프리로드는 POLLEN입니다.',
    kinds: {
      pollen: 'POLLEN'
    },
    center: '중심 (Center)',
    centerHint: '공 중심입니다. 이 오브젝트의 로컬 좌표(피벗 기준, 이 오브젝트 자신의 축)입니다.',
    help: '로봇이 싣고 시작하는 POLLEN 하나의 자리입니다(시뮬레이터 설정, 생성 코드와 무관). 로봇마다 {{max}}개까지 두고, 하나도 없으면 로봇 앞 타일에 자동으로 둡니다(막혔으면 뒤 → 왼쪽 → 오른쪽).',
    slot: '자리 {{index}}/{{max}}',
    bodyChassis: '로봇 몸체(섀시)에 실립니다.',
    bodyJoint: '관절 {{name}}의 몸체에 실려 함께 움직입니다.',
    orphan: '로봇 밖 Preload Slot은 시뮬레이터가 쓰지 않습니다.',
    excluded: {
      disabled: '꺼져 있어 쓰지 않습니다.',
      tooMany:
        '로봇마다 {{max}}개까지만 써서 이 자리는 쓰지 않습니다(하이어라키 순서로 앞의 것을 씁니다).',
      belowFloor: '공이 바닥 아래에 있어 이 자리는 쓰지 않습니다.',
      outOfRange: '몸체 기준 위치가 시뮬레이터 좌표 한도(10 m)를 넘어 이 자리는 쓰지 않습니다.',
      orphan: '로봇 하위에서 자리를 찾지 못해 쓰지 않습니다.'
    },
    overlap:
      '편집 자세에서 {{target}}와(과) 겹칩니다. 겹침이 딱딱한 심(반지름의 30 %, 공끼리는 두 공을 합쳐 60 %)보다 얕아 시작하면 공이 보통 밀려나지만, 두 면 사이 틈이 좁게 벌어져 있으면(기본 마찰로 약 50° 아래) 마찰에 붙잡혀 눌린 채 남을 수 있습니다. 자리를 옮기거나 호퍼 안을 비우도록 Collider를 나누세요.',
    embedded:
      '편집 자세에서 {{target}}와(과) 딱딱한 심(반지름의 30 %, 공끼리는 두 공을 합쳐 60 %)보다 깊이 겹칩니다. 시작하면 공이 그 안에 박힌 채 남거나, 다른 겹침이나 중력에 밀려 그 안에서 움직이거나 튀어 나갈 수 있습니다. 자리를 옮기거나 호퍼 안을 비우도록 Collider를 나누세요.',
    squeezed:
      '편집 자세에서 {{target}}와(과) 겹치고 반대쪽에도 겹쳐 빠져나갈 자리가 없어 시작해도 밀려나지 않고 눌린 채 남습니다. 자리를 옮기거나 공이 들어갈 틈을 넓히세요.',
    season: '이 시즌에는 경기 요소가 없어 쓰지 않습니다.',
    off: '경기 요소가 꺼져 있어 쓰지 않습니다(환경 설정 › 시뮬레이션, Field 인스펙터).',
    runningHint: '다음 INIT부터. 실행 중인 공은 INIT 때의 자리에서 시작했습니다.',
    autoName: '자동 자리',
    faces: {
      front: '앞',
      back: '뒤',
      left: '왼쪽',
      right: '오른쪽'
    },
    // 로봇 카드·Field 인스펙터의 프리로드 출처(play/worldElements.ts robotPreloads)
    source: {
      title: '프리로드',
      slots: 'Preload Slot {{count}}개',
      slotsNone: 'Preload Slot이 있지만 쓰는 자리가 없음',
      auto: '자동: 로봇 {{face}} 타일에 {{count}}개',
      noRoom: '자동 자리 없음(앞·뒤·왼쪽·오른쪽이 모두 막힘)',
      season: '이 시즌에는 없음'
    }
  },
  // 시즌 필드(spec-4ab). 시즌 데이터의 key가 키다(src/shared/sim/seasons/). 시즌 이름 BIOBUZZ는 번역하지 않는다.
  field: {
    seasons: {
      biobuzz: 'BIOBUZZ (2026-27)',
      none: '없음 (공칭 12 ft)'
    },
    unknownSeason: '알 수 없는 시즌 ({{season}})',
    walls: {
      red: '빨강 벽',
      blue: '파랑 벽',
      audience: '관중석 벽',
      scoring: '득점 쪽 벽'
    },
    wallGeneric: '필드 벽',
    structures: {
      footBar: '발판 막대',
      leg: 'HIVE 다리',
      topBar: '위 막대',
      logoPlate: '로고 판',
      flower: 'FLOWER',
      hiveCell: 'HIVE CELL'
    },
    tape: {
      loadingZoneSide: 'LOADING ZONE 옆 테이프',
      loadingZoneFront: 'LOADING ZONE 앞 테이프',
      garden: 'GARDEN 테이프',
      allianceArea: 'ALLIANCE AREA 테이프'
    },
    zones: {
      loadingZone: 'LOADING ZONE',
      garden: 'GARDEN'
    },
    hives: {
      hiveRed: '빨강 HIVE',
      hiveBlue: '파랑 HIVE'
    },
    startPresets: {
      redWallScoring: '빨강 벽 · 득점 쪽',
      redWallCenter: '빨강 벽 · 가운데',
      redWallAudience: '빨강 벽 · 관중석 쪽',
      audienceWall: '관중석 벽 (빨강)',
      scoringWallCorner: '득점 쪽 벽 · 모서리 (빨강)',
      scoringWallCenter: '득점 쪽 벽 · 가운데 (빨강)',
      blueWallAudience: '파랑 벽 · 관중석 쪽',
      blueWallCenter: '파랑 벽 · 가운데',
      blueWallScoring: '파랑 벽 · 득점 쪽',
      scoringWall: '득점 쪽 벽 (파랑)',
      audienceWallCorner: '관중석 벽 · 모서리 (파랑)',
      audienceWallCenter: '관중석 벽 · 가운데 (파랑)'
    },
    overlapItem: '{{name}} ({{targets}})',
    inspector: {
      title: 'Field',
      season: '시즌',
      locked: '실행 중',
      afterRun: '실행이 끝나면 {{season}} 필드로 돌아갑니다.',
      axesBiobuzz: '+X 관중석 벽, +Y 파랑 벽, 원점 중앙 타일 윗면',
      axesNone: '공칭 12 ft, 벽은 원점 대칭',
      axesNoDiagram:
        'FTC 필드 좌표계 정의를 이 시즌 배치에 적용했습니다(ftc-docs에 이 시즌 그림은 아직 없음).',
      innerHalf: '벽 안쪽 반폭',
      hiveState: 'HIVE 시작 상태',
      hiveRed: '빨강 HIVE',
      hiveBlue: '파랑 HIVE',
      hiveStart: '넘어가지 않음',
      hiveTipped: '넘어감',
      hiveHint:
        '실행을 시작할 때의 HIVE 상태입니다. 개인 실행 설정이라 프로젝트에 저장되지 않고, 다음 INIT부터 적용됩니다. 실행 중에는 CELL에 들어간 공이 HIVE를 넘길 수 있고, 경기 요소(공)를 끄면 HIVE는 이 상태로 고정됩니다.',
      // 실행 중(hiveNow)·STOP 뒤 다음 INIT까지(hiveEnd, 씬 뷰의 HIVE는 시작 상태로 돌아가 있다)의 HIVE(6b): hive는
      // hiveRed·hiveBlue 글자, angle은 몸체 각(°, 소수 한 자리), tips는 그 실행에서 넘어간 횟수
      hiveNow: '{{hive}}: 지금 {{angle}}° · 넘어간 횟수 {{tips}}',
      hiveEnd: '{{hive}}: 끝날 때 {{angle}}° · 넘어간 횟수 {{tips}}',
      showElements: '필드 요소 보이기',
      noStartPresets: '이 시즌에는 시작 위치 프리셋이 없습니다.',
      showElementsCadHint: '끄면 CAD도 숨기고 단순 바닥·벽·테이프를 보입니다.',
      // 필드 CAD 보기(4e, editor/field/FieldCadSection.tsx). 버튼·배지는 로봇 CAD 키(inspector.cad.*)를 그대로 쓴다.
      cad: {
        title: '필드 CAD (보기용)',
        import: '필드 CAD 불러오기…',
        chooseTitle: '필드 CAD STEP 파일 고르기',
        hint: '공식 필드 STEP을 보기용으로 불러옵니다. 시뮬레이터·센서·비전은 계속 단순 형상을 씁니다. 파일은 복사하지 않고 위치만 기억합니다. 프로젝트 폴더 안에 두면 팀원도 같은 상대 경로로 찾습니다. 처음 한 번은 변환에 몇 분 걸릴 수 있습니다(그 뒤는 캐시).',
        clear: '지우기',
        unloaded: '불러오지 않음',
        runningHint: '실행 중에는 필드 CAD를 불러오지 않습니다. 멈춘 뒤 불러오세요.',
        forwardAxis: '필드 +X(관중석) 쪽 축',
        alignHint:
          'CAD의 위·앞 축을 필드 Z·+X에 맞춥니다. 원점은 옮기지 않으므로 CAD 원점이 중앙 타일 윗면이어야 합니다. 공식 필드 CAD는 Y-up입니다.',
        stats: '메시 {{meshes}}개 · 삼각형 {{triangles}}개 · 투명판 {{glass}}개',
        bounds: '필드 좌표 범위: X {{x}} · Y {{y}} · Z {{z}}',
        alignSuspect:
          '정렬이 맞지 않는 것 같습니다(높이가 바닥 폭보다 크거나 바닥 Z 0이 범위 밖). 위 축과 필드 +X 쪽 축을 확인하세요.',
        showShapes: '단순 형상도 보기',
        showShapesHint:
          '시뮬레이터가 막거나 보는 데 쓰는 바닥·테이프·벽·구조물을 초록 윤곽선으로 겹쳐 봅니다. 가려진 선은 흐리게 보입니다. 보기 상태라 저장하지 않습니다.',
        hiveTippedNote:
          'CAD의 HIVE는 넘어가지 않은 자세로 그립니다. 넘어간 채 시작하거나 실행 중 넘어간 HIVE는 단순 CELL·태그로 겹쳐 보입니다.',
        hiddenNote:
          '필드 요소를 숨기거나 고립 보기 중이라 CAD를 그리지 않고 단순 바닥·벽·테이프를 보입니다.',
        simpleSeasonNote:
          '이 시즌은 CAD와 다른 공칭 단순 형상(벽 반폭 등)을 씁니다. [단순 형상도 보기]로 비교하세요.'
      },
      // 움직이는 경기 요소(6a, editor/field/FieldElementsSection.tsx)
      elements: {
        title: '경기 요소',
        enabled: '공 켜기',
        hint: '개인 실행 설정입니다. 프로젝트에 저장되지 않고, 시뮬레이터는 다음 INIT부터 따릅니다. 환경 설정 › 시뮬레이션의 같은 칸과 같은 값입니다.',
        none: '이 시즌에는 움직이는 경기 요소가 없습니다.',
        groups: {
          garden: 'GARDEN POLLEN',
          flower: 'FLOWER POLLEN',
          hiveCell: 'HIVE CELL NECTAR',
          humanPlayer: '사람 선수 NECTAR'
        },
        count: '{{count}}개',
        humanPlayerDelay: '투입 지연(초)',
        preloads: '로봇 프리로드',
        robotLine: '{{robot}}: {{source}}',
        running: '실행 중: 필드에 공 {{count}}개로 시작함',
        runningOff: '실행 중: 공 없이 실행함',
        off: '꺼져 있어 다음 실행에 공이 없습니다.'
      },
      // 로봇의 얼라이언스(6d-1, editor/field/FieldMatchSection.tsx, 득점표가 있는 시즌만)
      match: {
        title: '경기',
        alliance: '로봇 얼라이언스',
        allianceRed: '빨강',
        allianceBlue: '파랑',
        hint: '시뮬레이션하는 로봇의 얼라이언스입니다. 경기 탭의 예상 점수에서 이 열을 강조하고, LEAVE·PARK(자기 쪽 LOADING ZONE)와 규칙 위반(G410)의 책임을 이 얼라이언스로 셉니다. 개인 실행 설정이라 프로젝트에 저장되지 않고 다음 INIT부터 적용됩니다. 환경 설정 › 시뮬레이션의 같은 칸과 같은 값입니다.'
      },
      // AprilTag 묶음 원점(4d, seasons/tagPoses.ts clusterFieldPoses, BIOBUZZ만): SDK 라이브러리에 넣을 값
      clusters: {
        title: 'AprilTag 묶음(SDK 라이브러리용)',
        line: '{{name}}: VectorF({{x}}f, {{y}}f, {{z}}f) in · Quaternion({{w}}f, {{qx}}f, {{qy}}f, {{qz}}f, 0)',
        copy: '복사',
        copied: '복사함',
        hint: 'SDK BIOBUZZ 라이브러리의 묶음은 필드 위치가 0이라 robotPose가 CELL 기준입니다. 필드 자세가 필요하면 AprilTagClusterMetadata에 이 값을 DistanceUnit.INCH로 넣은 묶음 넷을 BIOBUZZ가 없는 라이브러리(getSampleTagLibrary() 또는 새 Builder)에 더하세요(SDK는 fieldPosition 단위를 바꾸지 않습니다). 현재 게임 라이브러리(getCurrentGameTagLibrary)에는 id가 겹쳐 setAllowOverwrite(true)로도 더할 수 없습니다.'
      }
    }
  }
}

export type Messages = typeof ko
export default ko
