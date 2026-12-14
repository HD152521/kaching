import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatCountdown, formatMinutesKo, parseHHMM, toHHMM } from "../lib/time.ts";
import { formatPercent, formatWon, formatWonKorean } from "../lib/format.ts";
import {
  DEFAULT_SETTINGS,
  sanitizeOvertime,
  sanitizeSettings,
} from "../lib/settings.ts";
import type { Settings } from "../lib/settings.ts";
import {
  computeStatus,
  monthToDate,
  nextPayday,
  ratesFor,
  scheduleFromSettings,
  shiftFor,
  shiftWorkMs,
  workdaysInMonth,
  workedMs,
} from "../lib/salary.ts";
import { estimateNetMonthly } from "../lib/tax.ts";

const HOUR = 3_600_000;
const MIN = 60_000;

/** 로컬 시간 기준 타임스탬프 (월은 1~12) */
function at(y: number, mo: number, d: number, h = 0, mi = 0, s = 0): number {
  return new Date(y, mo - 1, d, h, mi, s).getTime();
}

function settings(patch: Partial<Settings> = {}): Settings {
  return {
    ...DEFAULT_SETTINGS,
    payType: "hourly",
    amount: 10_000, // 시급 1만 원 → 계산 검증이 쉬움
    basis: "net",
    showNetEstimate: false,
    ...patch,
  };
}

// 2026-12-14 (월) ~ 2026-12-18 (금), 12-19 (토), 12-20 (일)
const MON = { y: 2026, m: 11, d: 14 };

describe("time helpers", () => {
  it("HH:MM 파싱/포맷", () => {
    assert.equal(parseHHMM("09:30"), 570);
    assert.equal(parseHHMM("24:00"), null);
    assert.equal(parseHHMM("abc"), null);
    assert.equal(toHHMM(570), "09:30");
    assert.equal(toHHMM(1440 + 60), "01:00");
  });

  it("카운트다운 포맷", () => {
    assert.equal(formatCountdown(3 * HOUR + 12 * MIN + 45_000), "03:12:45");
    assert.equal(formatCountdown(-5), "00:00:00");
    assert.equal(formatCountdown(26 * HOUR), "1일 02:00:00");
    assert.equal(formatMinutesKo(480), "8시간");
    assert.equal(formatMinutesKo(510), "8시간 30분");
  });

  it("금액 포맷", () => {
    assert.equal(formatWon(128432.99), "128,432");
    assert.equal(formatWonKorean(42_000_000), "4,200만 원");
    assert.equal(formatWonKorean(3_512_345), "351만 2,345원");
    assert.equal(formatWonKorean(150_000_000), "1억 5,000만 원");
    assert.equal(formatPercent(0.4567), "45.6%");
  });
});

describe("shift & lunch", () => {
  it("09-18, 점심 12-13 → 하루 8시간", () => {
    const shift = shiftFor(scheduleFromSettings(settings()), MON);
    assert.equal(shiftWorkMs(shift), 8 * HOUR);
  });

  it("점심시간은 근무시간에서 제외된다", () => {
    const shift = shiftFor(scheduleFromSettings(settings()), MON);
    assert.equal(workedMs(shift, at(2026, 12, 14, 12, 0)), 3 * HOUR);
    assert.equal(workedMs(shift, at(2026, 12, 14, 12, 30)), 3 * HOUR);
    assert.equal(workedMs(shift, at(2026, 12, 14, 13, 0)), 3 * HOUR);
    assert.equal(workedMs(shift, at(2026, 12, 14, 14, 0)), 4 * HOUR);
    assert.equal(workedMs(shift, at(2026, 12, 14, 20, 0)), 8 * HOUR);
  });

  it("점심 끄면 9시간 모두 근무", () => {
    const shift = shiftFor(scheduleFromSettings(settings({ lunchEnabled: false })), MON);
    assert.equal(shiftWorkMs(shift), 9 * HOUR);
  });

  it("근무시간 밖 점심은 무시", () => {
    const shift = shiftFor(
      scheduleFromSettings(settings({ lunchStart: "19:00", lunchEnd: "20:00" })),
      MON,
    );
    assert.equal(shift.lunch, null);
    assert.equal(shiftWorkMs(shift), 9 * HOUR);
  });

  it("야간 근무 22:00-07:00, 점심 02:00-03:00", () => {
    const s = settings({ start: "22:00", end: "07:00", lunchStart: "02:00", lunchEnd: "03:00" });
    const shift = shiftFor(scheduleFromSettings(s), MON);
    assert.equal(shift.end - shift.start, 9 * HOUR);
    assert.equal(shiftWorkMs(shift), 8 * HOUR);
    assert.equal(workedMs(shift, at(2026, 12, 15, 2, 30)), 4 * HOUR);
    assert.equal(workedMs(shift, at(2026, 12, 15, 4, 0)), 5 * HOUR);
  });
});

