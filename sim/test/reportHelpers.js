import {pendingReports,acknowledgeReport} from '../seasonReview.js';
export function readReports(state) {
  for(const report of pendingReports(state))state=acknowledgeReport(state,report.id);
  return state;
}
