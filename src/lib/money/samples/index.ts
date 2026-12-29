import type { ISODate } from "../dates";
import type { ShownRole } from "../roles";
import { SAMPLE_TODAY, sampleState } from "../sample";
import type { MoneyState } from "../types";
import {
  BUSINESS_ADVANCE_DATE,
  BUSINESS_ORDER_DATE,
  BUSINESS_PAYROLL_DATE,
  businessSampleState,
} from "./business";
import { SLOW_WEEK_PAYOUT, USUAL_WEEK_PAYOUT, deliverySampleState } from "./delivery";
export { sampleStateOn, weeksOn } from "./on-day";

export {
  BUSINESS_ADVANCE_DATE,
  BUSINESS_ORDER_DATE,
  BUSINESS_PAYROLL_DATE,
  SLOW_WEEK_PAYOUT,
  USUAL_WEEK_PAYOUT,
  businessSampleState,
  deliverySampleState,
};

export function sampleStateForRole(role: ShownRole, today: ISODate = SAMPLE_TODAY): MoneyState {
  switch (role) {
    case "me":
      return sampleState(today);
    case "delivery":
      return deliverySampleState(today);
    case "business":
      return businessSampleState(today);
  }
}