describe("computeStatus", () => {
  it("출근 전", () => {
    const st = computeStatus(settings(), at(2026, 12, 14, 8, 0));
    assert.equal(st.phase, "beforeWork");
    assert.equal(st.earned, 0);
    assert.equal(st.msToNextStart, HOUR);
  });

  it("근무 중 수입 = 시급 × 근무시간", () => {
    const st = computeStatus(settings(), at(2026, 12, 14, 10, 30));
    assert.equal(st.phase, "working");
    assert.ok(Math.abs(st.earned - 15_000) < 1e-6);
    assert.equal(st.msToEnd, 7.5 * HOUR);
    assert.ok(Math.abs(st.progress - 1.5 / 8) < 1e-9);
  });

  it("점심시간에는 수입이 멈춘다", () => {
    const a = computeStatus(settings(), at(2026, 12, 14, 12, 5));
    const b = computeStatus(settings(), at(2026, 12, 14, 12, 55));
    assert.equal(a.phase, "lunch");
    assert.equal(a.earned, b.earned);
    assert.equal(a.earned, 30_000);
    assert.equal(b.msToLunchEnd, 5 * MIN);
  });

  it("퇴근 후에는 하루치로 고정", () => {
    const st = computeStatus(settings(), at(2026, 12, 14, 21, 0));
    assert.equal(st.phase, "afterWork");
    assert.equal(st.earned, 80_000);
    assert.equal(st.progress, 1);
    assert.equal(st.msToNextStart, 12 * HOUR);
  });

  it("다음 날 새벽에는 다시 출근 전", () => {
    const st = computeStatus(settings(), at(2026, 12, 15, 1, 0));
    assert.equal(st.phase, "beforeWork");
    assert.equal(st.earned, 0);
  });

  it("주말은 쉬는 날, 다음 출근은 월요일", () => {
    const st = computeStatus(settings(), at(2026, 12, 19, 15, 0));
    assert.equal(st.phase, "dayOff");
    assert.equal(st.msToNextStart, at(2026, 12, 21, 9, 0) - at(2026, 12, 19, 15, 0));
  });

  it("금요일 퇴근 후 저녁은 afterWork", () => {
    const st = computeStatus(settings(), at(2026, 12, 18, 23, 0));
    assert.equal(st.phase, "afterWork");
  });

  it("야간 근무: 자정을 넘겨도 전날 근무로 계속 계산", () => {
    const s = settings({ start: "22:00", end: "07:00", lunchEnabled: false });
    const st = computeStatus(s, at(2026, 12, 15, 1, 0)); // 월요일 근무의 3시간째
    assert.equal(st.phase, "working");
    assert.equal(st.shift?.key, "2026-12-14");
    assert.equal(st.earned, 30_000);
    assert.equal(st.msToEnd, 6 * HOUR);
  });

  it("야간 근무: 아침 퇴근 뒤에는 afterWork, 밤 출근까지 카운트다운", () => {
    const s = settings({ start: "22:00", end: "07:00", lunchEnabled: false });
    const st = computeStatus(s, at(2026, 12, 15, 10, 0));
    assert.equal(st.phase, "afterWork");
    assert.equal(st.earned, 90_000);
    assert.equal(st.msToNextStart, 12 * HOUR);
  });

  it("야간 근무: 금요일 밤 근무는 토요일 아침까지 이어진다", () => {
    const s = settings({ start: "22:00", end: "07:00", lunchEnabled: false });
    const st = computeStatus(s, at(2026, 12, 19, 3, 0));
    assert.equal(st.phase, "working");
    assert.equal(st.shift?.key, "2026-12-18");
  });

  it("야근 모드: 퇴근 이후 1.5배로 계속 계산", () => {
    const ot = { dateKey: "2026-12-14", startedAt: at(2026, 12, 14, 18, 10), endedAt: null };
    const st = computeStatus(settings(), at(2026, 12, 14, 20, 0), ot);
    assert.equal(st.phase, "overtime");
    assert.equal(st.overtimeMs, 2 * HOUR);
    assert.equal(st.earned, 80_000 + 2 * 10_000 * 1.5);
  });

  it("야근 종료 후에는 종료 시점까지만", () => {
    const ot = {
      dateKey: "2026-12-14",
      startedAt: at(2026, 12, 14, 18, 10),
      endedAt: at(2026, 12, 14, 19, 0),
    };
    const st = computeStatus(settings(), at(2026, 12, 14, 22, 0), ot);
    assert.equal(st.phase, "afterWork");
    assert.equal(st.earned, 80_000 + 15_000);
  });

  it("자정을 넘긴 야근도 이어서 계산", () => {
    const ot = { dateKey: "2026-12-14", startedAt: at(2026, 12, 14, 18, 0), endedAt: null };
    const st = computeStatus(settings(), at(2026, 12, 15, 1, 0), ot);
    assert.equal(st.phase, "overtime");
    assert.equal(st.overtimeMs, 7 * HOUR);
  });

  it("다른 날짜의 야근 세션은 무시", () => {
    const ot = { dateKey: "2026-12-11", startedAt: at(2026, 12, 11, 18, 0), endedAt: null };
    const st = computeStatus(settings(), at(2026, 12, 14, 20, 0), ot);
    assert.equal(st.phase, "afterWork");
    assert.equal(st.overtimeMs, 0);
  });

  it("근무 요일이 없으면 항상 쉬는 날", () => {
    const st = computeStatus(settings({ workDays: [] }), at(2026, 12, 14, 10, 0));
    assert.equal(st.phase, "dayOff");
    assert.equal(st.msToNextStart, null);
  });
});

