import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { dashboardView, heroKindFor, heroValueFor } from "../lib/dashboard.ts";
import { DEFAULT_SETTINGS } from "../lib/settings.ts";
import type { Settings } from "../lib/settings.ts";
import { weekToDate } from "../lib/salary.ts";

const HOUR = 3_600_000;
const MIN = 60_000;

function at(y: number, mo: number, d: number, h = 0, mi = 0): number {
  return new Date(y, mo - 1, d, h, mi).getTime();
}

// 시급 1만 원, 09-18 · 점심 12-13 → 하루 8만 원
const S: Settings = {
  ...DEFAULT_SETTINGS,
  payType: "hourly",
  amount: 10_000,
  basis: "net",
  showNetEstimate: false,
};

// 2026-12-23 (수), 2026-12-26 (토)
describe("dashboardView", () => {
  it("평일 근무 중: 오늘 번 돈이 주인공, 퇴근까지 카운트다운, 진행률 바", () => {
    const v = dashboardView(S, at(2026, 12, 23, 14, 0));
    assert.equal(v.mode, "live");
    assert.equal(v.phase, "working");
    assert.equal(v.hero.kind, "today");
    assert.equal(v.hero.label, "오늘 번 돈");
    assert.equal(v.hero.live, true);
    assert.equal(Math.round(v.hero.value), 40_000); // 4시간
    assert.deepEqual(v.countdown, { label: "퇴근까지", ms: 4 * HOUR });
    assert.equal(v.showProgress, true);
    // 월·화 16만 + 오늘 4만
    assert.equal(Math.round(v.weekEarned), 200_000);
  });

  it("평일 점심시간: 금액 정지, 점심 끝까지", () => {
    const v = dashboardView(S, at(2026, 12, 23, 12, 30));
    assert.equal(v.phase, "lunch");
    assert.equal(v.hero.kind, "today");
    assert.equal(v.hero.live, false);
    assert.deepEqual(v.countdown, { label: "점심 끝까지", ms: 30 * MIN });
    assert.equal(v.showProgress, true);
  });

  it("평일 출근 전: 이번 주 번 돈이 주인공, 출근까지, 빈 진행률 바 없음", () => {
    const v = dashboardView(S, at(2026, 12, 23, 7, 30));
    assert.equal(v.mode, "beforeWork");
    assert.equal(v.hero.kind, "week");
    assert.equal(v.hero.label, "이번 주 번 돈");
    assert.equal(Math.round(v.hero.value), 160_000);
    assert.equal(v.hero.live, false);
    assert.deepEqual(v.countdown, { label: "출근까지", ms: 90 * MIN });
    assert.equal(v.showProgress, false);
  });

  it("월요일 출근 전엔 이번 주가 0원이라 이번 달 누적을 보여준다", () => {
    const v = dashboardView(S, at(2026, 12, 21, 8, 0));
    assert.equal(v.hero.kind, "month");
    assert.equal(v.hero.label, "이번 달 누적");
    // 12월 1~18일 근무일 14일 × 8만
    assert.equal(Math.round(v.hero.value), 14 * 80_000);
  });

  it("평일 퇴근 후: 오늘 번 돈(하루치), 다음 출근까지", () => {
    const v = dashboardView(S, at(2026, 12, 23, 19, 30));
    assert.equal(v.mode, "afterWork");
    assert.equal(v.phase, "afterWork");
    assert.equal(v.hero.kind, "today");
    assert.equal(Math.round(v.hero.value), 80_000);
    assert.equal(v.hero.live, false);
    assert.deepEqual(v.countdown, { label: "다음 출근까지", ms: 13.5 * HOUR });
    assert.equal(v.showProgress, false);
  });

  it("토요일: 이번 주 번 돈(월~금 5일치), 월요일 출근까지", () => {
    const v = dashboardView(S, at(2026, 12, 26, 14, 0));
    assert.equal(v.mode, "rest");
    assert.equal(v.phase, "dayOff");
    assert.equal(v.hero.kind, "week");
    assert.equal(Math.round(v.hero.value), 400_000);
    assert.deepEqual(v.countdown, { label: "다음 출근까지", ms: (24 + 19) * HOUR });
    assert.equal(v.showProgress, false);
  });

  it("근무 요일이 없으면 카운트다운 없음", () => {
    const v = dashboardView({ ...S, workDays: [] }, at(2026, 12, 23, 14, 0));
    assert.equal(v.mode, "rest");
    assert.equal(v.countdown, null);
    assert.equal(v.hero.value, 0);
  });

  it("야근 중: 오늘 번 돈 실시간, 야근한 시간", () => {
    const ot = { dateKey: "2026-12-23", startedAt: at(2026, 12, 23, 18, 0), endedAt: null };
    const v = dashboardView(S, at(2026, 12, 23, 19, 0), ot);
    assert.equal(v.phase, "overtime");
    assert.equal(v.hero.live, true);
    assert.equal(Math.round(v.hero.value), 80_000 + 15_000);
    assert.deepEqual(v.countdown, { label: "야근한 시간", ms: HOUR });
  });
});

describe("hero helpers", () => {
  it("heroKindFor", () => {
    assert.equal(heroKindFor("live", 0), "today");
    assert.equal(heroKindFor("afterWork", 0), "today");
    assert.equal(heroKindFor("rest", 1), "week");
    assert.equal(heroKindFor("rest", 0), "month");
    assert.equal(heroKindFor("beforeWork", 5), "week");
  });

  it("heroValueFor 는 dashboardView 값과 같다", () => {
    const now = at(2026, 12, 26, 14, 0);
    assert.equal(heroValueFor("week", S, now), dashboardView(S, now).hero.value);
    assert.equal(heroValueFor("today", S, at(2026, 12, 23, 14, 0)), 40_000);
  });

  it("weekToDate 는 월을 넘는 주도 합산 (2027-01-01 금 → 12-28~01-01)", () => {
    assert.equal(Math.round(weekToDate(S, at(2027, 1, 1, 20, 0))), 5 * 80_000);
  });
});
