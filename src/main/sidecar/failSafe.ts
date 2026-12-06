import type { DeviceValues } from '../../shared/sidecarProtocol'

// 6d-1 정지 대기의 fail safe 출력. 정상 끝(STOP·OpMode가 스스로 끝남)은 사이드카 런타임이 허브마다 fail safe를 걸고 `stopping`
// 틱으로 알리므로 마지막 출력이 이미 꺼진 값이다. 프로세스가 죽거나(충돌·프로토콜 오류) stall로 끝낸 실행은 fail safe가 걸리지
// 않아 마지막 틱의 출력(예: 구동 power 0.5)이 그대로 남는다. 실제 로봇은 컨트롤러 프로그램이 죽으면 허브가 명령을 받지 못하므로,
// 정지 대기가 그 출력으로 10 s 더 구동하지 않도록 같은 효과(sidecar `package-info.java`의 STOP 규칙)를 세계에 준다.
// 규칙: 모터는 power 0·속도 목표 없음·꺼짐(모드·목표 위치·PIDF·엔코더 기준은 지킨다: fail safe는 모터를 멈추고 끌 뿐), 서보는 PWM 끔.
// 키가 없는 장치(센서 등)는 그대로다.
export function failSafeOutputs(
  outputs: Record<string, DeviceValues>
): Record<string, DeviceValues> {
  const next: Record<string, DeviceValues> = {}
  for (const name of Object.keys(outputs)) {
    const values = { ...outputs[name] }
    if ('enabled' in values) {
      values.enabled = false
      if ('power' in values) values.power = 0
      if ('apiPower' in values) values.apiPower = 0
      if ('velocity' in values) values.velocity = null
    }
    if ('pwm' in values) values.pwm = false
    next[name] = values
  }
  return next
}