describe("rates & month", () => {
  it("월급은 그 달 근무일에 나눠 지급 → 달을 채우면 정확히 월급", () => {
    const s = settings({ payType: "monthly", amount: 3_000_000 });
    const schedule = scheduleFromSettings(s);
    const days = workdaysInMonth(schedule, 2026, 11); // 2026년 12월
    assert.equal(days, 23);
    const r = ratesFor(s, schedule, MON);
    assert.ok(Math.abs(r.dailyPay * days - 3_000_000) < 1e-6);
    const month = monthToDate(s, at(2026, 12, 31, 23, 59));
    assert.ok(Math.abs(month.earned - 3_000_000) < 1e-3);
    assert.ok(Math.abs(month.expected - 3_000_000) < 1e-6);
  });

  it("연봉은 12로 나눠 월급 환산", () => {
    const s = settings({ payType: "annual", amount: 36_000_000 });
    const r = ratesFor(s, scheduleFromSettings(s), MON);
    assert.ok(Math.abs(r.monthlyPay - 3_000_000) < 1e-6);
  });

  it("이번 달 누적: 월요일 오전 10시까지", () => {
    // 12/1(화)~12/11(금) 9일 + 12/14 1시간
    const month = monthToDate(settings(), at(2026, 12, 14, 10, 0));
    assert.equal(month.earned, 9 * 80_000 + 10_000);
  });

  it("세전 입력 + 세후 추정 보기 → 단가가 줄어든다", () => {
    const gross = settings({ payType: "monthly", amount: 4_000_000, basis: "gross" });
    const net = { ...gross, showNetEstimate: true };
    const g = ratesFor(gross, scheduleFromSettings(gross), MON).monthlyPay;
    const n = ratesFor(net, scheduleFromSettings(net), MON).monthlyPay;
    assert.equal(g, 4_000_000);
    assert.ok(n < g && n > g * 0.75);
  });
});

