import { describe, expect, it } from 'vitest'
import { failSafeOutputs } from './failSafe'

// 6d-1 정지 대기의 fail safe 출력: 사이드카 fail safe가 걸리지 못하고 끝난 실행의 마지막 출력을 "멈춘 로봇"으로 바꾼다.
describe('failSafeOutputs', () => {
  it('모터는 꺼지고 power·속도 목표가 0이 된다(모드·목표 위치·PIDF·엔코더 기준은 그대로)', () => {
    const outputs = {
      m: {
        mode: 'RUN_TO_POSITION',
        enabled: true,
        power: -0.6,
        apiPower: 0.6,
        velocity: 800,
        targetPosition: 120,
        zeroPower: 'BRAKE',
        velocityPidf: [10, 3, 0, 0],
        encoderOffset: 40,
        encoderResets: 2
      }
    }
    expect(failSafeOutputs(outputs).m).toEqual({
      mode: 'RUN_TO_POSITION',
      enabled: false,
      power: 0,
      apiPower: 0,
      velocity: null,
      targetPosition: 120,
      zeroPower: 'BRAKE',
      velocityPidf: [10, 3, 0, 0],
      encoderOffset: 40,
      encoderResets: 2
    })
  })

  it('서보·CR 서보는 PWM이 꺼지고 펄스 값은 남는다. 센서처럼 키가 없는 장치는 그대로다', () => {
    const outputs = {
      arm: { pwm: true, pulseUs: 1500 },
      roller: { power: 1, pulseUs: 2000, pwm: true },
      imu: { orientation: 'x' }
    }
    const next = failSafeOutputs(outputs)
    expect(next.arm).toEqual({ pwm: false, pulseUs: 1500 })
    expect(next.roller).toEqual({ power: 1, pulseUs: 2000, pwm: false })
    expect(next.imu).toEqual({ orientation: 'x' })
  })

  it('입력을 바꾸지 않고 키 순서를 지킨다', () => {
    const outputs = { b: { enabled: true, power: 1 }, a: { pwm: true } }
    const copy = JSON.stringify(outputs)
    const next = failSafeOutputs(outputs)
    expect(JSON.stringify(outputs)).toBe(copy)
    expect(Object.keys(next)).toEqual(['b', 'a'])
  })

  it('빈 출력은 빈 출력이다', () => {
    expect(failSafeOutputs({})).toEqual({})
  })
})