describe("payday", () => {
  it("월급날 당일은 D-0", () => {
    const r = nextPayday(at(2026, 12, 24, 10), 24, true);
    assert.equal(r.daysLeft, 0);
  });

  it("주말이면 금요일로 앞당김 (2026-10-25 일요일 → 10-23)", () => {
    const r = nextPayday(at(2026, 10, 20, 10), 25, true);
    assert.deepEqual(r.day, { y: 2026, m: 9, d: 23 });
    assert.equal(r.daysLeft, 3);
  });

  it("지난 월급날이면 다음 달", () => {
    const r = nextPayday(at(2026, 12, 26, 10), 25, false);
    assert.deepEqual(r.day, { y: 2027, m: 0, d: 25 });
    assert.equal(r.daysLeft, 30);
  });

  it("31일 월급은 짧은 달엔 말일", () => {
    const r = nextPayday(at(2027, 2, 10, 10), 31, false);
    assert.deepEqual(r.day, { y: 2027, m: 1, d: 28 });
  });
});

describe("tax estimate", () => {
  it("세후는 세전보다 작고 합리적인 범위", () => {
    const e = estimateNetMonthly(3_000_000);
    assert.ok(e.netMonthly < 3_000_000);
    assert.ok(e.ratio > 0.85 && e.ratio < 0.95, `ratio=${e.ratio}`);
    assert.equal(e.grossMonthly - e.totalDeduction, e.netMonthly);
  });

  it("고소득일수록 공제율이 높다", () => {
    assert.ok(estimateNetMonthly(10_000_000).ratio < estimateNetMonthly(3_000_000).ratio);
  });

  it("0원은 0원", () => {
    assert.equal(estimateNetMonthly(0).netMonthly, 0);
  });
});

describe("settings sanitize", () => {
  it("정상 값 통과", () => {
    assert.deepEqual(sanitizeSettings(DEFAULT_SETTINGS), DEFAULT_SETTINGS);
  });

  it("깨진 값은 기본값으로, 금액 없으면 null", () => {
    assert.equal(sanitizeSettings(null), null);
    assert.equal(sanitizeSettings({ version: 1 }), null);
    const s = sanitizeSettings({ version: 1, amount: 5000, payType: "hourly", theme: "rainbow", workDays: [1, 1, 9, "x"] });
    assert.ok(s);
    assert.equal(s.theme, "dark");
    assert.deepEqual(s.workDays, [1]);
  });

  it("v0 마이그레이션 (salary → amount)", () => {
    const s = sanitizeSettings({ salary: 50_000_000 });
    assert.equal(s?.amount, 50_000_000);
  });

  it("미래 버전은 거부", () => {
    assert.equal(sanitizeSettings({ ...DEFAULT_SETTINGS, version: 99 }), null);
  });

  it("야근 세션 검증", () => {
    assert.equal(sanitizeOvertime({ dateKey: "x", startedAt: 1, endedAt: null }), null);
    assert.deepEqual(sanitizeOvertime({ dateKey: "2026-12-14", startedAt: 1, endedAt: null }), {
      dateKey: "2026-12-14",
      startedAt: 1,
      endedAt: null,
    });
  });
});
